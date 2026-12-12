/* Реальный вид: детали как в жизни (рисуются в тех же координатах, что и схемные символы). */
(function (root) {
  'use strict';
  const S = root.Solver;
  const BAND = ['#151515', '#7a3b12', '#d62828', '#f77f00', '#f4d03f', '#2a9d4a', '#2f6fe4', '#8a4fd0', '#8c8c8c', '#fafafa'];
  const GOLD = '#d4af37', SILVER = '#c0c0c0';

  // цветные полоски резистора (4 полоски, допуск 5%)
  function resBands(v) {
    v = Math.max(0.01, Number(v) || 0.01);
    let e = Math.floor(Math.log10(v)) - 1, m = Math.round(v / Math.pow(10, e));
    if (m >= 100) { m = Math.round(m / 10); e++; }
    e = Math.max(-2, Math.min(9, e));
    const mult = e === -1 ? GOLD : e === -2 ? SILVER : BAND[e];
    return [BAND[Math.min(9, Math.floor(m / 10))], BAND[m % 10], mult, GOLD];
  }

  // скруглённая ломаная
  function roundPath(pts, r) {
    if (pts.length < 3) return 'M' + pts.map((p) => `${p.x} ${p.y}`).join('L');
    let d = `M${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      const l1 = Math.hypot(b.x - a.x, b.y - a.y) || 1, l2 = Math.hypot(c.x - b.x, c.y - b.y) || 1;
      const k1 = Math.min(r, l1 / 2), k2 = Math.min(r, l2 / 2);
      d += `L${b.x + (a.x - b.x) / l1 * k1} ${b.y + (a.y - b.y) / l1 * k1}Q${b.x} ${b.y} ${b.x + (c.x - b.x) / l2 * k2} ${b.y + (c.y - b.y) / l2 * k2}`;
    }
    const e = pts[pts.length - 1];
    return d + `L${e.x} ${e.y}`;
  }

  // цвет каждого провода: «+» источника — красный, «−»/земля — чёрный, остальные узлы — разные цвета
  const PALETTE = ['#f2b51d', '#2fa36b', '#3d8bfd', '#f2762c', '#9a63e0', '#17b3c4', '#e868b0'];
  function wireColors(state) {
    const parent = new Map();
    const k = (id, p) => id + ':' + p;
    const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
    state.items.forEach((it) => S.TYPES[it.type].pins.forEach((_, i) => parent.set(k(it.id, i), k(it.id, i))));
    state.wires.forEach((w) => { const a = k(w.a, w.ai), b = k(w.b, w.bi); if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b)); });
    const plus = new Set(), minus = new Set();
    state.items.forEach((it) => {
      if (S.isSource(it)) { plus.add(find(k(it.id, 0))); minus.add(find(k(it.id, 1))); }
      if (it.type === 'ground') minus.add(find(k(it.id, 0)));
    });
    const out = new Map(), seen = new Map();
    state.wires.forEach((w) => {
      const r = find(k(w.a, w.ai));
      if (plus.has(r)) return out.set(w.id, '#e5384a');
      if (minus.has(r)) return out.set(w.id, '#464240');
      if (!seen.has(r)) seen.set(r, seen.size);
      out.set(w.id, PALETTE[seen.get(r) % PALETTE.length]);
    });
    return out;
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16), c = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
    return `rgb(${c(16)},${c(8)},${c(0)})`;
  }

  const defs = () => (root.RealParts ? root.RealParts.defs() : '') + `<filter id="shd" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="1.5" dy="3" stdDeviation="2" flood-color="#000000" flood-opacity=".35"/></filter>
    <filter id="spr-dim"><feColorMatrix type="matrix" values=".45 0 0 0 0  0 .45 0 0 0  0 0 .45 0 0  0 0 0 1 0"/></filter><filter id="spr-warm"><feColorMatrix type="matrix" values="1.1 0 0 0 .05  0 1.05 0 0 .04  0 0 .85 0 0  0 0 0 1 0"/></filter><filter id="spr-blue"><feColorMatrix type="hueRotate" values="215"/></filter><filter id="spr-bluedim"><feColorMatrix type="hueRotate" values="215"/><feColorMatrix type="matrix" values=".45 0 0 0 0  0 .45 0 0 0  0 0 .45 0 0  0 0 0 1 0"/></filter>
    <linearGradient id="gBeige" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1d9a8"/><stop offset=".55" stop-color="#d9b98a"/><stop offset="1" stop-color="#b8936a"/></linearGradient>
    <linearGradient id="gBat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4f78"/><stop offset="1" stop-color="#332d29"/></linearGradient>
    <linearGradient id="gCap" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a63b8"/><stop offset=".4" stop-color="#4b86d8"/><stop offset="1" stop-color="#58473b"/></linearGradient>
    <linearGradient id="gMetal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3f5f9"/><stop offset=".5" stop-color="#b9c0cc"/><stop offset="1" stop-color="#8b93a1"/></linearGradient>`;

  /** it, c — как в app.js; возвращает SVG в локальных координатах компонента */
  // «солнце» над фоторезистором и «пламя/лёд» над терморезистором (анимируются в animateFx по классам fx-ray и fx-flame)
  function sunSvg(l, cx, cy) {
    const r = 5 + 6 * l, rays = Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 4, r1 = r + 3, r2 = r + 5 + 8 * l; return `<line class="fx-ray" data-k="${k}" data-o="${(0.25 + 0.75 * l).toFixed(2)}" x1="${(cx + r1 * Math.cos(a)).toFixed(1)}" y1="${(cy + r1 * Math.sin(a)).toFixed(1)}" x2="${(cx + r2 * Math.cos(a)).toFixed(1)}" y2="${(cy + r2 * Math.sin(a)).toFixed(1)}" stroke="#ffd166" stroke-width="2.4" stroke-linecap="round"/>`; }).join('');
    return `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="#ffd166" opacity="${(0.35 + 0.65 * l).toFixed(2)}"/>` + rays;
  }
  function tempMark(t, cx, cy) { // t в °C
    if (t >= 55) { const k = Math.min(1.6, 0.7 + (t - 55) / 45); return `<g class="fx-flame" data-x="${cx}" data-y="${cy + 10}" data-k="${k.toFixed(2)}"><path d="M0 0C-9-8-6-18 0-28C2-20 10-16 7-6C5-2 2 0 0 0Z" fill="#ff7a3d"/><path d="M0 0C-4-4-3-10 0-15C2-11 5-8 3-3C2-1 1 0 0 0Z" fill="#ffd166"/></g>`; }
    if (t <= 5) return `<text x="${cx}" y="${cy + 6}" text-anchor="middle" font-size="20" fill="#9fd6ff">❄</text>`;
    return '';
  }

  function symbolFlat(it, c) {
    const flip = !!it.flip;
    const T = (x, y, str, size, fill, anchor, extra) => `<g transform="translate(${x} ${y})${flip ? ' scale(-1,1)' : ''}${extra || ''}"><text fill="${fill || '#ffffff'}" font-size="${size || 10}" font-weight="700" text-anchor="${anchor || 'middle'}">${str}</text></g>`;
    const wire = (d, col) => `<path d="${d}" stroke="#6b7384" stroke-width="4.6" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${col || '#e6eaf1'}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    const lead = (d) => wire(d);
    const CHAR = '<ellipse rx="17" ry="12" fill="#17110d" opacity=".82"/><path d="M-11-4l6 5-3 6M7-8l-4 8 6 4" stroke="#6b4426" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="-3" cy="2" r="2" fill="#ff6a2b" opacity=".8"/><g class="smoke" pointer-events="none"><circle cx="-5" cy="-14" r="3.2" fill="#c9c2bb"><animate attributeName="cy" from="-14" to="-48" dur="2.4s" begin="0s" repeatCount="indefinite"/><animate attributeName="r" from="2.5" to="8" dur="2.4s" begin="0s" repeatCount="indefinite"/><animate attributeName="opacity" from=".55" to="0" dur="2.4s" begin="0s" repeatCount="indefinite"/></circle><circle cx="3" cy="-14" r="3.2" fill="#c9c2bb"><animate attributeName="cy" from="-14" to="-48" dur="2.4s" begin="0.8s" repeatCount="indefinite"/><animate attributeName="r" from="2.5" to="8" dur="2.4s" begin="0.8s" repeatCount="indefinite"/><animate attributeName="opacity" from=".55" to="0" dur="2.4s" begin="0.8s" repeatCount="indefinite"/></circle><circle cx="-1" cy="-14" r="3.2" fill="#c9c2bb"><animate attributeName="cy" from="-14" to="-48" dur="2.4s" begin="1.6s" repeatCount="indefinite"/><animate attributeName="r" from="2.5" to="8" dur="2.4s" begin="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" from=".55" to="0" dur="2.4s" begin="1.6s" repeatCount="indefinite"/></circle></g>';
    const burnt = c && c.burnt ? CHAR : '';
    let s = '';
    switch (it.type) {
      case 'resistor': {
        const bd = resBands(it.value), hot = c && c.burnt, heat = c && c.power ? Math.max(0, Math.min(1, (c.power - 0.08) / 0.15)) : 0;
        s = lead('M-50 0H-24M24 0H50') + `<g filter="url(#shd)"><rect x="-24" y="-6" width="48" height="12" rx="6" fill="url(#gBeige)" stroke="#8a6a44" stroke-width="1"/>` +
          [-13, -7, -1].map((x, i) => `<rect x="${x}" y="-6" width="3.4" height="12" fill="${bd[i]}"/>`).join('') + `<rect x="12" y="-6" width="3.4" height="12" fill="${bd[3]}"/></g>` +
          (hot ? CHAR : (heat > 0.05 ? `<ellipse rx="26" ry="11" fill="#ff5a2b" opacity="${(0.15 + 0.5 * heat).toFixed(2)}"/>` : ''));
        break;
      }
      case 'battery':
        s = lead('M-50 0H-34M34 0H50') + `<g filter="url(#shd)"><rect x="-38" y="-5" width="6" height="10" rx="2" fill="#e5384a"/><rect x="32" y="-5" width="6" height="10" rx="2" fill="#343230"/>` +
          `<rect x="-34" y="-20" width="68" height="40" rx="7" fill="url(#gBat)" stroke="#1c1816" stroke-width="1.5"/><rect x="-34" y="-20" width="20" height="40" rx="7" fill="#e0a43a"/><rect x="-22" y="-20" width="8" height="40" fill="#e0a43a"/></g>` +
          T(-24, 5, '+', 16, '#7a1f2a') + T(10, 3, esc(it.value + ' В'), 13, '#ffffff') + T(26, 15, '−', 11, '#9fb3d3');
        break;
      case 'switch':
        s = lead('M-50 0H-24M24 0H50') + `<g filter="url(#shd)"><rect x="-36" y="-9" width="72" height="18" rx="4" fill="#9b6b3e" stroke="#5e3f20" stroke-width="1.5"/></g>` +
          `<circle cx="-24" cy="0" r="6" fill="${GOLD}" stroke="#7a5a1a"/><circle cx="24" cy="0" r="6" fill="${GOLD}" stroke="#7a5a1a"/><path d="M-27 0H-21M27 0H21" stroke="#7a5a1a" stroke-width="1.5"/>` +
          (it.on
            ? `<path d="M-24 0H24" stroke="#8b4a1b" stroke-width="7" stroke-linecap="round"/><path d="M-24 0H24" stroke="#d98a3a" stroke-width="4" stroke-linecap="round"/><rect x="-6" y="-12" width="12" height="9" rx="3" fill="#343230"/>` + T(0, 24, 'ВКЛ', 9, '#2f9e74')
            : `<path d="M-24 0L12-26" stroke="#8b4a1b" stroke-width="7" stroke-linecap="round"/><path d="M-24 0L12-26" stroke="#d98a3a" stroke-width="4" stroke-linecap="round"/><circle cx="14" cy="-28" r="6" fill="#343230"/>` + T(0, 24, 'ВЫКЛ', 9, '#c4515e'));
        break;
      case 'lamp': {
        const b = c ? c.brightness : 0, on = b > 0.02, k = Math.min(1, Math.sqrt(b));
        s = lead('M-50 0H-22Q-12 0 -9 18M50 0H22Q12 0 9 18') + (on ? `<circle cy="-4" r="${26 + 14 * k}" fill="url(#gl-lamp)" opacity="${Math.min(1, 0.35 + k)}"/>` : '') +
          `<g filter="url(#shd)"><rect x="-11" y="12" width="22" height="13" rx="3" fill="url(#gMetal)" stroke="#6b7384"/><path d="M-11 17H11M-11 21H11" stroke="#6b7384" stroke-width="1"/>` +
          `<circle cy="-4" r="19" fill="${on ? '#fff3c0' : '#e8f1f8'}" fill-opacity="${on ? 0.95 : 0.45}" stroke="#9fb4c9" stroke-width="1.5"/></g>` +
          `<path d="M-6 12V0M6 12V0" stroke="#7b8494" stroke-width="1.5"/><path d="M-6 0Q-5-9-3-4T0-4T3-4T6 0" stroke="${on ? '#ff9f1c' : '#8a8f99'}" stroke-width="${on ? 2.4 : 1.6}" fill="none"/>` +
          `<path d="M-12-14Q-8-20 0-21" stroke="#ffffff" stroke-width="2" fill="none" opacity=".7" stroke-linecap="round"/>` + (c && c.burnt ? CHAR : '');
        break;
      }
      case 'motor': {
        const sp = c ? c.speed || 0 : 0, blades = Array.from({ length: 7 }, (_, i) => `<path transform="rotate(${i * 360 / 7})" d="M0 0C4-5 14-22 8-24C0-26-8-14 0 0Z" fill="#7c8da8" stroke="#534e4a" stroke-width="1"/>`).join('');
        s = lead('M-50 0H-30M50 0H30') + `<g filter="url(#shd)"><rect x="-30" y="-30" width="60" height="60" rx="9" fill="#383533" stroke="#1a1614" stroke-width="1.5"/><circle r="26" fill="#252220" stroke="#475068"/>` +
          `<circle cx="-24" cy="-24" r="2.5" fill="#1a1614"/><circle cx="24" cy="-24" r="2.5" fill="#1a1614"/><circle cx="-24" cy="24" r="2.5" fill="#1a1614"/><circle cx="24" cy="24" r="2.5" fill="#1a1614"/></g>` +
          `<g class="fan-rot" data-id="${it.id}" data-speed="${sp.toFixed(3)}">${blades}</g><circle r="6" fill="#d0d6e2" stroke="#534e4a"/>` +
          (c && c.burnt ? CHAR : '');
        break;
      }
      case 'buzzer': {
        const snd = c ? c.sound || 0 : 0;
        s = lead('M-50 0H-20M50 0H20') + (snd > 0.02 ? [0, 1, 2].map((k) => `<path class="fx-wave" data-k="${k}" d="M${24 + k * 8} -${8 + k * 5}Q${30 + k * 8} 0 ${24 + k * 8} ${8 + k * 5}" stroke="#ffd166" stroke-width="2.5" fill="none" stroke-linecap="round"/>`).join('') : '') +
          `<g filter="url(#shd)"><circle r="21" fill="#2a2827" stroke="#121111" stroke-width="1.5"/><circle r="16" fill="none" stroke="#454240"/><circle r="3.5" fill="#0e0d0d"/></g>` +
          T(-12, -6, '+', 12, '#ff9aa5')  + (c && c.burnt ? CHAR : '');
        break;
      }
      case 'led': {
        const col = (S.LED_COLORS[it.color] || S.LED_COLORS.red).hex, on = c && c.on, br = c && c.brightness !== undefined ? c.brightness : 1;
        s = lead('M-50 0H-22Q-6 0 -5 12M50 0H22Q6 0 5 12') + (on ? `<circle cy="-8" r="${28 + 14 * br}" fill="url(#gl-${it.color})" opacity="${0.45 + 0.55 * br}"/>` : '') +
          `<g filter="url(#shd)"><path d="M-12 8V-8A12 12 0 0 1 12-8V8Z" fill="${col}" fill-opacity="${on ? 0.95 : 0.55}" stroke="${shade(col, 0.6)}" stroke-width="1.5"/><rect x="-15" y="6" width="30" height="4" rx="1.5" fill="${col}" fill-opacity=".8" stroke="${shade(col, 0.6)}"/></g>` +
          `<path d="M-6 6V-6M6 6V-6" stroke="#ffffff" stroke-opacity=".5" stroke-width="1.5"/><path d="M-7-10Q-6-15-1-16" stroke="#ffffff" stroke-width="2" fill="none" opacity=".7" stroke-linecap="round"/><path d="M12 -4V8" stroke="#ffffff" stroke-opacity=".0"/>` + burnt;
        break;
      }
      case 'diode':
        s = lead('M-50 0H-16M16 0H50') + `<g filter="url(#shd)"><rect x="-16" y="-6" width="32" height="12" rx="3" fill="#2a2827" stroke="#111010"/><rect x="9" y="-6" width="5" height="12" fill="${c && c.on ? '#e8f4ff' : '#c9ced6'}"/></g>` + burnt;
        break;
      case 'zener':
        s = lead('M-50 0H-17M17 0H50') + `<g filter="url(#shd)"><rect x="-17" y="-6" width="34" height="12" rx="6" fill="#c98a4b" fill-opacity=".9" stroke="#6b4423"/><rect x="9" y="-6" width="4" height="12" fill="#1f1e1e"/></g>` + T(-3, 3, 'Z', 8, '#3a2412') + burnt;
        break;
      case 'pot': {
        const ang = ((it.pos === undefined ? 0.5 : it.pos) * 270 - 135 - 90) * (it.flip ? -1 : 1);
        s = lead('M-50 0H-22M22 0H50M0-30V-20') + `<g filter="url(#shd)"><rect x="-24" y="-22" width="48" height="44" rx="5" fill="#2b5fb4" stroke="#4d3f35" stroke-width="1.5"/></g>` +
          `<circle r="14" fill="url(#gMetal)" stroke="#6b7384"/><g transform="rotate(${ang})"><rect x="-12" y="-2.2" width="24" height="4.4" rx="1.5" fill="#4a4745"/></g>` +
          `<circle cx="-18" cy="-16" r="2" fill="#d9a441"/><circle cx="18" cy="-16" r="2" fill="#d9a441"/>`;
        break;
      }
      case 'ldr': {
        const l = it.light === undefined ? 0.5 : it.light;
        const sun = sunSvg(l, -30, -30);
        s = lead('M-50 0H-14M14 0H50') + `<g filter="url(#shd)"><circle r="19" fill="#c4753a" stroke="#6b3d1c" stroke-width="2"/></g><circle r="15" fill="#d99a58"/>` +
          '<path d="M-11-6H11M11-6V-2H-11V2H11V6H-11" stroke="#7a4a1f" stroke-width="2.4" fill="none" stroke-linejoin="round"/>' +
          sun;
        break;
      }
      case 'ntc': {
        const tt = Number.isFinite(it.temp) ? it.temp : 25, hue = Math.round(210 - 210 * Math.max(0, Math.min(1, (tt + 20) / 120)));
        s = lead('M-50 0H-8Q-8 0 -6 12M50 0H8Q8 0 6 12') + tempMark(tt, 26, -22) + `<g filter="url(#shd)"><path d="M0-22C14-22 16 4 8 10H-8C-16 4-14-22 0-22Z" fill="hsl(${hue},70%,45%)" stroke="#4f4137" stroke-width="1.5"/></g><path d="M-6-14Q-8-4-5 2" stroke="#ffffff" stroke-width="2.2" fill="none" opacity=".6" stroke-linecap="round"/>` + T(0, 3, 't°', 9, '#ffffff');
        break;
      }
      case 'voltmeter': {
        const val = c ? Math.abs(c.v) : 0;
        s = wire('M-50 0H-26', '#e5384a') + wire('M26 0H50', '#464240') + `<g filter="url(#shd)"><rect x="-26" y="-20" width="52" height="40" rx="7" fill="#f2c230" stroke="#9a7608" stroke-width="1.5"/></g>` +
          `<rect x="-21" y="-16" width="42" height="17" rx="3" fill="#b9d8a2" stroke="#4a5a3a"/>` + T(0, -3, esc(S.fmtV(val)), 11, '#1d2b17') +
          `<circle cy="10" r="5" fill="#343230"/><path d="M0 10L3-1" stroke="#ffffff" stroke-width="1.4"/>` + T(-16, 17, 'V', 8, '#5b4505') + T(16, 17, 'COM', 6, '#5b4505');
        break;
      }
      case 'capacitor': {
        s = lead('M-50 0H-20Q-7 0 -6 14M50 0H20Q7 0 6 14') + `<g filter="url(#shd)"><rect x="-14" y="-26" width="28" height="38" rx="4" fill="url(#gCap)" stroke="#3c3028" stroke-width="1.5"/></g>` +
          `<rect x="-14" y="-26" width="8" height="38" rx="3" fill="#dfe6f2" opacity=".85"/>` + [-20, -12, -4].map((y) => `<rect x="-11.5" y="${y}" width="3" height="1.6" fill="#4d4642"/>`).join('') +
          `<ellipse cy="-26" rx="14" ry="3.5" fill="#cfd6e2" stroke="#7b8494"/>` + T(5, -7, esc(it.value + 'µ'), 8, '#ffffff', 'middle', ' rotate(-90)');
        break;
      }
      case 'inductor': {
        let turns = '';
        for (let i = 0; i < 7; i++) turns += `<path d="M${-22 + i * 7} 9Q${-18 + i * 7} -12 ${-15 + i * 7} 9" stroke="#8b4a1b" stroke-width="4.6" fill="none" stroke-linecap="round"/><path d="M${-22 + i * 7} 9Q${-18 + i * 7} -12 ${-15 + i * 7} 9" stroke="#e39a4b" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
        s = lead('M-50 0H-24M24 0H50') + `<g filter="url(#shd)"><rect x="-26" y="-3" width="52" height="12" rx="3" fill="#3b3f48"/></g>` + turns;
        break;
      }
      case 'gen': {
        const wave = it.wave === 'sine' ? '<path d="M-14-4q5-12 10 0t10 0t10 0" stroke="#7dffb0" stroke-width="2" fill="none"/>' : '<path d="M-16 0V-8H-8V0H0V-8H8V0H16V-8" stroke="#7dffb0" stroke-width="2" fill="none" stroke-linejoin="round"/>';
        s = wire('M-50 0H-30', '#e5384a') + wire('M30 0H50', '#464240') + `<g filter="url(#shd)"><rect x="-30" y="-22" width="60" height="44" rx="6" fill="#504a46" stroke="#2a2623" stroke-width="1.5"/></g>` +
          `<rect x="-23" y="-17" width="46" height="20" rx="3" fill="#0b2418" stroke="#10382a"/>` + wave + `<circle cx="-12" cy="13" r="4.5" fill="${GOLD}"/><circle cx="2" cy="13" r="4.5" fill="${GOLD}"/><rect x="12" y="10" width="10" height="6" rx="1.5" fill="#cfd6e2"/>`;
        break;
      }
      case 'npn': {
        const sat = c && c.mode === 'sat', act = c && c.mode === 'act', ring = sat ? '#4bd49a' : act ? '#ffd166' : 'transparent';
        s = `<circle cx="4" r="27" fill="none" stroke="${ring}" stroke-width="2.5" opacity=".9"/>` + lead('M-50 0H-8M20-30V-6H2M20 30V6H2') +
          `<g filter="url(#shd)"><path d="M-14-17H4A17 17 0 0 1 4 17H-14Z" fill="#2a2827" stroke="#111010" stroke-width="1.5"/></g><path d="M-10-12H3" stroke="#ffffff" stroke-opacity=".18" stroke-width="2.5" stroke-linecap="round"/>` +
          T(-2, 3, 'NPN', 8, '#e6eaf1') + T(-26, -4, 'B', 8, '#4a5568') + T(34, -22, 'C', 8, '#4a5568') + T(34, 36, 'E', 8, '#4a5568') + burnt;
        break;
      }
      case 'nmos': {
        const on = c && c.on;
        s = `<circle cx="4" r="27" fill="none" stroke="${on ? '#4bd49a' : 'transparent'}" stroke-width="2.5" opacity=".9"/>` + lead('M-50 0H-14M20-30V-8M20 30V8') +
          `<g filter="url(#shd)"><rect x="22" y="-14" width="12" height="28" rx="2" fill="url(#gMetal)" stroke="#6b7384"/><circle cx="28" cy="0" r="3" fill="#4a5568"/><rect x="-16" y="-18" width="40" height="36" rx="3" fill="#2a2827" stroke="#111010" stroke-width="1.5"/></g>` +
          T(4, 3, 'N-MOS', 9, '#e6eaf1') + T(-26, -4, 'G', 8, '#4a5568') + T(34, -22, 'D', 8, '#4a5568') + T(34, 36, 'S', 8, '#4a5568') + burnt;
        break;
      }
      case 'opamp': {
        const sat = c && c.sat;
        let legs = '';
        for (const y of [-14, 14]) legs += wire(`M-50 ${y}H-26`);
        legs += wire('M26 0H50');
        for (const y of [-14, 0, 14]) if (y) legs += ''; // декоративных ножек нет — схема остаётся читаемой
        s = legs + `<g filter="url(#shd)"><rect x="-28" y="-26" width="56" height="52" rx="4" fill="#272524" stroke="${sat ? '#ffb454' : '#0e0d0d'}" stroke-width="${sat ? 3 : 1.5}"/></g>` +
          `<circle cx="-22" cy="-20" r="2.5" fill="#4a5568"/>` + T(4, -2, 'LM358', 10, '#e6eaf1') + T(4, 13, esc('±' + it.value + ' В'), 8, '#8fa1bd') + T(-20, -10, '+', 12, '#7dffb0') + T(-20, 19, '−', 12, '#ff9aa5') + T(19, -16, 'OUT', 7, '#8fa1bd') + burnt;
        break;
      }
      case 'timer555': {
        const on = c && c.on, dead = c && !c.active;
        s = wire('M0-30V-24') + wire('M0 30V24') + wire('M-50-14H-28') + wire('M-50 14H-28') + wire('M28-14H50') + wire('M28 14H50') +
          `<g filter="url(#shd)"><rect x="-28" y="-24" width="56" height="48" rx="4" fill="#272524" stroke="${on ? '#4bd49a' : '#0e0d0d'}" stroke-width="${on ? 2.5 : 1.5}"/></g><circle cx="-21" cy="-17" r="2.5" fill="#4a5568"/>` +
          T(0, -2, 'NE555', 11, '#e6eaf1') + T(0, 12, dead ? 'нет питания' : on ? 'выход: 1' : 'выход: 0', 8, dead ? '#8fa1bd' : on ? '#7dffb0' : '#ff9aa5');
        break;
      }
      case 'gate': {
        const k = it.kind || 'nand', code = { and: '74HC08', or: '74HC32', nand: '74HC00', nor: '74HC02', xor: '74HC86', not: '74HC04' }[k], hi = c && c.q;
        s = (k === 'not' ? wire('M-50 0H-26') : wire('M-50-14H-26') + wire('M-50 14H-26')) + wire('M26 0H50') +
          `<g filter="url(#shd)"><rect x="-26" y="-22" width="52" height="44" rx="4" fill="#272524" stroke="${hi ? '#4bd49a' : '#0e0d0d'}" stroke-width="${hi ? 2.5 : 1.5}"/></g><circle cx="-20" cy="-16" r="2.2" fill="#4a5568"/>` +
          T(0, -2, code, 10, '#e6eaf1') + T(0, 12, S.GATE_KINDS[k] + ' → ' + (hi ? '1' : '0'), 8, hi ? '#7dffb0' : '#8fa1bd');
        break;
      }
      case 'bar': {
        const sg = (c && c.segs) || [];
        s = wire('M-50 36H-30M-50 12H-30M-50-12H-30M-50-36H-30M50 36H30M50 12H30M50-12H30M50-36H30M0 62V46') +
          `<g filter="url(#shd)"><rect x="-30" y="-46" width="60" height="92" rx="4" fill="#191818" stroke="#090807" stroke-width="1.5"/></g>` +
          Array.from({ length: 8 }, (_, k) => { const y = 41 - k * 11, hex = k >= 7 ? '#ff4d5e' : k >= 5 ? '#ffd166' : '#4bd49a'; return `<rect x="-22" y="${y - 4}" width="44" height="8" rx="2" fill="${sg[k] ? hex : '#2c3a33'}"/>`; }).join('') + (c && c.burnt ? CHAR : '');
        break;
      }
      case 'seg7': {
        const hex = (S.LED_COLORS[it.color] || S.LED_COLORS.red).hex, sg = (c && c.segs) || [];
        const P = ['M-10-26H10', 'M13-23V-3', 'M13 3V23', 'M-10 26H10', 'M-13 3V23', 'M-13-23V-3', 'M-10 0H10'];
        s = wire('M-50-36H-30M-50-12H-30M-50 12H-30M-50 36H-30M50-36H30M50-12H30M50 12H30M50 36H30') +
          `<g filter="url(#shd)"><rect x="-30" y="-46" width="60" height="92" rx="4" fill="#191818" stroke="#090807" stroke-width="1.5"/></g><rect x="-22" y="-38" width="44" height="76" rx="2" fill="#2a1416"/>` +
          P.map((d, k) => `<path d="${d}" stroke="${sg[k] ? hex : '#4a2a2d'}" stroke-width="5" stroke-linecap="round" fill="none"/>`).join('') + (c && c.burnt ? CHAR : '');
        break;
      }
      case 'relay': {
        const on = !!(c && c.on);
        s = wire('M-50-14H-24M-50 14H-24M50 0H24M50-28H24M50 28H24') +
          `<g filter="url(#shd)"><rect x="-26" y="-34" width="52" height="68" rx="5" fill="#2a5fa8" stroke="${on ? '#ffd166' : '#453830'}" stroke-width="${on ? 2.5 : 1.5}"/></g>` +
          `<rect x="-18" y="-26" width="36" height="22" rx="2" fill="#604f43"/><path d="M-12 ${on ? 12 : 8}H12" stroke="#cfd6e4" stroke-width="3" stroke-linecap="round"/>` +
          T(0, -14, 'РЕЛЕ', 9, '#e6eaf1') + T(0, 24, on ? 'ВКЛ' : 'ВЫКЛ', 9, on ? '#ffd166' : '#a9c1e6') + (c && c.burnt ? CHAR : '');
        break;
      }
      case 'dff': {
        const hi = c && c.q;
        s = wire('M-50-14H-26') + wire('M-50 14H-26') + wire('M26-14H50') + wire('M26 14H50') +
          `<g filter="url(#shd)"><rect x="-26" y="-24" width="52" height="48" rx="4" fill="#272524" stroke="${hi ? '#4bd49a' : '#0e0d0d'}" stroke-width="${hi ? 2.5 : 1.5}"/></g><circle cx="-20" cy="-18" r="2.2" fill="#4a5568"/>` +
          T(0, -3, '74HC74', 10, '#e6eaf1') + T(0, 12, 'Q = ' + (hi ? '1' : '0'), 9, hi ? '#7dffb0' : '#8fa1bd');
        break;
      }
      case 'ground':
        s = wire('M0-30V-8') + `<g filter="url(#shd)"><rect x="-18" y="-8" width="36" height="14" rx="3" fill="#b87333" stroke="#6b3d12" stroke-width="1.5"/></g><circle cx="-9" cy="-1" r="3" fill="#6b3d12"/><circle cx="9" cy="-1" r="3" fill="#6b3d12"/>` + T(0, 3, 'GND', 7, '#3a2412') + T(0, 19, '⏚ земля', 9, '#5a6678');
        break;
    }
    return s;
  }

  // ---------- 3D-спрайты деталей (из игры «Собери схему») ----------
  const lead2 = (d) => `<path d="${d}" stroke="#6b7384" stroke-width="4.6" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#e6eaf1" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  function spriteSymbol(it, c) {
    const SP = root.RealSprites; if (!SP) return null;
    const flip = !!it.flip;
    const T = (x, y, str, size, fill, anchor, extra) => `<g transform="translate(${x} ${y})${flip ? ' scale(-1,1)' : ''}${extra || ''}"><text fill="${fill || '#ffffff'}" font-size="${size || 10}" font-weight="700" text-anchor="${anchor || 'middle'}">${str}</text></g>`;
    const CHAR = '<ellipse rx="17" ry="12" fill="#17110d" opacity=".82"/><path d="M-11-4l6 5-3 6M7-8l-4 8 6 4" stroke="#6b4426" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="-3" cy="2" r="2" fill="#ff6a2b" opacity=".8"/>';
    const burnt = c && c.burnt ? CHAR : '';
    const sh = (im) => `<g filter="url(#shd)">${im}</g>`;
    switch (it.type) {
      case 'resistor': {
        const im = SP.img('res_' + SP.fmt(it.value)); if (!im) return null;
        const hot = c && c.burnt, heat = c && c.power ? Math.max(0, Math.min(1, (c.power - 0.08) / 0.15)) : 0;
        return sh(im) + (hot ? CHAR : (heat > 0.05 ? `<ellipse rx="30" ry="11" fill="#ff5a2b" opacity="${(0.15 + 0.5 * heat).toFixed(2)}"/>` : ''));
      }
      case 'battery': {
        const k = SP.keyOf('battery', it), im = SP.img(k); if (!im) return null;
        return lead2('M-50 0H-30M30 0H50') + sh(im) + T(-31, 17, '+', 10, '#ff9aa5');
      }
      case 'switch': return sh(SP.img(it.on ? 'sw_on' : 'sw_off'));
      case 'lamp': {
        const b = c ? c.brightness : 0, on = b > 0.02, k = Math.min(1, Math.sqrt(b));
        return (on ? `<circle cy="-8" r="${28 + 16 * k}" fill="url(#gl-lamp)" opacity="${Math.min(1, 0.4 + k)}"/>` : '') + sh(SP.img(on ? 'lamp_on' : 'lamp_off', on ? ' filter="url(#spr-warm)"' : '')) + (c && c.burnt ? CHAR : '');
      }
      case 'led': {
        const col = it.color || 'red', on = c && c.on, br = c && c.brightness !== undefined ? c.brightness : 1;
        const key = col === 'green' ? 'led_g' : col === 'yellow' ? 'led_y' : 'led_r', fl = col === 'blue' ? 'url(#spr-blue)' : on ? '' : 'url(#spr-dim)';
        const hue = col === 'blue' ? (on ? '' : '') : '';
        const im = SP.img(key, fl ? ` filter="${col === 'blue' && !on ? 'url(#spr-bluedim)' : fl}"` : '');
        return (on ? `<circle cy="-12" r="${30 + 16 * br}" fill="url(#gl-${col})" opacity="${0.45 + 0.55 * br}"/>` : '') + sh(im) + burnt + hue;
      }
      case 'buzzer': {
        const snd = c ? c.sound || 0 : 0;
        return (snd > 0.02 ? [0, 1, 2].map((k) => `<path class="fx-wave" data-k="${k}" d="M${24 + k * 8} -${8 + k * 5}Q${30 + k * 8} 0 ${24 + k * 8} ${8 + k * 5}" stroke="#ffd166" stroke-width="2.5" fill="none" stroke-linecap="round"/>`).join('') : '') +
          sh(SP.img('buzz')) + T(-26, 14, '+', 11, '#ff9aa5') + burnt;
      }
      case 'diode': return sh(SP.img('dio')) + burnt;
      case 'ldr': {
        const l = it.light === undefined ? 0.5 : it.light;
        return sh(SP.img('photo')) + sunSvg(l, -30, -34);
      }
      case 'capacitor': return sh(SP.img('cap')) + T(0, 18, esc(it.value + 'µ'), 9, '#cfe0ff') + burnt;
      case 'npn': {
        const sat = c && c.mode === 'sat', act = c && c.mode === 'act', ring = sat ? '#4bd49a' : act ? '#ffd166' : 'transparent';
        return `<circle cx="4" r="29" fill="none" stroke="${ring}" stroke-width="2.5" opacity=".9"/>` + sh(SP.img('npn')) + T(-28, -6, 'B', 8, '#cfe0ff') + T(34, -24, 'C', 8, '#cfe0ff') + T(34, 38, 'E', 8, '#cfe0ff') + burnt;
      }
    }
    return null;
  }
  function symbol(it, c) {
    let r = null;
    try { r = root.RealParts ? root.RealParts.symbol(it, c) : null; } catch (e) { r = null; }
    if (r === null) { try { r = spriteSymbol(it, c); } catch (e) { r = null; } }
    return r !== null ? r : symbolFlat(it, c);
  }

  // тёмный верстак и зелёная печатная плата с золотыми контактными площадками (как в игре «Собери схему»)
  function background(W, H) {
    let pads = '', grain = '';
    for (let x = 58; x < W - 40; x += 40) for (let y = 70; y < H - 50; y += 40) pads += `<circle cx="${x}" cy="${y}" r="4.6" fill="#b88a3a" fill-opacity=".75" stroke="#5a3d0e" stroke-width=".8"/><circle cx="${x}" cy="${y}" r="1.8" fill="#0b3017"/>`;
    for (let y = 4; y < H; y += 11) grain += `<path d="M0 ${y}Q${W / 4} ${y + 3} ${W / 2} ${y}T${W} ${y}" stroke="#000000" stroke-opacity="${(0.05 + 0.05 * ((y / 11) % 3)).toFixed(2)}" stroke-width="2" fill="none"/>`;
    const mh = [[34, 30], [W - 34, 30], [34, H - 30], [W - 34, H - 30]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="#d9b24c" stroke="#7a5d14" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="5" fill="#10130f"/>`).join('');
    return `<defs><linearGradient id="rbWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2118"/><stop offset="1" stop-color="#15110d"/></linearGradient><linearGradient id="rbPcb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#26a04f"/><stop offset=".55" stop-color="#1b8240"/><stop offset="1" stop-color="#146a33"/></linearGradient></defs>` +
      `<rect width="${W}" height="${H}" fill="url(#rbWood)"/><g>${grain}</g>` +
      `<rect x="20" y="22" width="${W - 36}" height="${H - 28}" rx="14" fill="#000000" opacity=".45"/><rect x="18" y="14" width="${W - 36}" height="${H - 28}" rx="14" fill="#0e4a24"/>` +
      `<rect x="18" y="14" width="${W - 36}" height="${H - 32}" rx="14" fill="url(#rbPcb)" stroke="#5fd18a" stroke-opacity=".5" stroke-width="2"/>` +
      `<path d="M40 ${H / 2}H${W - 40}M${W / 2} 40V${H - 52}" stroke="#2e9c58" stroke-opacity=".45" stroke-width="1" stroke-dasharray="2 8"/><g>${pads}</g>${mh}` +
      `<text x="${W / 2}" y="${H - 22}" text-anchor="middle" fill="#e9f7ee" fill-opacity=".8" font-size="11">Медные дорожки платы соединяют выводы деталей · жёлтое свечение — течёт ток</text>`;
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m])); }

  const api = { sunSvg, tempMark, symbol, defs, background, wireColors, roundPath, resBands, shade };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Real = api;
})(typeof window !== 'undefined' ? window : globalThis);
