const assert = require('assert');
const S = require('../src/solver.js');
const Sim = require('../src/sim.js');

const W = (a, ai, b, bi) => ({ a, ai, b, bi });
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} != ${b}`);
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok -', name); };
const run = (items, wires, window, seconds) => {
  const sim = new Sim(S);
  sim.setWindow(window);
  sim.advance(items, wires, seconds, 1e9);
  return sim;
};

test('RC-зарядка: за τ = 1 с напряжение 63%, за 5 с почти 9 В', () => {
  const items = [{ id: 1, type: 'battery', value: 9 }, { id: 2, type: 'resistor', value: 10000 }, { id: 3, type: 'capacitor', value: 100 }, { id: 4, type: 'voltmeter' }];
  const wires = [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1), W(4, 0, 3, 0), W(4, 1, 3, 1)];
  const a = run(items, wires, 5, 1);
  near(a.caps.get(3), 9 * (1 - Math.exp(-1)), 0.05, 'Uc(τ)');
  const b = run(items, wires, 5, 5);
  assert.ok(b.max(4) > 8.9, 'заряд до 99%');
  assert.strictEqual(b.rep.level, 'ok');
});

test('ФНЧ: 20 Гц проходит, 2 кГц подавляется', () => {
  const mk = (f) => [{ id: 1, type: 'gen', value: 5, freq: f, wave: 'sine' }, { id: 2, type: 'resistor', value: 1000 }, { id: 3, type: 'capacitor', value: 1 }, { id: 4, type: 'voltmeter' }];
  const wires = [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1), W(4, 0, 3, 0), W(4, 1, 3, 1)];
  const lo = run(mk(20), wires, 0.1, 0.2), hi = run(mk(2000), wires, 0.01, 0.02);
  assert.ok(lo.max(4) > 4.5, 'низкая частота ' + lo.max(4));
  assert.ok(hi.max(4) < 1.0, 'высокая частота ' + hi.max(4));
});

test('ФВЧ: 2 кГц проходит, 20 Гц подавляется', () => {
  const mk = (f) => [{ id: 1, type: 'gen', value: 5, freq: f, wave: 'sine' }, { id: 2, type: 'capacitor', value: 1 }, { id: 3, type: 'resistor', value: 1000 }, { id: 4, type: 'voltmeter' }];
  const wires = [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1), W(4, 0, 3, 0), W(4, 1, 3, 1)];
  const hi = run(mk(2000), wires, 0.01, 0.02), lo = run(mk(20), wires, 0.1, 0.2);
  assert.ok(hi.max(4) > 4.5, 'высокая ' + hi.max(4));
  assert.ok(lo.max(4) < 1.0, 'низкая ' + lo.max(4));
});

test('RL: большая индуктивность не даёт току вырасти', () => {
  const mk = (l) => [{ id: 1, type: 'gen', value: 5, freq: 100, duty: 0.5, wave: 'square' }, { id: 2, type: 'inductor', value: l }, { id: 3, type: 'resistor', value: 100 }, { id: 4, type: 'voltmeter' }];
  const wires = [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1), W(4, 0, 3, 0), W(4, 1, 3, 1)];
  const big = run(mk(1000), wires, 0.02, 0.06), small = run(mk(50), wires, 0.02, 0.06);
  assert.ok(big.max(4) < 3.5, 'L=1 Гн: ' + big.max(4));
  assert.ok(small.max(4) > 4.5, 'L=50 мГн: ' + small.max(4));
});

test('ШИМ: средний ток светодиода пропорционален скважности', () => {
  const mk = (d) => [{ id: 1, type: 'gen', value: 5, freq: 1000, duty: d, wave: 'square' }, { id: 2, type: 'resistor', value: 330 }, { id: 3, type: 'led', color: 'red' }];
  const wires = [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1)];
  const lo = run(mk(0.1), wires, 0.01, 0.02), hi = run(mk(0.9), wires, 0.01, 0.02);
  assert.ok(lo.avgI.get(3) < 0.0015, 'D=10%: ' + lo.avgI.get(3));
  assert.ok(hi.avgI.get(3) > 0.007, 'D=90%: ' + hi.avgI.get(3));
});

console.log(`\nТестов симуляции: ${n}`);
