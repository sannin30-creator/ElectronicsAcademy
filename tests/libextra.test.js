// Тесты справочника «Детали из бытовых приборов»
const assert = require('assert');
const E = require('../src/lib-extra.js');
const R = require('../src/repair-core.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const types = new Set();
E.ITEMS.forEach((c) => {
  ok(c.type.startsWith('x_') && !types.has(c.type), 'тип ' + c.type); types.add(c.type);
  ok(c.name && c.name.length > 5, c.type + '.name'); ['what', 'why', 'how', 'read', 'rule'].forEach((f) => ok(c[f] && c[f].length > 20, c.type + '.' + f));
  ok(c.kinds.length >= 3 && c.mistakes.length >= 3 && c.pins.length >= 2 && c.apps.length >= 1, c.type + ' списки');
  ok(/<svg/.test(c.schematic) && /<svg/.test(c.real), c.type + ' картинки');
});
for (const [dev, list] of Object.entries(E.LEARN)) { ok(R.DEVICES[dev], 'LEARN: нет прибора ' + dev); list.forEach((t) => ok(E.byType(t), 'LEARN: нет статьи ' + t)); }
// все новые приборы Мастерской должны иметь хотя бы одну справочную подсказку или быть простыми
['headphones', 'speaker', 'kettle', 'scales', 'clock', 'console', 'printer3d'].forEach((d) => ok((E.LEARN[d] || []).length > 0, 'нет справки для ' + d));
console.log('libextra: ' + n + ' проверок OK');
