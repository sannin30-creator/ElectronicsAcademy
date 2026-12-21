(() => {
'use strict';
const S = window.Solver;
const Lessons = window.Lessons;
const sim = new window.Sim(window.Solver);
let running = true;
let simSig = '';
const { TYPES, LED_COLORS } = S;
const W = 900, H = 520, SNAP = 10, STORE = 'ea_circuit_v3';
const svg = document.getElementById('work');
const $ = (id) => document.getElementById(id);

let state = { items: [], wires: [], nextId: 1 };
let ui = { wireKind: 'trace', mode: 'schematic', deleteMode: false, sel: null, drag: null, wiring: null, pending: null, mouse: null };
let report = null;
let history = [];

const item = (id) => state.items.find((i) => i.id === id);
const pinCount = (it) => TYPES[it.type].pins.length;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const snap = (v) => Math.round(v / SNAP) * SNAP;

// ---------- состояние / история ----------
function snapshot() { return JSON.stringify(state); }
function pushHistory() { history.push(snapshot()); if (history.length > 100) history.shift(); }
function undo() {
  if (!history.length) return;
  state = JSON.parse(history.pop());
  ui.sel = null; ui.pending = null;
  recompute(); renderProps();
}
function save() { try { localStorage.setItem(STORE, snapshot()); } catch (e) { /* хранилище недоступно */ } }

function sanitize(d) {
  if (!d || !Array.isArray(d.items) || !Array.isArray(d.wires)) return null;
  const items = [];
  for (const it of d.items) {
    if (!it || !TYPES[it.type] || !Number.isFinite(+it.id)) return null;
    const o = { id: +it.id, type: it.type, x: Math.max(70, Math.min(830, +it.x || 450)), y: Math.max(60, Math.min(450, +it.y || 200)), flip: !!it.flip, rot: (((Math.round(+it.rot) || 0) % 4) + 4) % 4, ref: String(it.ref || '').slice(0, 12) };
    if (['battery', 'resistor', 'lamp', 'pot', 'zener', 'capacitor', 'inductor', 'gen', 'opamp', 'gate', 'dff', 'motor', 'relay'].includes(it.type)) o.value = Math.max(0.01, Math.min(1e7, +it.value || TYPES[it.type].defaults.value));
    if (it.type === 'battery') o.rint = Math.max(0.01, Math.min(1000, Number.isFinite(+it.rint) && it.rint !== null ? +it.rint : 0.2));
    if (it.type === 'pot') o.pos = Math.max(0, Math.min(1, Number.isFinite(+it.pos) ? +it.pos : 0.5));
    if (it.type === 'ldr') o.light = Math.max(0, Math.min(1, Number.isFinite(+it.light) ? +it.light : 0.5));
    if (it.type === 'gen') {
      o.freq = Math.max(0.1, Math.min(100000, Number.isFinite(+it.freq) ? +it.freq : 100));
      o.duty = Math.max(0.01, Math.min(0.99, Number.isFinite(+it.duty) ? +it.duty : 0.5));
      o.wave = it.wave === 'sine' ? 'sine' : 'square';
    }
    if (it.type === 'ntc') o.temp = Math.max(-40, Math.min(150, Number.isFinite(+it.temp) ? +it.temp : 25));
    if (it.type === 'gate') o.kind = S.GATE_KINDS[it.kind] ? it.kind : 'nand';
    if (it.type === 'led' || it.type === 'seg7' || it.type === 'bar') o.color = LED_COLORS[it.color] ? it.color : 'red';
    if (it.type === 'switch') o.on = !!it.on;
    items.push(o);
  }
  const ids = new Set(items.map((i) => i.id));
  const wires = d.wires.filter((w) => w && ids.has(+w.a) && ids.has(+w.b)).map((w) => ({ id: +w.id || 0, a: +w.a, ai: +w.ai | 0, b: +w.b, bi: +w.bi | 0, kind: w.kind === 'wire' ? 'wire' : 'trace', broken: !!w.broken }))
    .filter((w) => w.ai < pinCount(items.find((i) => i.id === w.a)) && w.bi < pinCount(items.find((i) => i.id === w.b)) && w.ai >= 0 && w.bi >= 0);
  wires.forEach((w, k) => { w.id = k + 1; });
  return { items, wires, nextId: Math.max(0, ...items.map((i) => i.id)) + 1 };
}

// ---------- геометрия ----------
// dir: -1 влево, 1 вправо, 0 вверх, 2 вниз
const LAYOUT = {
  ground: [[0, -30, 0]],
  pot: [[-50, 0, -1], [50, 0, 1], [0, -30, 0]],
  npn: [[-50, 0, -1], [20, -30, 0], [20, 30, 2]],
  nmos: [[-50, 0, -1], [20, -30, 0], [20, 30, 2]],
  opamp: [[-50, -14, -1], [-50, 14, -1], [50, 0, 1]],
  timer555: [[0, -30, 0], [0, 30, 2], [-50, -14, -1], [-50, 14, -1], [50, 14, 1], [50, -14, 1]],
  gate: [[-50, -14, -1], [-50, 14, -1], [50, 0, 1]],
  dff: [[-50, -14, -1], [-50, 14, -1], [50, -14, 1], [50, 14, 1]],
  bar: [[-50, 36, -1], [-50, 12, -1], [-50, -12, -1], [-50, -36, -1], [50, 36, 1], [50, 12, 1], [50, -12, 1], [50, -36, 1], [0, 62, 2]],
  seg7: [[-50, -36, -1], [-50, -12, -1], [-50, 12, -1], [-50, 36, -1], [50, -36, 1], [50, -12, 1], [50, 12, 1], [50, 36, 1]],
  relay: [[-50, -14, -1], [-50, 14, -1], [50, 0, 1], [50, -28, 1], [50, 28, 1]],
};
const SEG_PATHS = ['M-10-26H10', 'M13-23V-3', 'M13 3V23', 'M-10 26H10', 'M-13 3V23', 'M-13-23V-3', 'M-10 0H10'];
const BAR_CELL = (k) => ({ y: 41 - k * 11, hex: k >= 7 ? '#ff4d5e' : k >= 5 ? '#ffd166' : '#4bd49a' });
const MIRRORED = ['npn', 'nmos', 'opamp', 'timer555', 'gate', 'dff', 'relay', 'seg7', 'bar'];
const hiddenPin = (it, i) => it.type === 'gate' && it.kind === 'not' && i === 1; // у вентиля НЕ один вход
const ROTDIR = { '-1': 0, 0: 1, 1: 2, 2: -1 }; // поворот на 90° по часовой: влево→вверх→вправо→вниз→влево
function pinPos(it, i) {
  const L = LAYOUT[it.type];
  let x, y, dir;
  if (L) {
    let [dx, dy, d] = L[i];
    if (it.type === 'gate' && it.kind === 'not' && i === 0) dy = 0;
    if (it.flip) {
      if (it.type === 'pot' && i < 2) { dx = -dx; d = -d; }
      else if (MIRRORED.includes(it.type)) { dx = -dx; if (d === -1 || d === 1) d = -d; }
    }
    x = dx; y = dy; dir = d;
  } else {
    const side = (it.flip ? 1 - i : i) === 0 ? -1 : 1;
    x = side * 50; y = 0; dir = side;
  }
  for (let k = (it.rot | 0) & 3; k > 0; k--) { const t = x; x = -y; y = t; dir = ROTDIR[dir]; }
  return { x: it.x + x, y: it.y + y, dir };
}
// поворот изображения детали: группа rotate() + тексты внутри остаются прямыми
function rotWrap(it, inner) {
  const k = (it.rot | 0) & 3;
  if (!k) return inner;
  const a = 90 * k;
  const fixed = inner.replace(/<text\b([^>]*)>/g, (m, at) => {
    const mx = /\bx="(-?[\d.]+)"/.exec(at), my = /\by="(-?[\d.]+)"/.exec(at);
    return `<text transform="rotate(${-a}${mx || my ? ` ${mx ? mx[1] : 0} ${my ? my[1] : 0}` : ''})"${at}>`;
  });
  return `<g transform="rotate(${a})">${fixed}</g>`;
}
function wirePts(w) {
  const a = item(w.a), b = item(w.b);
  if (!a || !b) return null;
  const p = pinPos(a, w.ai), q = pinPos(b, w.bi), ST = 18;
  const VEC = { '-1': [-1, 0], 1: [1, 0], 0: [0, -1], 2: [0, 1] };
  if (ui.mode === 'real') {
    if (w.kind === 'wire') return wireCurve(p, q, w);
    // дорожка печатной платы: выход от контакта, ломаная с углами по 45° (как у настоящих плат)
    const lane = (((w.id || 0) % 4) - 1.5) * 7, vert = p.dir === 0 || p.dir === 2;
    const ps = { x: p.x + VEC[p.dir][0] * 14, y: p.y + VEC[p.dir][1] * 14 }, qs = { x: q.x + VEC[q.dir][0] * 14, y: q.y + VEC[q.dir][1] * 14 };
    let raw;
    if (vert) { const my = (ps.y + qs.y) / 2 + lane; raw = [p, ps, { x: ps.x, y: my }, { x: qs.x, y: my }, qs, q]; }
    else { const mx = (ps.x + qs.x) / 2 + lane; raw = [p, ps, { x: mx, y: ps.y }, { x: mx, y: qs.y }, qs, q]; }
    const clean = raw.filter((pt, i) => i === 0 || Math.hypot(pt.x - raw[i - 1].x, pt.y - raw[i - 1].y) > 0.5);
    const out = [clean[0]];
    for (let i = 1; i < clean.length - 1; i++) {
      const A = clean[i - 1], B = clean[i], C = clean[i + 1];
      const l1 = Math.hypot(B.x - A.x, B.y - A.y), l2 = Math.hypot(C.x - B.x, C.y - B.y), cut = Math.min(9, l1 / 2, l2 / 2);
      const ux = (A.x - B.x) / l1, uy = (A.y - B.y) / l1, vx2 = (C.x - B.x) / l2, vy2 = (C.y - B.y) / l2;
      if (Math.abs(ux * vx2 + uy * vy2) > 0.99) { out.push(B); continue; } // прямой участок
      out.push({ x: B.x + ux * cut, y: B.y + uy * cut }, { x: B.x + vx2 * cut, y: B.y + vy2 * cut });
    }
    out.push(clean[clean.length - 1]);
    return out;
  }
  const stub = (pt) => ({ x: pt.x + VEC[pt.dir][0] * ST, y: pt.y + VEC[pt.dir][1] * ST, h: pt.dir === -1 || pt.dir === 1 });
  const ps = stub(p), qs = stub(q);
  let pts;
  if (ps.h && qs.h) {
    let vx;
    if ((p.dir === 1 && q.dir === -1 && qs.x > ps.x) || (p.dir === -1 && q.dir === 1 && qs.x < ps.x)) vx = (ps.x + qs.x) / 2;
    else if (p.dir === q.dir) vx = p.dir === 1 ? Math.max(ps.x, qs.x) : Math.min(ps.x, qs.x);
    else vx = (ps.x + qs.x) / 2;
    pts = [p, { x: vx, y: p.y }, { x: vx, y: q.y }, q];
  } else if (!ps.h && !qs.h) {
    const my = p.dir === q.dir ? (p.dir === 0 ? Math.min(ps.y, qs.y) : Math.max(ps.y, qs.y)) : (ps.y + qs.y) / 2;
    pts = [p, { x: p.x, y: my }, { x: q.x, y: my }, q];
  } else if (ps.h) {
    pts = [p, ps, { x: qs.x, y: ps.y }, qs, q];
  } else {
    pts = [p, ps, { x: ps.x, y: qs.y }, qs, q];
  }
  return pts.filter((pt, i) => i === 0 || pt.x !== pts[i - 1].x || pt.y !== pts[i - 1].y);
}
function toSvg(e) {
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const m = svg.getScreenCTM();
  return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 };
}
const pxUnit = () => { const r = svg.getBoundingClientRect(); return r.width ? (svg.viewBox.baseVal.width || 900) / r.width : 1; }; // размер экранного пикселя в единицах поля
function hitPin(p, r = ui.touch ? 24 * pxUnit() : 13) { // r — радиус в единицах поля; на касании 24 экранных пикселя
  let best = null, bd = r;
  for (const it of state.items) for (let i = 0; i < pinCount(it); i++) {
    if (hiddenPin(it, i)) continue;
    const q = pinPos(it, i), d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= bd) { bd = d; best = { id: it.id, pin: i }; }
  }
  return best;
}
function hitItem(p) {
  const tw = ui.touch ? 18 * pxUnit() : 0; // на касании тело детали шире: палец толще курсора
  for (let k = state.items.length - 1; k >= 0; k--) {
    const it = state.items[k];
    if (it.type === 'ground') { if (Math.abs(p.x - it.x) <= Math.max(22, tw) && p.y >= it.y - Math.max(24, tw) && p.y <= it.y + Math.max(14, tw * 0.7)) return it; }
    else if (Math.abs(p.x - it.x) <= Math.max(42, tw) && Math.abs(p.y - it.y) <= Math.max(28, tw)) return it;
  }
  return null;
}
function segDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

