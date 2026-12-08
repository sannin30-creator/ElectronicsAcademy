'use strict';
// Проверяет целостность кампании: каждый урок и головоломка встречаются ровно один раз, все ссылки существуют, расчёты решаемы.
const assert = require('assert');
const C = require('../src/camp-data.js'), L = require('../src/lessons.js'), D = require('../src/lib-data.js'), Q = require('../src/lib-quiz.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };
const flat = [];
C.ACTS.forEach((a) => a.steps.forEach((s) => { if (typeof s === 'string') flat.push(s); else { assert(s.options.length >= 2); s.options.forEach((o) => o.steps.forEach((x) => flat.push(x))); } }));
t('все шаги кампании уникальны и существуют', () => {
  assert.strictEqual(new Set(flat).size, flat.length);
  flat.forEach((s) => {
    const [k, id] = s.split(':');
    if (k === 'L' || k === 'P') assert(L.LESSONS.some((l) => l.id === +id && !!l.stars === (k === 'P')), s);
    else if (k === 'K') assert(C.BASICS[id] || (D.COMPONENTS.some((c) => c.type === id) && C.CHECKS[id]), s);
    else if (k === 'D') assert(C.DIAGS[id], s); else if (k === 'C') assert(C.CALCS[id], s);
    else if (k === 'Q') assert(Q.TOPICS.some((x) => x.id === id), s); else assert.strictEqual(s, 'X:exam');
  });
});
t('каждый урок и головоломка есть в кампании', () => {
  L.LESSONS.filter((l) => l.section !== 8).forEach((l) => assert(flat.includes((l.stars ? 'P:' : 'L:') + l.id), 'нет в кампании: ' + l.id));
});
t('у всех деталей есть знакомство и проверочные вопросы', () => {
  D.COMPONENTS.forEach((c) => { assert(flat.includes('K:' + c.type), c.type); assert(C.CHECKS[c.type].length >= 2, c.type); });
});
t('проверочные вопросы и диагностика корректны', () => {
  const qs = [...Object.values(C.BASICS).flatMap((b) => b.checks), ...Object.values(C.CHECKS).flat()];
  qs.forEach((q) => { assert(q.q && q.e && q.a.length >= 3 && new Set(q.a).size === q.a.length, q.q); });
  Object.values(C.DIAGS).forEach((d) => { assert(d.meas.length >= 2 && d.a.length >= 3 && d.e, d.title); });
});
t('расчёты: у каждой задачи есть положительный ответ', () => {
  let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const id of Object.keys(C.CALCS)) for (let k = 0; k < 30; k++) C.makeCalc(id, rng).forEach((p) => assert(p.ans > 0 && isFinite(p.ans) && p.text && p.unit, id));
});
console.log('Тестов кампании: ' + n);
