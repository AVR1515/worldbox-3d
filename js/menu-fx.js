// Ambiente del menú principal: nubes que se desplazan y destellos dorados. Ligero (canvas 2D, ~30 fps)
// y se detiene solo cuando el menú no está visible o el usuario prefiere menos movimiento.
export function initMenuFx() {
  const canvas = document.getElementById('menuFx');
  const menu = document.getElementById('mainMenu');
  if (!canvas || !menu) return;
  const ctx = canvas.getContext('2d');
  const reduce = () => document.documentElement.classList.contains('reduceMotion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0, h = 0, last = 0, running = false;
  const clouds = Array.from({ length: 7 }, (_, i) => ({ x: Math.random(), y: 0.05 + Math.random() * 0.5, s: 0.5 + Math.random() * 0.9, v: 0.004 + Math.random() * 0.006, a: 0.06 + Math.random() * 0.07, seed: i }));
  const motes = Array.from({ length: 34 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.2, v: 0.01 + Math.random() * 0.03, p: Math.random() * 6.28 }));
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr)); canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function frame(t) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (t - last < 33) return;
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (menu.classList.contains('hidden') || document.hidden) return;
    ctx.clearRect(0, 0, w, h);
    for (const c of clouds) {
      c.x += c.v * dt; if (c.x > 1.3) c.x = -0.3;
      const cx = c.x * w, cy = c.y * h, rw = 260 * c.s, rh = 56 * c.s;
      for (let k = 0; k < 4; k++) {
        const ox = (k - 1.5) * rw * 0.32, oy = Math.sin(c.seed + k) * rh * 0.25;
        const g = ctx.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, rw * 0.5);
        g.addColorStop(0, `rgba(255,255,255,${c.a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, rw * 0.5, rh, 0, 0, 6.283); ctx.fill();
      }
    }
    for (const m of motes) {
      m.y -= m.v * dt; m.p += dt * 2; if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
      const a = 0.25 + 0.35 * Math.sin(m.p);
      ctx.fillStyle = `rgba(255,224,130,${Math.max(0, a)})`;
      ctx.beginPath(); ctx.arc(m.x * w + Math.sin(m.p * 0.5) * 8, m.y * h, m.r, 0, 6.283); ctx.fill();
    }
  }
  const start = () => { if (running || reduce()) return; running = true; requestAnimationFrame(frame); };
  window.addEventListener('resize', resize);
  resize(); start();
  new MutationObserver(() => { if (menu.classList.contains('hidden')) running = false; else start(); }).observe(menu, { attributes: true, attributeFilter: ['class'] });
}
