/*
 * Мастерская: рабочая область платы с панорамой и масштабом.
 * Один палец (или мышь) по плате двигает её, два пальца или колёсико — масштаб,
 * кнопки «＋ − ⌖» работают как в редакторе схем. Нажатие на вывод по-прежнему выбирает вывод:
 * если палец сдвинулся больше чем на 8 px, это считается перемещением и нажатие гасится.
 * render() Мастерской каждый раз пересоздаёт разметку, поэтому состояние хранится здесь
 * и применяется заново через MutationObserver.
 */
(function () {
  'use strict';
  const S = { k: 1, x: 0, y: 0, on: false };
  const KMIN = 1, KMAX = 6;
  let wrap = null, bin = null, panned = 0;

  function vp() { return wrap ? { w: wrap.clientWidth, h: wrap.clientHeight } : { w: 0, h: 0 }; }
  function size() { return bin ? { w: bin.offsetWidth, h: bin.offsetHeight } : { w: 0, h: 0 }; }
  function clamp() {
    const v = vp(), s = size(), W = s.w * S.k, H = s.h * S.k, m = 40;
    S.x = W <= v.w ? (v.w - W) / 2 : Math.min(m, Math.max(v.w - W - m, S.x));
    S.y = H <= v.h ? (v.h - H) / 2 : Math.min(m, Math.max(v.h - H - m, S.y));
  }
  function apply() {
    if (!bin) return; clamp();
    bin.style.transform = 'translate(' + S.x + 'px,' + S.y + 'px) scale(' + S.k + ')';
    const z = wrap.querySelector('.rpz-pct'), t = Math.round(S.k * 100) + '%'; if (z && z.textContent !== t) z.textContent = t;
  }
  function fit() { S.k = 1; S.x = 0; S.y = 0; apply(); }
  function home() { start0(); apply(); }
  function start0() { const v = vp(), s = size(); S.k = v.w && v.w < 600 ? 1.7 : 1; S.x = (v.w - s.w * S.k) / 2; S.y = 0; }
  function zoomAt(f, cx, cy) {
    const k2 = Math.max(KMIN, Math.min(KMAX, S.k * f)); if (k2 === S.k) return;
    const px = (cx - S.x) / S.k, py = (cy - S.y) / S.k; S.k = k2; S.x = cx - px * k2; S.y = cy - py * k2; apply();
  }

  function setup() {
    const w = document.querySelector('#rp .rp-mat.board .rp-boardwrap');
    if (!w) { S.on = false; wrap = bin = null; return; }
    if (w === wrap && w.querySelector('.rp-bin') === bin) { apply(); return; }
    wrap = w; bin = w.querySelector('.rp-bin'); if (!bin) return;
    if (!S.on) { S.on = true; start0(); }
    wrap.classList.add('rpz');
    const c = document.createElement('div'); c.className = 'rpz-ctl';
    c.innerHTML = '<button type="button" data-z="in" aria-label="Приблизить">＋</button><button type="button" data-z="out" aria-label="Отдалить">−</button><button type="button" data-z="fit" aria-label="Вся плата">⌖</button><span class="rpz-pct"></span>';
    wrap.appendChild(c);
    const hint = document.createElement('div'); hint.className = 'rpz-hint'; hint.textContent = 'Двигай плату пальцем · два пальца — масштаб';
    wrap.appendChild(hint); setTimeout(() => hint.classList.add('off'), 3500);
    c.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-z]'); if (!b) return; e.stopPropagation();
      const v = vp(), cx = v.w / 2, cy = v.h / 2;
      if (b.dataset.z === 'fit') fit(); else zoomAt(b.dataset.z === 'in' ? 1.5 : 1 / 1.5, cx, cy);
    });
    wrap.addEventListener('wheel', (e) => { e.preventDefault(); const r = wrap.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    const ptr = new Map(); let g = null;
    wrap.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.rpz-ctl')) return;
      if (window.Repair && Repair.grab && Repair.grab(e.target)) return;
      ptr.set(e.pointerId, [e.clientX, e.clientY]);
      try { wrap.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
      g = { sx: e.clientX, sy: e.clientY, x0: S.x, y0: S.y, moved: false, d0: 0, k0: S.k };
      if (ptr.size === 2) { const a = [...ptr.values()]; g.d0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); g.k0 = S.k; g.moved = true; }
    });
    wrap.addEventListener('pointermove', (e) => {
      if (!ptr.has(e.pointerId) || !g) return; ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptr.size >= 2) {
        const a = [...ptr.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (!g.d0) { g.d0 = d; g.k0 = S.k; return; }
        const r = wrap.getBoundingClientRect(), mx = (a[0][0] + a[1][0]) / 2 - r.left, my = (a[0][1] + a[1][1]) / 2 - r.top;
        const k2 = Math.max(KMIN, Math.min(KMAX, g.k0 * d / g.d0)); zoomAt(k2 / S.k, mx, my); g.moved = true; return;
      }
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
      if (!g.moved && Math.hypot(dx, dy) > 8) g.moved = true;
      if (g.moved) { S.x = g.x0 + dx; S.y = g.y0 + dy; apply(); wrap.classList.add('panning'); }
    });
    const end = (e) => {
      if (!ptr.has(e.pointerId)) return; ptr.delete(e.pointerId);
      if (g && g.moved) panned = Date.now();
      if (ptr.size === 1) { const a = [...ptr.values()][0]; g = { sx: a[0], sy: a[1], x0: S.x, y0: S.y, moved: true, d0: 0, k0: S.k }; }
      if (!ptr.size) { g = null; wrap.classList.remove('panning'); }
    };
    wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);
    apply();
  }

  // нажатие сразу после перетаскивания не считается выбором вывода
  document.addEventListener('click', (e) => { if (Date.now() - panned < 350 && e.target.closest && e.target.closest('#rp .rp-boardwrap') && !e.target.closest('.rpz-ctl')) { e.stopPropagation(); e.preventDefault(); } }, true);

  function start() {
    const rp = document.getElementById('rp'); if (!rp) return false;
    new MutationObserver((ms) => { if (ms.some((m) => !(m.target.closest && m.target.closest('.rpz-ctl')) && !(m.target.classList && m.target.classList.contains('rpz-ctl')))) setup(); }).observe(rp, { childList: true, subtree: true });
    window.addEventListener('resize', () => { if (bin) apply(); });
    setup(); return true;
  }
  if (!start()) { const t = setInterval(() => { if (start()) clearInterval(t); }, 300); }
  window.RepairPan = { fit, home, state: S, setup };
})();
