const assert = require('assert');
const P = require('../src/progress.js');
const C = require('../src/repair-core.js');
const store = { ea_progress_v1: '{"done":{"1":1,"2":1}}', ea_camp_v1: '{"k":{"a":3}}', ea_repair_v1: '{"coins":70,"done":{"x":{"stars":2}},"stats":{"diag":1}}', 'sobery-skhemu-v1': '{"done":{"first":3,"switch":2}}', ea_mm_v1: '{"done":{"c2l1":true}}' };
const get = (k) => store[k] || null;
const s = P.summary(get, { lessons: 87, repair: 134, meter: 38 });
assert.strictEqual(s.sec.lessons.done, 2); assert.strictEqual(s.sec.puzzle.done, 2); assert.strictEqual(s.stars, 10); assert.strictEqual(s.coins, 70); assert.strictEqual(s.diag, 1);
assert.strictEqual(P.puzzleXP(get).now, 45); assert.strictEqual(P.meterXP(get, 38).now, 15);
assert.strictEqual(P.summary(() => 'мусор', {}).coins, 50);

// награда за диагностику: только если проверил ДО ремонта
const order = C.ORDERS.find((o) => o.faults.length === 1 && !o.faults[0].link);
const i = order.faults[0].i;
let j = C.makeJob(order); C.noteEvidence(j, i); j.faults[0].fixed = true;
assert.strictEqual(C.diagnosis(j), 'full'); assert.ok(C.diagBonus(j) >= 15);
j = C.makeJob(order); j.faults[0].fixed = true; C.noteEvidence(j, i);
assert.strictEqual(C.diagnosis(j), 'none'); assert.strictEqual(C.diagBonus(j), 0);
j = C.makeJob(order); C.noteEvidence(j, i); j.wasted = 1; assert.strictEqual(C.diagnosis(j), 'partial');
j = C.makeJob(order); j.wasted = 2; C.noteEvidence(j, i); j.wasted = 2; assert.strictEqual(C.orderStars(j), 2);
console.log('ok progress');
