// PWA: registro del service worker, botón "Instalar app", aviso de actualización y accesos directos (?action=).
import { versionLabel, checkForUpdate, applyUpdate } from './version.js';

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

  // Versión visible + actualización manual/automática
  document.querySelectorAll('[data-version-tag]').forEach(el => { el.textContent = versionLabel(); });
  const status = document.getElementById('updateStatus');
  const checkBtn = document.getElementById('checkUpdateBtn');
  const applyBtn = document.getElementById('applyUpdateBtn');
  const chip = document.getElementById('menuUpdateChip');
  const showResult = r => {
    const avail = r.ok && r.available;
    applyBtn?.classList.toggle('hidden', !avail);
    chip?.classList.toggle('hidden', !avail);
    if (status) status.textContent = !r.ok ? 'No se pudo comprobar (¿sin conexión?).'
      : avail ? `Disponible: v${r.latest.version}. Tus partidas se conservan.` : `Estás en la última versión (${versionLabel()}).`;
    return avail;
  };
  checkBtn?.addEventListener('click', async () => {
    if (status) status.textContent = 'Buscando…';
    showResult(await checkForUpdate());
  });
  applyBtn?.addEventListener('click', applyUpdate);
  chip?.addEventListener('click', applyUpdate);
  if (import.meta.env?.PROD) checkForUpdate().then(r => { if (showResult(r)) toast?.(`⬆ Nueva versión v${r.latest.version} disponible (Ajustes → Acerca de)`, { history: false }); });

  // Accesos directos del manifest (?action=continue | new)
  const action = new URLSearchParams(location.search).get('action');
  if (action && onAction) setTimeout(() => onAction(action), 0);

  // Service worker: solo en producción (en `vite dev` estorbaría al recargar en caliente).
  if ('serviceWorker' in navigator && import.meta.env?.PROD) {
    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('./sw.js');
        let reloaded = false;
        const hadController = !!navigator.serviceWorker.controller; // primera instalación ≠ actualización
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (reloaded || !hadController) return;
          reloaded = true;
          toast?.('🔄 Nueva versión lista — se aplicará al recargar', { history: false });
        });
        setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      } catch (err) { console.warn('SW no registrado', err); }
    });
  }
}
