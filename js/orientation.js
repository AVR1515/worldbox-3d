// Your World solo se juega en horizontal: en vertical se muestra un aviso (CSS) y se pausa la simulación.
export function initOrientation() {
  const mq = window.matchMedia('(orientation: portrait)');
  let resumeSpeed = null;
  const apply = () => {
    document.documentElement.classList.toggle('isPortrait', mq.matches);
    const active = document.querySelector('.speedBtn.active');
    if (mq.matches) {
      if (active && active.dataset.speed !== '0') {
        resumeSpeed = active.dataset.speed;
        document.querySelector('.speedBtn[data-speed="0"]')?.click();
      }
    } else if (resumeSpeed) {
      document.querySelector(`.speedBtn[data-speed="${resumeSpeed}"]`)?.click();
      resumeSpeed = null;
    }
  };
  mq.addEventListener('change', apply);
  apply();
  // El bloqueo real solo lo permiten los navegadores en pantalla completa o con la app instalada.
  const lock = () => { try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch { /* no soportado */ } };
  lock();
  window.addEventListener('pointerdown', lock, { once: true });
  document.addEventListener('fullscreenchange', lock);
}