// ---------- провода и дорожки в реальном виде ----------
function wireCurve(p, q, w) {
  const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1, sag = Math.min(48, 10 + L * 0.22) * (((w.id || 0) % 2) ? 1 : -1);
  const c = { x: (p.x + q.x) / 2 - dy / L * sag, y: (p.y + q.y) / 2 + dx / L * sag }, out = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24, u = 1 - t; out.push({ x: u * u * p.x + 2 * u * t * c.x + t * t * q.x, y: u * u * p.y + 2 * u * t * c.y + t * t * q.y }); }
  return out;
}
function polyLen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return L; }
// точка и направление на доле f длины ломаной
function polyAt(pts, f) {
  const T = polyLen(pts) * f; let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (acc + l >= T || i === pts.length - 1) { const k = l ? Math.max(0, Math.min(1, (T - acc) / l)) : 0; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k, ang: Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x) * 180 / Math.PI }; }
    acc += l;
  }
  return { x: pts[0].x, y: pts[0].y, ang: 0 };
}
function polySlice(pts, f0, f1) {
  const L = polyLen(pts), a = L * f0, b = L * f1, out = [polyAt(pts, f0)]; let acc = 0;
  for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); if (acc > a && acc < b) out.push(pts[i]); }
  out.push(polyAt(pts, f1)); return out;
}
const pathOf = (pts) => 'M' + pts.map((pt) => `${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join('L');
function wireColor(w) {
  if (w.col) return w.col;
  const pin = (id, i) => { const it = item(id); return it ? { t: it.type, i } : null; }, e = [pin(w.a, w.ai), pin(w.b, w.bi)].filter(Boolean);
  if (e.some((x) => x.t === 'battery' && x.i === 0)) return '#d6283a';
  if (e.some((x) => (x.t === 'battery' && x.i === 1) || x.t === 'ground')) return '#292827';
  return ['#e0b020', '#2fa84f', '#2f78e4', '#f0f0f0', '#8a4fd0'][(w.id || 0) % 5];
}
// изолированный провод, припаянный к контактным площадкам; при обрыве — две половинки с торчащими жилами
function wireReal(w, pts, f, live, selW, hot) {
  const col = hot ? '#ff6a2b' : wireColor(w);
  const body = (ps) => { const rd = pathOf(ps); return `<path d="${rd}" transform="translate(1.5 3)" stroke="#000000" stroke-opacity=".28" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` + (selW ? `<path d="${rd}" stroke="#ffd166" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".9"/>` : '') + `<path d="${rd}" stroke="#141312" stroke-opacity=".8" stroke-width="6.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${rd}" stroke="${col}" stroke-width="4.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${rd}" transform="translate(-.8 -1)" stroke="#ffffff" stroke-opacity=".45" stroke-width="1.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`; };
  const blob = (pt) => `<ellipse cx="${pt.x}" cy="${pt.y}" rx="6.4" ry="5.4" fill="#b9bfcb" stroke="#4d5462" stroke-width="1"/><ellipse cx="${pt.x - 1.5}" cy="${pt.y - 1.6}" rx="3" ry="2" fill="#ffffff" fill-opacity=".75"/>`;
  let o = '';
  if (w.broken) {
    const A = polySlice(pts, 0, 0.43), B = polySlice(pts, 0.57, 1), ea = A[A.length - 1], eb = B[0];
    const fray = (e, dir) => [-10, 0, 10].map((a) => `<path d="M${e.x.toFixed(1)} ${e.y.toFixed(1)}l${(Math.cos((e.ang + dir * 0 + a) * Math.PI / 180) * 8 * dir).toFixed(1)} ${(Math.sin((e.ang + a) * Math.PI / 180) * 8 * dir).toFixed(1)}" stroke="#e08a3a" stroke-width="1.6" stroke-linecap="round"/>`).join('') + `<circle cx="${e.x.toFixed(1)}" cy="${e.y.toFixed(1)}" r="3.2" fill="${col}" stroke="#141312" stroke-width="1"/>`;
    o += body(A) + body(B) + fray(ea, 1) + fray(eb, -1);
  } else {
    o += body(pts);
    if (live) { const rd = pathOf(pts); o += `<path d="${rd}" stroke="#fff3b0" stroke-opacity="${Math.min(0.5, 0.18 + Math.abs(f) * 4).toFixed(2)}" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round" filter="url(#glw)"/><path class="flow" data-dir="${f > 0 ? 1 : -1}" d="${rd}" stroke="#fffbe6" stroke-width="2.2" fill="none" stroke-dasharray="1 11" stroke-linecap="round"/>`; }
  }
  return o + blob(pts[0]) + blob(pts[pts.length - 1]);
}
// трещина на медной дорожке
function traceCrack(pts) {
  const m = polyAt(pts, 0.5);
  return `<g transform="translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) rotate(${m.ang.toFixed(0)})"><rect x="-4.5" y="-8" width="9" height="16" fill="#0d3b1d"/>` +
    `<path d="M-4.5-8l3 4-3 4 3 4-3 4M4.5-8l-3 4 3 4-3 4 3 4" stroke="#e3a24f" stroke-width="1.6" fill="none" stroke-linejoin="round"/><path d="M-1 -9V9" stroke="#ff9a5a" stroke-width=".8" stroke-dasharray="1.5 2.5" opacity=".0"/></g>`;
}

function hitWire(p) {
  for (let k = state.wires.length - 1; k >= 0; k--) {
    const pts = wirePts(state.wires[k]);
    if (pts) for (let i = 1; i < pts.length; i++) if (segDist(p, pts[i - 1], pts[i]) <= (ui.touch ? Math.max(6, 12 * pxUnit()) : 6)) return state.wires[k];
  }
  return null;
}

// ---------- действия ----------
function newRef(type) {
  const pre = TYPES[type].ref;
  const nums = state.items.filter((i) => i.type === type).map((i) => +(i.ref || '').replace(pre, '') || 0);
  return pre + (Math.max(0, ...nums) + 1);
}
function makeItem(type, x, y, props = {}) {
  const it = { id: state.nextId++, type, x, y, flip: false, rot: 0, ref: newRef(type), ...TYPES[type].defaults, ...props };
  if (type === 'switch') it.on = !!props.on;
  state.items.push(it);
  return it;
}
function addComponent(type) {
  let spot = null;
  if (document.body.classList.contains('mob')) { // на телефоне деталь появляется в видимой части поля, а не за краем экрана
    const cx = zoom.x + zoom.w / 2, cy = zoom.y + zoom.h / 2, step = Math.max(70, Math.min(110, zoom.w / 4));
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const x = Math.max(70, Math.min(830, snap(cx + dx * step))), y = Math.max(60, Math.min(450, snap(cy + dy * step)));
      if (!spot && !state.items.some((i) => Math.abs(i.x - x) < 90 && Math.abs(i.y - y) < 56)) spot = { x, y };
    }
  }
  for (const y of [140, 260, 380]) for (const x of [200, 450, 700]) {
    if (!spot && !state.items.some((i) => Math.abs(i.x - x) < 110 && Math.abs(i.y - y) < 70)) spot = { x, y };
  }
  if (!spot) spot = { x: snap(150 + Math.random() * 600), y: snap(100 + Math.random() * 330) };
  pushHistory();
  const it = makeItem(type, spot.x, spot.y);
  ui.sel = { kind: 'item', id: it.id };
  recompute(); renderProps();
}
function addWire(from, to) {
  if (from.id === to.id && from.pin === to.pin) return;
  const dup = state.wires.some((w) => (w.a === from.id && w.ai === from.pin && w.b === to.id && w.bi === to.pin) || (w.b === from.id && w.bi === from.pin && w.a === to.id && w.ai === to.pin));
  if (dup) return;
  pushHistory();
  const id = Math.max(0, ...state.wires.map((w) => w.id)) + 1;
  state.wires.push({ id, a: from.id, ai: from.pin, b: to.id, bi: to.pin, kind: ui.wireKind === 'wire' ? 'wire' : 'trace', broken: false });
  if (ui.mode === 'real' && window.Sound) Sound.sfx(ui.wireKind === 'wire' ? 'snap' : 'tick');
  recompute();
}
function deleteItem(id) {
  pushHistory();
  state.items = state.items.filter((i) => i.id !== id);
  state.wires = state.wires.filter((w) => w.a !== id && w.b !== id);
  if (ui.sel && ui.sel.kind === 'item' && ui.sel.id === id) ui.sel = null;
  recompute(); renderProps();
}
function deleteWire(id) {
  pushHistory();
  state.wires = state.wires.filter((w) => w.id !== id);
  if (ui.sel && ui.sel.kind === 'wire' && ui.sel.id === id) ui.sel = null;
  recompute(); renderProps();
}
function deleteSelected() {
  if (!ui.sel) return;
  ui.sel.kind === 'item' ? deleteItem(ui.sel.id) : deleteWire(ui.sel.id);
}

// ---------- пересчёт ----------
const isDynamic = () => state.items.some((i) => S.DYNAMIC.includes(i.type));
const structSig = () => JSON.stringify([state.items.map((i) => [i.id, i.type]), state.wires.map((w) => [w.a, w.ai, w.b, w.bi])]);
function computeReport() {
  if (!isDynamic()) return S.analyze(state.items, state.wires);
  const sg = structSig();
  if (sg !== simSig) { simSig = sg; sim.reset(); }
  return sim.peek(state.items, state.wires);
}
function refreshUI() { updateReadouts(); updateLesson(); updateMeter(); }
function recompute() {
  report = computeReport();
  refreshUI();
  draw();
  drawScope();
  save();
}
function updateReadouts() {
  $('volts').textContent = report.voltage === null ? '— В' : S.fmtV(report.voltage);
  $('amps').textContent = report.current === null ? '— А' : S.fmtA(report.current);
  $('ohms').textContent = report.resistance === null ? '— Ω' : S.fmtR(report.resistance);
  const st = $('status');
  st.className = 'status ' + ({ ok: '', warn: 'warn', error: 'err', idle: 'idle' }[report.level]);
  st.textContent = report.msg;
  if (report.hints.length) {
    const ul = document.createElement('ul');
    report.hints.forEach((h) => { const li = document.createElement('li'); li.textContent = h; ul.appendChild(li); });
    st.appendChild(ul);
  }
}
// ---------- уроки ----------
const LS_KEY = 'ea_progress_v1';
let prog = { done: {}, tasks: {}, current: 1 };
try {
  const p = JSON.parse(localStorage.getItem(LS_KEY));
  if (p && typeof p === 'object') prog = { done: p.done || {}, tasks: p.tasks || {}, current: +p.current || 1 };
} catch (e) { /* первый запуск */ }
function saveProg() { try { localStorage.setItem(LS_KEY, JSON.stringify(prog)); } catch (e) { /* не критично */ } }
const lesson = () => Lessons.LESSONS.find((l) => l.id === prog.current) || Lessons.LESSONS[0];

function buildLessonSelect() {
  const sel = $('lessonSel');
  sel.innerHTML = '';
  Lessons.SECTIONS.forEach((name, si) => {
    const g = document.createElement('optgroup'); g.label = name;
    Lessons.LESSONS.filter((l) => l.section === si).forEach((l) => {
      const o = document.createElement('option'); o.value = l.id;
      o.textContent = `${prog.done[l.id] ? '✔ ' : ''}${l.stars ? '★'.repeat(l.stars) + ' ' : l.id + '. '}${l.title}`;
      g.appendChild(o);
    });
    sel.appendChild(g);
  });
  sel.value = String(lesson().id);
}
function renderLesson() {
  const l = lesson();
  $('lTitle').textContent = l.stars ? `Головоломка ${l.id - 200}. ${'★'.repeat(l.stars)}${'☆'.repeat(4 - l.stars)} ${l.title}` : `Урок ${l.id}. ${l.title}`;
  $('lGoal').textContent = 'Цель: ' + l.goal;
  const th = $('lTheory'); th.innerHTML = '';
  l.theory.forEach((t) => { const p = document.createElement('p'); p.textContent = t; th.appendChild(p); });
  $('lHint').textContent = l.hint;
  buildLessonSelect();
  updateLesson();
}
function updateLesson() {
  const l = lesson();
  const x = Lessons.makeCtx(state.items, report, isDynamic() ? sim : null); x.wires = state.wires;
  const st = prog.tasks[l.id] || (prog.tasks[l.id] = []);
  let changed = false, newTask = -1;
  l.tasks.forEach((t, k) => {
    if (st[k]) return;
    let ok = false;
    try { ok = !!t.ok(x); } catch (e) { ok = false; }
    if (ok) { st[k] = true; changed = true; newTask = k; }
  });
  const ul = $('checklist');
  const lsig = l.id + ':' + l.tasks.map((_, k) => (st[k] ? 1 : 0)).join('');
  if (ul.dataset.sig !== lsig) {
    ul.dataset.sig = lsig; ul.innerHTML = '';
    l.tasks.forEach((t, k) => { const li = document.createElement('li'); li.textContent = t.text; if (st[k]) li.className = 'done'; ul.appendChild(li); });
  }
  const all = l.tasks.every((_, k) => st[k]);
  let justDone = false;
  if (all && !prog.done[l.id]) { prog.done[l.id] = true; changed = true; justDone = true; buildLessonSelect(); }
  if (newTask >= 0 && window.Sound) {
    const li = ul.children[newTask];
    if (li && window.FX) { FX.pulse(li); const p = FX.at(li); FX.float('✔', p.x, p.y, '#4bd49a'); }
    if (!justDone) Sound.sfx('ok');
  }
  if (justDone && window.Sound) { Sound.sfx('win'); if (window.FX) { FX.confetti(); const d = $('lDone'); setTimeout(() => FX.pulse(d), 50); } }
  $('lDone').hidden = !all;
  if (all) $('lDone').textContent = l.explain ? 'Решено! Разбор: ' + l.explain : 'Урок пройден! Переходи к следующему.';
  const n = Object.keys(prog.done).length;
  $('lProgress').textContent = `Пройдено: ${n} из ${Lessons.LESSONS.length}`;
  $('lBar').style.width = (100 * n / Lessons.LESSONS.length) + '%';
  if (changed) { saveProg(); if (window.Game) Game.refresh(true); if (window.Guide) Guide.onProgress(); }
}
function loadStarter() {
  const l = lesson();
  pushHistory();
  state = { items: [], wires: [], nextId: 1 };
  const cols = [160, 360, 560, 760], rows = [140, 270, 400];
  l.starter.forEach(([type, props, px, py], k) => makeItem(type, px !== undefined ? px : cols[k % 4], py !== undefined ? py : rows[Math.floor(k / 4)], props));
  (l.wires || []).forEach(([a, ai, b, bi, o], k) => { const A = state.items[a - 1], B = state.items[b - 1]; if (A && B) state.wires.push({ id: k + 1, a: A.id, ai, b: B.id, bi, kind: (o && o.kind) || 'trace', broken: !!(o && o.broken) }); });
  prog.tasks[l.id] = [];
  if (l.timebase) { sim.setWindow(l.timebase); $('timebase').value = String(l.timebase); }
  running = true; $('simToggle').textContent = '⏸ Пауза';
  ui.sel = null; ui.pending = null;
  recompute(); renderProps();
}
function gotoLesson(id) {
  if (!Lessons.LESSONS.some((l) => l.id === id)) return;
  prog.current = id; saveProg();
  loadStarter(); renderLesson();
}
$('lessonSel').onchange = () => gotoLesson(+$('lessonSel').value);
const stepLesson = (d) => { const i = Lessons.LESSONS.findIndex((l) => l.id === lesson().id) + d; if (Lessons.LESSONS[i]) gotoLesson(Lessons.LESSONS[i].id); };
$('lPrev').onclick = () => stepLesson(-1);
$('lNext').onclick = () => stepLesson(1);
$('lStart').onclick = () => { loadStarter(); renderLesson(); };

