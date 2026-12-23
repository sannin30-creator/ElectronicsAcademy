/*
 * 3D-стол Мастерской на чистом CSS 3D (без WebGL и внешних библиотек — работает в Electron и в Android WebView).
 * Сцена: стол, коврик, корпус прибора (нижняя часть + крышка), платы с объёмными деталями, винты, лоток, отвёртка.
 * Камера: перетаскивание — вращение, щипок/колесо — масштаб, два пальца/правая кнопка — сдвиг.
 * Сцена живёт долго: repair.js каждый раз пересоздаёт DOM, а сцена только перевешивается в новый контейнер.
 *
 * Мир: x — вправо, y — вверх, z — к зрителю. Начало объекта — центр основания.
 * Программный интерфейс: Workshop3D.create(api) → { root, sync(data), attach(host), reset(), stop() }.
 * api: onScrew(i), onPlace(id), onLook(k), onPart(idx), onNeedOpen(), onNotice(text), sfx(name).
 */
(function (root) {
  'use strict';
  const rad = Math.PI / 180;
  const LIGHT = (() => { const v = [-0.45, 0.8, 0.4], l = Math.hypot(...v); return v.map((x) => x / l); })();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgb = (h) => { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const HV = (() => { const v = [LIGHT[0], LIGHT[1] + 0.25, LIGHT[2] + 1], l = Math.hypot(...v); return v.map((x) => x / l); })();
  // цвет грани: рассеянный свет + (gl) зеркальный блик
  const shade = (hex, n, gl) => { const k = 0.52 + 0.62 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]), sp = gl ? Math.pow(Math.max(0, n[0] * HV[0] + n[1] * HV[1] + n[2] * HV[2]), 9) * gl * 255 : 0, c = rgb(hex); return 'rgb(' + c.map((v) => clamp(Math.round(v * k + sp), 0, 255)).join(',') + ')'; };
  // металл: у серебристых и серых круглых деталей — узкие яркие полосы отражений
  const isMetal = (h) => { const c = rgb(h), mx = Math.max(...c), mn = Math.min(...c); return mx > 112 && mx < 240 && (mx - mn) / mx < 0.2; };
  const shadeM = (hex, n) => { const az = Math.atan2(n[0], n[2]), dif = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]), band = (c0, p, a) => Math.pow(Math.max(0, Math.cos(az - c0)), p) * a, k = 0.46 + 0.5 * dif + band(0.75, 6, 0.16) - band(2.0, 4, 0.16) - band(-0.05, 14, 0.14), sp = 255 * (band(-0.75, 22, 0.42) + band(1.3, 40, 0.2)), c = rgb(hex); return 'rgb(' + c.map((v, i) => clamp(Math.round(v * k + sp + (i === 2 ? 5 : 0)), 0, 255)).join(',') + ')'; };
  // «фаски» и объём: светлая кромка сверху, затемнение у основания, блик на плоскостях
  const SIDE_FX = 'linear-gradient(180deg,rgba(255,255,255,.34) 0,rgba(255,255,255,.34) 1.1px,rgba(255,255,255,.07) 1.1px,rgba(255,255,255,0) 14px,rgba(0,0,0,0) calc(100% - 14px),rgba(0,0,0,.24) 100%),linear-gradient(90deg,rgba(255,255,255,.16) 0,rgba(255,255,255,0) 5px,rgba(0,0,0,0) calc(100% - 5px),rgba(0,0,0,.2) 100%),';
  const TOP_FX = 'linear-gradient(125deg,rgba(255,255,255,.17) 0,rgba(255,255,255,.03) 38%,rgba(255,255,255,0) 52%,rgba(0,0,0,.12) 100%),';
  const withFx = (f, fx, rim) => { f.style.background = fx + f.style.background; if (rim) f.style.boxShadow = rim; };
  const NT = [0, 1, 0], NF = [0, 0, 1], NB = [0, 0, -1], NR = [1, 0, 0], NL = [-1, 0, 0];
  const node = (cls) => { const d = document.createElement('div'); d.className = cls; return d; };
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  // ---------- примитивы ----------
  // детализация: чем меньше радиус, тем меньше граней у цилиндра/конуса; на сенсорных и слабых устройствах ещё меньше.
  // Каждая грань = отдельный слой для композитора, поэтому лишние грани сильно нагружают видеокарту.
  // LOD: 0 — полная, 1 — облегчённая (сенсорные/слабые устройства), 2 — минимальная. Выбирается ещё и автоматически по частоте кадров.
  let LOD = (() => { try { return (matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4) ? 1 : 0; } catch (e) { return 0; } })();
  const CAPS = [[8, 12, 18, 30], [6, 8, 12, 18], [5, 6, 8, 10]];
  const segs = (r, n) => { const c = CAPS[Math.min(2, LOD)], cap = r < 3 ? c[0] : r < 8 ? c[1] : r < 20 ? c[2] : c[3]; return Math.max(5, Math.min(n >= 12 && r >= 14 ? cap : n, cap)); };
  function face(parent, w, h, tf, bg, html) {
    const f = node('w3f'); f.style.width = w + 'px'; f.style.height = h + 'px'; f.style.margin = (-h / 2) + 'px 0 0 ' + (-w / 2) + 'px'; f.style.transform = tf;
    if (bg) f.style.background = bg; if (html) f.innerHTML = html; parent.appendChild(f); return f;
  }
  // параллелепипед; начало — центр нижней грани. o: top/side (цвет), topBg/topHtml, sideBg(fn)
  // o.r — радиус вертикальных углов; o.rc = [лев.перед, прав.перед, прав.зад, лев.зад] — по углам. Крупные корпуса скругляются сами.
  function box(w, h, d, o) {
    o = o || {}; const g = node('w3o'), side = o.side || '#555', top = o.top || side; g.dataset.bx = w + ',' + h + ',' + d;
    const gl = o.gloss === undefined ? 0.35 : o.gloss, fx = o.flat ? false : true;
    let rr = o.r !== undefined ? o.r : (w >= 70 && d >= 40 && h >= 4 ? 10 : 0);
    const rc = LOD >= 2 ? [0, 0, 0, 0] : (o.rc || [rr, rr, rr, rr]).map((v) => Math.max(0, Math.min(v, w / 2, d / 2)));
    const [a, b, c, e] = rc, round = a || b || c || e;
    const fT = face(g, w, d, `translate3d(0,${-h}px,0) rotateX(90deg)`, o.topBg || shade(top, NT, gl), o.topHtml);
    const fF = face(g, w - a - b, h, `translate3d(${(a - b) / 2}px,${-h / 2}px,${d / 2}px)`, o.frontBg || shade(side, NF, gl), o.frontHtml);
    const fB = face(g, w - e - c, h, `translate3d(${(e - c) / 2}px,${-h / 2}px,${-d / 2}px) rotateY(180deg)`, o.backBg || shade(side, NB));
    const fR = face(g, d - b - c, h, `translate3d(${w / 2}px,${-h / 2}px,${(c - b) / 2}px) rotateY(90deg)`, shade(side, NR, gl));
    const fL = face(g, d - a - e, h, `translate3d(${-w / 2}px,${-h / 2}px,${(e - a) / 2}px) rotateY(-90deg)`, shade(side, NL));
    if (round) {
      const br = `${e}px ${c}px ${b}px ${a}px`; fT.style.borderRadius = br;
      const K = LOD ? 2 : 3, da = 90 / K;
      [[b, w / 2 - b, d / 2 - b, 0], [c, w / 2 - c, -d / 2 + c, 90], [e, -w / 2 + e, -d / 2 + e, 180], [a, -w / 2 + a, d / 2 - a, 270]].forEach(([r, cx, cz, a0]) => {
        if (!r) return; const ch = 2 * r * Math.sin(da / 2 * rad) + 0.5, ap = r * Math.cos(da / 2 * rad), nv = (q) => [Math.sin(q * rad), 0, Math.cos(q * rad)];
        for (let k = 0; k < K; k++) { const m = a0 + (k + 0.5) * da, q = face(g, ch, h, `translate3d(${cx}px,${-h / 2}px,${cz}px) rotateY(${m}deg) translateZ(${ap}px)`, `linear-gradient(90deg,${shade(side, nv(m - da / 2), gl)},${shade(side, nv(m + da / 2), gl)})`); if (fx && h >= 4) q.style.background = 'linear-gradient(180deg,rgba(255,255,255,.34) 0,rgba(255,255,255,.34) 1.1px,rgba(255,255,255,.07) 1.1px,rgba(255,255,255,0) 14px,rgba(0,0,0,0) calc(100% - 14px),rgba(0,0,0,.24) 100%),' + q.style.background; }
      });
    }
    if (fx && Math.min(w, d) >= 6 && h >= 1.2) withFx(fT, TOP_FX, 'inset 0 0 0 1px rgba(255,255,255,.28),inset 0 0 ' + Math.min(10, Math.max(w, d) / 8) + 'px rgba(0,0,0,.18)');
    if (fx && h >= 4) { const sx = round ? SIDE_FX.slice(0, SIDE_FX.indexOf('linear-gradient(90deg')) : SIDE_FX; if (w >= 6) { withFx(fF, sx); withFx(fB, sx); } if (d >= 6) { withFx(fR, sx); withFx(fL, sx); } }
    if (o.bottom) face(g, w, d, 'rotateX(-90deg)', shade(o.bottom, NT)).style.borderRadius = fT.style.borderRadius;
    return g;
  }
  // угол стенки корпуса: четверть кольца (центр cx,cz; начальный угол a0)
  function arcWall(cx, cz, R, wall, h, col, a0) {
    const g = node('w3o'), K = LOD ? 2 : 3, da = 90 / K, ri = Math.max(1, R - wall), nv = (q) => [Math.sin(q * rad), 0, Math.cos(q * rad)];
    for (let k = 0; k < K; k++) {
      const m = a0 + (k + 0.5) * da, co = Math.cos(da / 2 * rad), tf = `translate3d(${cx}px,${-h / 2}px,${cz}px) rotateY(${m}deg)`, ch = 2 * R * Math.sin(da / 2 * rad) + 0.5;
      face(g, ch, h, `${tf} translateZ(${R * co}px)`, `linear-gradient(180deg,rgba(255,255,255,.3) 0,rgba(255,255,255,0) 12px,rgba(0,0,0,0) calc(100% - 14px),rgba(0,0,0,.24) 100%),linear-gradient(90deg,${shade(col, nv(m - da / 2), 0.35)},${shade(col, nv(m + da / 2), 0.35)})`);
      face(g, 2 * ri * Math.sin(da / 2 * rad) + 0.5, h, `${tf} translateZ(${ri * co}px) rotateY(180deg)`, shade(col, nv(m + 180)));
      face(g, ch, wall + 0.5, `translate3d(${cx}px,${-h}px,${cz}px) rotateY(${m}deg) translateZ(${(R - wall / 2) * co}px) rotateX(90deg)`, shade(col, NT, 0.35));
    }
    return g;
  }
  // вертикальный цилиндр (n граней); o.sideBg(f) — фон боковой грани с учётом света
  function cyl(r, h, n, o) {
    n = segs(r, n); o = o || {}; const g = node('w3o'), side = o.side || '#888', ch = 2 * r * Math.sin(Math.PI / n) + 0.6, ap = r * Math.cos(Math.PI / n); g.dataset.cy = r + ',' + h + ',' + (o.liquid ? 2 : (o.open || o.top === false ? 1 : 0));
    const gl = o.gl === undefined ? 0.9 : o.gl, hw = 180 / n, big = h >= 5 && r >= 2.5, met = o.metal !== false && !o.sideBg && !o.tex && r >= 4 && h >= 3 && isMetal(side), sc = (v) => met ? shadeM(side, v) : shade(side, v, gl);
    for (let k = 0; k < n; k++) {
      const a = k * 360 / n, nx = Math.sin(a * rad), nz = Math.cos(a * rad), nl = [Math.sin((a - hw) * rad), 0, Math.cos((a - hw) * rad)], nr = [Math.sin((a + hw) * rad), 0, Math.cos((a + hw) * rad)];
      // гладкое затенение: градиент между нормалями левого и правого рёбер грани
      const bg = o.sideBg ? o.sideBg(shade('#ffffff', [nx, 0, nz])) : (o.tex ? o.tex + ',' : '') + `linear-gradient(90deg,${sc(nl)},${sc([nx, 0, nz])} 50%,${sc(nr)})`;
      const f = face(g, ch, h, `rotateY(${a}deg) translate3d(0,${-h / 2}px,${ap}px)`, bg);
      if (big && !o.sideBg) f.style.background = 'linear-gradient(180deg,rgba(255,255,255,.22) 0,rgba(255,255,255,0) 7px,rgba(0,0,0,0) calc(100% - 9px),rgba(0,0,0,.22) 100%),' + bg;
    }
    // у полой трубы есть толщина стенки: внутренняя поверхность отодвинута на wall и закрыта торцевыми кольцами
    const W = o.wall || Math.max(1.6, Math.min(r * 0.09, 4));
    if (o.open) { const ri = Math.max(0.5, r - W), chi = 2 * ri * Math.sin(Math.PI / n) + 0.6, api = ri * Math.cos(Math.PI / n); for (let k = 0; k < n; k++) { const a = k * 360 / n; face(g, chi, h, `rotateY(${a}deg) translate3d(0,${-h / 2}px,${api}px) rotateY(180deg)`, o.inner || '#1b1612'); } }
    if (o.open || o.top === false) {
      const am = (r - W / 2) * Math.cos(Math.PI / n);
      for (let k = 0; k < n; k++) { const a = k * 360 / n, nx = Math.sin(a * rad), nz = Math.cos(a * rad);
        if (o.top === false) face(g, ch, W, `rotateY(${a}deg) translate3d(0,${-h}px,${am}px) rotateX(90deg)`, shade(o.rim || o.side || '#888', NT));
        face(g, ch, W, `rotateY(${a}deg) translate3d(0,0,${am}px) rotateX(-90deg)`, shade(o.rim || o.side || '#888', [0, -1, 0])); }
    }
    if (o.top !== false) { const t = face(g, 2 * r, 2 * r, `translate3d(0,${-h}px,0) rotateX(90deg)`, shade(o.top || side, NT, 0.3), o.topHtml); t.style.borderRadius = '50%'; if (met && r >= 8) t.style.background = 'repeating-radial-gradient(circle,rgba(255,255,255,.10) 0 1px,rgba(0,0,0,.05) 1px 3px),conic-gradient(from 20deg,rgba(255,255,255,.34),rgba(0,0,0,.12) 90deg,rgba(255,255,255,.28) 180deg,rgba(0,0,0,.16) 270deg,rgba(255,255,255,.34)),' + t.style.background; if (r >= 2.5) { t.style.background = 'radial-gradient(circle at 36% 32%,rgba(255,255,255,.30),rgba(255,255,255,0) 58%),radial-gradient(circle,rgba(0,0,0,0) 70%,rgba(0,0,0,.20) 100%),' + t.style.background; t.style.boxShadow = 'inset 0 0 0 1px rgba(255,255,255,.24)'; } }
    if (o.alpha) g.style.opacity = o.alpha;
    return g;
  }
  // усечённый конус (r1 снизу, r2 сверху); open — полый, inner — цвет внутренней поверхности (отражатель, абажур)
  function cone(r1, r2, h, n, o) {
    n = segs(Math.max(r1, r2), n); o = o || {}; const g = node('w3o'), R = Math.max(r1, r2), dr = r1 - r2, slant = Math.hypot(h, dr), tilt = Math.atan2(dr, h) / rad, apm = ((r1 + r2) / 2) * Math.cos(Math.PI / n), ch = 2 * R * Math.sin(Math.PI / n) + 0.6; g.dataset.cy = R + ',' + h + ',' + (o.open ? 1 : 0);
    // без clip-path: он ломает порядок отрисовки соседних граней (грани-прямоугольники с перекрытием)
    for (let i = 0; i < n; i++) {
      const a = i * 360 / n, nx = Math.sin(a * rad), nz = Math.cos(a * rad), tf = `rotateY(${a}deg) translate3d(0,${-h / 2}px,${apm}px) rotateX(${tilt}deg)`;
      const hz = h / slant, ny = dr / slant, hw = 180 / n, gl = o.gl === undefined ? 0.9 : o.gl, sd = o.side || '#888';
      const nL = [Math.sin((a - hw) * rad) * hz, ny, Math.cos((a - hw) * rad) * hz], nM = [nx * hz, ny, nz * hz], nR = [Math.sin((a + hw) * rad) * hz, ny, Math.cos((a + hw) * rad) * hz];
      const sc = !o.tex && R >= 6 && isMetal(sd) ? (v) => shadeM(sd, v) : (v) => shade(sd, v, gl);
      const f = face(g, ch, slant, tf, o.sideBg ? o.sideBg() : (o.tex ? o.tex + ',' : '') + `linear-gradient(90deg,${sc(nL)},${sc(nM)} 50%,${sc(nR)})`);
      if (o.open) { const q = face(g, ch, slant, tf + ' rotateY(180deg) translateZ(-1.4px)', (o.innerTex ? o.innerTex + ',' : '') + (o.inner || '#1b1612'));  }
      if (o.open) { const Wc = o.wall || 1.8, chb = 2 * r1 * Math.sin(Math.PI / n) + 0.6, cht = 2 * r2 * Math.sin(Math.PI / n) + 0.6;
        face(g, cht, Wc, `rotateY(${a}deg) translate3d(0,${-h}px,${(r2 - Wc / 2) * Math.cos(Math.PI / n)}px) rotateX(90deg)`, shade(o.side || '#888', NT));
        face(g, chb, Wc, `rotateY(${a}deg) translate3d(0,0,${(r1 - Wc / 2) * Math.cos(Math.PI / n)}px) rotateX(-90deg)`, shade(o.side || '#888', [0, -1, 0])); }
    }
    if (o.top && r2 > 0.5) { const t = face(g, 2 * r2, 2 * r2, `translate3d(0,${-h}px,0) rotateX(90deg)`, shade(o.top, NT), o.topHtml); t.style.borderRadius = '50%'; }
    if (o.alpha) g.style.opacity = o.alpha;
    return g;
  }
  // плоский диск (стекло, диск CD, мембрана): лежит горизонтально, начало — центр
  function disc(r, color, o) { o = o || {}; const g = node('w3o'), f = face(g, 2 * r, 2 * r, `translate3d(0,${-(o.y || 0)}px,0) rotateX(90deg)`, o.bg || shade(color, NT), o.html); f.style.borderRadius = '50%'; if (o.alpha) g.style.opacity = o.alpha; return g; }
  // купол: стопка колец (абажур, ручка, колпак)
  function dome(r, h, n, o) { o = o || {}; const g = node('w3o'), steps = r >= 8 ? 7 : 5; for (let i = 0; i < steps; i++) { const a0 = i / steps, a1 = (i + 1) / steps, ra = r * Math.cos(a0 * Math.PI / 2), rb = r * Math.cos(a1 * Math.PI / 2), y0 = h * Math.sin(a0 * Math.PI / 2), y1 = h * Math.sin(a1 * Math.PI / 2); g.appendChild(at(cone(Math.max(ra, 0.6), Math.max(rb, 0.6), Math.max(y1 - y0, 0.6), n, { side: o.side, top: i === steps - 1 ? (o.top || o.side) : false, alpha: 0 }), 0, y0, 0)); } if (o.alpha) g.style.opacity = o.alpha; return g; }
  // повернуть/положить группу: лежит вдоль x, поднята на y
  const lay = (g, y) => { const w = node('w3o'); w.style.transform = `translate3d(0,${-(y || 0)}px,0) rotateZ(90deg)`; w.appendChild(g); return w; }
  // горизонтальный цилиндр вдоль x, лежит на поверхности
  function hcyl(r, len, n, o) { const w = node('w3o'), c = cyl(r, len, n, o); c.style.transform = `translate3d(0,${-r}px,0) rotateZ(90deg) translate3d(0,${len / 2}px,0)`; w.appendChild(c); return w; }
  const at = (g, x, y, z, ry, rz) => { g.style.transform = `translate3d(${x}px,${-y}px,${z}px)${ry ? ' rotateY(' + ry + 'deg)' : ''}${rz ? ' rotateZ(' + rz + 'deg)' : ''}`; return g; };
  const lead = (x, z, len) => { const b = box(1.4, len || 4, 1.4, { side: '#c9ced6' }); return at(b, x, 0, z); };

  // ---------- модели деталей (локальные координаты платы, y=0 — поверхность) ----------
  const BAND = ['#111111', '#7a3b12', '#d11d1d', '#ff7a1a', '#ffd400', '#2aa84a', '#2a6ad1', '#9a3ad1', '#8a8a8a', '#ffffff'];
  function bandsOf(v) { let m = 0, x = +v || 100; while (x >= 100) { x /= 10; m++; } const dd = String(Math.round(x)).padStart(2, '0'); return [+dd[0], +dd[1], m]; }
  const LEDC = { red: '#ff3b3b', yellow: '#ffd23b', green: '#35e070', blue: '#3b8bff', white: '#f4f4f4' };
  function comp(c) {
    const g = node('w3o'), t = c.type, burnt = c.burnt, dark = (hex) => burnt ? '#1a1512' : hex;
    const add = (m, x, y, z, ry) => { g.appendChild(at(m, x || 0, y || 0, z || 0, ry)); return m; };
    switch (t) {
      case 'resistor': {
        const b = bandsOf(c.value), cols = [BAND[b[0]], BAND[b[1]], BAND[b[2]], '#d6a82a'], body = burnt ? '#1a1512' : '#d9bd86';
        add(lead(-11, 0, 2.4)); add(lead(11, 0, 2.4));
        const bg = (f) => { const mix = (hx) => shade(hx, [0, 0.5, 0.5]); return `linear-gradient(90deg,${mix(body)} 0 18%,${mix(cols[0])} 18% 28%,${mix(body)} 28% 38%,${mix(cols[1])} 38% 48%,${mix(body)} 48% 58%,${mix(cols[2])} 58% 68%,${mix(body)} 68% 82%,${mix(cols[3])} 82% 90%,${mix(body)} 90%)`; };
        add(hcyl(3.6, 15, 8, { side: body, top: body, sideBg: burnt ? null : () => bg() }), 0, 0, 0); break;
      }
      case 'capacitor': { const col = c.value >= 100 ? '#1d3f8f' : '#c7a24a'; add(cyl(5.4, 14, 10, { side: dark(col), top: '#aab4c6', sideBg: burnt ? null : (f) => `linear-gradient(90deg,${shade(col, [0, .5, .6])} 0 42%,${shade('#cfd9ec', [0, .5, .6])} 42% 58%,${shade(col, [0, .5, .6])} 58%)` })); add(lead(-2, 0, 2)); break; }
      case 'led': { const col = LEDC[c.color] || LEDC.red, lit = c.lit > 0.05; add(cyl(4.6, 2, 10, { side: dark('#d8d8dc'), top: '#bbb' })); add(cyl(3.7, 6, 10, { side: burnt ? '#2a2420' : lit ? col : shade(col, [0, .4, .3]), top: burnt ? '#2a2420' : lit ? '#ffffff' : col }), 0, 2, 0); add(lead(-1.5, 0, 3)); if (lit) { const gl = node('w3glow'); gl.style.cssText = `width:${34 + 30 * c.lit}px;height:${34 + 30 * c.lit}px;margin:${-(17 + 15 * c.lit)}px 0 0 ${-(17 + 15 * c.lit)}px;background:radial-gradient(circle,${col}cc,${col}00 70%);transform:translate3d(0,-1.5px,0) rotateX(90deg)`; g.appendChild(gl); } break; }
      case 'diode': case 'zener': add(lead(-8, 0, 2)); add(lead(8, 0, 2)); add(hcyl(2.8, 10, 8, { side: dark('#1c1c20'), top: '#333', sideBg: burnt ? null : () => `linear-gradient(90deg,${shade('#222', [0, .5, .5])} 0 78%,${shade('#cfd4dc', [0, .5, .5])} 78% 90%,${shade('#222', [0, .5, .5])} 90%)` })); break;
      case 'npn': case 'nmos': add(box(10, 9, 5, { side: dark('#1b1b20'), top: '#2a2a30' })); [-3, 0, 3].forEach((x) => add(lead(x, 4, 5))); break;
      case 'opamp': case 'timer555': case 'gate': case 'dff': {
        const lab = { opamp: 'OP', timer555: '555', gate: 'LOGIC', dff: 'D-FF' }[t]; add(box(30, 5, 14, { side: dark('#18181c'), top: '#202026', topHtml: `<b style="font:700 7px monospace;color:#9aa0b0;display:flex;align-items:center;justify-content:center;height:100%">${lab}</b>` }));
        add(box(28, 2, 1.6, { side: '#bfc4cc' }), 0, 0, 7.6); add(box(28, 2, 1.6, { side: '#bfc4cc' }), 0, 0, -7.6); break;
      }
      case 'battery': add(box(38, 16, 20, { side: dark('#2d2a26'), top: '#d8a43a', topHtml: `<b style="font:700 8px sans-serif;color:#2a1c06;display:flex;align-items:center;justify-content:center;height:100%">${esc(c.value)} В</b>` })); add(cyl(3, 3, 8, { side: '#c9ced6' }), 14, 16, 0); break;
      case 'motor': add(hcyl(8, 22, 10, { side: dark('#9aa3b2'), top: '#6c7482' })); add(hcyl(1.6, 8, 6, { side: '#d0d4dc' }), 15, 0, 0); if (c.speed > 0.05) { const sp = node('w3spin'); sp.style.animationDuration = Math.max(0.12, 0.9 / Math.abs(c.speed)) + 's'; sp.innerHTML = '<i></i><i></i><i></i>'; const w = node('w3o'); w.style.transform = 'translate3d(19px,-8px,0) rotateY(90deg)'; w.appendChild(sp); g.appendChild(w); } break;
      case 'buzzer': add(cyl(9, 8, 12, { side: dark('#1d1d22'), top: '#2a2a30', topHtml: '<i class="w3hole"></i>' })); break;
      case 'lamp': add(cyl(6, 2, 8, { side: '#9a8a5a' })); add(cyl(5.4, 9, 10, { side: burnt ? '#2a2420' : c.lit > 0.05 ? '#fff0b0' : '#cfdce6', top: c.lit > 0.05 ? '#fff6cf' : '#e6eef3' }), 0, 2, 0); if (c.lit > 0.05) { const gl = node('w3glow'); gl.style.cssText = 'width:54px;height:54px;margin:-27px 0 0 -27px;background:radial-gradient(circle,#ffe39acc,#ffe39a00 70%);transform:translate3d(0,-1.5px,0) rotateX(90deg)'; g.appendChild(gl); } break;
      case 'switch': add(box(20, 7, 11, { side: '#2a2a30', top: '#3a3a42' })); add(box(7, 6, 5, { side: '#d43b3b' }), c.on ? 4 : -4, 7, 0); break;
      case 'pot': add(cyl(8, 7, 10, { side: '#2a62b8', top: '#3a74cc' })); add(cyl(4, 5, 8, { side: '#dcdcdc', top: '#eee' }), 0, 7, 0); break;
      case 'ldr': add(cyl(7, 2, 12, { side: '#c8a15a', top: '#d8b36a', topHtml: '<b style="color:#6a4a1a;font:700 9px sans-serif;display:flex;align-items:center;justify-content:center;height:100%">≈</b>' })); add(lead(-3, 0, 2)); break;
      case 'ntc': add(cyl(3.4, 6, 8, { side: dark('#b8481f'), top: '#c85a2a' })); add(lead(-1.5, 0, 2)); break;
      case 'inductor': add(hcyl(6, 16, 10, { side: '#b87333', top: '#8a5522', sideBg: () => 'repeating-linear-gradient(90deg,#c98a45 0 2px,#7a4a1c 2px 3.4px)' })); break;
      case 'relay': add(box(24, 14, 16, { side: dark('#2a5fa8'), top: '#3a74cc', topHtml: '<b style="font:700 7px monospace;color:#cfe0ff;display:flex;align-items:center;justify-content:center;height:100%">RELAY</b>' })); break;
      case 'seg7': add(box(22, 8, 30, { side: '#15181d', top: '#10131a', topHtml: '<b style="font:700 22px monospace;color:#ff3b3b;display:flex;align-items:center;justify-content:center;height:100%">8</b>' })); break;
      case 'bar': add(box(34, 5, 10, { side: '#15181d', top: '#10131a', topBg: 'repeating-linear-gradient(90deg,#c93030 0 3px,#10131a 3px 4.2px)' })); break;
      case 'voltmeter': add(cyl(10, 8, 14, { side: '#2a2d36', top: '#e8e4d4', topHtml: '<b style="font:700 8px sans-serif;color:#222;display:flex;align-items:center;justify-content:center;height:100%">V</b>' })); break;
      case 'gen': add(box(22, 8, 16, { side: '#6a7384', top: '#8a93a6', topHtml: '<b style="font:700 9px sans-serif;color:#fff;display:flex;align-items:center;justify-content:center;height:100%">~</b>' })); break;
      case 'ground': break;
      default: add(box(14, 6, 10, { side: dark('#5a6070') }));
    }
    return g;
  }

  // ---------- сцена ----------
  const BW = 216, BD = 106, BSC = BW / 940, BT = 9; // BT — толщина текстолита в единицах платы (×масштаб платы)
  const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  const easeOut = (u) => 1 - Math.pow(1 - u, 3);
  const bounce = (u) => { const n1 = 7.5625, d1 = 2.75; if (u < 1 / d1) return n1 * u * u; if (u < 2 / d1) return n1 * (u -= 1.5 / d1) * u + 0.75; if (u < 2.5 / d1) return n1 * (u -= 2.25 / d1) * u + 0.9375; return n1 * (u -= 2.625 / d1) * u + 0.984375; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const TBL = { w: 1500, d: 1000 };

  // запасной чертёж (если для прибора нет своего): коробка из нижней части и крышки
  function fallbackBP() {
    const W = 300, D = 220, H = 46, LH = 30, wl = 8;
    return {
      zone: [W, D], screws: [[-128, H + LH, -88], [128, H + LH, -88], [-128, H + LH, 88], [128, H + LH, 88]], bs: 1,
      parts: [
        { id: 'bot', t: 'Нижний корпус', icon: '▭', fp: [W, D], base: true, asm: [0, 0, 0], build() {
          const g = node('w3o'); g.appendChild(at(box(W, 6, D, { side: '#2a241f', top: '#3a322b' }), 0, 0, 0));
          [[W, wl, 0, D / 2 - wl / 2], [W, wl, 0, -D / 2 + wl / 2]].forEach(([w, dd, x, z]) => g.appendChild(at(box(w, H, dd, { side: '#1d1815', top: '#2a241f' }), x, 0, z)));
          [-W / 2 + wl / 2, W / 2 - wl / 2].forEach((x) => g.appendChild(at(box(wl, H, D - 2 * wl, { side: '#1d1815', top: '#2a241f' }), x, 0, 0)));
          return g; } },
        { board: 0 },
        { id: 'top', t: 'Верхняя крышка', icon: '▭', fp: [W, D], cover: true, asm: [0, H, 0], build(ctx) {
          const g = node('w3o'), lb = box(W, LH, D, { side: '#2a2420', top: '#171310' }), tf = lb.querySelector('.w3f'); tf.classList.add('w3ext'); ctx.ext(tf); g.appendChild(lb); return g; } }
      ]
    };
  }

  function create(api) {
    const S = { api, d: null, key: '', P: {}, order: [], bp: null, dis: {}, cam: { yaw: -22, elev: 50, zoom: 0.62, px: 0, py: 30 }, sel: null, busy: false, last: null, tweens: new Set(), lastSig: {}, links: [], ldirty: true, vel: { yaw: 0, elev: 0 }, drag: null, tbl: { w: 1500, d: 1000 }, screws: [true, true, true, true], run: true, hint: '', site: [], tray: [330, -40], mug: [330, 120], bnd: { w: 900, d: 560 } };
    const rootEl = node('w3-view'); rootEl.innerHTML = '<div class="w3-cam"></div><div class="w3-hud"><div class="w3-top"></div><div class="w3-chips" hidden></div><div class="w3-bar" hidden></div><div class="w3-hint"></div></div>';
    const chips = rootEl.querySelector('.w3-chips'), cam = rootEl.querySelector('.w3-cam'), bar = rootEl.querySelector('.w3-bar'), hintEl = rootEl.querySelector('.w3-hint'), topEl = rootEl.querySelector('.w3-top');
    const world = node('w3o'); cam.appendChild(world);

    // --- камера ---
    const labels = [];
    const portrait = () => (rootEl.clientHeight || 1) > (rootEl.clientWidth || 1) * 1.15;
    const baseYaw = () => (portrait() ? -64 : -22), baseElev = () => (portrait() ? 56 : 50);
    function applyCam() {
      const c = S.cam; cam.style.transform = `translate3d(${c.px}px,${c.py}px,0) scale(${c.zoom}) rotateX(${-c.elev}deg) rotateY(${c.yaw}deg)`;
      labels.forEach((l) => { l.el.style.transform = `translate3d(${l.x}px,${-l.y}px,${l.z}px) rotateY(${-c.yaw}deg) rotateX(${c.elev}deg)`; });
    }
    function camTo(to, ms) { return new Promise((res) => { const from = Object.assign({}, S.cam), t0 = performance.now(); const step = (now) => { const u = Math.min(1, (now - t0) / ms), e = ease(u); for (const k in to) S.cam[k] = from[k] + (to[k] - from[k]) * e; applyCam(); if (u < 1) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); }); }
    function fitZoom(open) {
      const w = rootEl.clientWidth || 600, h = rootEl.clientHeight || 420, o = open === undefined ? !!(S.d && S.d.caseOpen && S.d.placed.length < S.d.total) : open, B = S.bnd;
      const bw = (o ? B.w + 150 : S.bp ? S.bp.zone[0] + 360 : 700) + 80, bd = (o ? B.d : S.bp ? S.bp.zone[1] + 140 : 460) + 80;
      const tall = (S.bp && S.bp.tall) || 0, mg = o ? 0.8 : 1;
      return clamp(mg * (portrait() ? Math.min(w / (bd + tall * 0.6), h / (bw * 0.95 + tall)) : Math.min(w / bw, h / (bd * 0.78 + 160 + tall))), 0.2, 1.3);
    }
    function resetCam(anim) { const to = { yaw: baseYaw(), elev: baseElev(), zoom: fitZoom(), px: 0, py: 20 }; if (anim) return camTo(to, 600); Object.assign(S.cam, to); applyCam(); }
    function topDown() { return camTo({ yaw: portrait() ? -90 : 0, elev: 88, zoom: fitZoom(), px: 0, py: 10 }, 600); }

    // --- твины ---
    const setT = (p) => {
      const t = p.t; p.el.style.transform = `translate3d(${t.x}px,${-t.y}px,${t.z}px) rotateY(${t.ry}deg) rotateX(${t.rx}deg) rotateZ(${t.rz}deg)${t.s !== 1 ? ' scale3d(' + t.s + ',' + t.s + ',' + t.s + ')' : ''}`;
      if (p.sh) shadow(p); if (p.lb) { p.lb.x = t.x; p.lb.y = t.y + (p.lbH || 40) * t.s; p.lb.z = t.z; applyCam(); }
    };
    function shadow(p) { const t = p.t, k = 1 / (1 + t.y / 70); p.sh.style.opacity = (0.75 * k).toFixed(2); p.sh.style.transform = `translate3d(${t.x}px,-0.6px,${t.z}px) rotateX(90deg) rotateZ(${-t.ry}deg) scale(${((1 + t.y / 160) * t.s).toFixed(2)})`; }
    function tw(p, to, ms, fn) {
      S.tweens.forEach((T) => { if (T.p === p) { S.tweens.delete(T); T.res(); } });
      return new Promise((res) => { S.tweens.add({ p, from: Object.assign({}, p.t), to, ms: Math.max(1, ms), t0: performance.now(), fn: fn || ease, res }); });
    }
    // авто-понижение детализации: если кадры долго идут медленнее ~25 к/с, пересобираем прибор с меньшим числом граней
    function perfStep(now) {
      const P = S.perf; if (!P || P.done || !S.d || document.hidden) return;
      if (P.last && now - P.last < 400) P.t.push(now - P.last); P.last = now;
      if (P.t.length < 80) return; P.done = true;
      const m = P.t.slice(20).sort((a, b) => a - b)[Math.floor((P.t.length - 20) / 2)];
      if (m > 40 && LOD < 2 && !S.busy) { LOD++; S.lodAuto = LOD; rootEl.classList.toggle('w3lite', LOD >= 1); S.key = ''; sync(S.d); }
    }
    function loop(now) {
      if (!S.run) return; perfStep(now);
      S.tweens.forEach((T) => { const u = clamp((now - T.t0) / T.ms, 0, 1), e = T.fn(u); for (const k in T.to) T.p.t[k] = T.from[k] + (T.to[k] - T.from[k]) * e; setT(T.p); if (u >= 1) { S.tweens.delete(T); T.res(); } });
      if (S.tweens.size || S.ldirty) { relink(); S.ldirty = false; }
      if (!S.drag && (Math.abs(S.vel.yaw) > 0.03 || Math.abs(S.vel.elev) > 0.03) && !ptr.size) { S.cam.yaw += S.vel.yaw; S.cam.elev = clamp(S.cam.elev + S.vel.elev, 12, 89); S.vel.yaw *= 0.92; S.vel.elev *= 0.92; applyCam(); }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);


    // --- соединения (шлейфы и провода) ---
    const LKCOL = ['#d83a2e', '#2a6ad1', '#e8b020', '#2aa84a', '#e8e8ec', '#9a3ad1'];
    function buildLinks(d) {
      S.links = (d.links || []).map((l, i) => {
        const g = node('w3o'); g.style.display = 'none'; world.appendChild(g); const segs = [];
        for (let k = 0; k < 8; k++) {
          const w = node('w3o'), rb = l.kind === 'ribbon', col = rb ? '#e6d7a8' : LKCOL[(i + (l.id.length)) % LKCOL.length];
          w.appendChild(box(1, rb ? 1.6 : 3.4, rb ? 13 : 3.4, { side: col, top: rb ? '#f3e8c0' : col })); w.dataset.lk = l.id; g.appendChild(w); segs.push(w);
        }
        return { l, g, segs };
      });
    }
    function anchor(id, o) {
      const p = S.P[id]; if (!p) return null; const t = p.t, k = t.s || 1, q = p.q || {};
      return [t.x + (o[0]) * k, t.y + (o[1] + (q.kind === 'board' ? 4 : 0)) * k + ((q.lh) || 0), t.z + o[2] * k];
    }
    function seg(w, A, B, hot) {
      const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], h = Math.hypot(dx, dz), L = Math.hypot(h, dy) + 0.6;
      const th = Math.atan2(-dz, dx) / rad, ph = -Math.atan2(dy, h) / rad;
      w.style.display = ''; w.style.transform = `translate3d(${(A[0] + B[0]) / 2}px,${-(A[1] + B[1]) / 2}px,${(A[2] + B[2]) / 2}px) rotateY(${th}deg) rotateZ(${ph}deg) scale3d(${L},1,1)`;
      w.classList.toggle('w3hot', !!hot);
    }
    function relink() {
      const d = S.d; S.links.forEach((L) => {
        const l = L.l, show = d && d.caseOpen; L.g.style.display = show ? '' : 'none'; if (!show) return;
        const A = anchor(l.a, l.ao), B = anchor(l.b, l.bo); if (!A || !B) return; const off = (d.links.find((x) => x.id === l.id) || {}).off, hot = L.hot, N = L.segs.length;
        const dist = Math.hypot(B[0] - A[0], B[2] - A[2]) + Math.abs(B[1] - A[1]);
        const pt = (u, from, to, arch) => [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u + arch * 4 * u * (1 - u), from[2] + (to[2] - from[2]) * u];
        if (!off) { const arch = Math.min(46, 10 + dist * 0.2); let prev = pt(0, A, B, arch); for (let i = 0; i < N; i++) { const nx = pt((i + 1) / N, A, B, arch); seg(L.segs[i], prev, nx, hot); prev = nx; } }
        else { // оборванные концы: два коротких «хвоста» навстречу друг другу
          const len = Math.min(34, dist * 0.3), u = (P, Q) => { const dx = Q[0] - P[0], dz = Q[2] - P[2], hh = Math.hypot(dx, dz) || 1; return [P[0] + dx / hh * len, P[1] + 8, P[2] + dz / hh * len]; };
          const A2 = u(A, B), B2 = u(B, A), M = 3; let prev = A;
          for (let i = 0; i < 4; i++) { if (i < M) { const nx = pt((i + 1) / M, A, A2, 14); seg(L.segs[i], prev, nx, false); prev = nx; } else L.segs[i].style.display = 'none'; }
          prev = B; for (let i = 4; i < 8; i++) { if (i - 4 < M) { const nx = pt((i - 3) / M, B, B2, 14); seg(L.segs[i], prev, nx, false); prev = nx; } else L.segs[i].style.display = 'none'; }
        }
      });
    }
    async function doLink(id) {
      const d = S.d, L = S.links.find((x) => x.l.id === id); if (!L || S.busy) return; const cur = d.links.find((x) => x.id === id), want = !cur.off;
      if (cur.off && cur.kind === 'wire') { S.sel = null; renderHud(); return api.onLink(id); } // припаять: мини-игра с нагревом (repair.js)
      if (!want && (!(d.placed || []).includes(cur.a) || !(d.placed || []).includes(cur.b))) { tip('Сначала поставь обе детали на место.'); return; }
      S.busy = true; L.hot = true; S.ldirty = true; api.sfx && api.sfx(L.l.kind === 'ribbon' ? 'tick' : 'iron'); relink();
      const dr = S.P.driver, A = anchor(L.l.a, L.l.ao); if (dr && A && L.l.kind !== 'ribbon') await tw(dr, { x: A[0], y: A[1] + 40, z: A[2] }, 360); else await wait(150);
      api.sfx && api.sfx(L.l.kind === 'ribbon' ? 'snap' : 'solder'); if (A) { burst(A[0], A[1] + 6, A[2], 14, L.l.kind === 'ribbon' ? '#e8e0c0' : '#ffb050', 24, 26); burst(A[0], A[1] + 10, A[2], 5, '#8a8a90', 10, 44); } await wait(L.l.kind === 'ribbon' ? 250 : 650); L.hot = false; S.busy = false; S.sel = null; api.onLink(id);
      if (dr) tw(dr, { x: dr.rest.x, y: dr.rest.y, z: dr.rest.z, ry: 0 }, 400);
    }


    // --- реквизит на столе: ящик запчастей (нажми — магазин), паяльник на подставке, мультиметр ---
    function buildProps(bp) {
      S.probes = [0, 1, 2].map(() => { const f = face(world, 2, 2, 'translate3d(0,0,0)', '#f0f'); f.style.opacity = 0; f.style.pointerEvents = 'none'; return f; });
      const L = -(S.bnd.w / 2 + 110), R = S.bnd.w / 2 + 110;
      // ящик с ящичками
      const bx = node('w3o'); bx.appendChild(at(box(124, 46, 80, { side: '#6a4426', top: '#8a5a32' }), 0, 0, 0));
      const tags = ['#d83a2e', '#e8b020', '#2aa84a', '#2a6ad1', '#9a3ad1', '#e8e8ec'];
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { const x = (c - 1) * 38, y = 4 + r * 20; bx.appendChild(at(box(34, 16, 3, { side: '#c89a5a', top: '#d8aa6a' }), x, y, 40)); bx.appendChild(at(box(8, 3, 2, { side: tags[r * 3 + c], top: tags[r * 3 + c] }), x, y + 9, 42)); bx.appendChild(at(cyl(2, 3, 8, { side: '#e8e0c8', top: '#e8e0c8' }), x, y + 4, 43)); }
      piece('stock', bx, { x: L, y: 0, z: -40, ry: 24 }, { shadow: [140, 96], label: '🛒 Запчасти', lbH: 60 }); S.P.stock.labelEl.classList.add('w3-shoplb');
      // подставка с паяльником
      const st_ = node('w3o'); st_.appendChild(at(box(54, 7, 46, { side: '#2a2d34', top: '#3a3e48' }), 0, 0, 0)); st_.appendChild(at(cyl(9, 22, 10, { side: '#9aa0aa', top: '#c8ccd4', open: true, inner: '#444', alpha: 0 }), -12, 7, 0));
      const ir = node('w3o'); ir.appendChild(at(hcyl(5, 80, 10, { side: '#b0703a', top: '#c8884a' }), 36, 0, 0)); ir.appendChild(at(hcyl(2.4, 34, 8, { side: '#c8ccd4', top: '#fff' }), -21, 0, 0)); ir.appendChild(at(hcyl(2.8, 5, 8, { side: '#ff8a2a', top: '#ffb050' }), -40, 0, 0));
      st_.appendChild(at(ir, -2, 28, 0, 0, 10)); st_.appendChild(at(box(18, 6, 22, { side: '#e0b832', top: '#f0cc48', gloss: 0 }), 14, 7, 12)); for (let q = 0; q < 5; q++) st_.appendChild(at(cyl(10.4, 1.2, 12, { side: '#6a707c', top: '#8a909c', gl: 1.3 }), -12, 9 + q * 4, 0)); world.appendChild(at(st_, R, 0, -90, -20));
      // мультиметр
      const mm = node('w3o'); mm.appendChild(at(box(70, 5, 110, { side: '#26262c', top: '#34343c' }), 0, 0, 0)); mm.appendChild(at(box(62, 13, 100, { side: '#d8b020', top: '#ecc934' }), 0, 5, 0));
      mm.appendChild(at(box(48, 1.4, 30, { side: '#14181a', top: '#a9bd94', topHtml: '<b style="font:700 13px monospace;color:#1c2a16;display:flex;align-items:center;justify-content:flex-end;height:100%;padding-right:5px;box-sizing:border-box;letter-spacing:1px">1.50<i style=\'font:600 7px sans-serif;margin-left:3px\'>V</i></b>' }), 0, 18, -30));
      mm.appendChild(at(cyl(15, 3.4, 22, { side: '#2a2a30', top: '#3c3c46', topHtml: '<i style="position:absolute;left:46%;top:6%;width:8%;height:38%;background:#ff5a3a;border-radius:2px"></i>' }), 0, 18, 12));
      [[-18, '#d8d8dc'], [0, '#c8302a'], [18, '#1c1c20']].forEach(([x, c]) => { mm.appendChild(at(cyl(4.6, 2, 12, { side: '#3a3a42', top: '#555' }), x, 18, 42)); mm.appendChild(at(cyl(2.2, 2.2, 10, { side: c, top: c }), x, 18.2, 42)); });
      world.appendChild(at(mm, R, 0, 50, 14));
    }
    function probe(i, x, y, z) { const f = S.probes[i]; f.style.transform = `translate3d(${x}px,${-y}px,${z}px)`; const r = f.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
    // частицы: пыль, искры, дымок
    function burst(x, y, z, n, col, spread, up) {
      for (let i = 0; i < n; i++) {
        const w = node('w3o'), inner = node('w3o w3pt'); const a = Math.random() * 6.283, r = (0.4 + Math.random()) * (spread || 22);
        inner.style.setProperty('--dx', Math.cos(a) * r + 'px'); inner.style.setProperty('--dz', Math.sin(a) * r + 'px'); inner.style.setProperty('--dy', -(up === undefined ? 18 : up) * (0.6 + Math.random()) + 'px');
        inner.appendChild(box(2.4, 2.4, 2.4, { side: col, top: col })); w.appendChild(inner); world.appendChild(at(w, x, y, z)); setTimeout(() => w.remove(), 760);
      }
    }

    // --- построение ---
    function piece(id, el, t, o) {
      o = o || {}; const p = { id, el, t: Object.assign({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 }, t) };
      el.dataset.w3 = id; world.appendChild(el);
      if (o.shadow) { const sh = node('w3sh'); const sw = o.shadow[0] * 0.88, sd = o.shadow[1] * 0.88; sh.style.width = sw + 'px'; sh.style.height = sd + 'px'; sh.style.margin = (-sd / 2) + 'px 0 0 ' + (-sw / 2) + 'px'; world.insertBefore(sh, world.firstChild); p.sh = sh; }
      if (o.label !== undefined) { const l = node('w3-lb'); l.innerHTML = o.label; cam.appendChild(l); p.lb = { el: l, x: 0, y: 0, z: 0 }; labels.push(p.lb); p.lbH = o.lbH || 40; p.labelEl = l; }
      S.P[id] = p; setT(p); return p;
    }
    // чертёж прибора -> упорядоченный список частей (детали и платы)
    function resolve(d) {
      const DV = root.Workshop3DDevs, bp = (DV && DV.BP && DV.BP[d.dev]) || fallbackBP(), res = [];
      bp.parts.forEach((q) => { if (q.board !== undefined) { if (q.board === 0) d.boards.forEach((_, k) => res.push(boardEntry(k, bp))); } else res.push(Object.assign({ kind: 'part' }, q)); });
      return { bp, list: res };
    }
    function boardEntry(k, bp) { const B = bp.board || {}; const a = B.asm || [0, 14, 0]; return { kind: 'board', k, id: 'pcb' + k, asm: [a[0] + (B.dx || 0) * k, a[1] + (B.step === undefined ? ((B.dz || B.dx) ? 0 : 14) : B.step) * k, a[2] + (B.dz || 0) * k, B.ry || 0], bs: B.bs || 1, fp: [BW * (B.bs ? 1 : 1), BD] }; }
    // раскладка разобранных деталей по рядам вокруг прибора
    function layoutParts(list, bp) {
      const rows = [{ z: bp.zone[1] / 2 + 150, items: [] }, { z: -(bp.zone[1] / 2 + 160), items: [] }, { z: bp.zone[1] / 2 + 330, items: [] }, { z: -(bp.zone[1] / 2 + 340), items: [] }], cap = 880;
      list.forEach((q) => { if (q.base) return; const w = (q.fp ? q.fp[0] : 120) + 50; let r = rows.find((rw) => rw.items.reduce((a, b) => a + b.w, 0) + w <= cap) || rows[rows.length - 1]; r.items.push({ q, w }); });
      let minx = 0, maxx = 0, minz = 0, maxz = 0; const dis = {};
      rows.forEach((rw) => { if (!rw.items.length) return; const tot = rw.items.reduce((a, b) => a + b.w, 0); let x = -tot / 2; rw.items.forEach(({ q, w }) => { dis[q.id] = { x: x + w / 2, z: rw.z, ry: 0 }; x += w; }); minx = Math.min(minx, -tot / 2); maxx = Math.max(maxx, tot / 2); minz = Math.min(minz, rw.z - 80); maxz = Math.max(maxz, rw.z + 80); });
      S.bnd = { w: Math.max(maxx - minx, bp.zone[0] + 360, 700), d: Math.max(maxz - minz, bp.zone[1] + 260) };
      return dis;
    }
    function buildStatic(bp) {
      world.innerHTML = ''; cam.querySelectorAll('.w3-lb').forEach((e) => e.remove()); labels.length = 0; S.P = {}; S.links = []; S.tweens.clear();
      const tw_ = Math.max(1500, S.bnd.w + 560), td = Math.max(1000, S.bnd.d + 460); S.tbl = { w: tw_, d: td };
      const table = box(tw_, 14, td, { side: '#4a2c19', top: '#8a5a33', topBg: 'repeating-linear-gradient(90deg,rgba(20,8,0,.55) 0 2px,rgba(0,0,0,0) 2px 150px),repeating-linear-gradient(90deg,rgba(70,36,12,.16) 0 1px,rgba(0,0,0,0) 1px 6px,rgba(255,226,180,.07) 6px 7px,rgba(0,0,0,0) 7px 17px),repeating-linear-gradient(0deg,rgba(0,0,0,.05) 0 2px,rgba(255,255,255,.04) 2px 5px),linear-gradient(100deg,#a8764a,#86582f 40%,#9a6a3e 70%,#6e4526)', gloss: 0.6, r: 0 });
      world.appendChild(at(table, 0, -15.6, 0));
      const mat = box(S.bnd.w + 120, 1.6, S.bnd.d + 120, { side: '#0f3f7a', top: '#1f6ac0', topBg: 'linear-gradient(rgba(255,255,255,.34) 1.5px,transparent 1.5px) 0 0/70px 70px,linear-gradient(90deg,rgba(255,255,255,.34) 1.5px,transparent 1.5px) 0 0/70px 70px,linear-gradient(rgba(255,255,255,.13) 1px,transparent 1px) 0 0/14px 14px,linear-gradient(90deg,rgba(255,255,255,.13) 1px,transparent 1px) 0 0/14px 14px,radial-gradient(ellipse at 50% 45%,rgba(255,255,255,.14),rgba(255,255,255,0) 65%),linear-gradient(135deg,#2674cc,#143f82)', gloss: 0.8, r: 26 });
      world.appendChild(at(mat, 0, -1.6, 0));
      const zone = face(world, bp.zone[0] + 40, bp.zone[1] + 40, 'translate3d(0,-0.9px,0) rotateX(90deg)', 'transparent'); zone.classList.add('w3zone'); S.zone = zone;
      const tx = bp.zone[0] / 2 + 130; S.tray = [tx, -bp.zone[1] / 4]; S.mug = [tx, bp.zone[1] / 4 + 40];
      const tray = node('w3o'); tray.appendChild(at(box(120, 4, 84, { side: '#8a909c', top: '#4a4f5a' }), 0, 0, 0)); [40, -40].forEach((z) => tray.appendChild(at(box(120, 8, 4, { side: '#a9afba' }), 0, 0, z))); [-58, 58].forEach((x) => tray.appendChild(at(box(4, 8, 84, { side: '#a9afba' }), x, 0, 0)));
      world.appendChild(at(tray, S.tray[0], 0, S.tray[1]));
      const mug = cyl(20, 34, 12, { side: '#3a9a52', top: '#1c4a28' }); world.appendChild(at(mug, S.mug[0], 0, S.mug[1]));
      const dr = node('w3o'); dr.appendChild(at(cyl(1.7, 40, 6, { side: '#cfd4dc', top: '#9aa0ac' }), 0, 0, 0)); dr.appendChild(at(cyl(7.5, 46, 10, { side: '#e0b83a', top: '#c8302a' }), 0, 40, 0)); dr.appendChild(at(cyl(7.8, 6, 10, { side: '#c8302a', top: '#c8302a' }), 0, 40, 0));
      piece('driver', dr, { x: S.mug[0], y: 36, z: S.mug[1] }, { shadow: [22, 22] }); S.P.driver.rest = { x: S.mug[0], y: 36, z: S.mug[1] };
      buildProps(bp);
    }
    const ctxKit = { arcWall, box, cyl, hcyl, cone, disc, dome, lay, at, face, node, shade, comp, NT, NF, NB, NR, NL, esc, LEDC, S: null };
    function buildDevice(d) {
      const { bp, list } = resolve(d); S.bp = bp; S.order = list; S.dis = layoutParts(list, bp);
      buildStatic(bp);
      S.fx = { glow: [], spin: [] };
      const ctx = Object.assign({}, ctxKit, { fx: S.fx, ext: (face_) => { S.ext = face_; }, dev: d, comps: (type) => { const o = []; d.boards.forEach((b) => b.comps.forEach((c) => { if (c.type === type) o.push(c); })); return o; } });
      list.forEach((q) => {
        if (q.kind === 'board') {
          const k = q.k, g = node('w3o'), slab = box(BW, BT, BD, { side: '#1c6a3c', top: '#14673a', bottom: '#082a18', gloss: 0.5, r: 5 }), tf = slab.querySelector('.w3f'); tf.classList.add('w3tex'); g.appendChild(slab);
          [[-100, -42], [100, -42], [-100, 42], [100, 42]].forEach(([hx, hz]) => { const hf = face(g, 11, 11, `translate3d(${hx}px,${-BT - 0.25}px,${hz}px) rotateX(90deg)`, 'radial-gradient(circle,#0c0a08 0 30%,#f0d27a 34% 52%,#b8902c 56% 66%,transparent 70%)'); hf.style.borderRadius = '50%'; hf.style.pointerEvents = 'none'; });
          const cg = node('w3o'); cg.style.transform = `translate3d(0,${-BT}px,0)`; g.appendChild(cg);
          const p = piece(q.id, g, { x: q.asm[0], y: q.asm[1], z: q.asm[2], ry: q.asm[3], s: q.bs }, { shadow: [BW + 10, BD + 10], label: '', lbH: 34 }); p.tex = tf; p.cg = cg; p.kind = 'board'; p.k = k; p.q = q;
        } else {
          const g = q.build(ctx), a = q.asm || [0, 0, 0], p = piece(q.id, g, { x: a[0], y: a[1], z: a[2], ry: a[3] || 0 }, { shadow: [Math.max(40, (q.fp || [100, 100])[0] + 20), Math.max(40, (q.fp || [100, 100])[1] + 20)], label: q.t, lbH: q.lbH || 60 }); p.kind = 'part'; p.q = q;
        }
      });
      // шильдик и индикатор питания на лицевой стенке корпуса (прямоугольные корпуса)
      S.badge = null; { const bq = list.find((q) => q.base), bpx = bq && S.P[bq.id], boxes = bpx ? [...bpx.el.querySelectorAll('[data-bx]')].map((e) => e.dataset.bx.split(',').map(Number)) : [];
        if (bpx && bq.fp && !bpx.el.querySelector('[data-cy]') && boxes.length) { const hh = Math.max(...boxes.map((b) => b[1])), W = bq.fp[0], D = bq.fp[1];
          if (hh >= 26 && W >= 150) { const bw = Math.min(170, W * 0.62), g2 = node('w3o'); const nm = esc(String(d.name || '').replace(/[«»]/g, '').toUpperCase().slice(0, 24));
            face(g2, bw, 15, `translate3d(${-W * 0.12}px,${-hh * 0.45}px,${D / 2 + 0.25}px)`, 'linear-gradient(180deg,#e8ecf2,#9aa0ac 55%,#c8ccd6)', `<b class="w3badge">${nm}</b>`).style.pointerEvents = 'none';
            const led = face(g2, 7, 7, `translate3d(${bw / 2 - W * 0.12 + 14}px,${-hh * 0.45}px,${D / 2 + 0.3}px)`, '#2a3a2e'); led.classList.add('w3pled'); led.style.borderRadius = '50%'; led.style.pointerEvents = 'none'; S.badge = led;
            bpx.el.appendChild(g2); } } }
      // гнёзда и винты
      S.site = bp.screws.map((s) => s.slice());
      const cover = list.find((q) => q.cover), cp = cover && S.P[cover.id];
      if (cp && !bp.thread) S.site.forEach(([x, y, z]) => { const c = cover.asm || [0, 0, 0]; const h = face(cp.el, 20, 20, `translate3d(${x - c[0]}px,${-(y - c[1]) - 0.3}px,${z - c[2]}px) rotateX(90deg)`, 'radial-gradient(circle,#0a0807 30%,#4a4038 36% 52%,transparent 56%)'); h.style.borderRadius = '50%'; h.classList.add('w3hole'); });
      for (let k = 0; k < S.site.length; k++) {
        const sg = node('w3o');
        if (bp.clip) { sg.appendChild(at(box(16, 3, 8, { side: '#e8e4d4', top: '#f8f4e6' }), 0, 0, 0)); sg.appendChild(at(box(4, 8, 8, { side: '#e8e4d4', top: '#f8f4e6' }), 6, 3, 0)); } else { sg.appendChild(at(cyl(7.6, 0.8, 14, { side: '#7e848f', top: '#9aa0ac', gl: 1.4 }), 0, -0.1, 0)); sg.appendChild(at(cyl(6.2, 3.4, 14, { side: '#c0c6d0', top: '#e4e8ee', topHtml: '<i class="w3slot"></i>', gl: 1.6 }), 0, 0.7, 0)); sg.appendChild(at(cyl(2, 14, 6, { side: '#8a909c', top: false }), 0, -14, 0)); }
        piece('scr' + k, sg, { x: S.site[k][0], y: S.site[k][1], z: S.site[k][2] }, { shadow: [14, 14] });
      }
      buildLinks(d); S.ldirty = true;
      S.inner = undefined; S.key = d.key; S.perf = { t: [], last: 0, done: false }; rootEl.classList.toggle('w3lite', LOD >= 1);
    }
    const tinySig = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
    function updateContent(d) {
      const ext = tinySig(d.ext || ''); if (S.lastSig.ext !== ext) { S.lastSig.ext = ext; if (S.ext) S.ext.innerHTML = `<div class="w3exti">${d.ext || ''}</div>`; }
      const ex = (S.bp && S.bp.extract) || [];
      d.boards.forEach((b, k) => {
        const p = S.P['pcb' + k]; if (!p) return; const sig = tinySig(b.tex + JSON.stringify(b.comps));
        if (S.lastSig['b' + k] !== sig) {
          S.lastSig['b' + k] = sig; p.tex.innerHTML = b.tex; p.cg.innerHTML = '';
          b.comps.forEach((c) => { if (ex.includes(c.type)) return; const m = comp(c); m.dataset.part = c.idx; p.cg.appendChild(at(m, (c.x - 470) * BSC, 0, (c.y - 230) * BSC)); });
        }
        if (p.labelEl) p.labelEl.innerHTML = `${esc(d.boards.length > 1 ? 'Плата «' + b.name + '»' : 'Плата')}${b.ok === null ? '' : b.ok ? ' <i class="ok">✔</i>' : ' <i class="bad">✖</i>'}`;
      });
      const showL = d.caseOpen && d.placed.length < d.total; Object.keys(S.P).forEach((id) => { const q = S.P[id]; if (id === 'stock') { q.labelEl.textContent = '🛒 Запчасти' + (d.stockN ? ' (' + d.stockN + ')' : ''); return; } if (q.labelEl) q.labelEl.style.display = showL && !(d.placed || []).includes(id) ? '' : 'none'; });
      if (S.badge) S.badge.classList.toggle('on', !!d.powered);
      const fx = S.fx; if (fx) {
        let lit = 0, spd = 0; d.boards.forEach((b) => b.comps.forEach((c) => { if (c.type === 'led' || c.type === 'lamp') lit = Math.max(lit, c.lit || 0); if (c.type === 'motor') spd = Math.max(spd, Math.abs(c.speed || 0)); }));
        fx.glow.forEach((g) => { g.el.style.opacity = g.kind === 'screen' ? (lit > 0.05 ? 0.35 + 0.65 * lit : 0) : lit; });
        fx.spin.forEach((e) => { e.style.animationDuration = (1.1 / Math.max(spd, 0.08)).toFixed(2) + 's'; e.style.animationPlayState = spd > 0.05 ? 'running' : 'paused'; });
      }
    }

    // --- раскладки ---
    // Поза покоя на столе: плоская деталь лежит плашмя (самая тонкая сторона — по вертикали), а не стоит на ребре.
    // Габариты берём из примитивов (data-bx/data-cy) и inline-трансформаций, без обращения к раскладке страницы.
    function restPose(p) {
      const root = p.el, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; let any = false;
      root.querySelectorAll('[data-bx],[data-cy]').forEach((e) => {
        let M = new DOMMatrix(); const chain = []; for (let n = e; n && n !== root; n = n.parentNode) chain.push(n); chain.reverse();
        chain.forEach((n) => { const tr = n.style && n.style.transform; if (tr) { try { M = M.multiply(new DOMMatrix(tr)); } catch (x) { /* ignore */ } } });
        let w, h, dd; if (e.dataset.bx) { [w, h, dd] = e.dataset.bx.split(',').map(Number); } else { const c = e.dataset.cy.split(',').map(Number); w = 2 * c[0]; dd = 2 * c[0]; h = c[1]; }
        for (const x of [-w / 2, w / 2]) for (const y of [0, -h]) for (const z of [-dd / 2, dd / 2]) { const q = M.transformPoint(new DOMPoint(x, y, z)); const v = [q.x, q.y, q.z]; for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], v[i]); mx[i] = Math.max(mx[i], v[i]); } any = true; }
      });
      if (!any) return { rx: 0, rz: 0, y: 0 };
      const X = mx[0] - mn[0], Y = mx[1] - mn[1], Z = mx[2] - mn[2]; let rx = 0, rz = 0, hgt = Y;
      if (X < hgt * 0.75 && X <= Z) { rz = -90; hgt = X; } else if (Z < hgt * 0.75) { rx = 90; hgt = Z; }
      const R = new DOMMatrix(`rotateX(${rx}deg) rotateZ(${rz}deg)`); let top = -1e9;
      for (const x of [mn[0], mx[0]]) for (const y of [mn[1], mx[1]]) for (const z of [mn[2], mx[2]]) top = Math.max(top, R.transformPoint(new DOMPoint(x, y, z)).y);
      return { rx, rz, y: clamp(top, -40, 60), h: hgt };
    }
    const restOf = (p) => p.rest || (p.rest = restPose(p));
    function target(id, d) {
      const p = S.P[id], q = p && p.q; if (!q) return { x: 0, y: 0, z: 0, ry: 0, rx: 0, rz: 0, s: 1 };
      const placed = (d.placed || []).includes(id), assembled = !d.caseOpen || d.placed.length >= d.total;
      const a = q.asm || [0, 0, 0], asm = { x: a[0], y: a[1], z: a[2], ry: a[3] || 0, rx: 0, rz: 0, s: q.bs || 1 };
      if (q.base || assembled || placed) return asm;
      const t = S.dis[id] || { x: 0, z: 200, ry: 0 }, r = restOf(p); return { x: t.x, y: r.y, z: t.z, ry: t.ry || 0, rx: r.rx, rz: r.rz, s: 1 };
    }
    const trayPos = (k) => ({ x: S.tray[0] + (k % 2 ? 20 : -20), y: 11.5, z: S.tray[1] + (Math.floor(k / 2) - (Math.ceil(S.site.length / 2) - 1) / 2) * 24, ry: k * 50, rx: 65, rz: 0, s: 1 }); // винт лежит на боку головкой и остриём на дне лотка
    function screwTarget(k) { const s = S.site[k]; return S.screws[k] ? { x: s[0], y: s[1], z: s[2], ry: 0, rx: 0, rz: 0, s: 1 } : trayPos(k); }

    // --- хореография ---
    const thr = () => !!(S.bp && S.bp.thread);
    // резьбовая разборка (фонарик): крышки откручиваются вращением вдоль оси; винты держат только плату
    async function twist() {
      const d = S.d; if (S.busy || !thr()) return;
      if (!d.caseOpen) { api.onTwist && api.onTwist(); return; }
      if (d.placed.length >= d.total && d.screwsIn >= S.site.length) { if ((d.links || []).some((l) => l.off)) { tip('Сначала подключи шлейфы и припаяй провода.'); return; } await twistOn(); api.onTwist && api.onTwist(); return; }
      tip(d.placed.length < d.total ? 'Сначала верни все детали на место.' : 'Сначала вкрути винты платы.');
    }
    async function twistOn() {
      const base = S.order.find((q) => q.base), ps = (S.bp.thread.parts || []).map((id) => S.P[id]).filter(Boolean), bp0 = base && S.P[base.id];
      S.busy = true; api.sfx && api.sfx('screw');
      const dirs = ps.map((p) => Math.sign(p.t.x - (bp0 ? bp0.t.x : 0)) || 1);
      const DS = S.bp.thread.dist || 46, SPN = S.bp.thread.spin === false ? 0 : 1080;
      ps.forEach((p, i) => { p.t.x += dirs[i] * DS; p.t.rx = -SPN; setT(p); });
      await Promise.all(ps.map((p, i) => tw(p, { x: p.t.x - dirs[i] * DS, rx: 0 }, 900, easeOut)));
      api.sfx && api.sfx('snap'); S.busy = false;
    }
    // платы под закрытым корпусом не видны: убираем их из отрисовки, это почти половина всех граней
    function setInner(show) { S.inner = show; Object.values(S.P).forEach((p) => { if (p.kind === 'board') p.el.style.display = show ? '' : 'none'; }); }
    async function openCase(d) {
      S.busy = true; setInner(true);
      if (thr()) {
        const ps = (S.bp.thread.parts || []).map((id) => S.P[id]).filter(Boolean), b0 = S.P[(S.order.find((q) => q.base) || {}).id], dirs = ps.map((p) => Math.sign(p.t.x - (b0 ? b0.t.x : 0)) || 1);
        api.sfx && api.sfx('screw');
        const DS = S.bp.thread.dist || 46, SPN = S.bp.thread.spin === false ? 0 : 1080;
        await Promise.all(ps.map((p, i) => tw(p, { x: p.t.x + dirs[i] * DS, rx: p.t.rx + SPN }, 950, easeOut)));
        ps.forEach((p) => { p.t.rx = 0; setT(p); });
      }
      const cover = S.order.find((q) => q.cover), cp = cover && S.P[cover.id];
      api.sfx && api.sfx('snap');
      if (cp) { const dt = S.dis[cover.id] || { x: 0, z: 200, ry: 0 }; await tw(cp, { y: cp.t.y + 80 }, 420, easeOut); const rc = restOf(cp); await Promise.all([tw(cp, { x: dt.x, z: dt.z, ry: dt.ry || 0, y: 80, s: 1, rx: rc.rx, rz: rc.rz }, 650), camTo({ zoom: fitZoom(true), py: 10 }, 700)]); await tw(cp, { y: rc.y }, 380, bounce); burst(cp.t.x, 2, cp.t.z, 8, '#d8c8a8', 30, 10); } else await camTo({ zoom: fitZoom(true), py: 10 }, 600);
      api.sfx && api.sfx('tick');
      const movers = S.order.filter((q) => !q.base && !q.cover && !(d.placed || []).includes(q.id));
      await Promise.all(movers.map(async (q, i) => { const p = S.P[q.id], dt = S.dis[q.id]; if (!p || !dt) return; await wait(i * 150); await tw(p, { y: p.t.y + 70, s: p.t.s }, 260, easeOut); const rp = restOf(p); await tw(p, { x: dt.x, z: dt.z, y: p.t.y + 70, ry: dt.ry || 0, s: 1, rx: rp.rx, rz: rp.rz }, 480); await tw(p, { y: rp.y }, 420, bounce); burst(p.t.x, 2, p.t.z, 7, '#d8c8a8', 26, 10); }));
      S.busy = false; tip('Корпус открыт. Нажми на деталь: выбери «Осмотреть» или «Собрать».');
    }
    async function toScrew(k, fast) {
      const dr = S.P.driver, f = fast ? 0.55 : 1, [sx, sy, sz] = S.site[k];
      await tw(dr, { x: S.mug[0], y: sy + 70, z: S.mug[1] + 30, rx: 0 }, 260 * f);
      await tw(dr, { x: sx, y: sy + 60, z: sz, rx: 0 }, 420 * f);
      await tw(dr, { y: sy + 2 }, 220 * f, easeOut);
    }
    async function wobble(dr, f) { for (const a of [5, -5, 4, -3, 0]) await tw(dr, { rz: a }, 150 * f); }
    async function unscrew(k, fast) {
      const dr = S.P.driver, sc = S.P['scr' + k], f = fast ? 0.55 : 1, tr = trayPos(k), sy = S.site[k][1];
      S.busy = true; api.sfx && api.sfx('screw');
      await toScrew(k, fast);
      await Promise.all([tw(dr, { ry: dr.t.ry + 720, y: sy + 14 }, 760 * f), tw(sc, { ry: sc.t.ry + 720, y: sy + 12 }, 760 * f), wobble(dr, f)]);
      await Promise.all([tw(dr, { y: sy + 80 }, 240 * f, easeOut), tw(sc, { y: sy + 78 }, 240 * f, easeOut)]);
      await Promise.all([tw(dr, { x: tr.x, z: tr.z, y: sy + 80 }, 480 * f), tw(sc, { x: tr.x, z: tr.z, y: sy + 78 }, 480 * f)]);
      await tw(sc, { y: tr.y, ry: tr.ry, rx: tr.rx }, 260 * f, bounce);
      api.sfx && api.sfx('tick'); burst(tr.x, 6, tr.z, 6, '#e0e4ec', 14, 14); S.screws[k] = false;
      await tw(dr, { x: S.mug[0], y: 140, z: S.mug[1], ry: 0 }, 420 * f);
      await tw(dr, { y: S.P.driver.rest.y }, 200 * f, easeOut);
      S.busy = false;
    }
    async function screwIn(k, fast) {
      const dr = S.P.driver, sc = S.P['scr' + k], f = fast ? 0.55 : 1, [sx, sy, sz] = S.site[k];
      S.busy = true; api.sfx && api.sfx('screw');
      await tw(dr, { x: S.mug[0], y: 130, z: S.mug[1] + 30, rx: 0 }, 260 * f);
      await tw(dr, { x: sc.t.x, y: 120, z: sc.t.z }, 380 * f);
      await tw(dr, { y: 6 }, 200 * f, easeOut);
      await Promise.all([tw(dr, { y: sy + 80 }, 300 * f, easeOut), tw(sc, { y: sy + 78, rx: 0 }, 300 * f, easeOut)]);
      await Promise.all([tw(dr, { x: sx, z: sz, y: sy + 80 }, 460 * f), tw(sc, { x: sx, z: sz, y: sy + 78 }, 460 * f)]);
      await Promise.all([tw(dr, { y: sy + 14 }, 260 * f), tw(sc, { y: sy + 12 }, 260 * f)]);
      await Promise.all([tw(dr, { ry: dr.t.ry - 720, y: sy + 2 }, 760 * f), tw(sc, { ry: sc.t.ry - 720, y: sy }, 760 * f), wobble(dr, f)]);
      S.screws[k] = true; api.sfx && api.sfx('tick');
      await tw(dr, { x: S.mug[0], y: 140, z: S.mug[1], ry: 0 }, 420 * f);
      await tw(dr, { y: S.P.driver.rest.y }, 200 * f, easeOut);
      S.busy = false;
    }
    async function flyTo(id, tg) {
      const p = S.P[id]; if (!p) return; const hi = Math.max(p.t.y, tg.y) + 80;
      await tw(p, { y: hi }, 260, easeOut); await tw(p, { x: tg.x, z: tg.z, ry: tg.ry || 0, y: hi, s: tg.s }, 420); await tw(p, { y: tg.y }, tg.y < 1 ? 420 : 240, tg.y < 1 ? bounce : (u) => u * u);
      api.sfx && api.sfx('snap'); burst(tg.x, tg.y + 2, tg.z, 8, tg.y < 1 ? '#d8c8a8' : '#9ad8ff', 26, 12);
    }

    // --- синхронизация состояния ---
    function sync(d) {
      const first = !S.d; S.d = d;
      if (S.key !== d.key) { S.P = {}; buildDevice(d); S.screws = S.site.map(() => true); S.lastSig = {}; S.last = null; S.sel = null; resetCam(false); }
      updateContent(d);
      const mode = d.caseOpen ? 'open' : 'closed', prev = S.last;
      const have = S.screws.filter(Boolean).length;
      if (!S.busy && have !== d.screwsIn) { let c = have; for (let k = S.screws.length - 1; k >= 0 && c > d.screwsIn; k--) if (S.screws[k]) { S.screws[k] = false; c--; } for (let k = 0; k < S.screws.length && c < d.screwsIn; k++) if (!S.screws[k]) { S.screws[k] = true; c++; } }
      if (prev && prev.mode === 'closed' && mode === 'open' && !S.busy) { snapScrews(); openCase(d); }
      else if (!S.busy) {
        const instant = first || !prev || prev.key !== d.key;
        S.order.forEach((q) => {
          const p = S.P[q.id], tg = target(q.id, d); if (!p) return;
          const same = ['x', 'y', 'z', 'ry', 's'].every((c) => Math.abs((p.t[c] || 0) - (tg[c] || 0)) < 0.02 * (c === 's' ? 1 : 25));
          if (same) return; if (instant) { Object.assign(p.t, tg); setT(p); } else if (prev && ((d.placed || []).includes(q.id) !== (prev.placed || []).includes(q.id))) flyTo(q.id, tg); else tw(p, tg, 500);
        });
        snapScrews();
      }
      if (prev && prev.mode === 'open' && mode === 'closed') camTo({ zoom: fitZoom(false), py: 20 }, 700);
      if (thr()) { Object.keys(S.P).forEach((id) => { if (/^scr\d$/.test(id)) S.P[id].el.style.display = d.caseOpen ? '' : 'none'; }); const bq = S.order.find((q) => q.base), bpc = bq && S.P[bq.id]; if (bpc) bpc.el.classList.toggle('w3ghost', !!d.caseOpen && d.placed.length < d.total); }
      if (mode === 'open') { if (S.inner !== true) setInner(true); clearTimeout(S.innerT); }
      else if (!S.busy && S.inner !== false) { clearTimeout(S.innerT); S.innerT = setTimeout(() => { if (!S.busy && S.last && S.last.mode === 'closed') setInner(false); }, first || !prev ? 0 : 1100); }
      S.last = { mode, key: d.key, placed: (d.placed || []).slice(), screwsIn: d.screwsIn };
      S.ldirty = true; renderHud();
    }
    function snapScrews() { for (let k = 0; k < S.screws.length; k++) { const sc = S.P['scr' + k]; if (!sc || S.busy) continue; const tg = screwTarget(k); if (['x', 'y', 'z'].some((q) => Math.abs(sc.t[q] - tg[q]) > 0.5)) { Object.assign(sc.t, tg); setT(sc); } } if (S.zone) S.zone.style.opacity = S.d && S.d.caseOpen && S.d.placed.length < S.d.total ? 1 : 0; }

    // --- HUD ---
    function tip(t) { t = S.bp && S.bp.clip ? clipText(t) : t; S.hint = t; hintEl.textContent = t; hintEl.classList.remove('off'); clearTimeout(S.tipT); S.tipT = setTimeout(() => hintEl.classList.add('off'), 5200); }
    function renderHud() {
      const d = S.d; if (!d) return;
      topEl.innerHTML = '<button data-w3b="reset" title="Вернуть камеру">⟲</button><button data-w3b="top" title="Вид сверху">⬆</button><button data-w3b="zin">＋</button><button data-w3b="zout">−</button><button data-w3b="flat" title="Плоский режим 2D">2D</button>' + (thr() ? (!d.caseOpen ? '<button class="big" data-w3b="twist">🔄 Открутить крышку</button>' : (d.screwsIn > 0 && d.placed.length < d.total ? '<button class="big" data-w3b="all">🪛 Винты платы</button>' : (d.placed.length >= d.total && d.screwsIn >= S.site.length ? '<button class="big" data-w3b="twist">🔄 Закрутить крышку</button>' : ''))) : (!d.caseOpen && d.screwsIn > 0 ? '<button class="big" data-w3b="all">🪛 Все винты</button>' : '')) + (d.caseOpen && d.placed.length >= d.total && d.screwsIn < S.site.length ? '<button class="big" data-w3b="allin">🪛 Вкрутить все</button>' : '');
      if (S.bp.clip) topEl.innerHTML = clipText(topEl.innerHTML);
      const left = S.order.filter((q) => !(d.placed || []).includes(q.id)), lks = d.links || [], inBoards = S.order.filter((q) => q.kind === 'board' && (d.placed || []).includes(q.id)), showChips = d.caseOpen;
      chips.hidden = !showChips;
      if (showChips) chips.innerHTML = (inBoards.length ? '<span>Осмотреть:</span>' + inBoards.map((q) => `<button data-w3b="pick" data-id="${q.id}"${q.id === S.sel ? ' class="on"' : ''}>🔍 ${esc(d.boards.length > 1 ? d.boards[q.k].name : 'Плата')}</button>`).join('') : '') + (left.length ? '<span>Осталось:</span>' + left.map((q) => `<button data-w3b="pick" data-id="${q.id}"${q.id === S.sel ? ' class="on"' : ''}>${q.kind === 'board' ? '▦ ' + esc(d.boards.length > 1 ? d.boards[q.k].name : 'Плата') : esc(q.t)}</button>`).join('') : '') + (lks.length ? '<span>Соединения:</span>' + lks.map((l) => `<button data-w3b="pick" data-id="lk:${l.id}" class="${l.off ? 'off' : 'okk'}${S.sel === 'lk:' + l.id ? ' on' : ''}">${l.off ? '✖' : '✔'} ${l.kind === 'ribbon' ? '🎞' : '〰'} ${esc(l.t.replace(/^(Шлейф|Провода): /, '').replace(/ — плата.*$/, ''))}</button>`).join('') : '');
      const sel = S.sel; bar.hidden = !sel;
      if (sel && sel.startsWith('lk:')) {
        const l = (d.links || []).find((x) => x.id === sel.slice(3)); if (!l) { S.sel = null; bar.hidden = true; return; }
        const verb = l.kind === 'ribbon' ? (l.off ? '🔌 Подключить шлейф' : '🔌 Отсоединить шлейф') : (l.off ? '🔥 Припаять провод' : '🔥 Отпаять провод');
        bar.innerHTML = `<b>${esc(l.t)}${l.off && l.note ? '<br><small>' + esc(l.note) + '</small>' : ''}</b><button class="pri" data-w3b="linkgo">${verb}</button><button data-w3b="x">✕</button>`;
      } else if (sel) {
        const placed = (d.placed || []).includes(sel), p = S.P[sel], q = p && p.q, canLook = q && (q.kind === 'board' || q.item);
        bar.innerHTML = `<b>${esc(q ? (q.kind === 'board' ? (d.boards.length > 1 ? 'Плата «' + d.boards[q.k].name + '»' : 'Плата') : q.t) : '')}</b>` + (canLook ? `<button data-w3b="look">🔍 Осмотреть</button>` : '') + (!placed ? `<button class="pri" data-w3b="place">⬇ Собрать</button>` : '<span>на месте</span>') + '<button data-w3b="x">✕</button>';
      }
      Object.keys(S.P).forEach((id) => { const p = S.P[id]; if (p.el) p.el.classList.toggle('w3sel', id === S.sel); });
      S.links.forEach((L) => L.g.classList.toggle('w3sel', S.sel === 'lk:' + L.l.id));
    }
    async function onTap(target) {
      if (S.busy) return;
      const lkEl = target.closest('[data-lk]'); if (lkEl && S.d.caseOpen) { S.sel = 'lk:' + lkEl.dataset.lk; tip('Выбрано соединение. Нажми кнопку действия внизу.'); renderHud(); return; }
      const part = target.closest('[data-part]'), pc = target.closest('[data-w3]'), id = pc && pc.dataset.w3, d = S.d;
      if (id === 'stock') { api.onShop && api.onShop(); return; }
      if (!id || id === 'driver') { if (S.sel) { S.sel = null; renderHud(); } return; }
      if (id.startsWith('scr')) {
        const k = +id.slice(3);
        if (S.screws[k] && (thr() ? d.caseOpen && d.placed.length < d.total : !d.caseOpen)) { api.sfx && api.sfx('tick'); await unscrew(k, false); api.onScrew(Math.max(0, d.screwsIn - 1)); return; }
        if (!S.screws[k] && d.caseOpen && d.placed.length >= d.total && d.screwsIn < S.screws.length) { if ((d.links || []).some((l) => l.off)) { tip('Сначала подключи шлейфы и припаяй провода.'); return; } await screwIn(k, false); api.onScrew(S.d.screwsIn); } return;
      }
      if (!d.caseOpen && thr()) { const qq = S.P[id] && S.P[id].q; if (qq && (qq.cover || (S.bp.thread.parts || []).includes(id))) return twist(); tip('Корпус закручен: нажми на крышку или кнопку «Открутить крышку».'); return; }
      if (!d.caseOpen) { tip(d.placed.length >= d.total ? 'Прибор собран. Вкрути винты отвёрткой.' : 'Корпус закрыт — сначала выкрути винты (нажми на винт).'); return; }
      if (d.placed.length >= d.total) { tip(thr() ? 'Всё на месте — вкрути винты платы и закрути крышку.' : 'Всё на месте — вкрути винты.'); return; }
      const p = S.P[id]; if (!p) return;
      if (part && p.kind === 'board' && !(d.placed || []).includes(id)) { api.onPart && api.onPart(+part.dataset.part, p.k); return; }
      S.sel = id; renderHud();
    }


    // --- перетаскивание деталей по столу ---
    function dragCand(t) {
      const pc = t && t.closest && t.closest('[data-w3]'), id = pc && pc.dataset.w3, d = S.d, p = id && S.P[id];
      if (!p || !p.q || !d || !d.caseOpen || S.busy || p.q.base || (d.placed || []).includes(id)) return null; return id;
    }
    function startDrag(g, e) {
      const p = S.P[g.cand]; if (!p) return; S.drag = g.drag = { p, id: g.cand, y: 16 }; rootEl.classList.add('w3drag'); S.sel = null; renderHud(); p.el.classList.add('w3lift');
      tw(p, { y: 16 }, 140, easeOut); const o = probe(0, p.t.x, 16, p.t.z); g.gx = e.clientX - o[0]; g.gy = e.clientY - o[1]; api.sfx && api.sfx('tick');
    }
    function dragStep(cx, cy) {
      const D = S.drag; if (!D) return; const p = D.p, y = D.y, g_ = { x: D.gx, y: D.gy }; const gr = [...ptrGrab()];
      for (let it = 0; it < 3; it++) {
        const o = probe(0, p.t.x, y, p.t.z), ex = probe(1, p.t.x + 50, y, p.t.z), ez = probe(2, p.t.x, y, p.t.z + 50);
        const dx = cx - gr[0] - o[0], dy = cy - gr[1] - o[1], a1 = ex[0] - o[0], a2 = ex[1] - o[1], b1 = ez[0] - o[0], b2 = ez[1] - o[1], det = a1 * b2 - a2 * b1; if (Math.abs(det) < 1e-3) return;
        p.t.x += (dx * b2 - dy * b1) / det * 50; p.t.z += (a1 * dy - a2 * dx) / det * 50; if (Math.abs(dx) + Math.abs(dy) < 1.2) break;
      }
      p.t.x = clamp(p.t.x, -S.tbl.w / 2 + 70, S.tbl.w / 2 - 70); p.t.z = clamp(p.t.z, -S.tbl.d / 2 + 70, S.tbl.d / 2 - 70); setT(p);
      const z = S.bp && S.bp.zone, inz = z && Math.abs(p.t.x) < z[0] / 2 + 30 && Math.abs(p.t.z) < z[1] / 2 + 30; if (S.zone) S.zone.classList.toggle('hot', !!inz);
    }
    const ptrGrab = () => (S.drag && g ? [g.gx, g.gy] : [0, 0]);
    async function endDrag(cancel) {
      const D = S.drag; if (!D) return; S.drag = null; if (g) g.drag = null; rootEl.classList.remove('w3drag'); if (S.zone) S.zone.classList.remove('hot'); D.p.el.classList.remove('w3lift');
      const p = D.p, id = D.id, z = S.bp && S.bp.zone, d = S.d; S.dis[id] = { x: p.t.x, z: p.t.z, ry: p.t.ry };
      const inz = !cancel && z && d && d.caseOpen && Math.abs(p.t.x) < z[0] / 2 + 30 && Math.abs(p.t.z) < z[1] / 2 + 30;
      if (inz) { api.onPlace(id); return; }
      await tw(p, { y: restOf(p).y }, 380, bounce); burst(p.t.x, 2, p.t.z, 6, '#d8c8a8', 22, 8); api.sfx && api.sfx('tick');
    }

    // --- ввод: орбита / масштаб / сдвиг ---
    const ptr = new Map(); let g = null;
    rootEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.w3-hud button')) return;
      ptr.set(e.pointerId, [e.clientX, e.clientY]); try { rootEl.setPointerCapture(e.pointerId); } catch (x) { /* ok */ }
      g = { sx: e.clientX, sy: e.clientY, yaw: S.cam.yaw, elev: S.cam.elev, px: S.cam.px, py: S.cam.py, zoom: S.cam.zoom, moved: false, d0: 0, tgt: e.target, btn: e.button, cand: dragCand(e.target), lx: e.clientX, ly: e.clientY };
      S.vel.yaw = S.vel.elev = 0;
      if (ptr.size === 2) { const a = [...ptr.values()]; g.d0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); g.mx = (a[0][0] + a[1][0]) / 2; g.my = (a[0][1] + a[1][1]) / 2; g.moved = true; }
    });
    rootEl.addEventListener('pointermove', (e) => {
      if (!ptr.has(e.pointerId) || !g) return; ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptr.size >= 2) { if (g.drag) endDrag(true); const a = [...ptr.values()], dd = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (!g.d0) { g.d0 = dd; g.zoom = S.cam.zoom; g.mx = (a[0][0] + a[1][0]) / 2; g.my = (a[0][1] + a[1][1]) / 2; return; } S.cam.zoom = clamp(g.zoom * dd / g.d0, 0.15, 3.5); const mx = (a[0][0] + a[1][0]) / 2, my = (a[0][1] + a[1][1]) / 2; S.cam.px = g.px + (mx - g.mx); S.cam.py = g.py + (my - g.my); applyCam(); return; }
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy; if (!g.moved && Math.hypot(dx, dy) > 7) g.moved = true;
      if (g.cand && !g.drag && g.moved && g.btn !== 2 && !e.shiftKey) startDrag(g, e);
      if (g.drag) { dragStep(e.clientX, e.clientY); return; }
      if (!g.moved) return;
      if (g.btn === 2 || e.shiftKey) { S.cam.px = g.px + dx; S.cam.py = g.py + dy; } else { S.cam.yaw = g.yaw + dx * 0.45; S.cam.elev = clamp(g.elev + dy * 0.35, 12, 89); S.vel.yaw = (e.clientX - g.lx) * 0.45; S.vel.elev = (e.clientY - g.ly) * 0.35; g.lx = e.clientX; g.ly = e.clientY; }
      applyCam(); rootEl.classList.add('w3drag');
    });
    const up = (e) => {
      if (!ptr.has(e.pointerId)) return; ptr.delete(e.pointerId);
      if (g && g.drag && ptr.size === 0) endDrag(false);
      else if (g && !g.moved && ptr.size === 0) { S.vel.yaw = S.vel.elev = 0; onTap(g.tgt); }
      else if (ptr.size === 0 && g && g.moved && !g.drag && Math.hypot(S.vel.yaw, S.vel.elev) < 0.4) S.vel.yaw = S.vel.elev = 0;
      if (ptr.size === 1) { const a = [...ptr.values()][0]; g = { sx: a[0], sy: a[1], yaw: S.cam.yaw, elev: S.cam.elev, px: S.cam.px, py: S.cam.py, zoom: S.cam.zoom, moved: true, d0: 0, tgt: null, btn: 0 }; }
      if (!ptr.size) { g = null; rootEl.classList.remove('w3drag'); }
    };
    rootEl.addEventListener('pointerup', up); rootEl.addEventListener('pointercancel', up);
    rootEl.addEventListener('wheel', (e) => { e.preventDefault(); S.cam.zoom = clamp(S.cam.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 0.15, 3.5); applyCam(); }, { passive: false });
    rootEl.addEventListener('contextmenu', (e) => e.preventDefault());
    rootEl.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-w3b]'); if (!b) return; const a = b.dataset.w3b;
      if (a === 'reset') return resetCam(true);
      if (a === 'top') return topDown();
      if (a === 'zin') { S.cam.zoom = clamp(S.cam.zoom * 1.25, 0.15, 3.5); return applyCam(); }
      if (a === 'zout') { S.cam.zoom = clamp(S.cam.zoom / 1.25, 0.15, 3.5); return applyCam(); }
      if (a === 'flat') return api.onFlat && api.onFlat();
      if (a === 'x') { S.sel = null; return renderHud(); }
      if (a === 'linkgo' && S.sel && S.sel.startsWith('lk:')) return doLink(S.sel.slice(3));
      if (a === 'pick') { S.sel = b.dataset.id; tip('Выбрана деталь. Нажми «Собрать» или «Осмотреть».'); return renderHud(); }
      if (a === 'twist') return twist();
      if (a === 'all') { if (S.busy) return; for (let k = 0; k < S.screws.length; k++) if (S.screws[k]) { await unscrew(k, true); api.onScrew(Math.max(0, S.d.screwsIn - 1)); await wait(30); } return; }
      if (a === 'allin') { if (S.busy) return; if ((S.d.links || []).some((l) => l.off)) { tip('Сначала подключи шлейфы и припаяй провода.'); return; } for (let k = 0; k < S.screws.length; k++) if (!S.screws[k]) { await screwIn(k, true); api.onScrew(S.d.screwsIn); await wait(30); } return; }
      if (a === 'look' && S.sel && !S.sel.startsWith('lk:')) { const p = S.P[S.sel], q = p && p.q; if (!q) return; const k = q.kind === 'board' ? q.k : (q.board || 0); S.sel = null; await camTo({ zoom: S.cam.zoom * 1.3 }, 360); return api.onLook(k); }
      if (a === 'place' && S.sel && !S.sel.startsWith('lk:')) { const id = S.sel; S.sel = null; return api.onPlace(id); }
    });

    const out = {
      root: rootEl, sync,
      attach(host) { host.replaceWith(rootEl); if (S.d) applyCam(); },
      reset() { S.key = ''; S.d = null; },
      stop() { S.run = false; }, start() { if (!S.run) { S.run = true; requestAnimationFrame(loop); } },
      state: S, cam: () => S.cam, fit: () => resetCam(false), tip, lod: () => LOD, setLod(v) { LOD = v; S.key = ''; if (S.d) sync(S.d); }
    };
    root.Workshop3D.last = out;
    return out;
  }
  const clipText = (t) => String(t).replace(/Все винты/g, 'Все защёлки').replace(/Винты платы/g, 'Защёлки платы').replace(/Вкрутить все/g, 'Защёлкнуть все').replace(/выкрути винты платы/g, 'отщёлкни защёлки платы').replace(/вкрути винты платы/g, 'защёлкни защёлки платы').replace(/выкрути их отвёрткой/g, 'отщёлкни их отвёрткой').replace(/Вкрути винты отвёрткой/g, 'Защёлкни защёлки отвёрткой').replace(/вкрути винты/g, 'защёлкни защёлки').replace(/закрути винты/g, 'защёлкни защёлки').replace(/Винтов платы/g, 'Защёлок платы').replace(/на винтах/g, 'на защёлках').replace(/винты/g, 'защёлки').replace(/Винты/g, 'Защёлки').replace(/винтов/g, 'защёлок');
  root.Workshop3D = { clipText, create, last: null, kit: { arcWall, box, cyl, hcyl, cone, disc, dome, lay, at, face, node, shade, comp, NT, NF, NB, NR, NL, esc, LEDC, BW, BD } };
})(window);
