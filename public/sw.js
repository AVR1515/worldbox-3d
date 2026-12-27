/* Service worker de la PWA (copy-assets.mjs inyecta la versión y la lista de precarga al compilar). */
const BUILD = '__BUILD__';
const SHELL = `shell-${BUILD}`;
const RUNTIME = 'runtime-v1'; // modelos/texturas: persisten entre versiones del código
const PRECACHE = __PRECACHE__;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k);
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

const isHeavyAsset = url => /\.(glb|gltf|png|jpe?g|webp|ktx2|ogg|mp3|wav)$/i.test(url.pathname);

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return; // siempre a la red: es la señal de «hay actualización»

  // Navegación: red primero (versión nueva) y, sin conexión, el shell en caché.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try { return (await event.preloadResponse) || await fetch(req); }
      catch { return (await caches.match('./index.html')) || (await caches.match('./')) || Response.error(); }
    })());
    return;
  }

  // Modelos y texturas: caché primero, se rellena bajo demanda (hay ~80 MB).
  if (isHeavyAsset(url)) {
    event.respondWith((async () => {
      const hit = await caches.match(req, { ignoreVary: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(RUNTIME)).put(req, res.clone());
      return res;
    })());
    return;
  }

  // Código/estilos (con hash en el nombre): caché primero con respaldo de red.
  event.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true, ignoreVary: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) (await caches.open(SHELL)).put(req, res.clone());
    return res;
  })());
});
