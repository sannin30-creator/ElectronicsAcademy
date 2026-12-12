/*
 * Электроника Academy — учебный решатель цепей постоянного тока.
 *
 * Метод узловых потенциалов. Все элементы сведены к проводимостям и источникам тока:
 *  - источник: идеальная ЭДС + внутреннее сопротивление 0.2 Ом (эквивалент Нортона);
 *  - резистор / лампа: обычное сопротивление;
 *  - выключатель: 1 мОм (замкнут) или 1 нСм (разомкнут);
 *  - светодиод: кусочно-линейная модель (порог Uд + 10 Ом), состояние уточняется итерациями.
 *
 * Модуль работает и в браузере (window.Solver), и в Node (require).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Solver = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const R_BATTERY = 0.2;
  const R_SWITCH = 0.001;
  const G_OFF = 1e-9;
  const G_MIN = 1e-10;
  const LED_RON = 10;
  const LED_MAX_A = 0.03; // допустимый ток светодиода
  const SHORT_A = 5; // порог «короткого замыкания»
  const FLOW_A = 1e-4; // ток, начиная с которого считаем, что «ток идёт»

  const LED_COLORS = {
    red: { name: 'красный', vf: 1.9, hex: '#ff4d5e' },
    yellow: { name: 'жёлтый', vf: 2.0, hex: '#ffd166' },
    green: { name: 'зелёный', vf: 2.1, hex: '#4bd49a' },
    blue: { name: 'синий', vf: 3.0, hex: '#52c5ff' },
  };

  const TYPES = {
    battery: { name: 'Источник питания', ref: 'BAT', pins: ['+', '−'], defaults: { value: 9, rint: 0.2 } },
    switch: { name: 'Выключатель', ref: 'SW', pins: ['1', '2'], defaults: {} },
    resistor: { name: 'Резистор', ref: 'R', pins: ['A', 'B'], defaults: { value: 330 } },
    motor: { name: 'Мотор с вентилятором', ref: 'M', pins: ['A', 'B'], defaults: { value: 9 } }, // value — рабочее напряжение, В
    buzzer: { name: 'Зуммер', ref: 'BZ', pins: ['+', '−'], defaults: {} },
    lamp: { name: 'Лампа', ref: 'LAMP', pins: ['A', 'B'], defaults: { value: 90 } },
    led: { name: 'Светодиод', ref: 'LED', pins: ['A', 'K'], defaults: { color: 'red' } },
    ground: { name: 'Земля', ref: 'GND', pins: ['G'], defaults: {} },
    pot: { name: 'Потенциометр', ref: 'RP', pins: ['A', 'B', 'W'], defaults: { value: 10000, pos: 0.5 } },
    ldr: { name: 'Фоторезистор', ref: 'LDR', pins: ['A', 'B'], defaults: { light: 0.5 } },
    ntc: { name: 'Термистор NTC', ref: 'NTC', pins: ['A', 'B'], defaults: { temp: 25 } },
    voltmeter: { name: 'Вольтметр', ref: 'PV', pins: ['+', '−'], defaults: {} },
    diode: { name: 'Диод', ref: 'D', pins: ['A', 'K'], defaults: {} },
    zener: { name: 'Стабилитрон', ref: 'DZ', pins: ['A', 'K'], defaults: { value: 5.1 } },
    npn: { name: 'Транзистор NPN', ref: 'Q', pins: ['B', 'C', 'E'], defaults: {} },
    nmos: { name: 'Полевой транзистор N', ref: 'M', pins: ['G', 'D', 'S'], defaults: {} },
    capacitor: { name: 'Конденсатор', ref: 'C', pins: ['A', 'B'], defaults: { value: 100 } }, // value, мкФ
    inductor: { name: 'Катушка', ref: 'L', pins: ['A', 'B'], defaults: { value: 100 } }, // value, мГн
    opamp: { name: 'Операционный усилитель', ref: 'OA', pins: ['IN+', 'IN−', 'OUT'], defaults: { value: 9 } }, // value — питание ±, В
    timer555: { name: 'Таймер 555', ref: 'U', pins: ['VCC', 'GND', 'TRG', 'THR', 'DIS', 'OUT'], defaults: {} },
    gate: { name: 'Логический вентиль', ref: 'GATE', pins: ['A', 'B', 'Y'], defaults: { kind: 'nand', value: 5 } }, // value — питание логики, В
    bar: { name: 'Светодиодная шкала', ref: 'BAR', pins: ['1', '2', '3', '4', '5', '6', '7', '8', 'COM'], defaults: { color: 'green' } }, // 8 светодиодов, общий катод
    seg7: { name: 'Семисегментный индикатор', ref: 'DS', pins: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'COM'], defaults: { color: 'red' } }, // общий катод
    relay: { name: 'Реле', ref: 'K', pins: ['К+', 'К−', 'COM', 'NO', 'NC'], defaults: { value: 9 } }, // value — рабочее напряжение катушки, В
    dff: { name: 'D-триггер', ref: 'FF', pins: ['D', 'CLK', 'Q', 'NQ'], defaults: { value: 5 } },
    gen: { name: 'Генератор', ref: 'G', pins: ['+', '−'], defaults: { value: 5, freq: 100, duty: 0.5, wave: 'square' } },
  };
  const isSource = (it) => it.type === 'battery' || it.type === 'gen';
  const DYNAMIC = ['capacitor', 'inductor', 'gen', 'timer555', 'gate', 'dff', 'relay'];
  const GATE_KINDS = { and: 'И', or: 'ИЛИ', nand: 'И-НЕ', nor: 'ИЛИ-НЕ', xor: 'исключающее ИЛИ', not: 'НЕ' };
  const gateF = (kind, a, b) => (kind === 'and' ? a & b : kind === 'or' ? a | b : kind === 'nand' ? 1 - (a & b) : kind === 'nor' ? 1 - (a | b) : kind === 'xor' ? a ^ b : 1 - a);
  const logicVdd = (it) => Math.max(1, Number(it.value) || 5);
  const unusedPin = (it, i) => (it.type === 'gate' && it.kind === 'not' && i === 1) || ((it.type === 'seg7' || it.type === 'bar') && i < SEG_N[it.type]); // сегменты можно не подключать
  const RELAY_COIL_R = 100, RELAY_R_ON = 0.05, RELAY_PULL = 0.6, RELAY_DROP = 0.3, RELAY_BURN_K = 2, RELAY_MAX_A = 3;
  const MOTOR_R = 27, MOTOR_START_V = 0.8, MOTOR_BURN_K = 1.5, BUZZER_R = 150, BUZZER_ON_V = 2.5, BUZZER_MAX_V = 18;
  const T555_MIN_VCC = 4.5, T555_DROP = 1.7, T555_RH = 20, T555_RL = 10, T555_VLOW = 0.1, T555_IQ_R = 3000, T555_MAX_A = 0.2, LOGIC_ROUT = 50, LOGIC_MAX_A = 0.025, G_LOGIC_PD = 1e-6;
  // напряжение генератора в момент t
  function genV(it, t) {
    const amp = Number(it.value) || 0, f = Math.max(0.001, Number(it.freq) || 1);
    if (it.wave === 'sine') return amp * Math.sin(2 * Math.PI * f * t);
    const duty = Math.max(0, Math.min(1, it.duty === undefined ? 0.5 : it.duty));
    return ((t * f) % 1) < duty ? amp : 0;
  }
  const srcV = (it, t) => (it.type === 'gen' ? genV(it, t) : Number(it.value) || 0);
  const G_BE_OFF = 1e-6; // слабая «утечка» база–эмиттер, чтобы плавающая база не открывала транзистор
  const BETA = 100, VBE = 0.7, VCE_SAT = 0.2, R_SAT = 2, NPN_MAX_A = 0.5;
  const VTH = 2, K_MOS = 5, G_MOS_MAX = 20, MOS_MAX_A = 1;
  const OA_GAIN = 1e5, OA_GOUT = 0.1, OA_MAX_A = 0.05;
  const oaLim = (it) => Math.max(1, (Number(it.value) || 9) - 1);
  const R_ZENER = 5, ZENER_MAX_W = 0.5;
  const DIODE_VF = 0.7, DIODE_MAX_A = 1, R_RATING_W = 0.25;
  const isDiodeLike = (t) => t === 'led' || t === 'diode';
  const vfOf = (it) => (it.type === 'diode' ? DIODE_VF : (LED_COLORS[it.color] || LED_COLORS.red).vf);
  const rBat = (it) => Math.max(0.01, it.rint === undefined ? R_BATTERY : Number(it.rint) || R_BATTERY);
  // сопротивление «пассивных» двухвыводных элементов
  function effR(it) {
    switch (it.type) {
      case 'ldr': return 1e5 * Math.pow(0.005, Math.max(0, Math.min(1, it.light === undefined ? 0.5 : it.light)));
      case 'ntc': {
        const t = (it.temp === undefined ? 25 : Number(it.temp)) + 273.15;
        return 10000 * Math.exp(3950 * (1 / t - 1 / 298.15));
      }
      case 'voltmeter': return 1e7;
      case 'motor': return MOTOR_R;
      case 'buzzer': return BUZZER_R;
      default: return clampR(it.value);
    }
  }

  const key = (id, pin) => id + ':' + pin;
  const clampR = (r) => Math.max(0.01, Number(r) || 0.01);

  function gauss(A, b, n) {
    const x = new Float64Array(n);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-30) continue;
      if (p !== c) {
        [A[p], A[c]] = [A[c], A[p]];
        [b[p], b[c]] = [b[c], b[p]];
      }
      for (let r = c + 1; r < n; r++) {
        const f = A[r][c] / A[c][c];
        if (f === 0) continue;
        for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
        b[r] -= f * b[c];
      }
    }
    for (let r = n - 1; r >= 0; r--) {
      let s = b[r];
      for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
      x[r] = Math.abs(A[r][r]) < 1e-30 ? 0 : s / A[r][r];
    }
    return x;
  }

  /**
   * items: [{id,type,value?,color?,on?}]
   * wires: [{a,ai,b,bi}]
   */
  // Семисегментный индикатор = 7 светодиодов с общим катодом. Раскрываем его в обычные светодиоды,
  // считаем как обычно и собираем результат обратно в одну деталь.
  const SEG_DIGITS = { '1111110': 0, '0110000': 1, '1101101': 2, '1111001': 3, '0110011': 4, '1011011': 5, '1011111': 6, '1110000': 7, '1111111': 8, '1111011': 9 };
  const SEG_BASE = 1e6;
  const SEG_N = { seg7: 7, bar: 8 };
  function solve(items, wires, opts) {
    const segs = items.filter((i) => SEG_N[i.type]);
    if (!segs.length) return solveCore(items, wires, opts);
    const vid = (id, k) => SEG_BASE + id * 10 + k, ids = new Set(segs.map((i) => i.id)), segOf = new Map(segs.map((i) => [i.id, i.type]));
    const items2 = items.filter((i) => i.type !== 'seg7'), wires2 = [];
    for (const sg of segs) for (let k = 0; k < SEG_N[sg.type]; k++) items2.push({ id: vid(sg.id, k), type: 'led', color: sg.color || 'red' });
    const mapPin = (id, pin) => (ids.has(id) ? (pin < SEG_N[segOf.get(id)] ? [vid(id, pin), 0] : [vid(id, 0), 1]) : [id, pin]);
    for (const w of wires) {
      const [a, ai] = mapPin(w.a, w.ai), [b, bi] = mapPin(w.b, w.bi);
      wires2.push({ ...w, a, ai, b, bi });
    }
    for (const sg of segs) for (let k = 1; k < SEG_N[sg.type]; k++) wires2.push({ a: vid(sg.id, 0), ai: 1, b: vid(sg.id, k), bi: 1 }); // общий катод
    const res = solveCore(items2, wires2, opts);
    for (const sg of segs) {
      const on = [], cur = [];
      let total = 0, burnt = false, vmax = 0;
      const n = SEG_N[sg.type];
      for (let k = 0; k < n; k++) {
        const c = res.comps[vid(sg.id, k)];
        on.push(c.on ? 1 : 0); cur.push(c.i); total += Math.max(0, c.i); burnt = burnt || !!c.burnt; vmax = Math.max(vmax, c.v);
        res.pinIn[key(sg.id, k)] = res.pinIn[key(vid(sg.id, k), 0)] || 0;
        delete res.comps[vid(sg.id, k)];
      }
      res.pinIn[key(sg.id, n)] = -total;
      const code = on.join('');
      res.comps[sg.id] = { v: vmax, i: total, segs: on, segI: cur, digit: sg.type === 'seg7' && code in SEG_DIGITS ? SEG_DIGITS[code] : null, level: on.reduce((a, b) => a + b, 0), on: on.some(Boolean), brightness: on.some(Boolean) ? 1 : 0, power: 0, burnt };
    }
    for (const k of Object.keys(res.pinIn)) if (+k.split(':')[0] >= SEG_BASE) delete res.pinIn[k];
    return res;
  }
  function solveCore(items, wires, opts) {
    opts = opts || {};
    const dt = opts.dt || 0, tNow = opts.t || 0, dyn = opts.state || {};
    const dget = (id) => (dyn.dig && dyn.dig.get(id)) || {};
    const capV = (id) => (dyn.caps && dyn.caps.get(id)) || 0, indI = (id) => (dyn.inds && dyn.inds.get(id)) || 0;
    // --- объединяем контакты, соединённые проводами (идеальный провод) ---
    const parent = new Map();
    const find = (k) => {
      let r = k;
      while (parent.get(r) !== r) r = parent.get(r);
      while (parent.get(k) !== r) {
        const n = parent.get(k);
        parent.set(k, r);
        k = n;
      }
      return r;
    };
    const union = (a, b) => {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };
    items.forEach((it) => TYPES[it.type].pins.forEach((_, i) => parent.set(key(it.id, i), key(it.id, i))));
    wires.forEach((w) => {
      if (w.broken) return; // оборванный провод / оторванная дорожка не проводит ток
      const ka = key(w.a, w.ai), kb = key(w.b, w.bi);
      if (parent.has(ka) && parent.has(kb)) union(ka, kb);
    });

    // --- опорный узел (0 В): земля, иначе минус первого источника ---
    const grounds = items.filter((i) => i.type === 'ground');
    grounds.slice(1).forEach((g) => union(key(grounds[0].id, 0), key(g.id, 0)));
    let refRoot = null;
    if (grounds.length) refRoot = find(key(grounds[0].id, 0));
    else {
      const bat = items.find(isSource);
      if (bat) refRoot = find(key(bat.id, 1));
    }

    const idx = new Map();
    let n = 0;
    for (const k of parent.keys()) {
      const r = find(k);
      if (r === refRoot || idx.has(r)) continue;
      idx.set(r, n++);
    }
    const nodeOf = (id, pin) => {
      const r = find(key(id, pin));
      return r === refRoot ? -1 : idx.get(r);
    };

    const ledOn = new Map(items.filter((i) => isDiodeLike(i.type)).map((i) => [i.id, false]));
    const bjt = new Map(items.filter((i) => i.type === 'npn').map((i) => [i.id, { be: false, mode: 'act' }]));
    const mosG = new Map(items.filter((i) => i.type === 'nmos').map((i) => [i.id, 0]));
    const oa = new Map(items.filter((i) => i.type === 'opamp').map((i) => [i.id, ['hi', 'lo'].includes(dget(i.id).oa) ? dget(i.id).oa : 'lin']));
    const t555 = new Map(items.filter((i) => i.type === 'timer555').map((i) => [i.id, false]));
    const zen = new Map(items.filter((i) => i.type === 'zener').map((i) => [i.id, 'off']));
    const zVz = (it) => Math.max(1, Number(it.value) || 5.1);
    let V = new Float64Array(n);

    const build = () => {
      const A = Array.from({ length: n }, () => new Float64Array(n));
      const b = new Float64Array(n);
      const stampG = (p, q, g) => {
        if (p >= 0) A[p][p] += g;
        if (q >= 0) A[q][q] += g;
        if (p >= 0 && q >= 0) {
          A[p][q] -= g;
          A[q][p] -= g;
        }
      };
      const stampI = (p, q, i) => {
        if (p >= 0) b[p] += i;
        if (q >= 0) b[q] -= i;
      };
      const addA = (r, c, v) => { if (r >= 0 && c >= 0) A[r][c] += v; };
      for (const it of items) {
        if (it.type === 'ground') continue;
        const p = nodeOf(it.id, 0), q = nodeOf(it.id, 1);
        if (it.type === 'npn') {
          const bn = p, cn = q, en = nodeOf(it.id, 2), st = bjt.get(it.id);
          if (st.be) {
            const g = 1 / LED_RON;
            stampG(bn, en, g);
            stampI(bn, en, VBE * g);
            if (st.mode === 'act') {
              const gm = BETA * g; // Iк = β·Iб, Iб = (Uбэ − 0.7) / 10
              addA(cn, bn, gm); addA(cn, en, -gm); addA(en, bn, -gm); addA(en, en, gm);
              if (cn >= 0) b[cn] += gm * VBE;
              if (en >= 0) b[en] -= gm * VBE;
            } else {
              stampG(cn, en, 1 / R_SAT);
              stampI(cn, en, VCE_SAT / R_SAT);
            }
          } else {
            stampG(bn, en, G_BE_OFF);
            stampG(cn, en, G_OFF);
          }
          continue;
        }
        if (it.type === 'opamp') {
          const pn = p, nn = q, on = nodeOf(it.id, 2), so = oa.get(it.id);
          addA(on, on, OA_GOUT);
          if (so === 'lin') { addA(on, pn, -OA_GOUT * OA_GAIN); addA(on, nn, OA_GOUT * OA_GAIN); }
          else if (on >= 0) b[on] += OA_GOUT * (so === 'hi' ? 1 : -1) * oaLim(it);
          continue;
        }
        if (it.type === 'timer555') {
          const vc = nodeOf(it.id, 0), gn = nodeOf(it.id, 1), ds = nodeOf(it.id, 4), ou = nodeOf(it.id, 5), q1 = dget(it.id).q ? 1 : 0;
          stampG(vc, gn, 1 / T555_IQ_R);
          if (t555.get(it.id)) {
            if (q1) { stampG(ou, vc, 1 / T555_RH); stampI(ou, vc, -T555_DROP / T555_RH); }
            else { stampG(ou, gn, 1 / T555_RL); stampI(ou, gn, T555_VLOW / T555_RL); stampG(ds, gn, 1 / T555_RL); }
          }
          continue;
        }
        if (it.type === 'relay') {
          const on = !!dget(it.id).on, com = nodeOf(it.id, 2);
          stampG(nodeOf(it.id, 0), nodeOf(it.id, 1), 1 / RELAY_COIL_R);
          stampG(com, nodeOf(it.id, 3), on ? 1 / RELAY_R_ON : G_OFF);
          stampG(com, nodeOf(it.id, 4), on ? G_OFF : 1 / RELAY_R_ON);
          continue;
        }
        if (it.type === 'gate' || it.type === 'dff') {
          const vdd = logicVdd(it), q1 = dget(it.id).q ? 1 : 0, g = 1 / LOGIC_ROUT;
          const out = nodeOf(it.id, 2);
          stampG(nodeOf(it.id, 0), -1, G_LOGIC_PD); stampG(nodeOf(it.id, 1), -1, G_LOGIC_PD); // входы слабо подтянуты к 0
          stampG(out, -1, g); stampI(out, -1, (q1 ? vdd : 0) * g);
          if (it.type === 'dff') { const nq = nodeOf(it.id, 3); stampG(nq, -1, g); stampI(nq, -1, (q1 ? 0 : vdd) * g); }
          continue;
        }
        if (it.type === 'nmos') {
          stampG(q, nodeOf(it.id, 2), mosG.get(it.id) + G_OFF);
          continue;
        }
        if (it.type === 'zener') {
          const stz = zen.get(it.id);
          if (stz === 'fwd') { stampG(p, q, 1 / LED_RON); stampI(p, q, DIODE_VF / LED_RON); }
          else if (stz === 'zen') { stampG(q, p, 1 / R_ZENER); stampI(q, p, zVz(it) / R_ZENER); }
          else stampG(p, q, G_OFF);
          continue;
        }
        switch (it.type) {
          case 'pot': {
            const r = clampR(it.value), pos = Math.max(0, Math.min(1, it.pos === undefined ? 0.5 : it.pos)), w = nodeOf(it.id, 2);
            // pos: 0 — движок у вывода B («−»), 1 — у вывода A («+»)
            stampG(p, w, 1 / clampR(r * (1 - pos)));
            stampG(w, q, 1 / clampR(r * pos));
            break;
          }
          case 'ldr':
          case 'ntc':
          case 'voltmeter':
            stampG(p, q, 1 / effR(it));
            break;
          case 'gen':
          case 'battery': {
            const g = 1 / rBat(it);
            stampG(p, q, g);
            stampI(p, q, srcV(it, tNow) * g);
            break;
          }
          case 'capacitor': {
            if (dt) { const g = (Math.max(1e-9, Number(it.value) || 0) * 1e-6) / dt; stampG(p, q, g); stampI(p, q, g * capV(it.id)); }
            else stampG(p, q, G_OFF);
            break;
          }
          case 'inductor': {
            if (dt) { const g = dt / (Math.max(1e-6, Number(it.value) || 0) * 1e-3); stampG(p, q, g); stampI(p, q, -indI(it.id)); }
            else stampG(p, q, 1 / R_SWITCH);
            break;
          }
          case 'resistor':
          case 'lamp':
            stampG(p, q, 1 / clampR(it.value));
            break;
          case 'motor':
          case 'buzzer':
            stampG(p, q, 1 / effR(it));
            break;
          case 'switch':
            stampG(p, q, it.on ? 1 / R_SWITCH : G_OFF);
            break;
          case 'diode':
          case 'led': {
            if (ledOn.get(it.id)) {
              const g = 1 / LED_RON;
              const vf = vfOf(it);
              stampG(p, q, g);
              stampI(p, q, vf * g);
            } else stampG(p, q, G_OFF);
            break;
          }
        }
      }
      for (let i = 0; i < n; i++) A[i][i] += G_MIN;
      return { A, b };
    };

    const vOf = (id, pin) => {
      const k = nodeOf(id, pin);
      return k < 0 ? 0 : V[k];
    };

    // Положительная обратная связь (триггер Шмитта): «линейное» состояние ОУ неустойчиво.
    // Принудительно ставим выход в «+» и в «−» и смотрим, как меняется разность входов.
    const posFb = (it) => {
      const V0 = V, keep = oa.get(it.id), d = [];
      for (const st of ['hi', 'lo']) {
        oa.set(it.id, st);
        const { A, b } = build();
        V = gauss(A, b, n);
        d.push(vOf(it.id, 0) - vOf(it.id, 1));
      }
      oa.set(it.id, keep); V = V0;
      const [dh, dl] = d;
      if (!(dh > dl + 1e-9)) return null; // отрицательная связь — обычный линейный режим
      if (dh > 0 && dl < 0) return dget(it.id).oa === 'lo' ? 'lo' : 'hi'; // гистерезис: помним прошлое
      return dh > 0 ? 'hi' : 'lo';
    };
    for (let pass = 0; pass < 4; pass++) {
    for (let iter = 0; iter < 100; iter++) {
      const { A, b } = build();
      V = gauss(A, b, n);
      let changed = false;
      for (const it of items) {
        if (it.type === 'npn') {
          const st = bjt.get(it.id);
          const vbe = vOf(it.id, 0) - vOf(it.id, 2), vce = vOf(it.id, 1) - vOf(it.id, 2);
          const be = vbe > VBE;
          let mode = st.mode;
          if (be) {
            if (mode === 'act' && vce < VCE_SAT) mode = 'sat';
            else if (mode === 'sat' && (vce - VCE_SAT) / R_SAT > BETA * (vbe - VBE) / LED_RON) mode = 'act';
          } else mode = 'act';
          if (be !== st.be || mode !== st.mode) { st.be = be; st.mode = mode; changed = true; }
          continue;
        }
        if (it.type === 'opamp') {
          const tg = OA_GAIN * (vOf(it.id, 0) - vOf(it.id, 1)), lim = oaLim(it), cur = oa.get(it.id);
          let next = tg > lim ? 'hi' : tg < -lim ? 'lo' : 'lin';
          if (cur !== 'lin' && next !== 'lin' && next !== cur) next = 'lin'; // из «+» в «−» только через линейный режим
          else if (cur === 'lin' && next !== 'lin') next = posFb(it) || next;
          if (next !== cur) { oa.set(it.id, next); changed = true; }
          continue;
        }
        if (it.type === 'timer555') {
          const act = vOf(it.id, 0) - vOf(it.id, 1) >= T555_MIN_VCC;
          if (act !== t555.get(it.id)) { t555.set(it.id, act); changed = true; }
          continue;
        }
        if (it.type === 'gate' || it.type === 'dff' || it.type === 'relay') continue;
        if (it.type === 'nmos') {
          const vgs = vOf(it.id, 0) - vOf(it.id, 2);
          let g = vgs > VTH ? Math.min(G_MOS_MAX, K_MOS * (vgs - VTH)) : 0;
          const old = mosG.get(it.id);
          if (iter > 30) g = (g + old) / 2;
          if (Math.abs(g - old) > 1e-6 * Math.max(1, old)) { mosG.set(it.id, g); changed = true; }
          continue;
        }
        if (it.type === 'zener') {
          const vak = vOf(it.id, 0) - vOf(it.id, 1);
          const next = vak > DIODE_VF ? 'fwd' : -vak > zVz(it) ? 'zen' : 'off';
          if (next !== zen.get(it.id)) { zen.set(it.id, next); changed = true; }
          continue;
        }
        if (!isDiodeLike(it.type)) continue;
        const vf = vfOf(it);
        const on = vOf(it.id, 0) - vOf(it.id, 1) > vf;
        if (on !== ledOn.get(it.id)) {
          ledOn.set(it.id, on);
          changed = true;
        }
      }
      if (!changed) break;
    }
    let redo = false;
    for (const it of items) {
      if (it.type !== 'opamp' || oa.get(it.id) !== 'lin') continue;
      const st = posFb(it);
      if (st) { oa.set(it.id, st); redo = true; }
    }
    if (!redo) break;
    }

    // --- результаты по компонентам ---
    const comps = {};
    const pinIn = {}; // ток, ВХОДЯЩИЙ в компонент через контакт
    for (const it of items) {
      if (it.type === 'ground') {
        comps[it.id] = { v: 0, i: 0 };
        pinIn[key(it.id, 0)] = 0;
        continue;
      }
      if (it.type === 'npn') {
        const st = bjt.get(it.id), vb = vOf(it.id, 0), vc = vOf(it.id, 1), ve = vOf(it.id, 2);
        const vbe = vb - ve, vce = vc - ve;
        let ib = vbe * G_BE_OFF, ic = vce * G_OFF;
        if (st.be) { ib = (vbe - VBE) / LED_RON; ic = st.mode === 'act' ? BETA * ib : (vce - VCE_SAT) / R_SAT; }
        comps[it.id] = { v: vce, i: ic, vbe, vce, ib, ic, mode: st.be ? st.mode : 'cut', on: st.be, power: vce * ic + vbe * ib, burnt: ic > NPN_MAX_A };
        pinIn[key(it.id, 0)] = ib; pinIn[key(it.id, 1)] = ic; pinIn[key(it.id, 2)] = -(ib + ic);
        continue;
      }
      if (it.type === 'opamp') {
        const so = oa.get(it.id), vp = vOf(it.id, 0), vn = vOf(it.id, 1), vo = vOf(it.id, 2), lim = oaLim(it);
        const tg = so === 'lin' ? OA_GAIN * (vp - vn) : (so === 'hi' ? lim : -lim);
        const io = OA_GOUT * (tg - vo); // ток, вытекающий из выхода в цепь
        comps[it.id] = { v: vo, i: io, vp, vn, vout: vo, vin: vp - vn, sat: so === 'lin' ? 0 : (so === 'hi' ? 1 : -1), mode: so, dnext: { oa: so }, power: 0, burnt: Math.abs(io) > OA_MAX_A };
        pinIn[key(it.id, 0)] = 0; pinIn[key(it.id, 1)] = 0; pinIn[key(it.id, 2)] = -io;
        continue;
      }
      if (it.type === 'timer555') {
        const vc = vOf(it.id, 0), gn = vOf(it.id, 1), tg = vOf(it.id, 2) - gn, th = vOf(it.id, 3) - gn, ds = vOf(it.id, 4) - gn, ou = vOf(it.id, 5);
        const vcc = vc - gn, act = t555.get(it.id), q1 = dget(it.id).q ? 1 : 0;
        const iq = vcc / T555_IQ_R;
        let iout = 0, idis = 0;
        if (act) { if (q1) iout = (vc - T555_DROP - ou) / T555_RH; else { iout = (gn + T555_VLOW - ou) / T555_RL; idis = ds / T555_RL; } }
        let nq = q1;
        if (act) { if (tg < vcc / 3) nq = 1; else if (th > 2 * vcc / 3) nq = 0; } else nq = 0;
        const pv = iq + (q1 && act ? iout : 0), po = -iout;
        comps[it.id] = { v: ou - gn, i: iout, vout: ou - gn, vcc, thr: th, trg: tg, q: q1, active: act, on: !!(q1 && act), power: 0, dnext: { q: nq }, burnt: Math.abs(iout) > T555_MAX_A };
        pinIn[key(it.id, 0)] = pv; pinIn[key(it.id, 1)] = -(pv + po + idis); pinIn[key(it.id, 2)] = 0; pinIn[key(it.id, 3)] = 0; pinIn[key(it.id, 4)] = idis; pinIn[key(it.id, 5)] = po;
        continue;
      }
      if (it.type === 'relay') {
        const rated = Math.max(1, Number(it.value) || 9), st = dget(it.id), was = !!st.on;
        const vc = vOf(it.id, 0) - vOf(it.id, 1), ic = vc / RELAY_COIL_R;
        const gOn = 1 / RELAY_R_ON, gNo = was ? gOn : G_OFF, gNc = was ? G_OFF : gOn;
        const ino = (vOf(it.id, 2) - vOf(it.id, 3)) * gNo, inc = (vOf(it.id, 2) - vOf(it.id, 4)) * gNc;
        const next = was ? vc >= rated * RELAY_DROP : vc >= rated * RELAY_PULL; // гистерезис: отпускает при меньшем напряжении
        comps[it.id] = { v: vc, i: ic, vc, on: was, closed: was, power: vc * ic, dnext: { on: next }, ino, inc, burnt: Math.abs(vc) > rated * RELAY_BURN_K || Math.abs(ino) > RELAY_MAX_A || Math.abs(inc) > RELAY_MAX_A, brightness: was ? 1 : 0 };
        pinIn[key(it.id, 0)] = ic; pinIn[key(it.id, 1)] = -ic; pinIn[key(it.id, 2)] = ino + inc; pinIn[key(it.id, 3)] = -ino; pinIn[key(it.id, 4)] = -inc;
        continue;
      }
      if (it.type === 'gate' || it.type === 'dff') {
        const vdd = logicVdd(it), hi = (k) => (vOf(it.id, k) > vdd / 2 ? 1 : 0), st = dget(it.id), q1 = st.q ? 1 : 0;
        const a = hi(0), b = hi(1), vy = vOf(it.id, 2);
        const iy = ((q1 ? vdd : 0) - vy) / LOGIC_ROUT;
        let dn, ink = 0, extra = {};
        if (it.type === 'gate') dn = { q: gateF(it.kind || 'nand', a, it.kind === 'not' ? 0 : b) };
        else {
          const nqv = vOf(it.id, 3), inq = ((q1 ? 0 : vdd) - nqv) / LOGIC_ROUT;
          ink = inq; extra = { nq: q1 ? 0 : 1, n: st.n || 0 };
          const edge = b && !st.clk; dn = { q: edge ? a : q1, clk: b, n: (st.n || 0) + (edge ? 1 : 0) }; // по фронту CLK: Q ← D
        }
        comps[it.id] = { v: vy, i: iy, vout: vy, q: q1, a, b, on: !!q1, power: 0, dnext: dn, burnt: Math.abs(iy) > LOGIC_MAX_A || Math.abs(ink) > LOGIC_MAX_A, ...extra };
        pinIn[key(it.id, 0)] = 0; pinIn[key(it.id, 1)] = 0; pinIn[key(it.id, 2)] = -iy;
        if (it.type === 'dff') pinIn[key(it.id, 3)] = -ink;
        continue;
      }
      if (it.type === 'nmos') {
        const g = mosG.get(it.id), vg = vOf(it.id, 0), vd = vOf(it.id, 1), vs = vOf(it.id, 2);
        const id = (vd - vs) * (g + G_OFF);
        comps[it.id] = { v: vd - vs, i: id, vgs: vg - vs, vds: vd - vs, on: g > 0, power: (vd - vs) * id, burnt: id > MOS_MAX_A };
        pinIn[key(it.id, 0)] = 0; pinIn[key(it.id, 1)] = id; pinIn[key(it.id, 2)] = -id;
        continue;
      }
      if (it.type === 'zener') {
        const stz = zen.get(it.id), va = vOf(it.id, 0), vk = vOf(it.id, 1), v = va - vk;
        let i = v * G_OFF;
        if (stz === 'fwd') i = (v - DIODE_VF) / LED_RON;
        else if (stz === 'zen') i = (v + zVz(it)) / R_ZENER;
        comps[it.id] = { v, i, mode: stz, on: Math.abs(i) > 1e-4, power: v * i, burnt: v * i > ZENER_MAX_W };
        pinIn[key(it.id, 0)] = i; pinIn[key(it.id, 1)] = -i;
        continue;
      }
      const v0 = vOf(it.id, 0), v1 = vOf(it.id, 1);
      const v = v0 - v1;
      let i = 0;
      const c = { v };
      if (it.type === 'pot') {
        const r = clampR(it.value), pos = Math.max(0, Math.min(1, it.pos === undefined ? 0.5 : it.pos)), vw = vOf(it.id, 2);
        const i1 = (v0 - vw) / clampR(r * (1 - pos)), i2 = (vw - v1) / clampR(r * pos);
        c.i = i1; c.vw = vw - v1; c.power = v0 !== v1 ? i1 * (v0 - vw) + i2 * (vw - v1) : 0;
        pinIn[key(it.id, 0)] = i1; pinIn[key(it.id, 1)] = -i2; pinIn[key(it.id, 2)] = i2 - i1;
        comps[it.id] = c;
        continue;
      }
      switch (it.type) {
        case 'capacitor': {
          i = dt ? (v - capV(it.id)) * (Math.max(1e-9, Number(it.value) || 0) * 1e-6) / dt : v * G_OFF;
          break;
        }
        case 'inductor': {
          i = dt ? indI(it.id) + v * dt / (Math.max(1e-6, Number(it.value) || 0) * 1e-3) : v / R_SWITCH;
          break;
        }
        case 'gen':
        case 'battery': {
          const e = srcV(it, tNow);
          i = (e - v) / rBat(it); // ток, вытекающий из «+»
          c.i = i;
          c.power = v * i;
          pinIn[key(it.id, 0)] = -i;
          pinIn[key(it.id, 1)] = i;
          break;
        }
        case 'resistor':
        case 'lamp':
        case 'motor':
        case 'buzzer':
        case 'ldr':
        case 'ntc':
        case 'voltmeter':
          i = v / effR(it);
          break;
        case 'switch':
          i = v * (it.on ? 1 / R_SWITCH : G_OFF);
          break;
        case 'diode':
        case 'led': {
          const vf = vfOf(it);
          i = ledOn.get(it.id) ? (v - vf) / LED_RON : v * G_OFF;
          c.on = ledOn.get(it.id) && i > 1e-4;
          c.burnt = i > (it.type === 'diode' ? DIODE_MAX_A : LED_MAX_A);
          c.brightness = Math.max(0, Math.min(1, i / 0.02));
          break;
        }
      }
      if (!isSource(it)) {
        if (Math.abs(i) < 1e-9) i = 0;
        c.i = i;
        pinIn[key(it.id, 0)] = i;
        pinIn[key(it.id, 1)] = -i;
      }
      if (!isSource(it)) c.power = v * c.i;
      if (it.type === 'resistor') c.burnt = c.power > R_RATING_W;
      if (it.type === 'lamp') {
        const r = clampR(it.value);
        const rated = 81 / r; // номинал: 9 В
        const p = (v * v) / r;
        c.power = p;
        c.brightness = Math.min(1, p / rated);
        c.burnt = p > 2 * rated;
      }
      if (it.type === 'motor') {
        const rated = Math.max(1, Number(it.value) || 9), av = Math.abs(v);
        c.speed = av < MOTOR_START_V ? 0 : Math.sign(v) * Math.min(1.3, av / rated); // знак — направление вращения
        c.brightness = Math.abs(c.speed); c.dir = v < 0 ? -1 : 1;
        c.burnt = av > rated * MOTOR_BURN_K;
      }
      if (it.type === 'buzzer') {
        c.on = v >= BUZZER_ON_V; c.reversed = v <= -BUZZER_ON_V; c.sound = c.on ? 1 : 0; c.brightness = c.sound;
        c.burnt = Math.abs(v) > BUZZER_MAX_V;
      }
      comps[it.id] = c;
    }
    // напряжение на выводе относительно «земли» схемы (для щупов мультиметра); NaN — вывод никуда не подключён
    const pinV = (id, pin) => { const k = key(id, pin); if (!parent.has(k)) return NaN; const q = nodeOf(id, pin); return q < 0 ? 0 : V[q]; };
    return { comps, pinIn, V, nodeCount: n, pinV };
  }

  // ---------- форматирование ----------
  const fmtA = (a) => {
    const x = Math.abs(a);
    if (x >= 1) return a.toFixed(2) + ' А';
    if (x >= 0.001) return (a * 1000).toFixed(1) + ' мА';
    if (x >= 1e-6) return (a * 1e6).toFixed(0) + ' мкА';
    return '0 А';
  };
  const fmtV = (v) => v.toFixed(2) + ' В';
  const fmtR = (r) => {
    if (!isFinite(r)) return '∞';
    if (r >= 1e6) return (r / 1e6).toFixed(2) + ' МΩ';
    if (r >= 1000) return (r / 1000).toFixed(2) + ' кΩ';
    return r.toFixed(r < 10 ? 2 : 0) + ' Ω';
  };

  // ---------- гипотезы для подсказок ----------
  function batteryCurrent(sim, items) {
    const b = items.find(isSource);
    return b ? Math.abs(sim.comps[b.id].i) : 0;
  }
  function flipLedWires(wires, ledId) {
    return wires.map((w) => {
      const c = { ...w };
      if (c.a === ledId) c.ai = 1 - c.ai;
      if (c.b === ledId) c.bi = 1 - c.bi;
      return c;
    });
  }

  /**
   * Полный разбор цепи: расчёт + понятное для ученика объяснение.
   * level: idle | ok | warn | error
   */
  function analyze(items, wires, opts) {
    const sim = solve(items, wires, opts);
    const batteries = items.filter(isSource);
    const hasOa = items.some((i) => i.type === 'opamp');
    const dynamic = items.some((i) => DYNAMIC.includes(i.type));
    const loads = items.filter((i) => ['lamp', 'led', 'motor', 'buzzer'].includes(i.type));
    const switches = items.filter((i) => i.type === 'switch');
    const label = (it) => it.ref || TYPES[it.type].name;

    const label0 = null; void label0;
    const wired = new Set();
    wires.forEach((w) => {
      wired.add(key(w.a, w.ai));
      wired.add(key(w.b, w.bi));
    });
    let freePins = 0;
    items.forEach((it) => {
      if (it.type === 'ground') return;
      TYPES[it.type].pins.forEach((_, i) => {
        if (!wired.has(key(it.id, i)) && !unusedPin(it, i)) freePins++;
      });
    });

    const main = batteries[0];
    const mc = main ? sim.comps[main.id] : null;
    const current = mc ? (main.type === 'gen' ? Math.abs(mc.i) : Math.max(0, mc.i)) : null;
    const voltage = mc ? mc.v : null;
    const flowing = current !== null && current > FLOW_A;
    const resistance = mc ? (current > 1e-6 ? voltage / current : Infinity) : null;
    const power = mc && flowing ? voltage * current : 0;

    const rep = {
      sim, level: 'idle', msg: '', hints: [], freePins, dynamic,
      current, voltage, resistance, power, flowing,
      checks: {
        battery: batteries.length > 0,
        switch: switches.length > 0,
        resistor: items.some((i) => i.type === 'resistor'),
        load: loads.length > 0,
        wired: items.length > 0 && freePins === 0 && wires.length > 0,
        flowing: flowing && loads.some((l) => Math.abs(sim.comps[l.id].i) > FLOW_A),
      },
    };

    if (!main) {
      rep.msg = 'Добавь источник (батарею или генератор) и нагрузку, затем соедини контакты проводами.';
      return rep;
    }

    // перегрузки
    const burntLeds = items.filter((i) => isDiodeLike(i.type) && sim.comps[i.id].burnt);
    const burntRes = items.filter((i) => i.type === 'resistor' && sim.comps[i.id].burnt);
    const burntLamps = items.filter((i) => i.type === 'lamp' && sim.comps[i.id].burnt);
    if (current > SHORT_A) {
      rep.level = 'error';
      rep.msg = `Короткое замыкание! Ток источника около ${fmtA(current)}: плюс и минус соединены почти без сопротивления.`;
      rep.hints.push('В реальности так греются провода и батарея. Включи нагрузку между плюсом и минусом.');
      return rep;
    }
    if (burntLeds.length) {
      const l = burntLeds[0];
      rep.level = 'error';
      rep.msg = l.type === 'diode'
        ? `Диод ${label(l)} перегорел бы: ток ${fmtA(sim.comps[l.id].i)} при допустимом 1 А.`
        : `Светодиод ${label(l)} перегорел бы: ток ${fmtA(sim.comps[l.id].i)} при допустимых 30 мА.`;
      rep.hints.push('Включи последовательно резистор: R = (Uисточника − Uпадения) / I. Для светодиода на 9 В и 15 мА это около 470 Ω.');
      return rep;
    }
    const burntOther = items.filter((i) => ['npn', 'nmos', 'zener', 'opamp', 'timer555', 'gate', 'dff', 'motor', 'buzzer', 'relay', 'seg7', 'bar'].includes(i.type) && sim.comps[i.id].burnt);
    if (burntOther.length) {
      const o = burntOther[0];
      rep.level = 'error';
      rep.msg = o.type === 'seg7' || o.type === 'bar'
        ? `Сегмент индикатора ${label(o)} перегорел бы: ток ${fmtA(sim.comps[o.id].i)} слишком велик. Поставь резистор между COM и «−».`
        : o.type === 'motor'
        ? `Мотор ${label(o)} сгорел бы: на нём ${fmtV(Math.abs(sim.comps[o.id].v))} при рабочих ${o.value} В.`
        : o.type === 'buzzer'
          ? `Зуммер ${label(o)} сгорел бы: на нём ${fmtV(Math.abs(sim.comps[o.id].v))}, а допустимо не больше ${BUZZER_MAX_V} В.`
          : o.type === 'zener'
        ? `Стабилитрон ${label(o)} перегрелся: ${sim.comps[o.id].power.toFixed(2)} Вт при допустимых 0.5 Вт.`
        : o.type === 'opamp'
          ? `Выход ОУ ${label(o)} перегружен: ток ${fmtA(Math.abs(sim.comps[o.id].i))}, а он держит не больше 50 мА.`
          : !['npn', 'nmos'].includes(o.type) ? `Выход элемента ${label(o)} (${TYPES[o.type].name}) перегружен: ток ${fmtA(Math.abs(sim.comps[o.id].i))}.`
          : `Транзистор ${label(o)} перегружен: ток ${fmtA(Math.abs(sim.comps[o.id].i))} слишком велик.`;
      rep.hints.push(o.type === 'seg7' || o.type === 'bar' ? 'Один резистор на общем выводе COM ограничивает ток всех сегментов.' : o.type === 'motor' ? 'Подай напряжение поменьше или включи последовательно резистор.' : o.type === 'buzzer' ? 'Включи последовательно резистор или снизь напряжение источника.' : o.type === 'zener' ? 'Добавь последовательно резистор: R = (Uисточника − Uстаб) / Iст.' : o.type === 'opamp' ? 'Нагрузка слишком тяжёлая для выхода ОУ: увеличь её сопротивление или поставь после ОУ транзистор.' : !['npn', 'nmos'].includes(o.type) ? 'Выход держит ограниченный ток: включи нагрузку через резистор или транзистор.' : 'Ограничь ток нагрузки резистором.');
      return rep;
    }
    if (burntRes.length) {
      const r = burntRes[0];
      rep.level = 'error';
      rep.msg = `Резистор ${label(r)} перегрелся: на нём ${sim.comps[r.id].power.toFixed(2)} Вт при допустимых 0.25 Вт.`;
      rep.hints.push('Мощность P = U² / R = I² · R. Увеличь сопротивление или уменьши напряжение.');
      return rep;
    }
    if (burntLamps.length) {
      rep.level = 'error';
      rep.msg = `Лампа ${label(burntLamps[0])} перегружена: мощность намного выше номинальной.`;
      rep.hints.push('Лампа рассчитана на 9 В. Уменьши напряжение источника.');
      return rep;
    }

    if (dynamic) {
      if (freePins > 0) {
        rep.level = 'warn';
        rep.msg = `Цепь не замкнута: ${freePins} ${freePins === 1 ? 'контакт' : 'контактов'} без провода.`;
      } else {
        rep.level = 'ok';
        rep.msg = `Идёт расчёт во времени. Мгновенный ток источника ${fmtA(current)}. ` + (items.some((i) => i.type === 'voltmeter') ? 'Сигнал смотри на осциллографе.' : 'Подключи вольтметр, чтобы увидеть сигнал на осциллографе.');
      }
      return rep;
    }

    if (flowing) {
      rep.level = 'ok';
      rep.msg = `Цепь работает. Ток ${fmtA(current)}, мощность источника ${power.toFixed(2)} Вт.`;
      loads.forEach((l) => {
        const c = sim.comps[l.id];
        if (l.type === 'motor' && c.speed === 0 && Math.abs(c.i) > FLOW_A) rep.hints.push(`Мотор ${label(l)} не крутится: на нём всего ${fmtV(Math.abs(c.v))}, нужно хотя бы ${MOTOR_START_V} В.`);
        if (l.type === 'motor' && c.speed !== 0 && Math.abs(c.speed) < 0.3) rep.hints.push(`Мотор ${label(l)} крутится медленно: напряжение ${fmtV(Math.abs(c.v))} при рабочем ${l.value} В.`);
        if (l.type === 'buzzer' && c.reversed) rep.hints.push(`Зуммер ${label(l)} молчит: перепутана полярность, «+» должен быть ближе к «+» источника.`);
        else if (l.type === 'buzzer' && !c.on && Math.abs(c.i) > FLOW_A) rep.hints.push(`Зуммер ${label(l)} молчит: на нём всего ${fmtV(c.v)}, нужно хотя бы ${BUZZER_ON_V} В.`);
        if (l.type === 'led' && !c.on && !hasOa) rep.hints.push(`Светодиод ${label(l)} не светится: проверь полярность (ток идёт от A к K).`);
        if (l.type === 'lamp' && c.brightness < 0.1 && Math.abs(c.i) > FLOW_A)
          rep.hints.push(`Лампа ${label(l)} светится очень слабо: на ней всего ${fmtV(c.v)}.`);
      });
      return rep;
    }

    // тока нет — ищем причину
    rep.level = 'warn';
    if (!items.some((i) => ['lamp', 'led', 'resistor', 'diode', 'pot', 'ldr', 'ntc', 'zener', 'motor', 'buzzer'].includes(i.type))) {
      rep.msg = 'Тока нет: в схеме нет нагрузки. Добавь лампу, светодиод или резистор.';
      return rep;
    }
    const closed = items.map((i) => (i.type === 'switch' ? { ...i, on: true } : i));
    const openSw = switches.filter((s) => !s.on);
    if (openSw.length && batteryCurrent(solve(closed, wires), closed) > FLOW_A) {
      rep.msg = `Выключатель ${label(openSw[0])} разомкнут. Нажми на него мышью, чтобы замкнуть цепь.`;
      return rep;
    }
    for (const l of items.filter((i) => isDiodeLike(i.type))) {
      const fw = flipLedWires(wires, l.id);
      if (batteryCurrent(solve(closed, fw), closed) > FLOW_A) {
        rep.msg = `${l.type === 'diode' ? 'Диод' : 'Светодиод'} ${label(l)} включён наоборот. Ток идёт от анода (A) к катоду (K): выбери его и нажми «Перевернуть».`;
        if (openSw.length) rep.hints.push('Также замкни выключатель.');
        return rep;
      }
    }
    if (freePins > 0) {
      rep.msg = `Цепь не замкнута: ${freePins} ${freePins === 1 ? 'контакт' : 'контактов'} без провода. Проведи путь от «+» источника через компоненты к его «−».`;
    } else {
      rep.msg = 'Нет замкнутого пути от «+» к «−» источника. Проверь, куда ведут провода.';
    }
    return rep;
  }

  return { TYPES, GATE_KINDS, gateF, LED_COLORS, effR, genV, isSource, DYNAMIC, solve, analyze, fmtA, fmtV, fmtR, LED_MAX_A, FLOW_A };
});
