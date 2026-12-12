// Тесты справочника «Лайфхаки электрика»
const assert = require('assert');
const H = require('../src/lib-hacks.js');
const R = require('../src/repair-core.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const types = new Set();
H.ITEMS.forEach((c) => {
  ok(c.type.startsWith('h_') && !types.has(c.type), 'тип ' + c.type); types.add(c.type);
  ok(c.name && c.name.length > 5, c.type + '.name');
  ['what', 'why', 'how', 'read', 'rule'].forEach((f) => ok(c[f] && c[f].length > 20, c.type + '.' + f));
  ok(c.kinds.length >= 3 && c.mistakes.length >= 3, c.type + ' списки');
  ok(/<svg/.test(c.schematic) && /<svg/.test(c.real) && c.hack, c.type + ' картинки');
});
Object.values(H.BY_CLUE).forEach((t) => ok(H.byType(t), 'BY_CLUE: нет ' + t));
ok(R.ORDERS.some((o) => o.faults.some((f) => f.clue === 'torn')) && R.ORDERS.some((o) => o.faults.some((f) => f.clue === 'wire')), 'в Мастерской есть заказы на дорожку и провод');
console.log('hacks: ' + n + ' проверок OK');