let meterDial = null; // ручной предел мультиметра (null = подбирается сам)
function updateMeter() {
  const mode = $('meter').value;
  const sel = ui.sel && ui.sel.kind === 'item' ? item(ui.sel.id) : null;
  let what, val, info;
  if (sel) {
    const c = report.sim.comps[sel.id], name = sel.ref || TYPES[sel.type].name;
    what = `Измеряется: ${name}`;
    if (mode === 'voltage') { val = sel.type === 'ground' ? '0.00 В' : S.fmtV(c.v); info = 'Напряжение между выводами выбранного компонента.'; }
    else if (mode === 'current') { val = sel.type === 'ground' ? '0 А' : S.fmtA(c.i); info = 'Ток, протекающий через выбранный компонент.'; }
    else if (sel.type === 'resistor' || sel.type === 'lamp') { val = S.fmtR(sel.value); info = 'Номинал. Сопротивление измеряют на обесточенной цепи.'; }
    else if (sel.type === 'switch') { val = sel.on ? '≈ 0 Ω' : '∞'; info = sel.on ? 'Замкнутый выключатель почти не имеет сопротивления.' : 'Разомкнутый выключатель не проводит ток.'; }
    else { val = '—'; info = 'Для этого компонента сопротивление не задано (нелинейный или источник).'; }
  } else {
    what = 'Измеряется: вся цепь (по источнику)';
    if (report.voltage === null) { val = '—'; info = 'Добавь источник питания.'; }
    else if (mode === 'voltage') { val = S.fmtV(report.voltage); info = 'Выбери компонент, чтобы измерить напряжение на нём.'; }
    else if (mode === 'current') { val = S.fmtA(report.current); info = 'Ток, отдаваемый источником.'; }
    else { val = S.fmtR(report.resistance); info = 'Эквивалентное сопротивление: U / I.'; }
  }
  $('meterWhat').textContent = what; $('meterVal').textContent = val; $('meterInfo').textContent = info;
  if (window.Instruments && $('meterGfx')) {
    const f = Instruments.fromText(val), m = mode === 'voltage' ? 'V' : mode === 'current' ? 'A' : 'R';
    $('meterGfx').innerHTML = Instruments.multimeter({ mode: m, dial: meterDial && MMMeter.modeOf(meterDial) === m ? meterDial : null, num: f.num, unit: f.unit, attrs: { V: 'data-mm="voltage"', A: 'data-mm="current"', R: 'data-mm="resistance"' } });
  }
  const pl = $('propLive');
  if (pl && sel && sel.type !== 'ground') { const c = report.sim.comps[sel.id]; pl.textContent = `U = ${S.fmtV(c.v)}, I = ${S.fmtA(Math.abs(c.i))}, P = ${(c.power || 0).toFixed(3)} Вт`; }
}

// ---------- панель свойств ----------

function flash(msg) {
  let f = document.getElementById('eaFlash');
  if (!f) { f = document.createElement('div'); f.id = 'eaFlash'; f.className = 'ea-flash'; document.body.appendChild(f); }
  f.textContent = msg; f.classList.add('show'); clearTimeout(flash.t); flash.t = setTimeout(() => f.classList.remove('show'), 2400);
}
// панель выбранной связи: тип, состояние, ремонт
function wirePanel(box, w) {
  const isW = w.kind === 'wire', A = item(w.a), B = item(w.b), nm = (it, i) => it ? `${it.ref}.${TYPES[it.type].pins[i]}` : '?';
  const h = document.createElement('div'); h.style.cssText = 'color:#edf4ff;font-weight:600'; h.textContent = `${isW ? '🧵 Провод' : '🟫 Медная дорожка'}: ${nm(A, w.ai)} → ${nm(B, w.bi)}`; box.appendChild(h);
  const st = document.createElement('div'); st.className = 'wp-state' + (w.broken ? ' bad' : ''); st.textContent = w.broken ? (isW ? '⚠ Провод оборван: ток не идёт.' : '⚠ Дорожка оторвана (трещина): ток не идёт.') : '✔ Связь целая.'; box.appendChild(st);
  const hint = document.createElement('small'); hint.className = 'muted';
  hint.textContent = w.broken ? (isW ? 'Совет: зачисти жилы, облуди и перепаяй провод.' : 'Совет: дорожку не склеить — закрой разрыв перемычкой из провода (так чинят платы).') : 'Дорожки — это медь на плате, провода припаивают там, где дорожки не проходят (между платами, к деталям на корпусе).'; box.appendChild(hint);
  const row = document.createElement('div'); row.className = 'wp-row'; box.appendChild(row);
  const btn = (t, fn) => { const b = document.createElement('button'); b.className = 'btn inline'; b.textContent = t; b.onclick = fn; row.appendChild(b); };
  const act = (fn, snd, msg) => { pushHistory(); fn(); recompute(); renderProps(); if (window.Sound) Sound.sfx(snd); if (msg) flash(msg); };
  if (w.broken) btn(isW ? '🔧 Перепаять провод' : '🔧 Поставить перемычку', () => act(() => { w.broken = false; if (!isW) w.kind = 'wire'; }, 'ok', isW ? 'Провод перепаян.' : 'Перемычка припаяна поверх разрыва.'));
  else btn('💥 Сломать (для тренировки)', () => act(() => { w.broken = true; }, 'bad', isW ? 'Провод оборван.' : 'Дорожка оторвана.'));
  btn(isW ? '🟫 Сделать дорожкой' : '🧵 Заменить проводом', () => act(() => { w.kind = isW ? 'trace' : 'wire'; }, 'tick'));
  btn('🗑 Удалить', () => { deleteWire(w.id); });
}

function renderProps() {
  const box = $('props');
  box.innerHTML = '';
  box.className = 'help props';
  const it = ui.sel && ui.sel.kind === 'item' ? item(ui.sel.id) : null;
  if (!it) {
    const sw = ui.sel && ui.sel.kind === 'wire' ? state.wires.find((x) => x.id === ui.sel.id) : null;
    if (sw) wirePanel(box, sw); else box.textContent = 'Ничего не выбрано.';
    updateMeter();
    return;
  }
  fillItemProps(box, it, { before: pushHistory, after: recompute, again: renderProps, real: true });
  const live = document.createElement('div'); live.id = 'propLive'; live.className = 'help'; box.appendChild(live);
  updateMeter();
}
function fillItemProps(box, it, ctx) {
  if (ctx.title !== null) { const h = document.createElement('div'); h.textContent = ctx.title || `${it.ref} — ${TYPES[it.type].name}`; h.style.color = '#edf4ff'; h.style.fontWeight = '600'; box.appendChild(h); }
  const numField = (label, min, max, step, key) => {
    const l = document.createElement('label'); l.textContent = label; box.appendChild(l);
    const inp = document.createElement('input'); inp.type = 'number'; inp.min = min; inp.max = max; inp.step = step; inp.value = it[key];
    inp.addEventListener('focus', () => { inp._h = false; });
    inp.addEventListener('input', () => {
      const v = parseFloat(inp.value);
      if (!(v >= min && v <= max)) return;
      if (!inp._h) { ctx.before(); inp._h = true; }
      it[key] = v; ctx.after();
    });
    box.appendChild(inp);
  };
  const sliderField = (label, min, max, step, key, scale, unit) => {
    const l = document.createElement('label'); box.appendChild(l);
    const inp = document.createElement('input'); inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = Math.round(it[key] * scale);
    const show = () => { l.textContent = `${label}: ${inp.value} ${unit}`; };
    show();
    let h = false;
    inp.addEventListener('input', () => { if (!h) { ctx.before(); h = true; } it[key] = (+inp.value) / scale; show(); ctx.after(); });
    inp.addEventListener('change', () => { h = false; });
    box.appendChild(inp);
  };
  if (it.type === 'battery') { numField('Напряжение (ЭДС), В', 1, 48, 0.5, 'value'); numField('Внутреннее сопротивление, Ω', 0.01, 100, 0.1, 'rint'); }
  if (it.type === 'pot') { numField('Полное сопротивление, Ω', 100, 1000000, 100, 'value'); sliderField('Положение движка', 0, 100, 1, 'pos', 100, '%'); }
  if (it.type === 'capacitor') numField('Ёмкость, мкФ', 0.001, 100000, 0.1, 'value');
  if (it.type === 'inductor') numField('Индуктивность, мГн', 0.1, 10000, 1, 'value');
  if (it.type === 'gen') {
    const wl = document.createElement('label'); wl.textContent = 'Форма сигнала'; box.appendChild(wl);
    const ws = document.createElement('select');
    ws.innerHTML = `<option value="square"${it.wave === 'square' ? ' selected' : ''}>прямоугольный (меандр)</option><option value="sine"${it.wave === 'sine' ? ' selected' : ''}>синус</option>`;
    ws.onchange = () => { ctx.before(); it.wave = ws.value; ctx.after(); ctx.again(); };
    box.appendChild(ws);
    numField(it.wave === 'sine' ? 'Амплитуда, В' : 'Высокий уровень, В', 0.5, 48, 0.5, 'value');
    numField('Частота, Гц', 0.1, 100000, 1, 'freq');
    if (it.wave === 'square') sliderField('Скважность', 1, 99, 1, 'duty', 100, '%');
  }
  if (it.type === 'opamp') numField('Питание ±, В', 3, 24, 1, 'value');
  if (it.type === 'gate') {
    const gl = document.createElement('label'); gl.textContent = 'Функция вентиля'; box.appendChild(gl);
    const gs = document.createElement('select');
    gs.innerHTML = Object.entries(S.GATE_KINDS).map(([k, n]) => `<option value="${k}"${it.kind === k ? ' selected' : ''}>${n}</option>`).join('');
    gs.onchange = () => { ctx.before(); it.kind = gs.value; state.wires = state.wires.filter((w) => !((w.a === it.id && hiddenPin(it, w.ai)) || (w.b === it.id && hiddenPin(it, w.bi)))); ctx.after(); ctx.again(); };
    box.appendChild(gs);
  }
  if (it.type === 'gate' || it.type === 'dff') numField('Питание логики, В', 3, 15, 1, 'value');
  if (it.type === 'relay') numField('Рабочее напряжение катушки, В', 3, 24, 1, 'value');
  if (it.type === 'zener') numField('Напряжение стабилизации, В', 2, 30, 0.1, 'value');
  if (it.type === 'ldr') sliderField('Освещённость', 0, 100, 1, 'light', 100, '%');
  if (it.type === 'ntc') sliderField('Температура', -20, 100, 1, 'temp', 1, '°C');
  if (it.type === 'resistor') {
    numField('Сопротивление, Ω', 1, 1000000, 1, 'value');
    const l = document.createElement('label'); l.textContent = 'Типовые номиналы'; box.appendChild(l);
    const sel = document.createElement('select');
    sel.innerHTML = '<option value="">выбрать…</option>' + [10, 100, 220, 330, 470, 1000, 4700, 10000, 100000].map((v) => `<option value="${v}">${v >= 1000 ? v / 1000 + ' кΩ' : v + ' Ω'}</option>`).join('');
    sel.onchange = () => { if (sel.value) { ctx.before(); it.value = +sel.value; ctx.after(); ctx.again(); } };
    box.appendChild(sel);
  }
  if (it.type === 'lamp') numField('Сопротивление нити, Ω', 5, 10000, 5, 'value');
  if (it.type === 'motor') numField('Рабочее напряжение, В', 3, 24, 1, 'value');
  if (it.type === 'led' || it.type === 'seg7') {
    const l = document.createElement('label'); l.textContent = 'Цвет'; box.appendChild(l);
    const sel = document.createElement('select');
    sel.innerHTML = Object.entries(LED_COLORS).map(([k, c]) => `<option value="${k}"${k === it.color ? ' selected' : ''}>${c.name} (${c.vf} В)</option>`).join('');
    sel.onchange = () => { ctx.before(); it.color = sel.value; ctx.after(); };
    box.appendChild(sel);
  }
  if (it.type === 'switch') {
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = it.on ? 'Разомкнуть' : 'Замкнуть';
    b.onclick = () => { ctx.before(); it.on = !it.on; if (ctx.real) ui.toggle = { id: it.id, t: performance.now() }; if (window.Sound) Sound.click(); ctx.after(); ctx.again(); };
    box.appendChild(b);
  }
  if (it.type !== 'ground') {
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = '⇄ Перевернуть';
    b.onclick = () => { ctx.before(); it.flip = !it.flip; ctx.after(); };
    box.appendChild(b);
  }
  {
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = '⟳ Повернуть (R)';
    b.onclick = () => { ctx.before(); it.rot = (((it.rot | 0) + 1) & 3); ctx.after(); };
    box.appendChild(b);
  }
}

