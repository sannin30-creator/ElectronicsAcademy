const assert = require('assert');
const S = require('../src/solver.js');
const W = (a, ai, b, bi, o) => Object.assign({ a, ai, b, bi }, o || {});
const items = [{ id: 1, type: 'battery', value: 9 }, { id: 2, type: 'resistor', value: 330 }, { id: 3, type: 'led', color: 'red' }];
const ok = [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1)];
const cur = (ws) => S.analyze(items, ws).sim.comps[3].i;
assert(cur(ok) > 0.01, 'целая цепь светится');
for (const kind of ['trace', 'wire']) {
  const broken = ok.map((w, k) => (k === 1 ? Object.assign({}, w, { kind, broken: true }) : w));
  assert(Math.abs(cur(broken)) < 1e-6, kind + ': сломанная связь не проводит');
  const fixed = broken.map((w) => Object.assign({}, w, { broken: false, kind: 'wire' }));
  assert(cur(fixed) > 0.01, kind + ': после ремонта ток идёт');
}
// связь, продублированная целым проводом (перемычка поверх трещины), восстанавливает цепь
const jumper = ok.map((w, k) => (k === 1 ? Object.assign({}, w, { broken: true }) : w)).concat([W(2, 1, 3, 0, { kind: 'wire' })]);
assert(cur(jumper) > 0.01, 'перемычка обходит оторванную дорожку');
console.log('wires: OK');
