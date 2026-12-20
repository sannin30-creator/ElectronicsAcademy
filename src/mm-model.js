/*
 * Школа мультиметра: модель прибора и измерений (без интерфейса, проверяется тестами в Node).
 * Ручка на 20 положений, три гнезда (10A / COM / VΩmA), пределы, перебор «1», знак минус,
 * прозвонка, диодный режим, ток «в разрыв», сгоревший предохранитель и короткое замыкание через гнездо 10A.
 * Модель описана по учебной игре «Измерь и почини» (значения деталей взяты оттуда).
 */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.MMModel = api; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const T = [];
  const add = (id, kind, label, o) => T.push({ id, kind, label, ...(o || {}) });
  add('OFF', 'off', 'OFF');
  add('DCV600', 'dcv', '600', { scale: 1, dec: 0, ru: 'В', unit: 'V' });
  add('DCV200', 'dcv', '200', { scale: 1, dec: 1, ru: 'В', unit: 'V' });
  add('DCV20', 'dcv', '20', { scale: 1, dec: 2, ru: 'В', unit: 'V' });
  add('DCV2000m', 'dcv', '2000m', { scale: 1e3, dec: 0, ru: 'мВ', unit: 'mV' });
  add('DCV200m', 'dcv', '200m', { scale: 1e3, dec: 1, ru: 'мВ', unit: 'mV' });
  add('ACV200', 'acv', '200', { scale: 1, dec: 1, ru: 'В', unit: 'V' });
  add('ACV600', 'acv', '600', { scale: 1, dec: 0, ru: 'В', unit: 'V' });
  add('OHM200', 'ohm', '200', { scale: 1, dec: 1, ru: 'Ом', unit: 'Ω' });
  add('OHM2000', 'ohm', '2000', { scale: 1, dec: 0, ru: 'Ом', unit: 'Ω' });
  add('OHM20k', 'ohm', '20k', { scale: 0.001, dec: 2, ru: 'кОм', unit: 'kΩ' });
  add('OHM200k', 'ohm', '200k', { scale: 0.001, dec: 1, ru: 'кОм', unit: 'kΩ' });
  add('OHM2000k', 'ohm', '2000k', { scale: 0.001, dec: 0, ru: 'кОм', unit: 'kΩ' });
  add('DIODE', 'diode', '▶|', { scale: 1e3, dec: 0, ru: 'мВ', unit: 'mV' });
  add('DCA200u', 'dca', '200µ', { scale: 1e6, dec: 1, ru: 'мкА', unit: 'µA' });
  add('DCA2000u', 'dca', '2000µ', { scale: 1e6, dec: 0, ru: 'мкА', unit: 'µA' });
  add('DCA20m', 'dca', '20m', { scale: 1e3, dec: 2, ru: 'мА', unit: 'mA' });
  add('DCA200m', 'dca', '200m', { scale: 1e3, dec: 1, ru: 'мА', unit: 'mA' });
  add('DCA10A', 'a10', '10A', { scale: 1, dec: 2, ru: 'А', unit: 'A' });
  add('HFE', 'hfe', 'hFE');
  T.forEach((d, i) => { d.index = i; d.angle = i * 18; d.max = parseFloat(String(d.label).replace(/[kmµ]/g, '')) || 0; });
  const DIAL = Object.fromEntries(T.map((d) => [d.id, d]));
  const KIND_RU = { off: 'OFF', dcv: 'V⎓', acv: 'V~', ohm: 'Ω', diode: '▶|·)))', dca: 'A⎓', a10: '10A', hfe: 'hFE' };
  const dialName = (id) => { const d = DIAL[id]; if (!d) return id; return d.kind === 'diode' ? 'прозвонка ▶|·)))' : (KIND_RU[d.kind] + ' ' + d.label); };

  const fix = (v, dec) => v.toFixed(dec).replace('.', ',').replace('-', '−');
  // вид числа на экране: перебор — «1», как у настоящего прибора
  function show(dialId, value) {
    const d = DIAL[dialId]; if (!d || !d.scale) return { text: '', over: false };
    const v = value * d.scale;
    if (!isFinite(v) || Math.abs(v) >= d.max) return { text: '1', over: true };
    return { text: fix(v, d.dec), over: false, num: v };
  }
  // значение в читаемом виде (для подсказок «На экране …»)
  const readout = (r) => (r.over ? '1' : r.text) + (r.unit ? ' ' + r.unit : '');

  const BODY_R = 7e5; // сопротивление тела между пальцами, Ом
  const empty = () => ({ dial: 'OFF', redJack: null, blackJack: null, red: null, black: null, touching: false, fuseOk: true, sel: 'red', finger: false, sw: {}, held: {}, engine: false, burn: null });

  const isSource = (o) => o && ['cell', 'k9', 'charger', 'car', 'outlet', 'bat'].includes(o.type);
  const objOf = (scene, pt) => { if (!pt) return null; const id = pt.split('.')[0]; return scene.objs.find((o) => o.id === id) || null; };
  const ptOf = (pt) => (pt ? pt.split('.')[1] : null);
  const srcV = (o, S) => { if (o.type === 'car' && S.engine) return o.vEng || 13.9; return o.v; };
  const rOf = (o, S) => {
    switch (o.type) {
      case 'res': return o.r;
      case 'lamp': return o.open ? Infinity : (o.hot ? o.rHot : o.rCold);
      case 'heater': return o.r;
      case 'wire': return o.open ? Infinity : 0.3;
      case 'sw': return (S.sw[o.id] !== undefined ? S.sw[o.id] : o.on) ? 0.1 : Infinity;
      case 'btn': return S.held[o.id] ? 0.2 : Infinity;
      case 'fuse': return o.open ? Infinity : 0.1;
      default: return Infinity;
    }
  };

  // что показывает прибор в данном состоянии
  function measure(S, scene) {
    const d = DIAL[S.dial] || DIAL.OFF, out = { text: '', over: false, unit: '', beep: false, flash: null, notes: [], I: 0, lit: [], on: d.kind !== 'off' };
    if (d.kind === 'off') { out.on = false; return out; }
    out.unit = d.ru || '';
    const needA10 = d.kind === 'a10';
    const jacksOk = S.blackJack === 'COM' && (needA10 ? S.redJack === 'A10' : S.redJack === 'VOM');
    const set = (r) => { const s = show(S.dial, r); out.text = s.text; out.over = s.over; out.num = s.num; };
    const a = objOf(scene, S.red), b = objOf(scene, S.black), pa = ptOf(S.red), pb = ptOf(S.black);

    // ток через гнездо 10A при режиме напряжения/сопротивления — короткое замыкание
    if (S.redJack === 'A10' && S.blackJack === 'COM' && ['dcv', 'acv', 'ohm', 'diode'].includes(d.kind) && a && b && a === b && isSource(a)) {
      out.text = '0.00'.replace('.', ','); out.flash = 'spark'; out.notes.push('Красный щуп в 10A, а ручка в режиме напряжения: источник замкнут через прибор — это короткое замыкание!'); return out;
    }
    if (!jacksOk && (S.red || S.black || S.touching)) {
      out.notes.push(needA10 ? 'Для 10A красный щуп должен быть в гнезде 10A, чёрный — в COM.' : 'Красный щуп — в VΩmA, чёрный — в COM.');
      if (d.kind === 'ohm' || d.kind === 'diode') { out.text = '1'; out.over = true; } else set(0);
      return out;
    }
    const open = () => { out.text = '1'; out.over = true; };

    if (S.touching) {
      if (d.kind === 'ohm') set(0.2); else if (d.kind === 'diode') { out.text = '000'; out.beep = true; } else if (d.kind === 'dcv' || d.kind === 'acv') set(0);
      else set(0);
      return out;
    }
    const placed = S.red && S.black;
    // ---------- ток «в разрыв» ----------
    if (d.kind === 'dca' || d.kind === 'a10') {
      const gap = scene.objs.find((o) => o.type === 'gap');
      const onGap = placed && gap && a === gap && b === gap && pa !== pb;
      const onSrc = placed && a && a === b && isSource(a);
      if (onSrc) {
        // прибор поставлен прямо на источник: короткое замыкание
        if (d.kind === 'a10') { out.flash = 'spark'; out.notes.push('Прибор подключён прямо к батарейке — через него пошёл огромный ток!'); set(0); return out; }
        if (S.fuseOk) { S.fuseOk = false; out.flash = 'fuse'; out.notes.push('Пух! Сгорел предохранитель на 200 мА: режимы мА теперь не работают.'); }
        set(0); return out;
      }
      if (!S.fuseOk && d.kind === 'dca') { out.notes.push('Предохранитель мультиметра сгорел — режимы мА не работают.'); set(0); return out; }
      if (!onGap || !jacksOk) { set(0); if (placed) out.notes.push('Мультиметр надо поставить в разрыв цепи — на винтики A и B.'); return out; }
      const I = scene.gapI || 0, sign = pa === 'a' ? 1 : -1;
      out.I = I; out.lit = gap.loads || [];
      const s = show(S.dial, I * sign); out.text = s.text; out.over = s.over; out.num = s.num;
      if (d.kind === 'a10' && I < 0.05) out.notes.push('Ток маленький: на пределе 10A он виден плохо — лучше мА.');
      return out;
    }
    // ---------- источники: напряжение ----------
    if (d.kind === 'dcv' || d.kind === 'acv') {
      if (!placed) { set(0); return out; }
      if (!(a && a === b && isSource(a) && pa !== pb)) { set(0); return out; }
      const v = srcV(a, S) * (pa === 'p' || pa === 'L' || pa === 'vbus' ? 1 : -1);
      if (d.kind === 'dcv') { if (a.ac) { set(0.01 * (S.__t ? 1 : 1)); out.notes.push('В розетке переменное напряжение, а прибор стоит на постоянном — он показывает почти ноль.'); return out; } set(v); return out; }
      if (!a.ac) { set(0); out.notes.push('Режим V~ меряет переменное напряжение. Батарейка даёт постоянное — на экране ноль.'); return out; }
      set(Math.abs(v)); return out;
    }
    // ---------- сопротивление и прозвонка ----------
    if (!placed) { open(); return out; }
    if (a && a === b && a.type === 'cable' && pa !== pb) {
      const i = +pa.slice(1), j = +pb.slice(1), fw = pa[0] === 'L' && pb[0] === 'R' && a.map[i] === j, bw = pa[0] === 'R' && pb[0] === 'L' && a.map[j] === i, conn = fw || bw;
      if (d.kind === 'diode') { if (conn) { out.text = '000'; out.beep = true; } else open(); return out; }
      if (d.kind === 'ohm') { if (conn) set(0.3); else open(); return out; }
      open(); return out;
    }
    if (!(a && a === b) || pa === pb) { open(); return out; }
    const o = a;
    if (d.kind === 'ohm') {
      if (isSource(o)) { out.text = '0,0'; out.notes.push('Сопротивление меряют только без питания: на источнике прибор врёт и может сломаться.'); return out; }
      if (scene.powered && (o.type === 'lamp') && S.sw[scene.powered] !== false && (scene.swOn !== false)) { const sw = scene.objs.find((x) => x.id === scene.powered); const on = sw ? (S.sw[sw.id] !== undefined ? S.sw[sw.id] : sw.on) : true; if (on) { out.text = '1'; out.over = true; out.notes.push('Цепь под напряжением — показания ложные! Сначала выключи питание.'); out.flash = 'warn'; return out; } }
      if (o.type === 'diode' || o.type === 'led') { open(); return out; }
      let r = rOf(o, S);
      if (S.finger && isFinite(r)) r = (r * BODY_R) / (r + BODY_R);
      set(r); return out;
    }
    if (d.kind === 'diode') {
      if (o.type === 'diode' || o.type === 'led') {
        const fwd = pa === 'a' && pb === 'k';
        if (o.short) { out.text = '000'; out.beep = true; return out; }
        if (o.open) { open(); return out; }
        if (!fwd) { open(); return out; }
        const mv = o.vf * 1000;
        if (mv >= 2700) { open(); out.notes.push('Мультиметру не хватает напряжения (около 2,8 В), чтобы «открыть» такой светодиод — он не загорится, но исправен.'); return out; }
        out.text = String(Math.round(mv)); out.num = mv; out.lit = o.type === 'led' ? [o.id] : []; return out;
      }
      const r = rOf(o, S);
      if (isSource(o)) { open(); return out; }
      if (!isFinite(r)) { open(); return out; }
      if (r < 50) { out.text = r < 1 ? '000' : String(Math.round(r)).padStart(3, '0'); out.beep = true; return out; }
      const mv = Math.min(1999, r); out.text = String(Math.round(mv)); return out;
    }
    open(); return out;
  }


  // ---------- сцены уроков ----------
  // x, y — положение предмета на сцене 440×290; v — вольты; r — омы; vf — прямое падение диода
  const O = (id, type, x, y, o) => ({ id, type, x, y, ...(o || {}) });
  const LAMP = { rCold: 1.4, rHot: 10 };
  const GAP3 = { objs: [O('bat', 'bat', 70, 80, { v: 3.1 }), O('gap', 'gap', 200, 200, { loads: ['lamp'] }), O('lamp', 'lamp', 340, 90, { ...LAMP, hot: true })], gapI: 3.1 / (10 + 0.16), links: [['bat.p', 'gap.a'], ['gap.b', 'lamp.a'], ['lamp.b', 'bat.n']] };
  const SCENES = {
    c3l1: { objs: [O('aa', 'cell', 220, 150, { v: 1.57 })] },
    c3l2: { objs: [O('aa', 'cell', 220, 150, { v: 1.56 })] },
    c3l3: { objs: [O('b1', 'cell', 220, 60, { v: 1.31, name: 'Батарейка 1' }), O('b2', 'cell', 220, 150, { v: 1.58, name: 'Батарейка 2' }), O('b3', 'cell', 220, 240, { v: 0.86, name: 'Батарейка 3' })] },
    c3l4: { objs: [O('k9', 'k9', 220, 150, { v: 9.38 })] },
    c3l5: { objs: [O('ch1', 'charger', 120, 150, { v: 5.08, name: 'Зарядка 1' }), O('ch2', 'charger', 320, 150, { v: 0, name: 'Зарядка 2' })] },
    c3l6: { objs: [O('acc', 'car', 220, 150, { v: 12.21, vEng: 13.9 })] },
    c3l7: { objs: [O('out', 'outlet', 220, 150, { v: 229, ac: true })] },
    c4l2: { objs: [O('wb', 'wire', 220, 90, { color: '#2e6fd9', name: 'Синий провод' }), O('wr', 'wire', 220, 200, { color: '#d93a3a', name: 'Красный провод', open: true })] },
    c4l3: { objs: [O('sw', 'sw', 130, 150, { on: false }), O('btn', 'btn', 320, 150, {})] },
    c4l4: { objs: [O('f1', 'fuse', 120, 80, {}), O('f2', 'fuse', 320, 80, {}), O('f3', 'fuse', 220, 210, { open: true })] },
    c4l5: { objs: [O('cab', 'cable', 220, 150, { map: [2, 0, 1] })] },
    c5l1: { objs: [O('r1', 'res', 220, 150, { r: 987 })] },
    c5l2: { objs: [O('r2', 'res', 220, 150, { r: 46800 })] },
    c5l3: { objs: [O('lb', 'lamp', 110, 100, { ...LAMP, name: 'Лампочка фонарика' }), O('lb2', 'lamp', 330, 100, { ...LAMP, open: true, name: 'Вторая лампочка' }), O('ht', 'heater', 220, 220, { r: 26.4 })] },
    c5l4: { objs: [O('bat', 'bat', 70, 70, { v: 3.1 }), O('lamp', 'lamp', 220, 70, { ...LAMP, hot: true }), O('sw', 'sw', 360, 70, { on: true }), O('rm', 'res', 220, 220, { r: 1e6, name: 'Резистор 1 МОм' })], powered: 'sw', links: [['bat.p', 'lamp.a'], ['lamp.b', 'sw.a'], ['sw.b', 'bat.n']] },
    c6l1: { objs: [O('d1', 'diode', 220, 150, { vf: 0.56 })] },
    c6l2: { objs: [O('led', 'led', 220, 150, { vf: 1.8, color: 'red' })] },
    c6l3: { objs: [O('lg', 'led', 130, 150, { vf: 2.15, color: 'green', name: 'Зелёный светодиод' }), O('lb', 'led', 320, 150, { vf: 2.95, color: 'blue', name: 'Синий светодиод' })] },
    c6l4: { objs: [O('dA', 'diode', 220, 80, { vf: 0.56, short: true, name: 'Диод А' }), O('dB', 'diode', 220, 215, { vf: 0.56, open: true, name: 'Диод Б' })] },
    c7l1: GAP3, c7l2: GAP3, c7l3: GAP3,
    c7l4: { objs: [O('k9', 'k9', 70, 100, { v: 9.38 }), O('gap', 'gap', 210, 200, { loads: ['led'] }), O('r', 'res', 340, 100, { r: 680 }), O('led', 'led', 340, 215, { vf: 1.8, color: 'red' })], gapI: (9.38 - 1.8) / (680 + 18), links: [['k9.p', 'gap.a'], ['gap.b', 'r.a'], ['r.b', 'led.a'], ['led.k', 'k9.n']] },
    c7l5: { objs: [O('bat', 'bat', 220, 150, { v: 3.1 })] },
  };
  // стартовое состояние прибора на уроке: ручка и гнёзда (как в игре)
  const PRESET = { c2l2: { jacks: false }, c2l4: { dial: 'OFF' }, c3l2: { dial: 'DCV20' }, c3l3: { dial: 'DCV20' }, c3l4: { dial: 'OFF' }, c3l5: { dial: 'DCV20' }, c3l6: { dial: 'DCV20' }, c3l7: { dial: 'OFF' }, c4l2: { dial: 'DIODE' }, c4l3: { dial: 'DIODE' }, c4l4: { dial: 'DIODE' }, c4l5: { dial: 'DIODE' }, c5l2: { dial: 'OHM200' }, c5l3: { dial: 'OHM200' }, c5l4: { dial: 'OHM200' }, c6l1: { dial: 'DIODE' }, c6l2: { dial: 'DIODE' }, c6l3: { dial: 'DIODE' }, c6l4: { dial: 'DIODE' }, c7l2: { jacks: false }, c7l3: { dial: 'DCA10A', rj: 'A10' }, c7l4: { jacks: false } };
  function initial(lessonId) {
    const S = empty(), p = PRESET[lessonId] || {};
    if (p.jacks === false) { S.redJack = null; S.blackJack = null; } else { S.redJack = p.rj || 'VOM'; S.blackJack = 'COM'; }
    if (p.dial) S.dial = p.dial;
    return S;
  }
  const sceneOf = (lessonId) => SCENES[lessonId] || { objs: [] };

  // ---------- проверка шагов ----------
  const dialMatch = (want, id) => { if (!want) return true; const w = Array.isArray(want) ? want : [want]; return w.some((x) => (String(x).startsWith('kind:') ? (DIAL[id] && DIAL[id].kind === String(x).slice(5)) : x === id)); };
  function pointsMatch(sp, S) {
    if (!sp.red) return true;
    return (S.red === sp.red && S.black === sp.black) || (!!sp.any && S.red === sp.black && S.black === sp.red);
  }
  function jacksMatch(sp, S) { const rj = sp.rj || 'VOM'; return S.redJack === rj && S.blackJack === 'COM'; }
  function checkTask(sp, S) { return dialMatch(sp.dial, S.dial) && jacksMatch(sp, S) && pointsMatch(sp, S) && !S.touching; }
  // подсказка при неверной установке
  function hintTask(sp, S) {
    if (sp.dial && !dialMatch(sp.dial, S.dial)) { const w = Array.isArray(sp.dial) ? sp.dial[0] : sp.dial; return 'Сначала выбери режим: ' + dialName(String(w).startsWith('kind:') ? '' : w) + '.'; }
    if (!jacksMatch(sp, S)) return sp.rj === 'A10' ? 'Красный щуп должен стоять в гнезде 10A, чёрный — в COM.' : 'Щупы должны стоять в гнёздах: чёрный — COM, красный — VΩmA.';
    if (sp.red && !(S.red && S.black)) return 'Поставь красный щуп на «' + (sp.rn || 'нужную точку') + '», чёрный — на «' + (sp.bn || 'вторую точку') + '».';
    if (sp.red && !pointsMatch(sp, S)) return S.red === sp.black && S.black === sp.red ? 'Щупы стоят наоборот. Красный — на «' + (sp.rn || '') + '», чёрный — на «' + (sp.bn || '') + '».' : 'Не те точки. Красный — на «' + (sp.rn || '') + '», чёрный — на «' + (sp.bn || '') + '».';
    return '';
  }

  return { SCENES, sceneOf, initial, PRESET, DIAL, DIALS: T, KIND_RU, dialName, show, readout, empty, measure, checkTask, hintTask, dialMatch, pointsMatch, BODY_R, rOf, isSource, objOf, ptOf };
});