// ---------- рисование ----------
function symbol(it, c) {
  const col = '#cfe3f7', lead = (d) => `<path d="${d}" stroke="${col}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  let s = '';
  switch (it.type) {
    case 'resistor':
      s = lead('M-50 0H-30M30 0H50') + `<path d="M-30 0L-24-10L-12 10L0-10L12 10L24-10L30 0" stroke="${col}" stroke-width="3" fill="none" stroke-linejoin="round"/>`;
      break;
    case 'battery':
      s = lead('M-50 0H-8M8 0H50') + `<path d="M-8-17V17" stroke="${col}" stroke-width="3"/><path d="M8-9V9" stroke="${col}" stroke-width="6"/><text x="-20" y="-6" fill="#ff9aa5" font-size="12" text-anchor="middle">+</text>`;
      break;
    case 'switch':
      s = lead('M-50 0H-24M24 0H50') + `<circle cx="-24" cy="0" r="3.5" fill="${col}"/><circle cx="24" cy="0" r="3.5" fill="${col}"/>` + (it.on ? `<path d="M-24 0L24 0" stroke="#4bd49a" stroke-width="4" stroke-linecap="round"/>` : `<path d="M-24 0L18-20" stroke="#ff9aa5" stroke-width="4" stroke-linecap="round"/>`);
      break;
    case 'lamp': {
      const b = c ? c.brightness : 0;
      s = lead('M-50 0H-17M17 0H50') + (b > 0.02 ? `<circle r="${22 + 14 * Math.sqrt(b)}" fill="url(#gl-lamp)" opacity="${Math.min(1, 0.25 + Math.sqrt(b))}"/>` : '') +
        `<circle r="17" fill="${b > 0.02 ? '#5a4a1a' : 'none'}" stroke="${col}" stroke-width="3"/><path d="M-12-12L12 12M12-12L-12 12" stroke="${col}" stroke-width="2.5"/>`;
      break;
    }
    case 'motor': {
      const sp = c ? c.speed || 0 : 0;
      s = lead('M-50 0H-20M20 0H50') + `<circle r="20" fill="none" stroke="${col}" stroke-width="3"/><g class="fan-rot" data-id="${it.id}" data-speed="${sp.toFixed(3)}">` +
        [0, 120, 240].map((a) => `<path transform="rotate(${a})" d="M0 0C3-4 9-12 5-14C0-15-5-8 0 0Z" fill="${sp ? '#6aa9ff' : col}" opacity=".9"/>`).join('') + `</g><circle r="3" fill="${col}"/>`;
      break;
    }
    case 'buzzer': {
      const snd = c ? c.sound || 0 : 0;
      s = lead('M-50 0H-18M18 0H50') + `<circle r="18" fill="none" stroke="${col}" stroke-width="3"/><path d="M-6-8V8L2 8L10 15V-15L2-8Z" fill="${snd > 0.02 ? '#ffd166' : 'none'}" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>` +
        (snd > 0.02 ? [0, 1].map((k) => `<path class="fx-wave" data-k="${k}" d="M${16 + k * 7}-${6 + k * 4}Q${21 + k * 7} 0 ${16 + k * 7} ${6 + k * 4}" stroke="#ffd166" stroke-width="2" fill="none" stroke-linecap="round"/>`).join('') : '') +
        `<text x="-12" y="-22" fill="#ff9aa5" font-size="11" text-anchor="middle">+</text>`;
      break;
    }
    case 'led': {
      const hex = (LED_COLORS[it.color] || LED_COLORS.red).hex, on = c && c.on;
      s = lead('M-50 0H-12M12 0H50') + (on ? `<circle r="${24 + 14 * c.brightness}" fill="url(#gl-${it.color})" opacity="${0.4 + 0.6 * c.brightness}"/>` : '') +
        `<path d="M-12-14V14L12 0Z" fill="${on ? hex : 'none'}" stroke="${col}" stroke-width="3" stroke-linejoin="round"/><path d="M12-14V14" stroke="${col}" stroke-width="3"/>` +
        `<path d="M4-20L14-30M12-16L22-26" stroke="${hex}" stroke-width="2" stroke-linecap="round"/>` + (c && c.burnt ? '<path d="M-18-18L18 18M18-18L-18 18" stroke="#ff6978" stroke-width="4"/>' : '');
      break;
    }
    case 'pot':
      s = lead('M-50 0H-30M30 0H50') + `<path d="M-30 0L-24-10L-12 10L0-10L12 10L24-10L30 0" stroke="${col}" stroke-width="3" fill="none" stroke-linejoin="round"/><path d="M0-30V-12M-6-19L0-11L6-19" stroke="#ffd166" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
      break;
    case 'ldr': {
      const l = it.light === undefined ? 0.5 : it.light;
      s = lead('M-50 0H-26M26 0H50') + `<rect x="-26" y="-10" width="52" height="20" rx="2" fill="none" stroke="${col}" stroke-width="3"/>${window.Real ? Real.sunSvg(l, -32, -28) : ''}`;
      break;
    }
    case 'ntc':
      s = lead('M-50 0H-26M26 0H50') + `<rect x="-26" y="-10" width="52" height="20" rx="2" fill="none" stroke="${col}" stroke-width="3"/><path d="M-30 20L-14 20L14-20L30-20" stroke="#ff9aa5" stroke-width="2.5" fill="none" transform="translate(0 0) scale(.8)"/><text x="0" y="-16" fill="#ff9aa5" font-size="11" text-anchor="middle">t°</text>${window.Real ? Real.tempMark(Number.isFinite(it.temp) ? it.temp : 25, 36, -24) : ''}`;
      break;
    case 'voltmeter':
      s = lead('M-50 0H-17M17 0H50') + `<circle r="17" fill="#0f2a1f" stroke="${col}" stroke-width="3"/>` + (() => {
        const v = c ? Math.abs(c.v) : 0, range = [1, 2, 5, 10, 20, 50, 100, 200].find((r) => r >= v) || 200, a = -50 + 100 * Math.min(1.08, v / range);
        const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => { const t = (-50 + 100 * f) * Math.PI / 180; return `<line x1="${(9 * Math.sin(t)).toFixed(1)}" y1="${(8 - 9 * Math.cos(t)).toFixed(1)}" x2="${(12.5 * Math.sin(t)).toFixed(1)}" y2="${(8 - 12.5 * Math.cos(t)).toFixed(1)}" stroke="#7fe3b8" stroke-width="1.3"/>`; }).join('');
        return ticks + `<g class="fx-needle" data-id="${it.id}" data-a="${a.toFixed(1)}"><line x1="0" y1="8" x2="0" y2="-3" stroke="#ff6b6b" stroke-width="1.8" stroke-linecap="round"/></g><circle cy="8" r="2" fill="#dbe8f6"/><text y="-8" fill="#7fe3b8" font-size="6" text-anchor="middle">V</text><text x="0" y="15" fill="#7fe3b8" font-size="5" text-anchor="middle">${range}</text>`;
      })();
      break;
    case 'diode': {
      const on = c && c.on;
      s = lead('M-50 0H-12M12 0H50') + `<path d="M-12-14V14L12 0Z" fill="${on ? '#8fb4d8' : 'none'}" stroke="${col}" stroke-width="3" stroke-linejoin="round"/><path d="M12-14V14" stroke="${col}" stroke-width="3"/>` + (c && c.burnt ? '<path d="M-18-18L18 18M18-18L-18 18" stroke="#ff6978" stroke-width="4"/>' : '');
      break;
    }
    case 'capacitor':
      s = lead('M-50 0H-6M6 0H50') + `<path d="M-6-17V17M6-17V17" stroke="${col}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
      break;
    case 'inductor':
      s = lead('M-50 0H-28M28 0H50') + `<path d="M-28 0a7 7 0 0 1 14 0a7 7 0 0 1 14 0a7 7 0 0 1 14 0a7 7 0 0 1 14 0" stroke="${col}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
      break;
    case 'gen':
      s = lead('M-50 0H-17M17 0H50') + `<circle r="17" fill="#322b27" stroke="${col}" stroke-width="3"/>` + (it.wave === 'sine'
        ? '<path d="M-10 0q5-12 10 0t10 0" stroke="#ffd166" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
        : '<path d="M-10 5V-5H0V5H10V-5" stroke="#ffd166" stroke-width="2.5" fill="none" stroke-linejoin="round"/>');
      break;
    case 'zener': {
      const on = c && c.on;
      s = lead('M-50 0H-12M12 0H50') + `<path d="M-12-14V14L12 0Z" fill="${on ? '#8fb4d8' : 'none'}" stroke="${col}" stroke-width="3" stroke-linejoin="round"/><path d="M12-14V14M12-14L7-19M12 14L17 19" stroke="${col}" stroke-width="3" fill="none" stroke-linecap="round"/>` + (c && c.burnt ? '<path d="M-18-18L18 18M18-18L-18 18" stroke="#ff6978" stroke-width="4"/>' : '');
      break;
    }
    case 'npn': {
      const sat = c && c.mode === 'sat', act = c && c.mode === 'act';
      const ring = sat ? '#4bd49a' : act ? '#ffd166' : '#4b6584';
      s = `<circle cx="4" cy="0" r="27" fill="none" stroke="${ring}" stroke-width="2" opacity=".9"/>` + lead('M-50 0H-14M-14-16V16') + `<path d="M-14-7L20-22V-30M-14 7L20 22V30" stroke="${col}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 20.1L6.2 19.9L9.6 12.7Z" fill="${col}"/>` + (c && c.burnt ? '<path d="M-18-18L18 18M18-18L-18 18" stroke="#ff6978" stroke-width="4"/>' : '');
      break;
    }
    case 'nmos': {
      const on = c && c.on;
      s = `<circle cx="4" cy="0" r="27" fill="none" stroke="${on ? '#4bd49a' : '#4b6584'}" stroke-width="2" opacity=".9"/>` + lead('M-50 0H-18M-18-14V14') + `<path d="M-10-16V-9M-10-3V3M-10 9V16M-10-12H20V-30M-10 12H20V30M-10 0H8V12" stroke="${col}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-9 0L-1-4V4Z" fill="${col}"/>`;
      break;
    }
    case 'opamp': {
      const sat = c && c.sat, ring = sat ? '#ffb454' : '#7fe3b8';
      const tx = (x, y, t, col2) => `<g transform="translate(${x} ${y})${it.flip ? ' scale(-1,1)' : ''}"><text fill="${col2}" font-size="15" font-weight="700" text-anchor="middle">${t}</text></g>`;
      s = lead('M-50-14H-28M-50 14H-28M30 0H50') + `<path d="M-28-28V28L30 0Z" fill="#2e2722" stroke="${sat ? ring : col}" stroke-width="3" stroke-linejoin="round"/>` + tx(-19, -9, '+', '#9be7c4') + tx(-19, 19, '−', '#ff9aa5') + (c && c.burnt ? '<path d="M-18-18L18 18M18-18L-18 18" stroke="#ff6978" stroke-width="4"/>' : '');
      break;
    }
    case 'timer555': {
      const on = c && c.on, dead = c && !c.active;
      s = lead('M0-30V-26M0 30V26M-50-14H-30M-50 14H-30M30-14H50M30 14H50') + `<rect x="-30" y="-26" width="60" height="52" rx="5" fill="#2e2722" stroke="${dead ? '#6b7a8f' : on ? '#4bd49a' : col}" stroke-width="3"/><text y="7" fill="${on ? '#7fe3b8' : '#dbe8f6'}" font-size="20" font-weight="700" text-anchor="middle">555</text>`;
      break;
    }
    case 'gate': {
      const k = it.kind || 'nand', inv = k === 'nand' || k === 'nor' || k === 'not';
      const sym = { and: '&', nand: '&', or: '≥1', nor: '≥1', xor: '=1', not: '1' }[k];
      const hi = c && c.q;
      const ins = k === 'not' ? 'M-50 0H-24' : 'M-50-14H-24M-50 14H-24';
      s = lead(ins + (inv ? 'M34 0H50' : 'M26 0H50')) + `<rect x="-24" y="-24" width="50" height="48" rx="6" fill="#2e2722" stroke="${hi ? '#4bd49a' : col}" stroke-width="3"/>` +
        (inv ? `<circle cx="30" cy="0" r="4" fill="#2e2722" stroke="${hi ? '#4bd49a' : col}" stroke-width="2.5"/>` : '') +
        `<text x="1" y="7" fill="${hi ? '#7fe3b8' : '#dbe8f6'}" font-size="20" font-weight="700" text-anchor="middle">${sym}</text>`;
      break;
    }
    case 'bar': {
      const sg = (c && c.segs) || [];
      s = lead('M-50 36H-30M-50 12H-30M-50-12H-30M-50-36H-30M50 36H30M50 12H30M50-12H30M50-36H30M0 62V46') + `<rect x="-30" y="-46" width="60" height="92" rx="6" fill="#191614" stroke="${col}" stroke-width="3"/>` +
        Array.from({ length: 8 }, (_, k) => { const q = BAR_CELL(k); return `<rect x="-22" y="${q.y - 4}" width="44" height="8" rx="2" fill="${sg[k] ? q.hex : '#3e3733'}"/>` + (sg[k] ? `<rect x="-24" y="${q.y - 6}" width="48" height="12" rx="3" fill="${q.hex}" opacity=".25"/>` : ''); }).join('');
      break;
    }
    case 'seg7': {
      const hex = (LED_COLORS[it.color] || LED_COLORS.red).hex, sg = (c && c.segs) || [];
      s = lead('M-50-36H-30M-50-12H-30M-50 12H-30M-50 36H-30M50-36H30M50-12H30M50 12H30M50 36H30') + `<rect x="-30" y="-46" width="60" height="92" rx="6" fill="#191614" stroke="${col}" stroke-width="3"/>` +
        SEG_PATHS.map((d, k) => (sg[k] ? `<path d="${d}" stroke="${hex}" stroke-width="11" stroke-linecap="round" fill="none" opacity=".3"/>` : '') + `<path d="${d}" stroke="${sg[k] ? hex : '#3e3733'}" stroke-width="5" stroke-linecap="round" fill="none"/>`).join('');
      break;
    }
    case 'relay': {
      const on = !!(c && c.on);
      s = lead('M-50-14H-26M-50 14H-26M50 0H30M50-28H30M50 28H30') + `<rect x="-26" y="-22" width="22" height="44" rx="3" fill="#2e2722" stroke="${on ? '#ffd166' : col}" stroke-width="3"/>` +
        `<path d="M-15-22V-14M-15 22V14" stroke="${col}" stroke-width="2"/><path d="M-4 0H8" stroke="${col}" stroke-width="1.5" stroke-dasharray="3 3"/>` +
        `<path d="M30 0H10L${on ? '30-26' : '30 26'}" fill="none" stroke="${on ? '#ffd166' : col}" stroke-width="3" stroke-linecap="round"/><circle cx="30" cy="-28" r="2.5" fill="${col}"/><circle cx="30" cy="28" r="2.5" fill="${col}"/>`;
      break;
    }
    case 'dff': {
      const hi = c && c.q;
      s = lead('M-50-14H-26M-50 14H-26M26-14H50M26 14H50') + `<rect x="-26" y="-26" width="52" height="52" rx="5" fill="#2e2722" stroke="${hi ? '#4bd49a' : col}" stroke-width="3"/>` +
        `<path d="M-26 8L-17 14L-26 20" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round"/>` +
        `<text x="-20" y="-8" fill="#dbe8f6" font-size="13" font-weight="700">D</text><text x="8" y="-8" fill="${hi ? '#7fe3b8' : '#dbe8f6'}" font-size="13" font-weight="700">Q</text><text x="8" y="22" fill="#dbe8f6" font-size="13" font-weight="700">Q̄</text>`;
      break;
    }
    case 'ground':
      s = `<path d="M0-30V-8M-16-8H16M-10 0H10M-4 8H4" stroke="${col}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
      break;
  }
  return it.flip && it.type !== 'ground' ? `<g transform="scale(-1,1)">${s}</g>` : s;
}
function itemInfo(it, c) {
  const live = report && report.flowing;
  switch (it.type) {
    case 'battery': return `${it.value} В`;
    case 'resistor': return S.fmtR(it.value);
    case 'lamp': return S.fmtR(it.value);
    case 'motor': return !c || !c.speed ? `стоит · ${it.value} В` : `${c.dir < 0 ? '↺' : '↻'} ${Math.round(Math.abs(c.speed) * 100)}% · ${it.value} В`;
    case 'buzzer': return c && c.sound > 0.02 ? 'звучит' : c && c.reversed ? 'полярность!' : 'молчит';
    case 'led': return LED_COLORS[it.color].name;
    case 'switch': return it.on ? 'замкнут' : 'разомкнут';
    case 'pot': return `${Math.round(it.pos * 100)}% · ${S.fmtR(it.value)}`;
    case 'ldr': return `свет ${Math.round(it.light * 100)}% · ${S.fmtR(S.effR(it))}`;
    case 'ntc': return `${Math.round(it.temp)} °C · ${S.fmtR(S.effR(it))}`;
    case 'voltmeter': return S.fmtV(Math.abs(c.v));
    case 'diode': return 'кремниевый';
    case 'zener': return `${it.value} В`;
    case 'capacitor': return `${it.value} мкФ · ${S.fmtV(c.v)}`;
    case 'inductor': return `${it.value} мГн`;
    case 'gen': return it.wave === 'sine' ? `синус ${it.value} В · ${it.freq} Гц` : `меандр ${it.value} В · ${it.freq} Гц · ${Math.round(it.duty * 100)}%`;
    case 'npn': return { cut: 'закрыт', act: 'усиление', sat: 'насыщение' }[c.mode] || '';
    case 'opamp': return c.sat ? `насыщение ${c.sat > 0 ? '+' : '−'}${S.fmtV(Math.abs(c.vout))}` : `Uвых ${S.fmtV(c.vout)}`;
    case 'timer555': return !c.active ? 'нет питания' : `выход ${c.on ? 'высокий' : 'низкий'}`;
    case 'gate': return `${S.GATE_KINDS[it.kind || 'nand']} · Y = ${c.q ? 1 : 0}`;
    case 'dff': return `Q = ${c.q ? 1 : 0}`;
    case 'bar': return `горит ${c.level || 0} из 8`;
    case 'seg7': return c.digit !== null && c.digit !== undefined ? `цифра ${c.digit}` : c.on ? 'сегменты горят' : 'не горит';
    case 'relay': return c.on ? 'включено (NO замкнут)' : 'выключено (NC замкнут)';
    case 'nmos': return c.on ? `открыт, Uзи ${c.vgs.toFixed(1)} В` : `закрыт, Uзи ${c.vgs.toFixed(1)} В`;
    default: return live ? '' : '';
  }
}
function draw() {
  let o = `<defs><pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#423a35"/></pattern>
  <pattern id="holes" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="2" fill="#0c2a21"/></pattern>
  <linearGradient id="bgg" gradientUnits="userSpaceOnUse" x1="0" y1="-500" x2="0" y2="1020"><stop offset="0" stop-color="#261f1b"/><stop offset="1" stop-color="#15110f"/></linearGradient>
  <radialGradient id="vig" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity=".5"/></radialGradient>
  <radialGradient id="spot" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#8a5a2a" stop-opacity=".22"/><stop offset="1" stop-color="#8a5a2a" stop-opacity="0"/></radialGradient>
  <linearGradient id="bodyg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a403a"/><stop offset="1" stop-color="#2c2521"/></linearGradient>
  <linearGradient id="bodyS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5f2c"/><stop offset="1" stop-color="#423730"/></linearGradient>
  <filter id="shd" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="4" stdDeviation="3.5" flood-color="#000000" flood-opacity=".5"/></filter>
  <filter id="glw" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3"/></filter>
  <radialGradient id="gl-lamp"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/></radialGradient>
  ${Object.entries(LED_COLORS).map(([k, c]) => `<radialGradient id="gl-${k}"><stop offset="0" stop-color="${c.hex}" stop-opacity=".95"/><stop offset="1" stop-color="${c.hex}" stop-opacity="0"/></radialGradient>`).join('')}${Real.defs()}</defs>`;
  const real = ui.mode === 'real', paper = ui.mode === 'paper';
  o += paper ? Paper.background(W, H, state.items) : real ? Real.background(W, H) : `<rect x="-3000" y="-3000" width="${W + 6000}" height="${H + 6000}" fill="url(#bgg)"/><rect width="${W}" height="${H}" fill="url(#spot)"/><rect x="-3000" y="-3000" width="${W + 6000}" height="${H + 6000}" fill="url(#dots)"/>${document.body.classList.contains("mob") ? "" : `<rect width="${W}" height="${H}" fill="url(#vig)" pointer-events="none"/>`}`;
  const wcol = real ? Real.wireColors(state) : null;
  const isShort = report.level === 'error' && /Короткое/.test(report.msg || '');
  const it0 = (it) => ({ x: it.x, y: it.y });

  // провода
  for (const w of state.wires) {
    const pts = wirePts(w); if (!pts) continue;
    const d = 'M' + pts.map((p) => `${p.x} ${p.y}`).join('L');
    const selW = ui.sel && ui.sel.kind === 'wire' && ui.sel.id === w.id;
    const cnt = (id, pin) => state.wires.filter((x) => (x.a === id && x.ai === pin) || (x.b === id && x.bi === pin)).length || 1;
    const fa = -(report.sim.pinIn[`${w.a}:${w.ai}`] || 0) / cnt(w.a, w.ai), fb = (report.sim.pinIn[`${w.b}:${w.bi}`] || 0) / cnt(w.b, w.bi);
    const f = (fa + fb) / 2, live = Math.abs(f) > S.FLOW_A;
    if (paper) {
      o += `<path d="${d}" stroke="${selW ? '#dd3333' : '#141414'}" stroke-width="${selW ? 3 : 2}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    } else if (real) {
      const hot = isShort && live;
      if (w.kind === 'wire') o += wireReal(w, pts, f, live, selW, hot);
      else {
        const rd = pathOf(pts), cu = hot ? ['#ff6a2b', '#ffb36b'] : ['#b8742a', '#e3a24f'];
        o += `<path d="${rd}" stroke="#06220f" stroke-opacity=".55" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
          (selW ? `<path d="${rd}" stroke="#ffd166" stroke-width="13" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".9"/>` : '') +
          `<path d="${rd}" stroke="${cu[0]}" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
          `<path d="${rd}" stroke="${cu[1]}" stroke-width="5.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` +
          `<path d="${rd}" transform="translate(-.9 -1)" stroke="#fff6dc" stroke-opacity=".55" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
        if (w.broken) o += traceCrack(pts);
        else if (live) o += `<path d="${rd}" stroke="#fff3b0" stroke-opacity="${Math.min(0.55, 0.2 + Math.abs(f) * 4).toFixed(2)}" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round" filter="url(#glw)"/><path class="flow" data-dir="${f > 0 ? 1 : -1}" d="${rd}" stroke="#fffbe6" stroke-width="2.6" fill="none" stroke-dasharray="1 12" stroke-linecap="round"/>`;
      }
    } else {
      o += `<path d="${d}" stroke="#0d0b09" stroke-opacity=".75" stroke-width="8.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (live) o += `<path d="${d}" stroke="#35f0a8" stroke-opacity="${Math.min(0.5, 0.18 + Math.abs(f) * 4).toFixed(2)}" stroke-width="13" fill="none" stroke-linecap="round" stroke-linejoin="round" filter="url(#glw)"/>`;
      o += `<path d="${d}" stroke="${selW ? '#ffd166' : live ? '#2fd196' : '#5d8fc4'}" stroke-width="4.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" transform="translate(0 -1.2)" stroke="#ffffff" stroke-opacity=".22" stroke-width="1.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (live) o += `<path class="flow" data-dir="${f > 0 ? 1 : -1}" d="${d}" stroke="#f2fffa" stroke-width="3" fill="none" stroke-dasharray="1.5 11" stroke-linecap="round"/>`;
    }
  }
  if (ui.wiring && ui.wiring.moved && ui.mouse) { const p = pinPos(item(ui.wiring.from.id), ui.wiring.from.pin), sn = hitPin(ui.mouse), sp = sn && !(sn.id === ui.wiring.from.id && sn.pin === ui.wiring.from.pin) ? pinPos(item(sn.id), sn.pin) : null, e2 = sp || ui.mouse; o += `<path d="M${p.x} ${p.y}L${e2.x} ${e2.y}" stroke="#ffd166" stroke-width="3" stroke-dasharray="6 5" fill="none"/>`; if (sp) o += `<circle cx="${sp.x}" cy="${sp.y}" r="${ui.touch ? 16 : 12}" fill="#ffd16655" stroke="#ffd166" stroke-width="2.5"/>`; }
  else if (ui.pending && ui.mouse && item(ui.pending.id)) { const p = pinPos(item(ui.pending.id), ui.pending.pin); o += `<path d="M${p.x} ${p.y}L${ui.mouse.x} ${ui.mouse.y}" stroke="#ffd166" stroke-width="3" stroke-dasharray="6 5" fill="none"/>`; }

  // компоненты
  for (const it of state.items) {
    const c = viewComp(it), sel = ui.sel && ui.sel.kind === 'item' && ui.sel.id === it.id;
    const top = ['ground', 'pot', 'npn', 'nmos'].includes(it.type) ? it.y - 52 : it.y - 36;
    const bot = it.type === 'npn' || it.type === 'nmos' ? 50 : 44;
    const sideLab = ((it.rot | 0) & 1) && !LAYOUT[it.type]; // повёрнутая вертикально двухвыводная деталь: подписи сбоку
    const lx = sideLab ? it.x + 30 : it.x, la = sideLab ? 'start' : 'middle', topY = sideLab ? it.y - 4 : top, botY = sideLab ? it.y + 10 : it.y + bot;
    if (real) {
      const flipped = it.flip && it.type !== 'ground';
      const body = Real.symbol(it, c);
      o += `<g transform="translate(${it.x} ${it.y})">${sel ? '<rect x="-44" y="-34" width="88" height="68" rx="10" fill="#ffb454" fill-opacity=".12" stroke="#2b8fd0" stroke-width="2" stroke-dasharray="5 4"/>' : ''}${rotWrap(it, flipped ? `<g transform="scale(-1,1)">${body}</g>` : body)}</g>`;
      o += `<text x="${lx}" y="${topY}" text-anchor="${la}" fill="#ffffff" font-size="12" font-weight="700" stroke="#0b2f17" stroke-width="3.2" paint-order="stroke" stroke-linejoin="round">${esc(it.ref)}</text>`;
      const infoR = it.type === 'resistor' || it.type === 'switch' || it.type === 'battery' || it.type === 'voltmeter' || it.type === 'capacitor' || it.type === 'opamp' ? '' : itemInfo(it, c);
      if (infoR) o += `<text x="${lx}" y="${botY + (it.type === 'switch' ? 10 : 0)}" text-anchor="${la}" fill="#eaf6ee" font-size="11" stroke="#0b2f17" stroke-width="3.2" paint-order="stroke" stroke-linejoin="round">${esc(infoR)}</text>`;
      if (it.type === 'resistor') o += `<text x="${lx}" y="${sideLab ? botY : it.y + 26}" text-anchor="${la}" fill="#eaf6ee" font-size="11" stroke="#0b2f17" stroke-width="3.2" paint-order="stroke" stroke-linejoin="round">${esc(S.fmtR(it.value))}</text>`;
      if (report.flowing && it.type !== 'ground' && Math.abs(c.i) > S.FLOW_A && it.type !== 'switch' && it.type !== 'voltmeter') o += `<text x="${lx}" y="${botY + 13 + (it.type === 'switch' ? 10 : 0)}" text-anchor="${la}" fill="#caffd9" font-size="10" font-weight="600" stroke="#0b2f17" stroke-width="3.2" paint-order="stroke" stroke-linejoin="round">${S.fmtV(c.v)} · ${S.fmtA(Math.abs(c.i))}</text>`;
      for (let i = 0; i < pinCount(it); i++) {
        if (hiddenPin(it, i)) continue;
        const p = pinPos(it, i), act = (ui.pending && ui.pending.id === it.id && ui.pending.pin === i) || (ui.wiring && ui.wiring.from.id === it.id && ui.wiring.from.pin === i);
        o += `<circle cx="${p.x}" cy="${p.y}" r="${act ? 10 : 8.6}" fill="${act ? '#ffd166' : '#e3a24f'}" stroke="#7a4a14" stroke-width="1.6"/><circle cx="${p.x - 1.2}" cy="${p.y - 1.4}" r="6" fill="#f3c47a" fill-opacity=".55"/><circle cx="${p.x}" cy="${p.y}" r="3" fill="#10200f" stroke="#caa04a" stroke-width=".8"/>`;
      }
      continue;
    }
    if (paper) {
      const rf = Paper.ref(it), vv = Paper.val(it);
      o += `<g transform="translate(${it.x} ${it.y})">${sel ? '<rect x="-46" y="-34" width="92" height="68" rx="6" fill="#2b8fd0" fill-opacity=".08" stroke="#2b8fd0" stroke-width="1.2" stroke-dasharray="5 4"/>' : ''}${rotWrap(it, Paper.sym(symbol(it, c)))}</g>`;
      if (rf) o += `<text x="${lx}" y="${topY + 6}" text-anchor="${la}" fill="#111111" font-size="13" font-weight="700" font-style="italic" font-family="'Times New Roman',Georgia,serif">${esc(rf)}</text>`;
      if (vv) o += `<text x="${lx}" y="${botY}" text-anchor="${la}" fill="#333333" font-size="11" font-style="italic" font-family="'Times New Roman',Georgia,serif">${esc(vv)}</text>`;
      for (let i = 0; i < pinCount(it); i++) {
        if (hiddenPin(it, i)) continue;
        const p = pinPos(it, i), n = state.wires.filter((x) => (x.a === it.id && x.ai === i) || (x.b === it.id && x.bi === i)).length;
        const act = (ui.pending && ui.pending.id === it.id && ui.pending.pin === i) || (ui.wiring && ui.wiring.from.id === it.id && ui.wiring.from.pin === i);
        if (act) o += `<circle cx="${p.x}" cy="${p.y}" r="8" fill="#ffd166" fill-opacity=".6" stroke="#b8860b"/>`;
        else if (n >= 2) o += `<circle cx="${p.x}" cy="${p.y}" r="3.6" fill="#141414"/>`;
        else if (n === 0) o += `<circle cx="${p.x}" cy="${p.y}" r="4.2" fill="#ffffff" stroke="#2b6ea5" stroke-width="1.4"/>`;
        if (['opamp', 'gate', 'dff', 'timer555', 'relay', 'seg7', 'bar'].includes(it.type) && (p.dir === -1 || p.dir === 1)) o += `<text x="${p.x + (p.dir === -1 ? 6 : -6)}" y="${p.y - 3}" text-anchor="${p.dir === -1 ? 'start' : 'end'}" fill="#444444" font-size="8" font-style="italic" font-family="'Times New Roman',Georgia,serif">${TYPES[it.type].pins[i]}</text>`;
      }
      continue;
    }
    o += `<g transform="translate(${it.x} ${it.y})">${rotWrap(it, `<g${it.type === 'ground' ? ' display="none"' : ''}><rect x="-42" y="-28" width="84" height="56" rx="11" fill="url(#${sel ? 'bodyS' : 'bodyg'})" stroke="${sel ? '#ffb454' : '#4b6c8f'}" stroke-width="${sel ? 2.2 : 1.2}" filter="url(#shd)"/><path d="M-34-27.4H34" stroke="#ffffff" stroke-opacity=".16" stroke-width="1.4" stroke-linecap="round"/></g>${symbol(it, c)}`)}</g>`;
    o += `<text x="${lx}" y="${topY}" text-anchor="${la}" fill="#ffffff" font-size="12" font-weight="600">${esc(it.ref)}</text>`;
    const info = itemInfo(it, c);
    if (info) o += `<text x="${lx}" y="${botY}" text-anchor="${la}" fill="#b9c9dc" font-size="11">${esc(info)}</text>`;
    if (report.flowing && it.type !== 'ground' && Math.abs(c.i) > S.FLOW_A && it.type !== 'switch' && it.type !== 'voltmeter') o += `<text x="${lx}" y="${botY + 13}" text-anchor="${la}" fill="#7fe3b8" font-size="10">${S.fmtV(c.v)} · ${S.fmtA(Math.abs(c.i))}</text>`;
    for (let i = 0; i < pinCount(it); i++) {
      if (hiddenPin(it, i)) continue;
      const p = pinPos(it, i), isP = ui.pending && ui.pending.id === it.id && ui.pending.pin === i, isW = ui.wiring && ui.wiring.from.id === it.id && ui.wiring.from.pin === i;
      o += `<circle cx="${p.x}" cy="${p.y}" r="10.5" fill="${isP || isW ? '#ffd166' : '#55c8ff'}" fill-opacity=".18"/><circle cx="${p.x}" cy="${p.y}" r="6.5" fill="${isP || isW ? '#ffd166' : '#55c8ff'}" stroke="#e8f4ff" stroke-width="2"/><circle cx="${p.x - 1.6}" cy="${p.y - 1.8}" r="1.7" fill="#ffffff" fill-opacity=".7"/>`;
      if (['opamp', 'gate', 'dff', 'timer555', 'relay', 'seg7', 'bar'].includes(it.type) && (p.dir === -1 || p.dir === 1)) o += `<text x="${p.x + (p.dir === -1 ? -11 : 11)}" y="${p.y + 4}" text-anchor="${p.dir === -1 ? 'end' : 'start'}" fill="#dbe8f6" font-size="10">${TYPES[it.type].pins[i]}</text>`;
      else if (it.type !== 'ground') o += p.dir === 0 || p.dir === 2
        ? `<text x="${p.x + 11}" y="${p.y + 4}" fill="#dbe8f6" font-size="10">${TYPES[it.type].pins[i]}</text>`
        : `<text x="${p.x}" y="${p.y - 12}" text-anchor="middle" fill="#dbe8f6" font-size="10">${TYPES[it.type].pins[i]}</text>`;
    }
  }
  // эффекты: взрыв и дым у сгоревших деталей, искры при коротком замыкании, дуга при замыкании выключателя
  const now = performance.now();
  if (!ui.boom) ui.boom = new Map();
  for (const it of state.items) {
    const c = viewComp(it);
    if (c && c.burnt && it.type !== 'ground') {
      if (!ui.boom.has(it.id)) { ui.boom.set(it.id, now); if (window.Sound) Sound.boom(); }
      o += fxBoom(it.x, it.y, ui.boom.get(it.id));
    } else ui.boom.delete(it.id);
  }
  if (isShort) {
    const src = state.items.find((i) => S.isSource(i));
    if (src) { const pp = pinPos(src, 0); o += fxSpark(pp.x, pp.y, 8, 1) + fxSpark(it0(src).x, it0(src).y - 6, 5, 9); }
    state.wires.filter((w) => { const f = (Math.abs(report.sim.pinIn[`${w.a}:${w.ai}`] || 0) + Math.abs(report.sim.pinIn[`${w.b}:${w.bi}`] || 0)) / 2; return f > 1; }).slice(0, 6).forEach((w, k) => {
      const pts = wirePts(w); if (!pts) return;
      const m = pts[Math.floor(pts.length / 2)]; o += fxSpark(m.x, m.y, 6, 20 + k * 7);
    });
  }
  if (ui.toggle && now - ui.toggle.t < 450) {
    const sw = item(ui.toggle.id);
    if (sw && sw.on && report.flowing) { const a = pinPos(sw, sw.flip ? 0 : 1), dd = Math.hypot(sw.x - a.x, sw.y - a.y) || 1; o += fxSpark(a.x + (sw.x - a.x) / dd * 26, a.y + (sw.y - a.y) / dd * 26, 7, 77, ` data-t0="${ui.toggle.t}" data-ttl="450"`); }
  }
  if (window.LabOverlay) { try { o += window.LabOverlay(); } catch (e) { /* щупы не должны ломать рисование */ } }
  svg.innerHTML = o;
}
function viewComp(it) {
  const c = report.sim.comps[it.id];
  if (c && isDynamic() && it.type === 'motor') {
    const b = sim.avgB.get(it.id) || 0;
    return { ...c, speed: Math.abs(b) < 0.05 ? 0 : b, dir: b < 0 ? -1 : 1 };
  }
  if (c && isDynamic() && it.type === 'buzzer') {
    const b = sim.avgB.get(it.id) || 0;
    return { ...c, sound: b, on: b > 0.2 };
  }
  if (c && isDynamic() && (it.type === 'led' || it.type === 'lamp')) {
    const b = sim.avgB.get(it.id) || 0;
    return { ...c, brightness: b, on: it.type === 'led' ? b > 0.02 : c.on };
  }
  return c;
}
// эффекты: искры, взрыв, дым (кадры считаются от времени, разметку перерисовывает draw())
const rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const needle = new Map(), relayState = new Map(), fanAngle = new Map(); let lastFx = 0;
function animateFx(now) {
  const dtf = Math.min(0.1, (now - (lastFx || now)) / 1000); lastFx = now;
  svg.querySelectorAll('.fan-rot').forEach((g) => {
    const id = g.dataset.id, sp = +g.dataset.speed || 0;
    const a = ((fanAngle.get(id) || 0) + sp * 900 * dtf) % 360; // 100% = 2.5 об/с
    fanAngle.set(id, a); g.setAttribute('transform', `rotate(${a.toFixed(1)})`);
  });
  svg.querySelectorAll('.fx-needle').forEach((n) => { // стрелка прибора: пружина с лёгким «перелётом»
    const id = n.dataset.id, t = +n.dataset.a, st = needle.get(id) || { a: -50, w: 0 };
    const acc = (t - st.a) * 220 - st.w * 16; st.w += acc * dtf; st.a += st.w * dtf; needle.set(id, st);
    n.setAttribute('transform', `rotate(${st.a.toFixed(1)} 0 8)`);
  });
  { // реалистичное свечение: нить лампы мерцает, светодиод слегка «дышит», сгоревшее дымит
    const fb = Math.floor(now / 70);
    svg.querySelectorAll('.fx-glow').forEach((g) => {
      const o = +g.dataset.o || 1; let m = 0.94 + 0.06 * Math.sin(now / 420 + o * 9);
      if (g.dataset.flick) m *= 0.9 + 0.1 * rnd(fb + Math.round(o * 100));
      g.setAttribute('opacity', Math.min(1, o * m).toFixed(3));
    });
    svg.querySelectorAll('.fx-fil').forEach((f) => { f.setAttribute('opacity', (0.78 + 0.22 * rnd(fb * 3 + 1)).toFixed(2)); });
    svg.querySelectorAll('.fx-puff').forEach((c) => {
      const k = +c.dataset.k, ph = ((now / 1700) + k * 0.25) % 1;
      c.setAttribute('transform', `translate(${(Math.sin(ph * 6 + k) * 5).toFixed(1)} ${(-ph * 34).toFixed(1)}) scale(${(0.5 + ph * 1.4).toFixed(2)})`);
      c.setAttribute('opacity', (Math.sin(Math.min(1, ph) * Math.PI) * 0.42).toFixed(2));
    });
    svg.querySelectorAll('.fx-shake').forEach((g) => { g.setAttribute('transform', `translate(${(rnd(fb) * 1.6 - 0.8).toFixed(2)} ${(rnd(fb + 9) * 1.6 - 0.8).toFixed(2)})`); });
  }
  svg.querySelectorAll('.fx-ray').forEach((r) => { r.setAttribute('opacity', ((+r.dataset.o) * (0.75 + 0.25 * Math.sin(now / 350 + (+r.dataset.k) * 0.8))).toFixed(2)); });
  svg.querySelectorAll('.fx-flame').forEach((f) => {
    const k = +f.dataset.k, fl = 1 + 0.12 * Math.sin(now / 110) + 0.07 * Math.sin(now / 47);
    f.setAttribute('transform', `translate(${f.dataset.x} ${f.dataset.y}) scale(${(k * (1 - (fl - 1) * 0.5)).toFixed(3)} ${(k * fl).toFixed(3)})`);
  });
  svg.querySelectorAll('.fx-wave').forEach((w) => {
    const ph = ((now / 400) + (+w.dataset.k) * 0.33) % 1; w.setAttribute('opacity', (1 - ph * 0.8).toFixed(2));
  });
  svg.querySelectorAll('.fx-spark').forEach((g) => {
    const ttl = +g.dataset.ttl || 0;
    if (ttl) { const a = (now - (+g.dataset.t0)) / ttl; g.setAttribute('opacity', a >= 1 ? 0 : (1 - a).toFixed(2)); if (a >= 1) return; }
    const bucket = Math.floor(now / 60), seed = +g.dataset.seed || 0;
    g.querySelectorAll('.s-ln').forEach((l, i) => {
      const ang = rnd(bucket * 7 + i * 13 + seed) * Math.PI * 2, len = 6 + rnd(bucket * 3 + i + seed) * 16;
      l.setAttribute('x1', (Math.cos(ang) * 2).toFixed(1)); l.setAttribute('y1', (Math.sin(ang) * 2).toFixed(1));
      l.setAttribute('x2', (Math.cos(ang) * len).toFixed(1)); l.setAttribute('y2', (Math.sin(ang) * len).toFixed(1));
      l.setAttribute('opacity', rnd(bucket + i * 5 + seed) > 0.3 ? 1 : 0);
    });
    const c = g.querySelector('.s-core'); if (c) c.setAttribute('r', (3 + rnd(bucket + seed) * 4).toFixed(1));
  });
  svg.querySelectorAll('.fx-boom').forEach((g) => {
    const age = (now - (+g.dataset.t0)) / 1000;
    const fl = g.querySelector('.b-flash'), co = g.querySelector('.b-core');
    const a = Math.min(1, age / 0.45);
    fl.setAttribute('r', (8 + a * 62).toFixed(1)); fl.setAttribute('opacity', Math.max(0, 0.75 * (1 - age / 0.7)).toFixed(2));
    co.setAttribute('r', (6 + a * 26).toFixed(1)); co.setAttribute('opacity', Math.max(0, 1 - age / 0.4).toFixed(2));
    g.querySelectorAll('.b-ray').forEach((l, i) => {
      const ang = (i / 10) * Math.PI * 2 + rnd(i) * 0.4, r1 = 10 + a * 30, r2 = 14 + Math.min(1, age / 0.6) * 56;
      l.setAttribute('x1', (Math.cos(ang) * r1).toFixed(1)); l.setAttribute('y1', (Math.sin(ang) * r1).toFixed(1));
      l.setAttribute('x2', (Math.cos(ang) * r2).toFixed(1)); l.setAttribute('y2', (Math.sin(ang) * r2).toFixed(1));
      l.setAttribute('opacity', Math.max(0, 1 - age / 0.7).toFixed(2));
    });
    g.querySelectorAll('.b-smoke').forEach((c2, i) => {
      const ph = (Math.max(0, age - 0.15) * 0.5 + i / 5) % 1, drift = (rnd(i + 3) - 0.5) * 30;
      c2.setAttribute('cx', (drift * ph).toFixed(1)); c2.setAttribute('cy', (-6 - ph * 60).toFixed(1)); c2.setAttribute('r', (5 + ph * 15).toFixed(1));
      c2.setAttribute('opacity', (age < 0.15 ? 0 : (1 - ph) * 0.55).toFixed(2));
    });
  });
}
const fxSpark = (x, y, n, seed, extra) => `<g class="fx-spark" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" data-seed="${seed}"${extra || ''}><circle class="s-core" r="4" fill="#fff6c8" opacity=".9"/>${Array.from({ length: n }, () => '<line class="s-ln" stroke="#ffd34d" stroke-width="2" stroke-linecap="round"/>').join('')}</g>`;
const fxBoom = (x, y, t0) => `<g class="fx-boom" transform="translate(${x} ${y})" data-t0="${t0}"><circle class="b-flash" fill="#ff9a3d"/><circle class="b-core" fill="#fff4c2"/>${Array.from({ length: 10 }, () => '<line class="b-ray" stroke="#ffb347" stroke-width="3" stroke-linecap="round"/>').join('')}${Array.from({ length: 5 }, () => '<circle class="b-smoke" fill="#3a3a3f"/>').join('')}</g>`;
const t0 = performance.now();
(function loop() {
  const ph = ((performance.now() - t0) / 1000 * 45) % 14;
  svg.querySelectorAll('.flow').forEach((el) => el.setAttribute('stroke-dashoffset', (-ph * el.dataset.dir).toFixed(1)));
  animateFx(performance.now());
  if (window.Sound && report) {
    let buzz = 0, motor = 0;
    for (const it of state.items) {
      const c = report.sim && report.sim.comps[it.id]; if (!c) continue;
      const v = viewComp(it); if (!v) continue;
      if (it.type === 'buzzer' && v.sound > 0.2 && !c.burnt) buzz = 1;
      if (it.type === 'motor') motor = Math.max(motor, Math.abs(v.speed || 0));
      if (it.type === 'relay') { const was = relayState.get(it.id); if (was !== undefined && was !== !!c.on) Sound.click(); relayState.set(it.id, !!c.on); }
    }
    Sound.update({ buzz, motor, short: !!(report.level === 'error' && /Короткое/.test(report.msg || '')) });
  }
  requestAnimationFrame(loop);
})();
let raf = 0;
function requestDraw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }

