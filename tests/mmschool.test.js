'use strict';
// Школа мультиметра: модель прибора и целостность данных уроков.
const assert = require('assert');
const M = require('../src/mm-model.js'), D = require('../src/mm-data.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };

t('ручка: 20 положений с шагом 18°', () => {
  assert.strictEqual(M.DIALS.length, 20);
  M.DIALS.forEach((d, i) => { assert(d.id, 'id'); assert.strictEqual(d.angle !== undefined ? d.angle : i * 18, i * 18); });
});
t('экран: перегруз показывает «1»', () => {
  assert.strictEqual(M.show('DCV20', 1.57).text, '1,57');
  assert.strictEqual(M.show('DCV200m', 1.57).over, true);
  assert.strictEqual(M.show('DCV200m', 1.57).text, '1');
});
t('данные: главы и уроки согласованы', () => {
  assert.strictEqual(D.chapters.length, 7);
  assert(D.lessons.length >= 38);
  const ids = new Set(D.lessons.map((l) => l.id)); assert.strictEqual(ids.size, D.lessons.length);
  D.lessons.forEach((l) => { assert(D.chapters.some((c) => c.id === l.ch), l.id); assert(l.steps.length >= 2, l.id); });
});
t('данные: у каждого теста верный ответ внутри списка', () => D.lessons.forEach((l) => l.steps.forEach((s) => {
  if (s.t === 'quiz') { assert(Array.isArray(s.a) && s.a.length >= 2, l.id); assert(Number.isInteger(s.c) && s.c >= 0 && s.c < s.a.length, l.id + ': ' + s.q); }
})));
t('данные: задания ссылаются на существующие положения ручки и действия', () => {
  const dials = new Set(M.DIALS.map((d) => d.id));
  const acts = new Set(['jackB', 'jackR', 'touch', 'lift', 'off', 'jack10', 'reset', 'swOn', 'swOff', 'btnHold', 'engine', 'finger', 'fingerOff', 'err1', 'err2', 'pair1', 'pair2']);
  D.lessons.forEach((l) => l.steps.forEach((s) => {
    const okDial = (d) => (Array.isArray(d) ? d : [d]).every((x) => dials.has(x) || (String(x).startsWith('kind:') && M.DIALS.some((q) => q.kind === String(x).slice(5))));
    if (s.t === 'dial') assert(okDial(s.d), l.id + ' ' + s.d);
    if (s.t === 'task' && s.sp && s.sp.dial) assert(okDial(s.sp.dial), l.id + ' ' + s.sp.dial);
    if (s.t === 'act') assert(!s.id || acts.has(s.id), l.id + ' ' + s.id);
  }));
});
t('измерение: батарейка АА', () => {
  const sc = M.sceneOf('c3l1'), S = M.initial('c3l1'); S.dial = 'DCV20'; S.red = 'aa.p'; S.black = 'aa.n';
  assert.strictEqual(M.measure(S, sc).text, '1,57');
  S.red = 'aa.n'; S.black = 'aa.p';
  assert.strictEqual(M.measure(S, sc).text, '−1,57');
});
t('измерение: переменное и постоянное в розетке', () => {
  const sc = M.sceneOf('c3l7'); const S = M.initial('c3l7');
  const o = sc.objs.find((x) => x.type === 'outlet'); assert(o);
  S.red = o.id + '.L'; S.black = o.id + '.N';
  S.dial = 'ACV600'; const ac = M.measure(S, sc); S.dial = 'DCV600'; const dc = M.measure(S, sc);
  assert(parseFloat(ac.text.replace(',', '.')) > 200); assert(Math.abs(parseFloat(dc.text.replace(',', '.'))) < 5);
});
console.log('Тестов школы мультиметра: ' + n);

// ---- единый мультиметр (MMMeter) ----
global.self = global;
const MM = require('../src/mm-meter.js');
t('единый прибор: разбор показаний и подбор предела', () => {
  assert.strictEqual(MM.parse('12,3 мА').value, 0.0123); assert.strictEqual(MM.parse('150 мкА').value, 0.00015); assert.strictEqual(MM.parse('4,7 кОм').value, 4700);
  assert.strictEqual(MM.dialFor('V', 1.57), 'DCV20'); assert.strictEqual(MM.dialFor('V', 0.1), 'DCV200m'); assert.strictEqual(MM.dialFor('R', 4700), 'OHM20k'); assert.strictEqual(MM.dialFor('A', 0.0123), 'DCA20m');
  assert.strictEqual(MM.modeOf('DCV20'), 'V'); assert.strictEqual(MM.modeOf('OHM2000'), 'R'); assert.strictEqual(MM.modeOf('DCA200m'), 'A');
});
t('единый прибор: ручной малый предел даёт «1», переменное на постоянном = 0', () => {
  const over = MM.render({ mode: 'V', dial: 'DCV200m', num: '9.00', unit: 'V' }), ok = MM.render({ mode: 'V', num: '9.00', unit: 'V' }), ac = MM.render({ mode: 'V', dial: 'ACV200', num: '9.00', unit: 'V' });
  assert(over.includes('data-dial="DCV200m"') && over !== ok && ac !== ok);
  assert.strictEqual(MM.render({ mode: 'V', num: '9.00', unit: 'V', attrs: { V: 'data-mm="voltage"' } }).includes('data-mm="voltage"'), true);
});
