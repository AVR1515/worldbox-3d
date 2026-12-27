// Versión de la aplicación (se inyecta en compilación desde package.json) y comprobación de actualizaciones.
export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
export const BUILD_ID = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev';
export const BUILD_DATE = typeof __BUILD_DATE__ !== 'undefined' ? __BUILD_DATE__ : '';
export const versionLabel = () => `v${APP_VERSION}`;

export function compareVersions(a, b) {
  const pa = String(a).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

/** Consulta version.json en el servidor. Devuelve { ok, available, latest } (ok=false si no hay red o en desarrollo). */
export async function checkForUpdate(fetchFn = fetch) {
  try {
    const res = await fetchFn(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return { ok: false, available: false };
    const latest = await res.json();
    const available = compareVersions(latest.version, APP_VERSION) > 0
      || (compareVersions(latest.version, APP_VERSION) === 0 && BUILD_ID !== 'dev' && latest.build !== BUILD_ID);
    return { ok: true, available, latest };
  } catch { return { ok: false, available: false }; }
}

/** Borra la caché de la app y recarga para traer la última versión. Las partidas (IndexedDB) no se tocan. */
export async function applyUpdate() {
  try {
    const regs = await navigator.serviceWorker?.getRegistrations?.() ?? [];
    await Promise.all(regs.map(r => r.unregister()));
    for (const k of await caches.keys()) if (k.startsWith('shell-')) await caches.delete(k);
  } catch { /* se recarga igualmente */ }
  location.reload();
}