// ---------- мышь ----------
svg.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  ui.touch = e.pointerType === 'touch' || e.pointerType === 'pen';
  const p = toSvg(e);
  ui.mouse = p;
  try { svg.setPointerCapture(e.pointerId); } catch (err) { /* не критично */ }
  // пальцем: сначала узкий радиус контакта (иначе широкая зона контакта перекрывает тело детали и её не сдвинуть),
  // затем деталь, и только потом широкая зона контакта по пустому месту
  let pin = ui.touch && !ui.pending ? hitPin(p, 14 * pxUnit()) : hitPin(p);
  if (ui.touch && !pin && !ui.pending && !hitItem(p)) pin = hitPin(p);
  if (ui.deleteMode) {
    const it = hitItem(p) || null;
    if (it) deleteItem(it.id);
    else { const w = hitWire(p); if (w) deleteWire(w.id); }
    return;
  }
  if (pin) {
    if (ui.pending && !(ui.pending.id === pin.id && ui.pending.pin === pin.pin)) { addWire(ui.pending, pin); ui.pending = null; draw(); return; }
    ui.wiring = { from: pin, moved: false, sx: p.x, sy: p.y };
    ui.sel = { kind: 'item', id: pin.id }; renderProps(); draw();
    return;
  }
  ui.pending = null;
  const it = hitItem(p);
  if (it) {
    ui.sel = { kind: 'item', id: it.id };
    ui.drag = { id: it.id, dx: p.x - it.x, dy: p.y - it.y, sx: p.x, sy: p.y, moved: false };
  } else {
    const w = hitWire(p);
    ui.sel = w ? { kind: 'wire', id: w.id } : null;
    if (!w && ui.touch && zoom.w < VB.W - 0.5) ui.pan = { x: e.clientX, y: e.clientY, zx: zoom.x, zy: zoom.y }; // один палец по пустому месту двигает поле
  }
  renderProps(); draw();
});
svg.addEventListener('pointermove', (e) => {
  if (ui.pan) { const sc = zoom.w / svg.getBoundingClientRect().width; zoom.x = ui.pan.zx - (e.clientX - ui.pan.x) * sc; zoom.y = ui.pan.zy - (e.clientY - ui.pan.y) * sc; applyZoom(); return; }
  const p = toSvg(e); ui.mouse = p;
  if (ui.drag) {
    const it = item(ui.drag.id);
    if (!ui.drag.moved && Math.hypot(p.x - ui.drag.sx, p.y - ui.drag.sy) > 4) { pushHistory(); ui.drag.moved = true; }
    if (ui.drag.moved && it) {
      it.x = Math.max(70, Math.min(830, snap(p.x - ui.drag.dx)));
      it.y = Math.max(60, Math.min(450, snap(p.y - ui.drag.dy)));
      requestDraw();
    }
  } else if (ui.wiring) {
    if (!ui.wiring.moved && Math.hypot(p.x - ui.wiring.sx, p.y - ui.wiring.sy) > 5) ui.wiring.moved = true;
    if (ui.wiring.moved) requestDraw();
  } else {
    svg.style.cursor = ui.deleteMode ? 'not-allowed' : hitPin(p) ? 'crosshair' : hitItem(p) ? 'grab' : hitWire(p) ? 'pointer' : 'default';
    if (ui.pending) requestDraw();
  }
});
svg.addEventListener('pointerup', (e) => {
  ui.pan = null;
  const p = toSvg(e);
  if (ui.wiring) {
    const w = ui.wiring; ui.wiring = null;
    if (w.moved) { const t = hitPin(p); if (t) addWire(w.from, t); }
    else ui.pending = w.from;
    draw();
  }
  if (ui.drag) {
    const d = ui.drag; ui.drag = null;
    const it = item(d.id);
    if (it && !d.moved && it.type === 'switch') { pushHistory(); it.on = !it.on; ui.toggle = { id: it.id, t: performance.now() }; if (window.Sound) Sound.click(); renderProps(); }
    recompute();
  }
});
svg.addEventListener('pointercancel', () => { ui.drag = null; ui.wiring = null; ui.pan = null; draw(); });

