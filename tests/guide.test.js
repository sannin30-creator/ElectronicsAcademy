'use strict';
// Целостность путеводителя: ссылки на уроки существуют, ответы викторин корректны, анимации объявлены.
const assert = require('assert');
const G = require('../src/guide-data.js'), L = require('../src/lessons.js'), fs = require('fs');
const animSrc = fs.readFileSync(__dirname + '/../src/guide-anim.js', 'utf8');
const names = [...animSrc.matchAll(/^  A\.(\w+) = /gm)].map((m) => m[1]);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };
t('главы и шаги', () => {
  assert.strictEqual(new Set(G.CHAPTERS.map((c) => c.id)).size, G.CHAPTERS.length);
  G.CHAPTERS.forEach((c) => { assert(c.steps.length >= 2, c.id); assert(c.steps.some((s) => s.t === 'quiz'), 'нет теста в ' + c.id); });
});
t('анимации существуют', () => G.CHAPTERS.forEach((c) => c.steps.forEach((s) => { if (s.t === 'slide' && s.anim) assert(names.includes(s.anim), s.anim); })));
t('задания ссылаются на существующие уроки', () => G.CHAPTERS.forEach((c) => c.steps.forEach((s) => { if (s.t === 'build' || s.t === 'puzzle') assert(L.LESSONS.some((l) => l.id === s.lesson && !!l.stars === (s.t === 'puzzle')), 'урок ' + s.lesson); })));
t('вопросы викторин корректны', () => G.CHAPTERS.forEach((c) => c.steps.forEach((s) => { if (s.t === 'quiz') s.qs.forEach((q) => { assert(q.opts.length >= 2 && q.a >= 0 && q.a < q.opts.length && q.why, q.q); }); })));
t('часть 3: все уроки учебника достижимы из путеводителя', () => {
  const used = new Set(); G.CHAPTERS.forEach((c) => c.steps.forEach((s) => { if (s.lesson != null) used.add(s.lesson); }));
  const miss = L.LESSONS.filter((l) => !used.has(l.id)).map((l) => l.id);
  assert.deepStrictEqual(miss, [], 'уроки вне путеводителя: ' + miss.join());
  assert(G.CHAPTERS.length >= 40);
  assert.strictEqual(G.CHAPTERS.filter((c) => c.diploma).map((c) => c.diploma).join(), '1,2,3,4');
});
console.log('Тестов путеводителя: ' + n);
