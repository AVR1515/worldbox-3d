// PWA: registro del service worker, botón "Instalar app", aviso de actualización y accesos directos (?action=).
let deferredPrompt = null;
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches
  || window.matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function initPwa({ toast, onAction } = {}) {
  const btn = document.getElementById('btnInstall');
  const refresh = () => {
    if (!btn) return;
    const show = !isStandalone() && (deferredPrompt || isIOS());
    btn.classList.toggle('hidden', !show);
  };

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; refresh(); });
  window.addEventListener('appinstalled', () => { deferredPrompt = null; refresh(); toast?.('✅ App instalada'); });
  btn?.addEventListener('click', async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice.catch(() => {});
      deferredPrompt = null; refresh();
    } else if (isIOS()) {
      toast?.('📲 En Safari: Compartir → «Añadir a pantalla de inicio»');
    }
  });
  refresh();

  // Accesos directos del manifest (?action=continue | new)
  const action = new URLSearchParams(location.search).get('action');
  if (action && onAction) setTimeout(() => onAction(action), 0);

  // Service worker: solo en producción (en `vite dev` estorbaría al recargar en caliente).
  if ('serviceWorker' in navigator && import.meta.env?.PROD) {
    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('./sw.js');
        let reloaded = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (reloaded || !navigator.serviceWorker.controller) return;
          reloaded = true;
          toast?.('🔄 Nueva versión lista — se aplicará al recargar', { history: false });
        });
        setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      } catch (err) { console.warn('SW no registrado', err); }
    });
  }
}