// ---- масштаб и перемещение поля (щипок двумя пальцами, Ctrl+колесо, кнопки + − ⌂) ----
const VB = { W: 900, H: 520 };
const zoom = { x: 0, y: 0, w: VB.W, h: VB.H };
// отношение сторон видимой области: на телефоне поле занимает весь экран и может быть «портретным»
function viewAR() { const r = svg.getBoundingClientRect(); return document.body.classList.contains('mob') && r.width > 40 && r.height > 40 ? r.width / r.height : VB.W / VB.H; }
function applyZoom() {
  const ar = viewAR(), mob = document.body.classList.contains('mob');
  const minW = mob ? Math.max(VB.W / 6, 120) : VB.W / 4, maxW = mob ? Math.max(VB.W, VB.H * ar) : VB.W;
  zoom.w = Math.min(maxW, Math.max(minW, zoom.w)); zoom.h = zoom.w / ar;
  // если окно шире/выше самого поля, центруем его, иначе не даём выйти за края
  zoom.x = zoom.w >= VB.W ? (VB.W - zoom.w) / 2 : Math.min(VB.W - zoom.w, Math.max(0, zoom.x));
  zoom.y = zoom.h >= VB.H ? (VB.H - zoom.h) / 2 : Math.min(VB.H - zoom.h, Math.max(0, zoom.y));
  svg.setAttribute('viewBox', `${zoom.x.toFixed(1)} ${zoom.y.toFixed(1)} ${zoom.w.toFixed(1)} ${zoom.h.toFixed(1)}`);
  const z = $('zoomReset'); if (z) z.style.visibility = zoom.w < VB.W - 0.5 || mob ? 'visible' : 'hidden';
}
function zoomAt(cx, cy, k) { // (cx,cy) — точка в координатах поля, остаётся на месте; k>1 — приблизить
  const mob = document.body.classList.contains('mob'), ar = viewAR();
  const nw = Math.min(mob ? Math.max(VB.W, VB.H * ar) : VB.W, Math.max(mob ? Math.max(VB.W / 6, 120) : VB.W / 4, zoom.w / k)), r = nw / zoom.w;
  zoom.x = cx - (cx - zoom.x) * r; zoom.y = cy - (cy - zoom.y) * r; zoom.w = nw; zoom.h = nw / ar; applyZoom();
}
function fitView() { // показать все детали (на телефоне — крупно, на ПК — всё поле)
  const mob = document.body.classList.contains('mob'), ar = viewAR();
  if (mob && state.items.length) {
    const xs = state.items.map((i) => i.x), ys = state.items.map((i) => i.y), pad = 90;
    const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
    let w = Math.max(x1 - x0, (y1 - y0) * ar); w = Math.min(Math.max(VB.W, VB.H * ar), Math.max(w, 260));
    zoom.w = w; zoom.h = w / ar; zoom.x = (x0 + x1) / 2 - w / 2; zoom.y = (y0 + y1) / 2 - zoom.h / 2;
  } else { zoom.x = 0; zoom.y = 0; zoom.w = mob ? Math.max(VB.W, VB.H * ar) : VB.W; }
  applyZoom();
}
const touches = new Map(); let pinch = null;
svg.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  // «зависшие» пальцы (браузер потерял pointerup) больше не держат захват: убираем их, иначе все касания принимаются за щипок
  for (const id of [...touches.keys()]) { let held = false; try { held = svg.hasPointerCapture(id); } catch (err) { held = false; } if (!held) touches.delete(id); }
  if (touches.size < 2) pinch = null;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2) { // второй палец: отменяем начатое перетаскивание и начинаем щипок
    ui.drag = null; ui.wiring = null; ui.pan = null;
    const [a, b] = [...touches.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    draw();
  }
  if (touches.size >= 2) e.stopImmediatePropagation();
}, true);
svg.addEventListener('pointermove', (e) => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size >= 2) {
    const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const rect = svg.getBoundingClientRect(), sc = zoom.w / rect.width;
    zoom.x -= (mx - pinch.mx) * sc; zoom.y -= (my - pinch.my) * sc; // перемещение
    if (d > 0 && pinch.d > 0) { const c = toSvg({ clientX: mx, clientY: my }); zoomAt(c.x, c.y, d / pinch.d); } else applyZoom();
    pinch.d = d; pinch.mx = mx; pinch.my = my;
    e.stopImmediatePropagation();
  }
}, true);
['pointerup', 'pointercancel'].forEach((ev) => svg.addEventListener(ev, (e) => {
  if (!touches.has(e.pointerId)) return;
  const was = touches.size; touches.delete(e.pointerId);
  if (was >= 2) { if (touches.size < 2) pinch = null; e.stopImmediatePropagation(); }
}, true));
// страховка: если браузер потерял pointerup/pointercancel, «зависший» палец не должен блокировать все следующие касания
function syncTouches(e) { if (!e.touches || e.touches.length === 0) { touches.clear(); pinch = null; ui.pan = null; } }
['touchend', 'touchcancel'].forEach((n) => window.addEventListener(n, syncTouches, { passive: true, capture: true }));
window.__dbgTouch = () => ({ touches: touches.size, pinch: !!pinch, drag: !!ui.drag, wiring: !!ui.wiring, pan: !!ui.pan });
svg.addEventListener('wheel', (e) => {
  if (!e.ctrlKey) return;
  e.preventDefault(); const c = toSvg(e); zoomAt(c.x, c.y, e.deltaY < 0 ? 1.15 : 1 / 1.15);
}, { passive: false });
(function () {
  const c = () => ({ x: zoom.x + zoom.w / 2, y: zoom.y + zoom.h / 2 });
  $('zoomIn').onclick = () => { const m = c(); zoomAt(m.x, m.y, 1.4); };
  $('zoomOut').onclick = () => { const m = c(); zoomAt(m.x, m.y, 1 / 1.4); };
  $('zoomReset').onclick = () => { fitView(); };
  applyZoom();
})();

