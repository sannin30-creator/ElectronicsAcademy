/*
 * Чертежи приборов для 3D-мастерской. Каждый прибор состоит из настоящих деталей
 * (корпус, стекло, динамик, мотор…), которые разбираются по отдельности.
 * Формат: BP[ключ] = { zone:[w,d], screws:[[x,y,z]×4], board:{asm,bs,dx,dz,step}, parts:[…] }
 * part = { id, t, icon, fp:[w,d], asm:[x,y,z,ry], build(ctx), base?, cover? }, { board:k } — место платы.
 * Координаты: x вправо, y вверх, z к зрителю. Начало детали — центр нижней грани.
 */
(function (root) {
  'use strict';
  const K = root.Workshop3D.kit, { arcWall, box, cyl, hcyl, cone, disc, dome, at, face, node } = K;
  const GLASS = 'linear-gradient(112deg,rgba(255,255,255,0) 18%,rgba(255,255,255,.17) 19%,rgba(255,255,255,.07) 34%,rgba(255,255,255,0) 35%,rgba(255,255,255,0) 41%,rgba(255,255,255,.09) 42%,rgba(255,255,255,0) 47%),';
  const WEAVE = (c) => `repeating-linear-gradient(0deg,rgba(255,255,255,.09) 0 1px,rgba(0,0,0,.28) 1px 2px,rgba(0,0,0,0) 2px 4px),repeating-linear-gradient(90deg,rgba(255,255,255,.07) 0 1px,rgba(0,0,0,.24) 1px 2px,rgba(0,0,0,0) 2px 4px),${c}`;
  const G = () => node('w3o');
  const add = (g, c, x, y, z, ry, rz) => { g.appendChild(at(c, x || 0, y || 0, z || 0, ry, rz)); return g; };
  // вертикальный предмет длиной len кладём вдоль x, ось на высоте y
  const hl = (g, len, y) => { const w = node('w3o'); g.style.transform = `translate3d(0,${-y}px,0) rotateZ(90deg) translate3d(0,${len / 2}px,0)`; w.appendChild(g); return w; };
  // вращающаяся обёртка: axis 'y' (вокруг вертикали) или 'x' (вокруг оси x)
  function spin(ctx, content, axis) { const w = G(), s = node('w3o w3r' + (axis || 'y')); s.appendChild(content); w.appendChild(s); ctx.fx.spin.push(s); return w; }
  function glowFace(ctx, w, h, tf, bg, kind) { const g = G(), f = face(g, w, h, tf, (kind === 'screen' ? GLASS : '') + bg); f.style.pointerEvents = 'none'; f.style.opacity = 0; ctx.fx.glow.push({ el: f, kind: kind || 'led' }); return g; }
  const radial = (c) => `radial-gradient(circle,${c} 0%,${c}88 38%,transparent 70%)`;

  // ---------- общие детали ----------
  function tray(w, d, h, col, wall) {
    wall = wall || 8; const g = G(), R = Math.min(14, w / 4, d / 4), s = { side: col, top: col, r: 0 };
    add(g, box(w, 6, d, { side: col, top: '#3a322b', r: R }));
    add(g, box(w - 2 * R, h, wall, s), 0, 0, d / 2 - wall / 2); add(g, box(w - 2 * R, h, wall, s), 0, 0, -d / 2 + wall / 2);
    add(g, box(wall, h, d - 2 * R, s), -w / 2 + wall / 2, 0, 0); add(g, box(wall, h, d - 2 * R, s), w / 2 - wall / 2, 0, 0);
    [[w / 2 - R, d / 2 - R, 0], [w / 2 - R, -d / 2 + R, 90], [-w / 2 + R, -d / 2 + R, 180], [-w / 2 + R, d / 2 - R, 270]].forEach(([x, z, a0]) => g.appendChild(arcWall(x, z, R, wall, h, col, a0)));
    return g;
  }
  function frame(w, d, h, col, win, top) { // рамка с окном (безель, крышка с окном)
    const g = G(), s = { side: col, top: top || col, r: 0 }, a = (d - win[1]) / 2, b = (w - win[0]) / 2;
    add(g, box(w, h, a, Object.assign({ rc: [14, 14, 0, 0] }, s)), 0, 0, d / 2 - a / 2); add(g, box(w, h, a, Object.assign({ rc: [0, 0, 14, 14] }, s)), 0, 0, -d / 2 + a / 2);
    add(g, box(b, h, win[1], s), -w / 2 + b / 2, 0, 0); add(g, box(b, h, win[1], s), w / 2 - b / 2, 0, 0);
    return g;
  }
  const plate = (w, d, h, col, top) => box(w, h, d, { side: col, top: top || col });
  function pad(w, d, h, col, ctx, note) { const g = plate(w, d, h, col); return g; }
  function knob(r, h, col, mark) { const g = cyl(r, h, 12, { side: col, top: col }); if (mark !== false) add(g, box(1.6, 1, r * 0.8, { side: '#eee', top: '#eee' }), 0, h, -r * 0.4); return g; }
  function speakerUnit(r, col) { const g = G(); add(g, cyl(r, 5, 18, { side: '#1b1b1f', top: '#26262c' })); add(g, cone(r * 0.92, r * 0.34, r * 0.34, 16, { side: col || '#2c2c33', open: true, inner: '#14141a' }), 0, 4, 0); add(g, dome(r * 0.32, r * 0.2, 12, { side: '#3a3a44' }), 0, r * 0.34 + 4, 0); const q = face(g, 2 * r, 2 * r, `translate3d(0,${-(r * 0.34 + 4.4)}px,0) rotateX(90deg)`, 'radial-gradient(circle closest-side,rgba(0,0,0,0) 80%,#0e0e11 81%,#4a4a54 88%,#1b1b20 95%,#8a8f9a 97%,#3a3d44 100%)'); q.style.borderRadius = '50%'; q.style.pointerEvents = 'none'; return g; }
  function grille(r, h, col) { const g = G(); add(g, cyl(r, h, 18, { side: col || '#9aa0aa', top: false, open: true, inner: '#6a6f78', alpha: 0 })); for (let i = 0; i < 6; i++) add(g, box(r * 1.9, 1.2, 2, { side: '#c8ccd4', top: '#d8dce4' }), 0, h, 0, i * 30); return g; }
  function blades(r, n, col) { const g = G(); for (let i = 0; i < n; i++) add(g, box(r, 2, r * 0.36, { side: col, top: col }), r / 2 + 6, 0, 0, i * (360 / n)); add(g, cyl(8, 6, 10, { side: '#444', top: '#555' }), 0, -2, 0); return g; }
  function battery(len, r, col) { return hcyl(r, len, 10, { side: col || '#c8a000', top: '#d0d4dc' }); }
  function lcd(w, d, ctx, live) { const g = G(); add(g, box(w, 4, d, { side: '#1c1f18', top: '#9fb48a', topBg: GLASS + 'linear-gradient(135deg,#a8bd92,#7f9470)' })); const gl = glowFace(ctx, w - 8, d - 8, `translate3d(0,${-4.6}px,0) rotateX(90deg)`, radial('#d4f0b8'), 'screen'); g.appendChild(gl); return g; }
  function jug(r, h, col, alpha, liquid) {
    const g = G(); add(g, cyl(r, 5, 18, { side: col, top: col }));
    add(g, cyl(r, h, 18, { side: col, top: false, open: true, inner: '#cfd8df', alpha: 0, sideBg: alpha ? () => `rgba(190,215,230,${alpha})` : null })); if (liquid) add(g, cyl(r - 2, h * 0.5, 16, { side: liquid, top: liquid, liquid: true }), 0, 5, 0); return g;
  }
  function motorV(r, h, col) { const g = G(); add(g, cyl(r, h, 14, { side: col || '#8d96a6', top: '#6a7280' })); add(g, cyl(r * 0.6, 3, 10, { side: '#222', top: '#222' }), 0, h, 0); add(g, cyl(2, Math.min(h * 0.5, 6), 6, { side: '#d6dae2', top: '#e8ecf2' }), 0, h, 0); return g; }
  function heater(w, d, ctx) { const g = G(); add(g, box(w, 3, d, { side: '#555', top: '#666' })); const n = 6; for (let i = 0; i < n; i++) add(g, box(w - 14, 3, 4, { side: '#c8501c', top: '#e8741c' }), 0, 3, -d / 2 + 10 + i * ((d - 20) / (n - 1))); g.appendChild(glowFace(ctx, w, d, 'translate3d(0,-7px,0) rotateX(90deg)', radial('#ff7a1c'), 'lamp')); return g; }
  function reel(r) { const g = G(); add(g, cyl(r, 3, 14, { side: '#cfcfd6', top: '#e8e8ee' })); for (let i = 0; i < 3; i++) add(g, box(r * 0.8, 3.2, 3, { side: '#444', top: '#333' }), 0, 0, 0, i * 60); return g; }
  function cassette(ctx) { const g = G(); add(g, box(112, 12, 70, { side: '#d8d4c8', top: '#e6e2d6' })); add(g, box(70, 1, 24, { side: '#222', top: '#1c1c20' }), 0, 12, 14); [-24, 24].forEach((x) => add(g, spin(ctx, reel(11), 'y'), x, 12, -8)); return g; }
  function cdDisc(ctx) { const g = G(); const c = cyl(58, 2, 28, { side: '#cfd4dc', top: '#dfe3ea', topHtml: '', sideBg: null }); const tf = c.querySelector('.w3f:last-child'); if (tf) tf.style.background = 'conic-gradient(#ffd0e0,#c8e0ff,#d0ffd8,#fff2b8,#ffd0e0)'; g.appendChild(c); add(g, cyl(10, 2.6, 12, { side: '#888', top: '#bbb' }), 0, 0, 0); return spin(ctx, g, 'y'); }
  function lens(r) { return hcyl(r, 4, 20, { side: '#9fd0e8', top: '#bfe6f6', sideBg: () => 'rgba(160,210,235,.5)', alpha: 0.55 }); }

  const SC4 = (w, d, y) => [[-w, y, -d], [w, y, -d], [-w, y, d], [w, y, d]];

  // типовой кожух: нижний корпус + плата(ы) + крышка + свои детали
  function std(cfg) {
    const { w, d, h, lh, col, lcol, extras, board, win } = cfg, parts = [];
    parts.push({ id: 'bot', t: cfg.botT || 'Нижний корпус', icon: '▭', fp: [w, d], base: true, asm: [0, 0, 0], build: () => tray(w, d, h, col) });
    parts.push({ board: 0 });
    (extras || []).forEach((e) => parts.push(e));
    parts.push({ id: 'top', t: cfg.topT || 'Крышка', icon: '▭', fp: [w, d], cover: true, asm: [0, h, 0], build: (ctx) => { const g = win ? frame(w, d, lh, lcol || col, win) : plate(w, d, lh, lcol || col, cfg.topCol); if (cfg.lid) cfg.lid(g, ctx); return g; } });
    return { zone: [w, d], screws: SC4(w / 2 - 14, d / 2 - 14, h + lh), board: Object.assign({ asm: [0, 6, 0], bs: 0.5 }, board || {}), parts };
  }
  const P = (id, t, icon, fp, asm, build, ex) => Object.assign({ id, t, icon, fp, asm, build }, ex || {});

  const BP = {};
  // ===== Фонарик =====
  BP.flash = {
    // Тактический светодиодный фонарь (по образцу разнесённого чертежа): хвост → корпус → головка → безель.
    // Ось на высоте 44: головка (r=44) лежит на столе, корпус (r=30) стоит на ножках. Хвостовая крышка — «крышка» с 4 винтами.
    thread: { parts: ['cap', 'head'] }, // резьбовая разборка: хвост и голова откручиваются, винты держат только плату
    zone: [440, 110], screws: [[-20, 29, -13], [44, 29, -13], [-20, 29, 13], [44, 29, 13]], board: { asm: [12, 25, 0], bs: 0.32 },
    parts: (() => {
      const A = 44, KN = 'repeating-linear-gradient(45deg,rgba(0,0,0,.42) 0 1px,transparent 1px 4px),repeating-linear-gradient(-45deg,rgba(0,0,0,.42) 0 1px,transparent 1px 4px)';
      const hr = (g, len, y) => { const w = node('w3o'); g.style.transform = `translate3d(0,${-y}px,0) rotateZ(-90deg) translate3d(0,${len / 2}px,0)`; w.appendChild(g); return w; };
      const HX = (r, len, col, top) => hl(cyl(r, len, 6, { side: col, top: top || col, gl: 1.4 }), len, A);
      const ring = (r, len, col, wall, o) => hl(cyl(r, len, 18, Object.assign({ side: col, top: false, open: true, inner: '#16181c', wall: wall || 2, gl: 1.3 }, o || {})), len, A);
      const dark = '#23262c', steel = '#aeb6c4', brass = '#c9a24a', copper = '#c8723a';
      const tooth = (g, x, phi, R, col) => { const w = node('w3o'); w.style.transform = `translate3d(${x}px,${-A}px,0) rotateX(${-phi}deg)`; w.appendChild(at(box(7, 5, 11, { side: col, top: col, gloss: 0.8 }), 0, R, 0)); g.appendChild(w); };
      return [
        P('body', 'Корпус-труба', '🔦', [245, 70], [-67.5, 0, 0], () => { const g = G();
          add(g, hl(cyl(30, 245, 20, { side: dark, top: false, open: true, inner: '#0e1012', wall: 3, gl: 1.2 }), 245, A));
          add(g, hl(cyl(30.7, 96, 20, { side: '#1b1d22', top: false, tex: KN, gl: 0.7 }), 96, A), 8);      // накатка рукояти
          [-117, 117].forEach((x) => { add(g, ring(31.4, 8, '#2c3037', 2)); g.lastChild.style.transform = `translate3d(${x}px,0,0)`; for (let q = 1; q <= 2; q++) add(g, hl(cyl(31.2, 1.6, 20, { side: '#14161a', top: false, gl: 0.5 }), 1.6, A), x + (x < 0 ? 5 : -5) * q + (x < 0 ? 0 : 0)); }); // резьба
          add(g, box(20, 14, 34, { side: '#2a2e36', top: '#343a45' }), -80, 0, 0); add(g, box(20, 14, 34, { side: '#2a2e36', top: '#343a45' }), 70, 0, 0); // ножки
          add(g, box(100, 5, 20, { side: '#2a2e36', top: '#343a45' }), -17, 17, 0);   // ложе аккумулятора
          add(g, box(72, 6, 26, { side: '#2a2e36', top: '#343a45' }), 86, 19, 0);     // ложе платы драйвера
          return g; }, { base: true }),
        P('cap', 'Хвостовая крышка', '⬤', [34, 70], [-207, 0, 0], () => { const g = G();
          add(g, hl(cyl(33, 34, 20, { side: '#1c1e23', top: false, open: true, inner: '#0e1012', wall: 5, tex: KN, gl: 0.9 }), 34, A));
          add(g, hl(cyl(33, 4, 20, { side: '#1c1e23', top: '#26292f', gl: 1 }), 4, A), -15);        // торцевой диск
          add(g, ring(33.6, 3, '#9aa3b0', 2), 15);                                                // стальной ободок
          add(g, box(8, 10, 16, { side: '#8a92a0', top: '#aab2c0', gloss: 1 }), -21, 4, 0);           // ушко для шнурка
          const hole = face(g, 6, 6, 'translate3d(-21px,-9px,8.3px)', 'radial-gradient(circle,#0a0b0d 0 62%,#d0d6e0 66%)'); hole.style.borderRadius = '50%'; hole.style.pointerEvents = 'none';
          return g; }, { cover: true }),
        P('boot', 'Резиновый колпачок кнопки', '⏺', [14, 36], [-231, 0, 0], () => { const g = G(); add(g, hr(cyl(16, 10, 16, { side: '#17181c', top: '#202228', gl: 0.5 }), 10, A)); add(g, hr(dome(11, 6, 16, { side: '#1d1f24', top: '#2a2d33' }), 0.1, A), -5); return g; }),
        P('sw', 'Тактическая кнопка', '🔘', [26, 32], [-204, 0, 0], () => { const g = G(); add(g, HX(15, 20, brass, '#e0c070')); add(g, hl(cyl(9, 8, 12, { side: '#222', top: '#333', gl: 1 }), 8, A), -12); add(g, hl(cyl(11, 3, 14, { side: '#6a707c', top: '#9aa2b0', gl: 1.6 }), 3, A), 11.5); return g; }),
        P('spring', 'Пружина', '🌀', [42, 34], [-160, 0, 0], () => { const g = G(); for (let q = 0; q < 7; q++) add(g, hl(cyl(15 - (q === 0 || q === 6 ? 2 : 0), 2.2, 12, { side: brass, top: false, gl: 1.8 }), 2.2, A), -18 + q * 6); return g; }),
        P('spacer', 'Изолирующая прокладка', '◯', [8, 54], [-137, 0, 0], () => ring(26, 5, '#ecedf0', 4, { gl: 0.5 })),
        P('bat', 'Аккумулятор 26650', '🔋', [110, 44], [-80, 22, 0], () => { const g = G();
          add(g, hl(cyl(22, 110, 18, { side: '#1d62d6', top: '#cfd3dc', gl: 1.3 }), 110, 22));
          [-46, 46].forEach((x) => add(g, hl(cyl(22.4, 3.5, 18, { side: '#0e1116', top: false, gl: 0.6 }), 3.5, 22), x));
          add(g, hl(cyl(8, 5, 12, { side: '#d6dae2', top: '#eef1f6', gl: 1.6 }), 5, 22), 57.5);
          [[1, 0], [-1, 180]].forEach(([k, ry]) => { const f = face(g, 74, 15, `translate3d(-2px,-22px,${k * 22.5}px) rotateY(${ry}deg)`, 'transparent', '<b class="w3cell">26650 · 5000 mAh · 3.7 V</b>'); f.style.pointerEvents = 'none'; });
          return g; }),
        { board: 0 },
        P('head', 'Корпус головы', '◍', [102, 90], [106, 0, 0], () => { const g = G();
          add(g, hl(cone(30, 44, 12, 20, { side: dark, open: true, inner: '#0e1012', top: false, wall: 3, gl: 1.2 }), 12, A), -45);
          add(g, hl(cyl(44, 90, 22, { side: dark, top: false, open: true, inner: '#0e1012', wall: 4, gl: 1.2 }), 90, A), 6);
          [-8, 0, 8, 16, 24].forEach((x) => add(g, hl(cyl(44, 2.4, 22, { side: '#15171b', top: false, gl: 0.5 }), 2.4, A), x + 6));   // охлаждающие рёбра
          return g; }),
        P('hsink', 'Радиатор', '♨', [30, 76], [82, 0, 0], () => { const g = G(); add(g, HX(18, 28, copper, '#e0905a')); for (let q = 0; q < 8; q++) add(g, hl(cyl(37, 2, 16, { side: copper, top: '#dc8f58', gl: 1.5 }), 2, A), -13 + q * 3.7); return g; }),
        P('led', 'Светодиод на звезде', '✦', [6, 68], [99, 0, 0], (ctx) => { const g = G();
          const st = G(); add(st, cyl(33, 3, 12, { side: '#b9c0cc', top: '#d6dce6', gl: 1.6 })); add(g, hl(st, 3, A));
          [0, 60, 120, 180, 240, 300].forEach((a) => { const w = node('w3o'); w.style.transform = `translate3d(1.6px,${-A}px,0) rotateX(${-a}deg)`; w.appendChild(at(box(1.2, 6, 5, { side: '#caa44a', top: '#e6c262', gloss: 1.2 }), 0, 24, 0)); g.appendChild(w); });
          add(g, box(1.4, 9, 9, { side: '#e8d870', top: '#fff2a0' }), 2.2, A - 4.5, 0).style.transform = `translate3d(2.2px,${-A + 4.5}px,0) rotateZ(90deg)`;
          g.appendChild(at(glowFace(ctx, 40, 40, `translate3d(4px,${-A}px,0) rotateY(90deg)`, radial('#fff2a0'), 'led'), 0, 0, 0)); return g; }),
        P('refl', 'Отражатель', '◔', [50, 80], [126, 0, 0], () => hl(cone(14, 40, 50, 22, { side: '#cdd4e0', open: true, inner: '#eef1f6', innerTex: 'radial-gradient(circle,rgba(40,48,64,.30) .8px,transparent 1.5px) 0 0/3.5px 3.5px', top: false, wall: 1.6, gl: 1.8 }), 50, A)),
        P('oring', 'Уплотнительное кольцо', '⭕', [6, 82], [152.5, 0, 0], () => ring(41, 3, '#14161a', 3, { gl: 1.6 })),
        P('glass', 'Линза', '◯', [6, 78], [155.5, 0, 0], (ctx) => { const g = G(); add(g, hl(lens(39).firstChild, 3, A)); g.appendChild(at(glowFace(ctx, 110, 110, `translate3d(4px,${-A}px,0) rotateY(90deg)`, radial('#fff6c8'), 'led'), 0, 0, 0)); return g; }),
        P('bezel', 'Ударный безель', '♛', [20, 90], [166, 0, 0], () => { const g = G(); add(g, ring(44.2, 18, steel, 4, { gl: 1.8 })); for (let q = 0; q < 8; q++) tooth(g, 12.5, q * 45 + 22.5, 39.2, steel); return g; })
      ];
    })()
  };

  // ---------- ещё помощники ----------
  const round = (r, h, col, wall) => { const g = G(); add(g, cyl(r, 5, 22, { side: col, top: '#3a322b' })); add(g, cyl(r, h, 22, { side: col, top: false, open: true, inner: '#1a1612', alpha: 0 })); return g; };
  const roundLid = (r, h, col) => cyl(r, h, 22, { side: col, top: col });
  function holes(w, d, h, col, ws, hd, topBg) { // крышка с окнами одной глубины hd по центру
    const g = G(), s = { side: col, top: col, r: 0, topBg }, a = (d - hd) / 2; add(g, box(w, h, a, Object.assign({ rc: [14, 14, 0, 0] }, s)), 0, 0, d / 2 - a / 2); add(g, box(w, h, a, Object.assign({ rc: [0, 0, 14, 14] }, s)), 0, 0, -d / 2 + a / 2);
    let x = -w / 2; ws.slice().sort((p, q) => p[0] - q[0]).forEach(([cx, hw]) => { const x1 = cx - hw; if (x1 > x) add(g, box(x1 - x, h, hd, s), (x + x1) / 2, 0, 0); x = cx + hw; }); if (x < w / 2) add(g, box(w / 2 - x, h, hd, s), (x + w / 2) / 2, 0, 0); return g;
  }
  const slits = (g, x0, x1, z0, z1, n, y) => { for (let i = 0; i < n; i++) add(g, box(x1 - x0, 0.6, 2.4, { side: '#0c0a08', top: '#0c0a08' }), (x0 + x1) / 2, y, z0 + (z1 - z0) * i / Math.max(1, n - 1)); };
  const SP = (id, t, r, asm, ex) => P(id, t, '🔊', [2 * r, 2 * r], asm, () => speakerUnit(r), ex);
  const BATT = (id, asm, n, col, r) => { r = r || 12; return P(id, 'Батарейки', '🔋', [70, n * (2 * r + 4)], asm, () => { const g = G(); for (let i = 0; i < n; i++) add(g, battery(70, r, col || '#2a8a4a'), 0, 0, (i - (n - 1) / 2) * (2 * r + 4)); return g; }); };
  const MOT = (id, t, asm, h) => P(id, t || 'Мотор', '⚙', [48, 48], asm, (ctx) => { const g = motorV(20, h || 40); add(g, spin(ctx, cyl(5, 4, 8, { side: '#bbb', top: '#ccc' }), 'y'), 0, (h || 40) + 3, 0); return g; });
  const FAN = (id, t, r, asm) => P(id, t || 'Вентилятор', '🌀', [2 * r + 10, 2 * r + 10], asm, (ctx) => { const g = G(); add(g, cyl(r + 6, 12, 20, { side: '#2c2f36', top: false, open: true, inner: '#222' })); add(g, spin(ctx, blades(r, 5, '#8fa0b8'), 'y'), 0, 6, 0); return g; });
  const SCR = (id, t, w, d, asm, ex) => P(id, t, '▭', [w, d], asm, (ctx) => lcd(w, d, ctx), ex);

  // ===== Пробник-прозвонка =====
  BP.tester = {
    // ось на высоте 30: трубка r=30 опирается на ножки, плата и батарейки лежат на ложементах внутри
    zone: [260, 76], screws: [[-90, 64, -9], [-20, 64, -9], [-90, 64, 9], [-20, 64, 9]], board: { asm: [-10, 14, 0], bs: 0.34 },
    parts: [
      P('body', 'Корпус-ручка', '🖊', [200, 60], [-40, 0, 0], () => { const g = G();
        add(g, hl(cyl(30, 200, 16, { side: '#d8c34a', top: false, open: true, inner: '#222' }), 200, 30));
        add(g, box(18, 8, 26, { side: '#a89830', top: '#a89830' }), -70, 0, 0); add(g, box(18, 8, 26, { side: '#a89830', top: '#a89830' }), 60, 0, 0); // ножки
        add(g, box(80, 10, 34, { side: '#8a7c24', top: '#9a8c2c' }), -55, 12, 0);   // ложе батареек
        add(g, box(120, 4, 36, { side: '#8a7c24', top: '#9a8c2c' }), 45, 10, 0);     // ложе платы и зуммера
        return g; }, { base: true }),
      P('bat', 'Батарейки', '🔋', [70, 40], [-95, 22, 0], () => { const g = G(); [-8, 8].forEach((z) => add(g, battery(70, 8, '#2a8a4a'), 0, 0, z)); return g; }),
      { board: 0 },
      P('buz', 'Зуммер', '🔔', [34, 34], [40, 14, 0], () => { const g = cyl(11, 12, 12, { side: '#222', top: '#333' }); add(g, cyl(3, 1, 8, { side: '#111', top: '#000' }), 0, 12, 0); return g; }),
      P('tip', 'Щуп-наконечник', '📍', [70, 30], [100, 0, 0], () => { const g = G(); add(g, hl(cone(30, 6, 40, 14, { side: '#d8c34a', open: true, inner: '#222', top: false, wall: 2 }), 40, 30), -15); add(g, hl(cyl(2, 36, 6, { side: '#d6dae2', top: '#fff' }), 36, 30), 20); return g; }),
      P('led', 'Лампочка-индикатор', '💡', [24, 24], [60, 57, 0], (ctx) => { const g = dome(9, 10, 12, { side: '#d83a3a', top: '#ff6a5a' }); g.appendChild(at(glowFace(ctx, 60, 60, 'translate3d(0,-14px,0) rotateX(90deg)', radial('#ff4a3a'), 'led'), 0, 0, 0)); return g; }),
      P('clip', 'Крокодил с проводом', '〰', [80, 40], [-170, 0, 30], () => { const g = G(); add(g, box(26, 8, 12, { side: '#c8302a' })); add(g, box(70, 2, 2, { side: '#222' }), 40, 3, 0); return g; }),
      P('top', 'Крышка отсека', '▭', [100, 24], [-55, 58, 0], () => plate(100, 24, 6, '#c8b030', '#d8c34a'), { cover: true })
    ]
  };
  // ===== Настольный вентилятор =====
  BP.fan = {
    tall: 60, zone: [190, 190], screws: [[-62, 44, -40], [62, 44, -40], [-62, 44, 40], [62, 44, 40]].map(([x, y, z]) => [x * 0.7, y, z * 0.7]), board: { asm: [0, 5, 0], bs: 0.45 },
    parts: [
      P('bot', 'Основание', '⬤', [170, 170], [0, 0, 0], () => round(85, 38, '#2c3c58'), { base: true }),
      { board: 0 },
      P('top', 'Крышка основания', '▭', [170, 170], [0, 38, 0], () => roundLid(85, 6, '#3a4c70'), { cover: true }),
      P('stalk', 'Стойка', '▮', [24, 24], [0, 44, 0], () => { const g = cyl(7, 90, 10, { side: '#c8ccd4', top: '#dde' }); add(g, cyl(22, 4, 14, { side: '#2c3c58', top: '#4a5c80' })); return g; }),
      P('mot', 'Мотор с корпусом', '⚙', [60, 56], [4, 134, 0], (ctx) => { const g = G(); add(g, hl(cyl(22, 54, 14, { side: '#5a6478', top: '#6a748a' }), 54, 22)); add(g, hl(cyl(5, 20, 8, { side: '#ddd', top: '#eee' }), 20, 22), 34); return g; }),
      P('bl', 'Лопасти', '🌀', [100, 100], [44, 134, 0], (ctx) => { const g = G(); const b = blades(42, 4, '#9fb4d0'); g.appendChild(spin(ctx, hl(b, 6, 0), 'x')); return g; }),
      P('gd', 'Защитная решётка', '◎', [110, 110], [58, 134, 0], () => { const g = G(); add(g, hl(cyl(52, 3, 20, { side: '#9aa0aa', top: false }), 3, 0)); for (let i = 0; i < 4; i++) add(g, hl(box(100, 1.6, 1.6, { side: '#c8ccd4' }), 3, 0), 0, 0, 0, i * 45); return g; })
    ]
  };
  BP.fan.parts[5].build = (ctx) => { const g = G(); const b = blades(42, 4, '#9fb4d0'); const inner = node('w3o'); inner.style.transform = 'rotateZ(90deg)'; inner.appendChild(b); g.appendChild(spin(ctx, inner, 'x')); return g; };
  BP.fan.parts[6].build = () => { const g = G(); const ring = cyl(52, 3, 22, { side: '#9aa0aa', top: false, open: true, inner: '#666', alpha: 0 }); const w = node('w3o'); w.style.transform = 'rotateZ(90deg)'; w.appendChild(ring); g.appendChild(w); const sp = node('w3o'); sp.style.transform = 'rotateZ(90deg)'; for (let i = 0; i < 6; i++) { const b = box(104, 1.6, 1.6, { side: '#c8ccd4', top: '#dde' }); b.style.transform = `translate3d(0,-1px,0) rotateY(${i * 30}deg)`; sp.appendChild(b); } g.appendChild(sp); return g; };
  // ===== Ночник =====
  BP.night = {
    zone: [190, 190], screws: [[-50, 44, -40], [50, 44, -40], [-50, 44, 40], [50, 44, 40]], board: { asm: [0, 5, -30], bs: 0.45, dz: 62 },
    parts: [
      P('bot', 'Основание', '⬤', [170, 170], [0, 0, 0], () => round(85, 38, '#d8d4c8'), { base: true }),
      { board: 0 },
      P('ldr', 'Датчик света', '◉', [30, 30], [0, 8, 78], () => { const g = cyl(9, 12, 14, { side: '#7a5a2a', top: '#a07838' }); return g; }),
      P('top', 'Крышка основания', '▭', [170, 170], [0, 38, 0], () => roundLid(85, 6, '#e8e4d8'), { cover: true }),
      P('lamp', 'Светодиод-лампа', '💡', [40, 40], [0, 44, 0], (ctx) => { const g = cyl(14, 10, 12, { side: '#d8d8dc', top: '#ccc' }); add(g, dome(11, 14, 12, { side: '#fff8d8', top: '#fffbe8' }), 0, 10, 0); g.appendChild(at(glowFace(ctx, 200, 200, 'translate3d(0,-18px,0) rotateX(90deg)', radial('#ffe9a0'), 'led'), 0, 0, 0)); return g; }),
      P('shade', 'Плафон', '◖', [130, 130], [0, 44, 0], () => { const g = G(); add(g, cone(52, 52, 80, 18, { side: '#f2e8d0', top: false, open: true, inner: '#fff4d8', alpha: 0 })); add(g, dome(52, 34, 18, { side: '#f4ecd8', top: '#fff' }), 0, 80, 0); g.style.opacity = 0.92; return g; })
    ]
  };
  // ===== Блок питания 5 В =====
  BP.supply5 = Object.assign(std({ w: 270, d: 170, h: 52, lh: 8, col: '#2a2c34', lcol: '#3a3d48', botT: 'Корпус блока', topT: 'Верхняя крышка', board: { asm: [20, 6, 0], bs: 0.5 }, lid(g) { slits(g, -100, -20, -52, 52, 8, 8); } }), {});
  BP.supply5.parts.splice(2, 0,
    P('tr', 'Трансформатор', '🧲', [100, 80], [-80, 6, 0], () => { const g = G(); add(g, box(86, 48, 70, { side: '#40454f', top: '#50555f' })); add(g, box(70, 34, 78, { side: '#c8782a', top: '#e08a38' }), 0, 6, 0); add(g, box(88, 4, 20, { side: '#8a8f99' }), 0, 48, 0); return g; }),
    P('fu', 'Предохранитель', '⏚', [50, 24], [90, 6, -55], () => { const g = hcyl(7, 36, 10, { side: '#ddeeee', top: '#ccc' }); add(g, box(40, 1.4, 1.4, { side: '#aaa' }), 0, 7, 0); return g; }),
    P('cord', 'Сетевой шнур с вилкой', '🔌', [120, 40], [130, 6, 40], () => { const g = G(); add(g, box(36, 22, 26, { side: '#d8d8dc', top: '#eee' })); [-6, 6].forEach((z) => add(g, box(18, 3, 2, { side: '#c8ccd4' }), 26, 8, z * 1.2)); add(g, box(70, 5, 5, { side: '#222' }), -52, 8, 0); return g; }));
  // ===== Термовентилятор =====
  BP.thermofan = {
    // фото 82: две половины корпуса на винтах в бобышках, нагреватель — спираль вокруг осевого вентилятора, переключатель режимов с проводами
    zone: [250, 190], screws: [[-61, 64, -82], [48, 64, -66], [39, 64, 48], [-96, 64, 77]], board: { asm: [-66, 6, -32], bs: 0.45, dz: 64 },
    parts: [
      P('bot', 'Корпус', '▭', [250, 190], [0, 0, 0], () => tray(250, 190, 52, '#c8c4b8'), { base: true }),
      { board: 0 },
      P('heat', 'Нагревательная спираль', '♨', [124, 124], [50, 6, -5], (ctx) => { const g = G(); for (let i = 0; i < 28; i++) { const t = i / 28 * Math.PI * 2; add(g, box(8, 4, 5, { side: '#c8501c', top: '#e8741c' }), Math.cos(t) * 56, 0, Math.sin(t) * 56, -t * 180 / Math.PI + 90); } g.appendChild(at(glowFace(ctx, 118, 118, 'translate3d(0,5px,0) rotateX(90deg)', radial('#ff7a2a'), 'heat'), 0, 0, 0)); return g; }),
      P('fan', 'Осевой вентилятор', '🌀', [100, 100], [50, 8, -5], (ctx) => { const g = G(); add(g, cyl(44, 10, 20, { side: '#2c2f36', top: false, open: true, inner: '#222' })); add(g, spin(ctx, blades(38, 3, '#222428'), 'y'), 0, 5, 0); return g; }),
      P('sw', 'Переключатель режимов', '⏻', [26, 34], [-100, 6, 72], () => { const g = G(); add(g, box(22, 14, 30, { side: '#16171a', top: '#26282e' })); add(g, box(10, 4, 16, { side: '#c82a2a', top: '#e03a3a' }), 0, 14, 0); return g; }),
      P('top', 'Верхняя крышка с решёткой', '▦', [250, 190], [0, 52, 0], () => { const g = holes(250, 190, 10, '#d8d4c8', [[60, 55]], 120); for (let i = 0; i < 9; i++) add(g, box(2, 6, 118, { side: '#9a968c' }), 20 + i * 11, 10, 0); return g; }, { cover: true })
    ]
  };
  // ===== Радиоприёмник =====
  BP.radio = {
    // фото 26: плата сидит в корпусе на белых пластиковых защёлках (винтов нет), заднюю крышку просто снимают;
    // ферритовый стержень с катушкой, крупный динамик, рифлёное колёсико настройки (фото 59, 26)
    thread: { parts: ['top'], spin: false, dist: 130 }, clip: true,
    zone: [280, 190], screws: [[-124, 12, -50], [-124, 12, 40], [-60, 12, 82]], board: { asm: [-60, 6, -35], bs: 0.5, dz: 66 },
    parts: [
      P('bot', 'Корпус', '▭', [280, 190], [0, 0, 0], () => tray(280, 190, 50, '#6a4a2a'), { base: true }),
      { board: 0 },
      SP('spk', 'Динамик', 46, [78, 6, 0]),
      BATT('bat', [90, 6, 65], 2, '#2a8a4a', 9),
      P('top', 'Передняя панель', '▭', [280, 190], [0, 50, 0], () => { const g = holes(280, 190, 12, '#b48a50', [[78, 50]], 100); slits(g, 38, 118, -40, 40, 7, 12); return g; }, { cover: true }),
      P('knob', 'Ручка настройки', '🎛', [34, 34], [-100, 62, -40], () => knob(15, 14, '#222')),
      P('ant', 'Телескопическая антенна', '📡', [20, 130], [112, 62, 66], () => { const g = G(); add(g, cyl(3, 120, 8, { side: '#d6dae2', top: '#fff' })); add(g, cyl(5, 8, 10, { side: '#333', top: '#444' })); add(g, cyl(5, 6, 10, { side: '#d6dae2', top: '#fff' }), 0, 120, 0); return g; }),
      P('rod', 'Ферритовый стержень с катушкой', '〰', [100, 18], [40, 6, -76], () => { const g = G(); add(g, hl(cyl(7, 100, 10, { side: '#2a2a40', top: '#3a3a55' }), 100, 8)); for (let i = 0; i < 16; i++) add(g, hl(cyl(8.6, 2, 12, { side: '#c8641c', top: '#e0782a' }), 2, 8), -34 + i * 3, 0, 0); return g; })
    ]
  };
  // ===== Телевизор =====
  BP.tv = {
    zone: [320, 200], screws: SC4(144, 86, 66), board: { asm: [-80, 6, -52], bs: 0.5, dz: 54, dx: 0 },
    parts: [
      P('bot', 'Задняя часть (металлическое шасси)', '▭', [320, 200], [0, 0, 0], () => tray(320, 200, 44, '#8f95a0'), { base: true }),
      { board: 0 },
      SP('spk', 'Динамик', 28, [100, 6, 50]),
      P('panel', 'Экран (матрица)', '🖥', [290, 176], [0, 38, 0], (ctx) => { const g = G(); add(g, box(290, 6, 170, { side: '#101014', top: '#0a0a0e', topBg: GLASS + 'linear-gradient(135deg,#1a2230,#0a0c12)' })); g.appendChild(at(glowFace(ctx, 280, 160, 'translate3d(0,-6.5px,0) rotateX(90deg)', 'linear-gradient(135deg,#8fd0ff,#3a6aa8 55%,#a8e0b0)', 'screen'), 0, 0, 0)); return g; }),
      P('top', 'Рамка экрана', '▢', [320, 200], [0, 44, 0], () => frame(320, 200, 22, '#16161a', [276, 158]), { cover: true }),
      P('stand', 'Подставка', '⊥', [130, 50], [0, 0, 125], () => { const g = G(); add(g, box(130, 4, 50, { side: '#2a2a30', top: '#3a3a42' })); add(g, box(24, 30, 14, { side: '#2a2a30' }), 0, 4, -14); return g; })
    ]
  };
  // ===== Кассетный плеер =====
  BP.cassette = {
    zone: [230, 160], screws: SC4(92, 56, 56), board: { asm: [-57, 6, 0], bs: 0.45 },
    parts: [
      P('bot', 'Корпус', '▭', [230, 160], [0, 0, 0], () => tray(230, 160, 40, '#6a6f78'), { base: true }),
      { board: 0 },
      P('mot', 'Мотор лентопротяжки', '⚙', [52, 52], [-55, 6, -50], (ctx) => { const g = motorV(20, 26); add(g, spin(ctx, cyl(5, 4, 8, { side: '#bbb', top: '#ccc' }), 'y'), 0, 29, 0); headAt(g, -14, 26, -14, 3.2); headAt(g, 14, 26, 14, 3.2); return g; }),
      P('cas', 'Кассета', '📼', [112, 70], [50, 6, -4], (ctx) => cassette(ctx)),
      SP('spk', 'Динамик', 20, [70, 6, 51]),
      P('top', 'Верхняя крышка с окошком', '▭', [230, 160], [0, 40, 0], () => holes(230, 160, 16, '#8a8f99', [[50, 62]], 84), { cover: true })
    ]
  };
  // ===== Магнитофон =====
  BP.tape = {
    zone: [350, 200], screws: SC4(152, 80, 66), board: { asm: [-47, 6, -62], bs: 0.42, dx: 94 },
    parts: [
      P('bot', 'Корпус', '▭', [350, 200], [0, 0, 0], () => tray(350, 200, 50, '#3a2a1a'), { base: true }),
      { board: 0 },
      SP('spl', 'Динамик левый', 36, [-128, 6, 0]), SP('spr', 'Динамик правый', 36, [128, 6, 0]),
      MOT('mot', 'Мотор', [-68, 6, 10], 30),
      P('cas', 'Кассета', '📼', [112, 70], [12, 6, 10], (ctx) => cassette(ctx)),
      P('top', 'Верхняя панель', '▭', [350, 200], [0, 50, 0], () => { const g = holes(350, 200, 16, '#5a4630', [[-128, 40], [12, 62], [128, 40]], 110); return g; }, { cover: true }),
      P('knob', 'Регулятор громкости', '🎛', [34, 34], [0, 66, -70], () => knob(14, 12, '#d8c8a0'))
    ]
  };
  // ===== CD-плеер =====
  BP.cd = {
    // фото 63 и 11: круглый корпус из двух половин на винтах под отметками ⊕ крышки; привод стоит на 4 резиновых амортизаторах
    zone: [270, 270], screws: [[-37, 58, -33], [88, 58, -38], [6, 58, 96], [-57, 58, 73]], board: { asm: [-62, 6, -46], bs: 0.4, dz: 46 },
    parts: [
      P('bot', 'Корпус', '▭', [270, 270], [0, 0, 0], () => round(135, 40, '#9aa05a'), { base: true }),
      { board: 0 },
      MOT('mot', 'Шпиндельный мотор', [40, 6, 0], 22),
      P('dmp', 'Резиновые амортизаторы привода', '◉', [110, 96], [40, 6, 0], () => { const g = G(); [[-52, -44], [52, -44], [-52, 44], [52, 44]].forEach(([x, z]) => add(g, cyl(7, 10, 12, { side: '#16171a', top: '#26282e' }), x, 0, z)); return g; }),
      P('las', 'Лазерная головка', '🔴', [50, 30], [86, 6, -14], (ctx) => { const g = G(); add(g, box(26, 10, 36, { side: '#2a2d34', top: '#3a3d46' })); add(g, cyl(5, 4, 10, { side: '#c82a2a', top: '#ff5a4a' }), 0, 10, 0); return g; }),
      P('disc', 'Компакт-диск', '💿', [124, 124], [40, 36, 0], (ctx) => cdDisc(ctx)),
      P('top', 'Верхняя крышка', '▭', [270, 270], [0, 40, 0], () => cyl(135, 14, 22, { side: '#9aa05a', top: '#a8ae66' }), { cover: true })
    ]
  };
  // ===== Тетрис =====
  BP.tetris = {
    zone: [190, 290], screws: [[-46, 44, -116], [46, 44, -116], [-50, 44, -10], [50, 44, -10], [-46, 44, 116], [46, 44, 116]], board: { asm: [0, 6, 56], bs: 0.5, dz: -56 },
    parts: [
      P('bot', 'Корпус', '▭', [190, 290], [0, 0, 0], () => tray(190, 290, 34, '#c8c0a0'), { base: true }),
      { board: 0 },
      SP('spk', 'Динамик', 18, [50, 6, 117]),
      BATT('bat', [-50, 6, 111], 2, '#c8a000'),
      SCR('lcd', 'ЖК-экран', 120, 96, [0, 28, -76]),
      P('keys', 'Кнопки управления', '🎮', [120, 60], [0, 28, 10], () => { const g = G(); [[-34, 0], [34, 0], [0, -22], [0, 22]].forEach(([x, z]) => add(g, cyl(10, 6, 12, { side: '#3a4a8a', top: '#4a5ca8' }), x, 0, z)); return g; }),
      P('top', 'Верхняя панель', '▭', [190, 290], [0, 34, 0], () => holes(190, 290, 10, '#d8d0b0', [[0, 62]], 108), { cover: true })
    ]
  };
  // ===== Джойстик =====
  BP.joystick = {
    zone: [240, 190], screws: SC4(96, 70, 52), board: { asm: [-50, 6, 0], bs: 0.5 },
    parts: [
      P('bot', 'Корпус', '▭', [240, 190], [0, 0, 0], () => tray(240, 190, 42, '#2a2a30'), { base: true }),
      { board: 0 },
      BATT('bat', [60, 6, 50], 1, '#d83030'),
      P('vm1', 'Вибромотор левый', '⚙', [36, 36], [-100, 6, -62], () => vibro()),
      P('vm2', 'Вибромотор правый', '⚙', [36, 36], [95, 6, 15], () => vibro()),
      P('buz', 'Зуммер', '🔔', [34, 34], [70, 6, -50], () => { const g = cyl(12, 12, 12, { side: '#222', top: '#333' }); add(g, cyl(3, 1, 8, { side: '#111', top: '#000' }), 0, 12, 0); return g; }),
      P('top', 'Верхняя панель', '▭', [240, 190], [0, 42, 0], () => plate(240, 190, 10, '#3a3a42', '#4a4a54'), { cover: true }),
      P('stick', 'Рукоятка джойстика', '🕹', [50, 50], [-50, 52, 0], () => { const g = G(); add(g, cyl(20, 4, 16, { side: '#222', top: '#333' })); add(g, cyl(5, 40, 8, { side: '#555', top: '#666' }), 0, 4, 0); add(g, dome(14, 22, 12, { side: '#c82a2a', top: '#e84a3a' }), 0, 44, 0); return g; }),
      P('btn', 'Красная кнопка огня', '⏺', [40, 40], [60, 52, 0], (ctx) => { const g = cyl(15, 4, 14, { side: '#222', top: '#333' }); add(g, cyl(11, 8, 14, { side: '#d23a2e', top: '#ff5a4a' }), 0, 4, 0); return g; })
    ]
  };
  // ===== Блендер =====
  BP.blender = {
    tall: 90, zone: [190, 190], screws: SC4(66, 66, 78), board: { asm: [0, 6, -58], bs: 0.5, dz: 116 },
    parts: [
      P('bot', 'Основание', '▭', [190, 190], [0, 0, 0], () => tray(190, 190, 70, '#d8d4c8'), { base: true }),
      { board: 0 },
      P('mot', 'Мотор', '⚙', [64, 56], [0, 6, 0], (ctx) => { const g = motorV(20, 52); [-1, 1].forEach((k) => { add(g, box(8, 26, 30, { side: '#c8641c', top: '#e0782a' }), k * 25, 8, 0); add(g, box(6, 8, 10, { side: '#c8a050', top: '#d8b060' }), 0, 18, k * 25); headAt(g, k * 12, 52, 15, 3.4); }); add(g, spin(ctx, cyl(5, 4, 8, { side: '#bbb', top: '#ccc' }), 'y'), 0, 55, 0); return g; }),
      P('top', 'Верхняя площадка', '▭', [190, 190], [0, 70, 0], () => plate(190, 190, 8, '#b0aca0', '#c8c4b8'), { cover: true }),
      P('jug', 'Стеклянный кувшин', '🥛', [130, 130], [0, 78, 0], () => jug(60, 150, '#cfe4ee', 0.35, '#e87890')),
      P('blade', 'Нож', '✦', [90, 90], [0, 84, 0], (ctx) => { const g = G(); const b = G(); for (let i = 0; i < 4; i++) add(b, box(44, 1.4, 10, { side: '#d6dae2', top: '#e8ecf2' }), 22, 0, 0, i * 90); g.appendChild(spin(ctx, b, 'y')); return g; }),
      P('cap', 'Крышка кувшина', '◖', [130, 130], [0, 230, 0], () => { const g = cyl(62, 8, 20, { side: '#2a2a30', top: '#3a3a44' }); add(g, cyl(16, 10, 12, { side: '#2a2a30', top: '#3a3a44' }), 0, 8, 0); return g; }),
      P('btn', 'Регулятор скорости', '🎛', [30, 30], [0, 78 + 8, 70], () => knob(12, 10, '#222'))
    ]
  };
  // ===== Принтер =====
  BP.printer = {
    zone: [320, 230], screws: SC4(142, 96, 66), board: { asm: [-100, 6, -70], bs: 0.45, dz: 52 },
    parts: [
      P('bot', 'Корпус', '▭', [320, 230], [0, 0, 0], () => tray(320, 230, 50, '#d8d4c8'), { base: true }),
      { board: 0 },
      MOT('mot', 'Мотор подачи бумаги', [80, 6, -70], 38),
      P('rol', 'Валик подачи', '◍', [210, 30], [-20, 6, 80], () => { const g = G(); add(g, hcyl(13, 200, 14, { side: '#222', top: '#444' })); return g; }),
      P('car', 'Картридж', '🖨', [60, 46], [50, 6, 10], () => { const g = G(); add(g, box(54, 26, 40, { side: '#2a4a8a', top: '#3a5aa8' })); add(g, box(16, 8, 26, { side: '#d8a020', top: '#ffc040' }), 0, 26, 0); return g; }),
      P('pap', 'Лоток с бумагой', '📄', [210, 150], [-30, 6, 0], () => box(190, 5, 140, { side: '#f4f2ea', top: '#ffffff' })),
      P('top', 'Верхняя крышка', '▭', [320, 230], [0, 50, 0], () => { const g = plate(320, 230, 14, '#e4e0d4', '#f0ece0'); slits(g, -120, -30, -84, 84, 6, 14); return g; }, { cover: true })
    ]
  };
  // ===== Монитор =====
  BP.monitor = {
    zone: [310, 190], screws: SC4(138, 80, 56), board: { asm: [-90, 6, -60], bs: 0.5, dz: 56 },
    parts: [
      P('bot', 'Задняя часть', '▭', [310, 190], [0, 0, 0], () => tray(310, 190, 30, '#1a1a1e'), { base: true }),
      { board: 0 },
      P('panel', 'Матрица монитора', '🖥', [286, 168], [0, 26, 0], (ctx) => { const g = G(); add(g, box(286, 5, 166, { side: '#0c0c10', top: '#0a0a0e' })); g.appendChild(at(glowFace(ctx, 276, 156, 'translate3d(0,-5.5px,0) rotateX(90deg)', 'linear-gradient(135deg,#5a9cff,#22407a 50%,#7ad0a0)', 'screen'), 0, 0, 0)); return g; }),
      P('top', 'Рамка монитора', '▢', [310, 190], [0, 30, 0], () => frame(310, 190, 14, '#101014', [270, 150]), { cover: true }),
      P('neck', 'Ножка', '▮', [40, 60], [0, 0, 132], () => { const g = G(); add(g, box(60, 5, 70, { side: '#222', top: '#333' })); add(g, box(26, 52, 14, { side: '#222' }), 0, 5, -30); return g; })
    ]
  };
  // ===== Наушники =====
  BP.headphones = {
    zone: [260, 100], screws: [[-88, 41, -39], [-70, 41, -38], [-112, 41, -5], [-36, 41, 0], [-84, 41, 24]], board: { asm: [-70, 5, 0], bs: 0.3 },
    parts: [
      P('cupL', 'Левая чашка', '🎧', [100, 100], [-70, 0, 0], () => round(46, 36, '#2a2a30'), { base: true }),
      { board: 0 },
      SP('spl', 'Динамик левый', 34, [-70, 15, 0]),
      P('lipo', 'Li-Po аккумулятор', '🔋', [36, 20], [-70, 5, -30], () => { const g = G(); add(g, box(34, 6, 18, { side: '#d8b820', top: '#e8c830' })); return g; }),
      P('top', 'Заглушка чашки', '▭', [100, 100], [-70, 36, 0], () => roundLid(46, 5, '#3a3a44'), { cover: true }),
      P('cupR', 'Правая чашка', '🎧', [100, 100], [70, 0, 0], () => round(46, 36, '#2a2a30')),
      SP('spr', 'Динамик правый', 34, [70, 5, 0]),
      P('band', 'Оголовье', '⌒', [160, 100], [0, 36, 0], () => { const g = G(); const n = 16; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n, x = -Math.cos(a) * 70, y = Math.sin(a) * 84, th = Math.atan2(Math.cos(a) * 84, Math.sin(a) * 70) * 180 / Math.PI; add(g, box(20, 5, 16, { side: '#4a4a54', top: '#5a5a66' }), x, y, 0, 0, -th); } return g; }),
      P('pad', 'Амбушюры', '◯', [100, 100], [-70, 41, 0], () => { const g = G(); add(g, cyl(44, 4, 20, { side: '#8a6a50', top: false, open: true, inner: '#5a4030', alpha: 0 })); return g; }, { hidden: true })
    ]
  };
  BP.headphones.parts = BP.headphones.parts.filter((q) => q.id !== 'pad');
  // ---------- по фотографиям разборки: места и способ крепления взяты с фото ----------
  const headAt = (g, x, y, z, r) => { g.appendChild(at(cyl(r || 3.4, 1.8, 10, { side: '#8a909c', top: '#c0c6d0', topHtml: '<i class="w3slot"></i>' }), x, y, z)); return g; };
  const boss = (g, x, z, h, r) => { g.appendChild(at(cyl(r || 6, h, 12, { side: '#cfcabb', top: '#2a2622' }), x, 6, z)); return g; };
  const vibro = () => { const g = cyl(15, 12, 14, { side: '#8a909c', top: '#a8aeba' }); add(g, box(14, 6, 9, { side: '#2a2a30', top: '#3a3a44' }), 4, 12, 0); add(g, cyl(3, 3, 8, { side: '#bbb', top: '#ddd' }), 0, 12, 0); return g; };
  // ===== Миксер (фото 13: корпус на трёх винтах в бобышках, мотор в раме, червяк, клеммная колодка на 2 винтах) =====
  BP.mixer = {
    zone: [240, 130], screws: [[-78, 54, -27], [104, 54, 0], [-85, 54, 26]], board: { asm: [-10, 6, -30], bs: 0.5, dz: 56 },
    parts: [
      P('bot', 'Корпус', '▭', [240, 130], [0, 0, 0], () => { const g = tray(240, 130, 46, '#d8d4c8'); [[-78, -27], [104, 0], [-85, 26]].forEach(([x, z]) => boss(g, x, z, 40, 7)); const tb = G(); add(tb, box(36, 8, 14, { side: '#e6e2d4', top: '#f4f0e2' })); headAt(tb, -9, 8, 0); headAt(tb, 9, 8, 0); add(g, tb, -92, 6, 48); return g; }, { base: true }),
      { board: 0 },
      MOT('m1', 'Мотор левого венчика', [70, 6, -26], 36), MOT('m2', 'Мотор правого венчика', [70, 6, 26], 36),
      P('wg', 'Червячный вал', '⚙', [60, 12], [20, 6, 0], () => { const g = G(); add(g, hl(cyl(3, 48, 8, { side: '#9aa0ac', top: '#ccc' }), 48, 16)); for (let i = 0; i < 8; i++) add(g, cyl(4.4, 2, 10, { side: '#7a808c', top: '#9aa0ac' }), -22 + i * 6, 16, 0); return g; }),
      P('top', 'Верхняя крышка', '▭', [240, 130], [0, 46, 0], () => plate(240, 130, 6, '#c82a2a', '#e03a3a'), { cover: true }),
      P('hnd', 'Ручка', '✋', [90, 40], [-60, 52, 0], () => { const g = G(); add(g, box(90, 40, 36, { side: '#c82a2a', top: '#e03a3a' })); add(g, box(60, 22, 38, { side: '#222', top: '#222' }), 0, 8, 0); return g; }),
      P('bt1', 'Венчик левый', '🥄', [40, 90], [70, -34, -26], (ctx) => { const g = G(); const b = G(); add(b, cyl(1.6, 70, 6, { side: '#d6dae2', top: '#eee' }), 0, 0, 0); for (let i = 0; i < 3; i++) add(b, cyl(13, 1.4, 14, { side: '#d6dae2', top: false, open: true, inner: '#aaa', alpha: 0 }), 0, i * 9 + 4, 0); g.appendChild(spin(ctx, b, 'y')); return g; }),
      P('bt2', 'Венчик правый', '🥄', [40, 90], [70, -34, 26], (ctx) => { const g = G(); const b = G(); add(b, cyl(1.6, 70, 6, { side: '#d6dae2', top: '#eee' }), 0, 0, 0); for (let i = 0; i < 3; i++) add(b, cyl(13, 1.4, 14, { side: '#d6dae2', top: false, open: true, inner: '#aaa', alpha: 0 }), 0, i * 9 + 4, 0); g.appendChild(spin(ctx, b, 'y')); return g; })
    ]
  };
  BP.mixer.parts.forEach((q) => { if (q.id === 'bt1' || q.id === 'bt2') q.asm[1] = 52; });
  // ===== Электрочайник =====
  BP.kettle = {
    tall: 70, zone: [190, 190], screws: [[-56, 42, 0], [56, 42, 0], [0, 42, -56], [0, 42, 56]], board: { asm: [0, 5, -30], bs: 0.45, dz: 62 },
    parts: [
      P('bot', 'Силовая база', '⬤', [170, 170], [0, 0, 0], () => { const g = round(85, 36, '#222428'); add(g, cyl(16, 3, 16, { side: '#16171a', top: '#2a2c32' }), 0, 36, 0); return g; }, { base: true }),
      { board: 0 },
      P('top', 'Крышка подставки', '▭', [170, 170], [0, 36, 0], () => roundLid(85, 6, '#2c2e34'), { cover: true }),
      P('jug', 'Колба чайника', '🫖', [150, 150], [0, 42, 0], () => jug(70, 170, '#c8ccd4', 0, '#6ab0e8')),
      P('heat', 'Нагревательная плита', '♨', [130, 130], [0, 47, 0], (ctx) => { const g = G(); add(g, cyl(58, 3, 20, { side: '#8a8f99', top: '#a8adb8' })); add(g, cyl(12, 5, 12, { side: '#c8a050', top: '#d8b060' }), 0, 3, 0); g.appendChild(at(glowFace(ctx, 150, 150, 'translate3d(0,-4px,0) rotateX(90deg)', radial('#ff7a1c'), 'lamp'), 0, 0, 0)); return g; }),
      P('thermo', 'Термостат', '⏚', [26, 36], [-70, 47, 0], () => { const g = G(); add(g, box(24, 14, 30, { side: '#16171a', top: '#26282e' })); add(g, box(16, 3, 6, { side: '#e0c020', top: '#f0d030' }), 0, 14, 0); headAt(g, 0, 14, -11); headAt(g, 0, 14, 11); return g; }),
      P('fuse', 'Термопредохранитель', '⏚', [30, 30], [64, 47, 0], () => { const g = cyl(7, 12, 10, { side: '#c8a050', top: '#d8b060' }); return g; }),
      P('lid', 'Крышка чайника', '◖', [150, 150], [0, 212, 0], () => { const g = cyl(72, 8, 20, { side: '#222428', top: '#2c2e34' }); add(g, cyl(10, 10, 10, { side: '#c82a2a', top: '#e03a3a' }), 0, 8, 0); return g; }),
      P('handle', 'Ручка', '✋', [30, 100], [86, 60, 0], () => { const g = G(); add(g, box(16, 120, 24, { side: '#222428', top: '#2c2e34' }), 0, 0, 0); add(g, box(30, 14, 24, { side: '#222428', top: '#2c2e34' }), -10, 120, 0); [30, 60, 90].forEach((y) => { const h = at(cyl(3.2, 2, 10, { side: '#8a909c', top: '#c0c6d0', topHtml: '<i class="w3slot"></i>' }), 9, y, 0, 0, -90); g.appendChild(h); }); return g; })
    ]
  };
  // ===== Кухонные весы =====
  BP.scales = {
    zone: [260, 190], screws: [[0, 36, -67], [-70, 36, -30], [61, 36, -28], [2, 36, 37], [-80, 36, 62]], board: { asm: [-66, 6, 24], bs: 0.5 },
    parts: [
      P('bot', 'Корпус', '▭', [260, 190], [0, 0, 0], () => { const g = tray(260, 190, 26, '#e8e4d8'); [[0, -67], [-70, -30], [61, -28], [2, 37], [-80, 62]].forEach(([x, z]) => boss(g, x, z, 20, 6)); return g; }, { base: true }),
      { board: 0 },
      P('cell', 'Датчик веса (тензодатчик)', '⚖', [120, 30], [50, 6, 0], () => { const g = G(); add(g, box(110, 14, 26, { side: '#c8ccd4', top: '#dde' })); add(g, box(20, 1, 12, { side: '#d83030', top: '#e04040' }), 0, 14, 0); [-46, -34, 34, 46].forEach((x) => headAt(g, x, 14, 0, 3)); return g; }),
      BATT('bat', [60, 6, -60], 2, '#c8a000', 9),
      SCR('lcd', 'Дисплей', 110, 46, [-50, 28, 0]),
      P('top', 'Верхняя панель', '▭', [260, 190], [0, 26, 0], () => holes(260, 190, 10, '#d8d4c8', [[-50, 58]], 56), { cover: true }),
    ]
  };
  // ===== Будильник =====
  BP.clock = {
    zone: [210, 210], screws: SC4(84, 84, 56), board: { asm: [0, 6, -44], bs: 0.5, dz: 58 },
    parts: [
      P('bot', 'Корпус', '▭', [210, 210], [0, 0, 0], () => tray(210, 210, 46, '#c8302a'), { base: true }),
      { board: 0 },
      P('buz', 'Звонок-зуммер', '🔔', [36, 36], [70, 6, 60], () => { const g = cyl(13, 12, 12, { side: '#222', top: '#333' }); return g; }),
      SCR('lcd', 'Дисплей', 130, 60, [0, 28, 0]),
      P('top', 'Передняя панель', '▭', [210, 210], [0, 46, 0], () => holes(210, 210, 10, '#e03a34', [[0, 70]], 70), { cover: true }),
      P('bl', 'Колокольчик левый', '🔔', [60, 60], [-50, 56, -70], () => dome(26, 24, 14, { side: '#d8b84a', top: '#f0cc5a' })),
      P('br', 'Колокольчик правый', '🔔', [60, 60], [50, 56, -70], () => dome(26, 24, 14, { side: '#d8b84a', top: '#f0cc5a' })),
      P('ham', 'Молоточек', '🔨', [20, 40], [0, 56, -70], () => { const g = G(); add(g, cyl(2, 36, 6, { side: '#999', top: '#bbb' })); add(g, cyl(5, 8, 8, { side: '#aaa', top: '#ccc' }), 0, 36, 0); return g; })
    ]
  };
  // ===== Аудиоколонка =====
  BP.speaker = {
    // По фото 61 и 68: тканевая панель просто снимается (без винтов), плата держится на 3 винтах,
    // динамик на квадратном фланце с 4 винтами, овальный пассивный излучатель, аккумулятор на пенопластовой прокладке.
    thread: { parts: ['sleeve'], spin: false, dist: 120 },
    zone: [340, 230], screws: [[-28, 11, -70], [68, 11, -70], [68, 11, -30]], board: { asm: [20, 6, -50], bs: 0.5, dz: 60 },
    parts: [
      P('bot', 'Корпус', '▭', [340, 230], [0, 0, 0], () => tray(340, 230, 60, '#1c1c20'), { base: true }),
      { board: 0 },
      P('woof', 'Широкополосный динамик', '🔊', [112, 112], [-100, 6, 40], () => { const g = G(); add(g, box(112, 4, 112, { side: '#24242a', top: '#2c2c34' })); add(g, speakerUnit(48), 0, 4, 0); [[-50, -50], [50, -50], [-50, 50], [50, 50]].forEach(([x, z]) => headAt(g, x, 4, z, 4)); return g; }),
      P('tw', 'Высокочастотный динамик', '🔊', [56, 56], [110, 6, 40], () => { const g = G(); add(g, box(56, 4, 56, { side: '#24242a', top: '#2c2c34' })); add(g, speakerUnit(22), 0, 4, 0); [[-24, -24], [24, -24], [-24, 24], [24, 24]].forEach(([x, z]) => headAt(g, x, 4, z, 3)); return g; }),
      P('rad', 'Пассивный излучатель', '⬭', [110, 60], [-105, 6, -60], () => { const g = G(); add(g, box(110, 6, 60, { side: '#2a2a30', top: '#33333a' })); add(g, box(94, 4, 44, { side: '#16161a', top: '#202026' }), 0, 6, 0); return g; }),
      P('li', 'Li-Ion аккумулятор', '🔋', [90, 40], [105, 6, 85], () => { const g = G(); add(g, box(86, 4, 36, { side: '#2a2a30', top: '#2a2a30' })); add(g, box(80, 14, 30, { side: '#3a5a9a', top: '#4a6ab0' }), 0, 4, 0); return g; }),
      P('sleeve', 'Тканевая панель', '▭', [340, 230], [0, 60, 0], () => { const g = holes(340, 230, 10, '#2a2a30', [[-100, 60], [100, 32]], 124, WEAVE('#3a3a44')); return g; }, { cover: true }),
      P('ring', 'Светящееся кольцо', '◯', [150, 150], [100, 70, 0], (ctx) => { const g = cyl(30, 2, 20, { side: '#5a3a8a', top: false, open: true, inner: '#333', alpha: 0 }); g.appendChild(at(glowFace(ctx, 90, 90, 'translate3d(0,-3px,0) rotateX(90deg)', radial('#9a6aff'), 'led'), 0, 0, 0)); return g; })
    ]
  };
  // ===== Игровая приставка =====
  BP.console = {
    // фото 65: белая наружная панель снимается без винтов (защёлки), дальше экраны и платы на винтах
    thread: { parts: ['top'], spin: false, dist: 150 },
    zone: [300, 240], screws: [[-132, 10, -98], [-48, 10, -98], [-132, 10, -62], [-48, 10, -62]], board: { asm: [-90, 6, -80], bs: 0.45, dz: 52 },
    parts: [
      P('bot', 'Корпус', '▭', [300, 240], [0, 0, 0], () => tray(300, 240, 46, '#e8e8ec'), { base: true }),
      { board: 0 },
      P('drv', 'Привод диска', '💿', [140, 130], [60, 6, -20], (ctx) => { const g = G(); add(g, box(140, 20, 130, { side: '#5a5f68', top: '#6a6f78' })); add(g, spin(ctx, cdDisc(ctx), 'y'), 0, 22, 0); return g; }),
      FAN('fan', 'Вентилятор охлаждения', 38, [-60, 6, 70]),
      P('hs', 'Радиатор', '▦', [80, 60], [20, 6, 80], () => { const g = G(); add(g, box(70, 6, 56, { side: '#8a8f99', top: '#a0a5af' })); for (let i = 0; i < 8; i++) add(g, box(2, 22, 52, { side: '#a8adb8' }), -30 + i * 8.5, 6, 0); return g; }),
      P('top', 'Съёмная панель', '▭', [300, 240], [0, 46, 0], () => { const g = plate(300, 240, 14, '#f2f2f6', '#fff'); slits(g, -120, -40, -90, 90, 9, 14); return g; }, { cover: true })
    ]
  };
  // ===== 3D-принтер =====
  BP.printer3d = {
    tall: 150, zone: [300, 270], screws: SC4(128, 118, 52), board: { asm: [-90, 6, -80], bs: 0.45, dz: 52 },
    parts: [
      P('bot', 'Основание', '▭', [300, 270], [0, 0, 0], () => tray(300, 270, 40, '#2a2d34'), { base: true }),
      { board: 0 },
      MOT('mx', 'Мотор оси X', [100, 6, -100], 36), MOT('my', 'Мотор оси Y', [100, 6, 20], 36),
      FAN('fn', 'Вентилятор обдува', 26, [100, 6, 100]),
      P('top', 'Верхняя плита', '▭', [300, 270], [0, 40, 0], () => plate(300, 270, 12, '#3a3e48', '#4a4e5a'), { cover: true }),
      P('bed', 'Нагревательный стол', '▦', [190, 190], [0, 52, 0], (ctx) => { const g = G(); add(g, box(180, 6, 180, { side: '#c8302a', top: '#8a2a24' })); add(g, box(170, 2, 170, { side: '#3a3e48', top: '#2a2e38' }), 0, 6, 0); g.appendChild(at(glowFace(ctx, 170, 170, 'translate3d(0,-8.5px,0) rotateX(90deg)', radial('#ff6a2a'), 'lamp'), 0, 0, 0)); return g; }),
      P('rl', 'Левая стойка', '▮', [20, 20], [-150, 52, -110], () => { const g = G(); add(g, box(16, 220, 16, { side: '#3a3e48', top: '#4a4e5a' })); return g; }),
      P('rr', 'Правая стойка', '▮', [20, 20], [150, 52, -110], () => { const g = G(); add(g, box(16, 220, 16, { side: '#3a3e48', top: '#4a4e5a' })); return g; }),
      P('gan', 'Портал с экструдером', '🖨', [330, 60], [0, 200, -110], (ctx) => { const g = G(); add(g, box(284, 14, 18, { side: '#3a3e48', top: '#4a4e5a' })); add(g, box(46, 40, 34, { side: '#2a4a8a', top: '#3a5aa8' }), 20, -26, 14); add(g, cone(10, 2, 14, 10, { side: '#d8a020', top: '#e8b030' }), 20, -40, 14); return g; })
    ]
  };
  // ===== «Своя» мелочь: у устройств без чертежа остаётся запасной вариант =====

  // ---------- соединения: шлейфы между платами и провода к деталям ----------
  // Шлейф отсоединяют, провод отпаивают; пока соединение целое, плата/деталь не вынимается.
  const WIRED = { spk: 'sound', spl: 'sound', spr: 'sound', woof: 'sound', tw: 'sound', buz: 'sound', mot: 'motor', m1: 'motor', m2: 'motor', mx: 'motor', my: 'motor', fn: 'motor', fan: 'motor', heat: 'motor', drv: 'motor', lcd: 'screen', panel: 'screen', las: 'screen', bat: 'power', vm1: 'motor', vm2: 'motor', lipo: 'power', li: 'power', sw: 'power', cord: 'power', tr: 'power', cell: 'power', led: 'power', ldr: 'power', lamp: 'power' };
  const RIBBON = new Set(['lcd', 'panel', 'las', 'drv']);
  const ROLE_RE = { sound: /звук|усилит|тюнер/i, motor: /мотор|привод|охлажд|силов|нагрев|лентопрот|управл/i, screen: /экран|подсвет|панел|вход|лазер/i, power: /питан|датчик/i };
  function links(key, boards) {
    const bp = BP[key]; if (!bp) return []; const out = [], n = boards.length;
    for (let k = 0; k + 1 < n; k++) out.push({ id: 'lnB' + k, a: 'pcb' + k, b: 'pcb' + (k + 1), kind: 'ribbon', t: 'Шлейф «' + boards[k] + '» — «' + boards[k + 1] + '»', ao: [0, 4, 0], bo: [0, 4, 0] });
    bp.parts.forEach((q) => {
      if (q.board !== undefined || !WIRED[q.id]) return; const role = WIRED[q.id]; let k = boards.findIndex((nm) => ROLE_RE[role].test(nm)); if (k < 0) k = 0;
      const kind = RIBBON.has(q.id) ? 'ribbon' : 'wire';
      out.push({ id: 'lnP_' + q.id, a: 'pcb' + k, b: q.id, kind, t: (kind === 'ribbon' ? 'Шлейф: ' : 'Провода: ') + q.t.toLowerCase() + (n > 1 ? ' — плата «' + boards[k] + '»' : ''), ao: [0, 4, 0], bo: [0, Math.min(40, (q.lh || 10)), 0] });
    });
    return out;
  }
  // список деталей для «Как собрать обратно» (null — чертежа нет, используется общий)
  function list(key, boards) {
    const bp = BP[key]; if (!bp) return null; const out = [];
    bp.parts.forEach((q) => { if (q.board !== undefined) { if (q.board === 0) boards.forEach((n, k) => out.push({ id: 'pcb' + k, t: boards.length > 1 ? 'Плата «' + n + '»' : 'Плата', icon: '▦' })); } else if (!q.hidden) out.push({ id: q.id, t: q.t, icon: q.icon || '◻' }); });
    return out;
  }
  root.Workshop3DDevs = { list, links, BP, std, P, tray, frame, plate, knob, speakerUnit, grille, blades, battery, lcd, jug, motorV, heater, reel, cassette, cdDisc, lens, SC4, spin, glowFace, radial, hl, add, G };
})(window);
