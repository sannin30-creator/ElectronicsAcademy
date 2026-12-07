/* Визуальные эффекты: конфетти, искры, всплывающие очки. Работают поверх всего интерфейса и сами убирают за собой. */
(function (root) {
  'use strict';
  let cv = null, ctx = null, parts = [], raf = 0;
  const COLORS = ['#52c5ff', '#4bd49a', '#ffd166', '#ff6978', '#a87bff', '#ffffff'];
  function ensure() {
    if (cv) return;
    cv = document.createElement('canvas'); cv.id = 'fxCanvas';
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:120';
    document.body.appendChild(cv); ctx = cv.getContext('2d');
    const rs = () => { cv.width = innerWidth; cv.height = innerHeight; }; rs(); addEventListener('resize', rs);
  }
  function loop() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    parts = parts.filter((p) => p.life > 0 && p.y < cv.height + 20);
    parts.forEach((p) => {
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.99; p.rot += p.vr; p.life--;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, p.life / 20); ctx.fillStyle = p.c;
      if (p.circle) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 6.3); ctx.fill(); } else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    });
    raf = parts.length ? requestAnimationFrame(loop) : 0;
    if (!parts.length) ctx.clearRect(0, 0, cv.width, cv.height);
  }
  function burst(x, y, n, opt) {
    ensure(); opt = opt || {};
    for (let i = 0; i < n; i++) {
      const a = (opt.spread !== undefined ? -Math.PI / 2 + (Math.random() - 0.5) * opt.spread : Math.random() * 6.28), sp = (opt.speed || 7) * (0.4 + Math.random());
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: opt.gravity === undefined ? 0.22 : opt.gravity, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, s: 5 + Math.random() * 7, c: (opt.colors || COLORS)[Math.floor(Math.random() * (opt.colors || COLORS).length)], life: opt.life || 90, circle: !!opt.circle });
    }
    if (!raf) raf = requestAnimationFrame(loop);
  }
  const FX = {
    confetti() { const w = innerWidth, h = innerHeight; burst(w * 0.3, h * 0.75, 70, { spread: 1.6, speed: 15 }); burst(w * 0.7, h * 0.75, 70, { spread: 1.6, speed: 15 }); },
    sparks(x, y, colors) { burst(x, y, 22, { speed: 5, gravity: 0.12, life: 40, circle: true, colors: colors || ['#ffd166', '#fff3b0', '#ff9a3d'] }); },
    smoke(x, y) { burst(x, y, 14, { spread: 0.8, speed: 2.5, gravity: -0.03, life: 70, circle: true, colors: ['#555a63', '#7b808a', '#3b3f47'] }); },
    // всплывающая надпись «+25» у элемента или в точке
    float(text, x, y, color) {
      const d = document.createElement('div'); d.className = 'fxfloat'; d.textContent = text;
      d.style.cssText = `left:${x}px;top:${y}px;color:${color || '#ffd166'}`; document.body.appendChild(d); setTimeout(() => d.remove(), 1300);
    },
    // подсветка элемента на секунду
    pulse(el) { if (!el) return; el.classList.remove('fxpulse'); void el.offsetWidth; el.classList.add('fxpulse'); },
    at(el) { const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 }; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
  };
  root.FX = FX;
})(typeof self !== 'undefined' ? self : this);