svg.addEventListener('pointerleave', () => { ui.mouse = null; });

window.addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (e.key === 'Escape') { ui.pending = null; ui.wiring = null; if (ui.deleteMode) toggleDelete(); draw(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && tag !== 'input') { e.preventDefault(); undo(); return; }
  if ((e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') && !e.ctrlKey && !e.metaKey && tag !== 'input' && tag !== 'select' && tag !== 'textarea' && ui.sel && ui.sel.kind === 'item') { e.preventDefault(); EA.rotateSelected(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && tag !== 'input' && tag !== 'select') { e.preventDefault(); deleteSelected(); }
});

// ---------- кнопки ----------
function toggleDelete() {
  ui.deleteMode = !ui.deleteMode;
  $('deleteMode').textContent = '✖ Режим удаления: ' + (ui.deleteMode ? 'ВКЛ' : 'ВЫКЛ');
  $('deleteMode').classList.toggle('active', ui.deleteMode);
}
$('palette').onclick = (e) => { const b = e.target.closest('button[data-type]'); if (b) addComponent(b.dataset.type); };
$('undo').onclick = undo;
$('delSel').onclick = deleteSelected;
$('deleteMode').onclick = toggleDelete;
$('clear').onclick = () => { if (!state.items.length) return; pushHistory(); state = { items: [], wires: [], nextId: 1 }; ui.sel = null; recompute(); renderProps(); };
$('run').onclick = () => { const st = $('status'); st.classList.remove('flash'); void st.offsetWidth; st.classList.add('flash'); };
$('reset').onclick = () => { pushHistory(); state.items.forEach((i) => { if (i.type === 'switch') i.on = false; }); recompute(); renderProps(); };
const tilt = { on: false, rx: 52, rz: -28, k: 1 };
function applyTilt() {
  const st = svg.parentNode, h = $('tiltHint');
  const on = tilt.on && ui.mode === 'real';
  st.classList.toggle('tilt-on', on);
  svg.style.transform = on ? `rotateX(${tilt.rx}deg) rotateZ(${tilt.rz}deg) scale(${tilt.k})` : '';
  if (h) h.hidden = !on;
  $('tilt3d').hidden = ui.mode !== 'real'; $('topView').hidden = !on;
  $('tilt3d').classList.toggle('on', on);
}
function setTilt(on) { tilt.on = on; if (on) { tilt.rx = 52; tilt.rz = -28; tilt.k = 1; } applyTilt(); }
$('tilt3d').onclick = () => setTilt(!tilt.on);
$('topView').onclick = () => setTilt(false);
(() => {
  const st = svg.parentNode; const pts = new Map(); let last = null, d0 = 0, k0 = 1;
  st.addEventListener('pointerdown', (e) => { if (!tilt.on || e.target.closest('.zoombar')) return; st.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY]; if (pts.size === 2) { const a = [...pts.values()]; d0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); k0 = tilt.k; } e.preventDefault(); });
  st.addEventListener('pointermove', (e) => {
    if (!tilt.on || !pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size >= 2) { const a = [...pts.values()]; const d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (d0) tilt.k = Math.max(0.5, Math.min(2.2, k0 * d / d0)); }
    else if (last) { tilt.rz += (e.clientX - last[0]) * 0.4; tilt.rx = Math.max(8, Math.min(80, tilt.rx - (e.clientY - last[1]) * 0.3)); }
    last = [e.clientX, e.clientY]; applyTilt();
  });
  const up = (e) => { pts.delete(e.pointerId); last = pts.size ? [...pts.values()][0] : null; };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  st.addEventListener('wheel', (e) => { if (!tilt.on) return; e.preventDefault(); tilt.k = Math.max(0.5, Math.min(2.2, tilt.k * (e.deltaY < 0 ? 1.1 : 0.9))); applyTilt(); }, { passive: false });
})();
function syncWireKind() {
  if ($('wkTrace')) { $('wkTrace').classList.toggle('on', ui.wireKind !== 'wire'); $('wkWire').classList.toggle('on', ui.wireKind === 'wire'); }
}
if ($('wkTrace')) { $('wkTrace').onclick = () => { ui.wireKind = 'trace'; syncWireKind(); }; $('wkWire').onclick = () => { ui.wireKind = 'wire'; syncWireKind(); }; }
function setMode(m) {
  ui.mode = m;
  $('breadboard').classList.toggle('active', m === 'real'); $('schematic').classList.toggle('active', m !== 'real' && m !== 'paper'); $('paperBtn').classList.toggle('active', m === 'paper');
  try { localStorage.setItem('ea_view', m); } catch (err) { /* не критично */ }
  if (m !== 'real') tilt.on = false;
  if ($('wireKind')) $('wireKind').hidden = m !== 'real';
  applyTilt();
  draw();
}
$('schematic').onclick = () => setMode('schematic');
$('breadboard').onclick = () => setMode('real');
$('paperBtn').onclick = () => setMode('paper');
$('meter').onchange = () => { meterDial = null; updateMeter(); };
if ($('meterGfx')) $('meterGfx').onclick = (e) => { const t = e.target.closest('[data-mm]'); if (t) { $('meter').value = t.dataset.mm; meterDial = t.dataset.dial || null; updateMeter(); if (window.Sound) Sound.sfx('tick'); } };

$('save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'electronics-academy', version: 3, ...state }, null, 1)], { type: 'application/json' }));
  a.download = 'circuit.json'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
$('load').onclick = () => $('file').click();
$('file').onchange = () => {
  const f = $('file').files[0]; $('file').value = '';
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    let d = null; try { d = sanitize(JSON.parse(r.result)); } catch (e) { /* ниже */ }
    if (!d) { alert('Не удалось открыть файл: это не схема Electronics Academy.'); return; }
    pushHistory(); state = d; ui.sel = null; recompute(); renderProps();
  };
  r.readAsText(f);
};

