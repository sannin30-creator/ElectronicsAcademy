'use strict';
const assert = require('assert');
const S = require('../src/solver.js'), D = require('../src/lib-data.js'), Q = require('../src/lib-quiz.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };
t('справочник покрывает все типы деталей', () => {
  const have = new Set(D.COMPONENTS.map((c) => c.type));
  Object.keys(S.TYPES).forEach((k) => assert(have.has(k), 'нет описания: ' + k));
  D.COMPONENTS.forEach((c) => { ['what', 'why', 'how', 'read', 'rule'].forEach((f) => assert(c[f] && c[f].length > 20, c.type + '.' + f)); assert(c.kinds.length && c.mistakes.length && c.group < D.GROUPS.length); });
});
t('тесты: структура вопросов', () => {
  Q.TOPICS.forEach((tp) => tp.questions.forEach((q) => { assert(q.q && q.e && q.a.length >= 3 && q.c >= 0 && q.c < q.a.length, tp.id + ': ' + q.q); assert.strictEqual(new Set(q.a).size, q.a.length, 'дубли ответов: ' + q.q); }));
});
console.log('Тестов справочника: ' + n);