// ---------- примеры ----------
const EX = {
  led() { const b = makeItem('battery', 450, 380), s = makeItem('switch', 200, 140, { on: true }), r = makeItem('resistor', 450, 140), l = makeItem('led', 700, 140); return [[b, 0, s, 0], [s, 1, r, 0], [r, 1, l, 0], [l, 1, b, 1]]; },
  lamp() { const b = makeItem('battery', 450, 380), s = makeItem('switch', 200, 140, { on: true }), l = makeItem('lamp', 600, 140); return [[b, 0, s, 0], [s, 1, l, 0], [l, 1, b, 1]]; },
  lampOff() { const b = makeItem('battery', 450, 380), s = makeItem('switch', 200, 140, { on: false }), l = makeItem('lamp', 600, 140); return [[b, 0, s, 0], [s, 1, l, 0], [l, 1, b, 1]]; },
  short() { const b = makeItem('battery', 450, 260); return [[b, 0, b, 1]]; },
  noR() { const b = makeItem('battery', 450, 380), l = makeItem('led', 450, 140); return [[b, 0, l, 0], [l, 1, b, 1]]; },
  parallel() { const b = makeItem('battery', 200, 260), l1 = makeItem('lamp', 560, 140), l2 = makeItem('lamp', 560, 380); return [[b, 0, l1, 0], [b, 0, l2, 0], [l1, 1, b, 1], [l2, 1, b, 1]]; },
  series() { const b = makeItem('battery', 450, 380), l1 = makeItem('lamp', 250, 140), l2 = makeItem('lamp', 650, 140); return [[b, 0, l1, 0], [l1, 1, l2, 0], [l2, 1, b, 1]]; },
  fan() { const b = makeItem('battery', 450, 380), s = makeItem('switch', 200, 140, { on: true }), m = makeItem('motor', 600, 140); return [[b, 0, s, 0], [s, 1, m, 0], [m, 1, b, 1]]; },
  digit() { const b = makeItem('battery', 150, 260), r = makeItem('resistor', 300, 140), d = makeItem('seg7', 600, 260); return [[b, 0, d, 0], [b, 0, d, 5], [b, 0, d, 6], [b, 0, d, 2], [b, 0, d, 3], [d, 7, r, 1], [r, 0, b, 1]]; },
  buzz() { const b = makeItem('battery', 450, 380), s = makeItem('switch', 200, 140, { on: true }), z = makeItem('buzzer', 600, 140); return [[b, 0, s, 0], [s, 1, z, 0], [z, 1, b, 1]]; },
  start() { makeItem('battery', 200, 380); makeItem('switch', 200, 140); makeItem('resistor', 450, 140); makeItem('lamp', 700, 140); return []; },
};
function loadExample(name) {
  if (!EX[name]) return;
  pushHistory();
  state = { items: [], wires: [], nextId: 1 };
  const ws = EX[name]();
  ws.forEach(([a, ai, b, bi], k) => state.wires.push({ id: k + 1, a: a.id, ai, b: b.id, bi, kind: 'trace', broken: false }));
  ui.sel = null; ui.pending = null; recompute(); renderProps();
}
(function () {
  const b = $('soundBtn'); if (!b) return;
  const upd = () => { b.textContent = window.Sound && Sound.isEnabled() ? '🔊 Звук' : '🔇 Без звука'; };
  b.onclick = () => { if (window.Sound) Sound.setEnabled(!Sound.isEnabled()); upd(); };
  upd();
})();
$('examples').onchange = () => { loadExample($('examples').value); $('examples').value = ''; };

// ---------- викторина ----------
const QUIZ = [
  ['Зачем в цепь со светодиодом добавляют резистор?', ['Чтобы ограничить ток', 'Чтобы увеличить напряжение', 'Чтобы заменить батарею'], 0],
  ['Что произойдёт, если соединить «+» и «−» батареи проводом без нагрузки?', ['Ничего, цепь разомкнута', 'Короткое замыкание: очень большой ток', 'Напряжение удвоится'], 1],
  ['Закон Ома для участка цепи:', ['I = U · R', 'I = U / R', 'I = R / U'], 1],
  ['Как течёт ток в последовательной цепи?', ['Через все элементы одинаковый', 'Больше всего через первый', 'Делится поровну между элементами'], 0],
];
let qi = 0, qDone = 0, qScore = 0;
function showQ() {
  const q = QUIZ[qi];
  $('qText').textContent = `Вопрос ${qi + 1} из ${QUIZ.length}. ${q[0]}`;
  $('qResult').textContent = ''; $('qNext').hidden = true;
  const box = $('qOpts'); box.innerHTML = '';
  q[1].forEach((t, k) => {
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = t;
    b.onclick = () => {
      if (box.dataset.done === String(qi)) return;
      box.dataset.done = String(qi);
      const good = k === q[2];
      b.classList.add(good ? 'ok' : 'bad');
      if (!good) box.children[q[2]].classList.add('ok');
      if (good) qScore++;
      qDone++;
      $('qResult').textContent = good ? 'Верно!' : 'Не совсем. Правильный ответ подсвечен.';
      $('qNext').hidden = false;
      $('qNext').textContent = qi === QUIZ.length - 1 ? 'Показать результат' : 'Следующий вопрос →';
    };
    box.appendChild(b);
  });
}
$('qNext').onclick = () => {
  if (qi === QUIZ.length - 1) {
    $('qText').textContent = `Результат: ${qScore} из ${QUIZ.length}.`; $('qOpts').innerHTML = ''; $('qOpts').dataset.done = '';
    $('qResult').textContent = qScore === QUIZ.length ? 'Отлично!' : 'Попробуй ещё раз.';
    $('qNext').textContent = 'Пройти заново'; qi = -1; qScore = 0; qDone = 0;
    return;
  }
  qi++; showQ();
};

// ---------- осциллограф и время ----------
const scope = $('scope'), sctx = scope.getContext('2d');
const TRACE_COLORS = ['#ffb454', '#ffd166', '#4bd49a', '#ff6978'];
const niceNum = (x) => { const e = Math.pow(10, Math.floor(Math.log10(x))), f = x / e; return ([1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((m) => f <= m + 1e-9) || 10) * e; };
const fmtT = (t) => (t >= 1 ? +t.toPrecision(3) + ' с' : t >= 1e-3 ? +(t * 1e3).toPrecision(3) + ' мс' : +(t * 1e6).toPrecision(3) + ' мкс');
function drawScope() {
  const dyn = isDynamic();
  $('scopeBox').hidden = !dyn;
  if (!dyn) return;
  const w = scope.width, h = scope.height, c = sctx;
  c.fillStyle = '#14100e'; c.fillRect(0, 0, w, h);
  c.lineWidth = 1;
  for (let i = 0; i <= 10; i++) { c.strokeStyle = i === 5 ? '#524943' : '#2e2723'; c.beginPath(); c.moveTo(i * w / 10 + .5, 0); c.lineTo(i * w / 10 + .5, h); c.stroke(); }
  for (let j = 0; j <= 8; j++) { c.strokeStyle = j === 4 ? '#524943' : '#2e2723'; c.beginPath(); c.moveTo(0, j * h / 8 + .5); c.lineTo(w, j * h / 8 + .5); c.stroke(); }
  const vms = state.items.filter((i) => i.type === 'voltmeter').slice(0, 4);
  c.font = '13px "Segoe UI",Arial,sans-serif';
  if (!vms.length) { c.fillStyle = '#a5b6cd'; c.fillText('Подключи вольтметр (Ⓥ) к нужному месту цепи, чтобы увидеть сигнал.', 16, 28); return; }
  const data = vms.map((vm) => sim.series(vm.id));
  let vmax = 0; data.forEach((d) => d.forEach((v) => { if (Math.abs(v) > vmax) vmax = Math.abs(v); }));
  const yMax = niceNum(Math.max(vmax * 1.25, 0.1));
  data.forEach((d, k) => {
    if (!d.length) return;
    c.strokeStyle = TRACE_COLORS[k]; c.lineWidth = 2; c.beginPath();
    for (let i = 0; i < d.length; i++) {
      const x = i / (sim.constructor.N - 1) * w, y = h / 2 - d[i] / yMax * (h / 2 - 4);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.stroke();
  });
  c.fillStyle = '#a5b6cd';
  c.fillText(`${+(yMax / 4).toPrecision(2)} В/дел · ${fmtT(sim.window / 10)}/дел`, 10, h - 8);
  vms.forEach((vm, k) => {
    const txt = `${vm.ref}: ${S.fmtV(report.sim.comps[vm.id].v)}`, y = 8 + k * 20;
    c.fillStyle = 'rgba(20,16,14,.85)'; c.fillRect(w - 150, y - 2, 146, 18);
    c.fillStyle = TRACE_COLORS[k]; c.fillText(txt, w - 144, y + 12);
  });
  $('simTime').textContent = `t = ${fmtT(sim.t)}`;
}
let lastFrame = performance.now(), lastUi = 0;
function tick(now) {
  const dtf = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (running && isDynamic()) {
    report = sim.advance(state.items, state.wires, sim.window * dtf / 4, 40);
    draw(); drawScope();
    if (now - lastUi > 120) { lastUi = now; refreshUI(); }
  }
  requestAnimationFrame(tick);
}
$('timebase').onchange = () => { sim.setWindow(+$('timebase').value); drawScope(); };
$('simToggle').onclick = () => { running = !running; $('simToggle').textContent = running ? '⏸ Пауза' : '▶ Пуск'; };
$('simReset').onclick = () => { sim.reset(); recompute(); };
requestAnimationFrame(tick);

// ---------- старт ----------
let restored = null;
try { restored = sanitize(JSON.parse(localStorage.getItem(STORE))); } catch (e) { restored = null; }
if (restored) state = restored;
report = S.analyze(state.items, state.wires);
renderLesson();
if (restored) recompute(); else { loadStarter(); history = []; }
renderProps(); showQ();
// доступ для экскурсий (tour.js): только чтение состояния и безопасные действия
window.EA = {
  snapshot() {
    const l = lesson(), st = prog.tasks[l.id] || [];
    return { items: state.items, wires: state.wires, sel: ui.sel && ui.sel.kind === 'item' ? item(ui.sel.id) : null, mode: ui.mode, report, lessonId: l.id, tasksDone: st.filter(Boolean).length, meter: $('meter').value, timebase: sim.window, running };
  },
  fillProps: fillItemProps, newItemDefaults(type, props) { return { id: 0, type, x: 0, y: 0, flip: false, ref: '', ...TYPES[type].defaults, ...(props || {}) }; }, addWithProps(type, props) { const n = state.items.length; addComponent(type); const it = state.items[state.items.length - 1]; if (it && state.items.length > n) { Object.assign(it, props || {}); if (type === 'switch') it.on = !!(props && props.on); recompute(); } return it; },
  undo, deleteSelected, fitView, rotateSelected() { const it = ui.sel && ui.sel.kind === 'item' ? item(ui.sel.id) : null; if (it) { pushHistory(); it.rot = (((it.rot | 0) + 1) & 3); recompute(); } }, flipSelected() { const it = ui.sel && ui.sel.kind === 'item' ? item(ui.sel.id) : null; if (it && it.type !== 'ground') { pushHistory(); it.flip = !it.flip; recompute(); } }, hasSel: () => !!ui.sel, selKind: () => (ui.sel ? ui.sel.kind : null), canUndo: () => history.length > 0, deleteMode: () => ui.deleteMode,
  zoomBy(k) { const m = { x: zoom.x + zoom.w / 2, y: zoom.y + zoom.h / 2 }; zoomAt(m.x, m.y, k); }, relayout() { applyZoom(); },
  loadExample, gotoLesson, setMode, setWireKind: (k) => { ui.wireKind = k === 'wire' ? 'wire' : 'trace'; syncWireKind(); }, wireKind: () => ui.wireKind,
  // лаборатория: добавление деталей с номиналом, провода, очистка, перерисовка
  addItems(type, props, n) {
    pushHistory(); const ids = [];
    for (let k = 0; k < n; k++) {
      let spot = null;
      for (let y = 120; y <= 420 && !spot; y += 70) for (let x = 130; x <= 830 && !spot; x += 140) if (!state.items.some((i) => Math.abs(i.x - x) < 120 && Math.abs(i.y - y) < 60)) spot = { x, y };
      if (!spot) spot = { x: snap(150 + Math.random() * 650), y: snap(100 + Math.random() * 330) };
      ids.push(makeItem(type, spot.x, spot.y, props || {}).id);
    }
    ui.sel = { kind: 'item', id: ids[ids.length - 1] }; recompute(); renderProps(); return ids;
  },
  addWireBetween(a, ai, b, bi) { addWire({ id: a, pin: ai }, { id: b, pin: bi }); },
  clearAll() { pushHistory(); state.items = []; state.wires = []; ui.sel = null; ui.pending = null; recompute(); renderProps(); },
  toSvg, hitPin, hitItem, redraw() { draw(); },
  pinPos, 
  // группа детали «как в жизни» для чужих экранов (мастерская ремонта)
  partG(it, c) { const fl = it.flip && it.type !== 'ground', body = Real.symbol(it, c || null); return `<g transform="translate(${it.x} ${it.y})">${fl ? `<g transform="scale(-1,1)">${body}</g>` : body}</g>`; },
  defsSvg() { return `<defs><radialGradient id="gl-lamp"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/></radialGradient>${Object.entries(LED_COLORS).map(([k, q]) => `<radialGradient id="gl-${k}"><stop offset="0" stop-color="${q.hex}" stop-opacity=".95"/><stop offset="1" stop-color="${q.hex}" stop-opacity="0"/></radialGradient>`).join('')}${Real.defs()}</defs>`; },
  // картинка детали для справочника: mode 'schematic' | 'real'; c — состояние (on, brightness, speed, segs ...)
  partSvg(type, props, mode, c) {
    if (!TYPES[type]) return '';
    const it = { id: 0, type, x: 0, y: 0, flip: false, ref: '', ...TYPES[type].defaults, ...(props || {}) };
    let body = '';
    try { body = mode === 'real' ? Real.symbol(it, c || null) : symbol(it, c || null); } catch (e) { body = ''; }
    const defs = `<defs>${Object.entries(LED_COLORS).map(([k, q]) => `<radialGradient id="gl-${k}"><stop offset="0" stop-color="${q.hex}" stop-opacity=".95"/><stop offset="1" stop-color="${q.hex}" stop-opacity="0"/></radialGradient>`).join('')}${Real.defs()}</defs>`;
    return `<svg viewBox="-70 -62 140 124" class="part-svg" xmlns="http://www.w3.org/2000/svg">${defs}${body}</svg>`;
  },
  progress() { return { done: prog.done, lessons: Lessons.LESSONS.map((l) => ({ id: l.id, title: l.title, puzzle: !!l.stars, stars: l.stars || 0 })) }; },
};
// Единый набор градиентов и фильтров в самом начале страницы. Без него на телефоне корпуса деталей пропадали:
// одинаковые id объявлены в десятках миниатюр палитры, а палитра там спрятана в закрытый лист (display:none),
// и url(#...) указывал на недоступный первый экземпляр. Элемент должен быть в дереве и не иметь display:none.
try {
  const h = document.createElement('div');
  h.innerHTML = '<svg id="eaGlobalDefs" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden;aspect-ratio:auto;max-width:none;pointer-events:none" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="gl-lamp"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/></radialGradient>' +
    Object.entries(LED_COLORS).map(([k, q]) => `<radialGradient id="gl-${k}"><stop offset="0" stop-color="${q.hex}" stop-opacity=".95"/><stop offset="1" stop-color="${q.hex}" stop-opacity="0"/></radialGradient>`).join('') + Real.defs() + '</defs></svg>';
  document.body.insertBefore(h.firstChild, document.body.firstChild);
} catch (e) { /* не критично */ }
try { { const v = localStorage.getItem('ea_view'); if (v === 'real' || v === 'paper') setMode(v); } } catch (e) { /* не критично */ }
})();
