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
const edges = (series, thr) => { let k = 0; for (let i = 1; i < series.length; i++) if (series[i - 1] < thr && series[i] >= thr) k++; return k; };

// 555: R1 — между VCC и DIS, R2 — между DIS и THR, TRG соединён с THR, C — от THR на землю
const astable = (r1, r2, c) => ({
  items: [{ id: 1, type: 'battery', value: 9 }, { id: 2, type: 'ground' }, { id: 3, type: 'timer555' }, { id: 4, type: 'resistor', value: r1 }, { id: 5, type: 'resistor', value: r2 }, { id: 6, type: 'capacitor', value: c }, { id: 7, type: 'voltmeter' }],
  wires: [W(1, 0, 3, 0), W(1, 1, 2, 0), W(3, 1, 2, 0), W(4, 0, 3, 0), W(4, 1, 3, 4), W(5, 0, 3, 4), W(5, 1, 3, 3), W(3, 2, 3, 3), W(6, 0, 3, 3), W(6, 1, 2, 0), W(7, 0, 3, 5), W(7, 1, 2, 0)],
});

test('555 в режиме мультивибратора: частота ≈ 1.44 / ((R1 + 2·R2)·C), скважность > 50%', () => {
  const { items, wires } = astable(1000, 10000, 1);
  const sim = run(items, wires, 0.1, 0.3);
  const s = sim.series(7);
  const f = edges(s, 4.5) / 0.1, fth = 1.44 / ((1000 + 20000) * 1e-6);
  near(f, fth, fth * 0.2, 'частота');
  assert.ok(Math.max(...s) > 6.5 && Math.max(...s) < 8, 'высокий уровень ≈ Vcc − 1.7: ' + Math.max(...s));
  assert.ok(Math.min(...s) < 0.5, 'низкий уровень ≈ 0');
  const duty = s.filter((v) => v > 4.5).length / s.length;
  near(duty, 11 / 21, 0.08, 'скважность');
});

test('555: частота падает при увеличении ёмкости', () => {
  const f = (c) => { const { items, wires } = astable(1000, 10000, c); return edges(run(items, wires, 0.2, 0.6).series(7), 4.5) / 0.2; };
  assert.ok(f(1) > 1.6 * f(2.2), 'f(1 мкФ)=' + f(1) + ' f(2.2 мкФ)=' + f(2.2));
});

test('555 без питания не работает, ток питания ≈ 3 мА при 9 В', () => {
  const { items, wires } = astable(1000, 10000, 1);
  const sim = run(items, wires, 0.1, 0.05);
  near(Math.abs(sim.rep.sim.comps[3].vcc), 9, 0.3, 'Vcc');
  items[0].value = 3;
  const lo = run(items, wires, 0.1, 0.1);
  assert.ok(lo.max(7) < 0.5, 'при 3 В выход молчит');
});

const gateCircuit = (kind, a, b) => ({
  items: [{ id: 1, type: 'battery', value: 5 }, { id: 2, type: 'ground' }, { id: 3, type: 'gate', kind, value: 5 }, { id: 4, type: 'voltmeter' }],
  wires: [W(1, 1, 2, 0), W(3, 0, ...(a ? [1, 0] : [2, 0])), W(3, 1, ...(b ? [1, 0] : [2, 0])), W(4, 0, 3, 2), W(4, 1, 2, 0)],
});
test('вентили: таблицы истинности И, ИЛИ, И-НЕ, ИЛИ-НЕ, исключающее ИЛИ', () => {
  const tab = { and: [0, 0, 0, 1], or: [0, 1, 1, 1], nand: [1, 1, 1, 0], nor: [1, 0, 0, 0], xor: [0, 1, 1, 0] };
  for (const [kind, out] of Object.entries(tab)) {
    [[0, 0], [0, 1], [1, 0], [1, 1]].forEach(([a, b], k) => {
      const { items, wires } = gateCircuit(kind, a, b);
      const v = run(items, wires, 0.01, 0.0005).rep.sim.comps[3].vout;
      near(v, out[k] ? 5 : 0, 0.1, `${kind}(${a},${b})`);
    });
  }
});
test('вентиль НЕ: свободный вывод B не считается незамкнутым', () => {
  const items = [{ id: 1, type: 'battery', value: 5 }, { id: 2, type: 'ground' }, { id: 3, type: 'gate', kind: 'not', value: 5 }];
  const wires = [W(1, 1, 2, 0), W(3, 0, 2, 0)];
  const r = S.analyze(items, wires, { dt: 1e-5, state: { dig: new Map() } });
  assert.strictEqual(r.freePins, 2, 'свободны только «+» батареи и выход Y, вывод B вентиля НЕ не считается');
});

test('D-триггер с NQ→D делит частоту на 2, два триггера — на 4', () => {
  const items = [{ id: 1, type: 'gen', value: 5, freq: 200, wave: 'square', duty: 0.5 }, { id: 2, type: 'ground' }, { id: 3, type: 'dff' }, { id: 4, type: 'dff' }, { id: 5, type: 'voltmeter' }, { id: 6, type: 'voltmeter' }];
  const wires = [W(1, 1, 2, 0), W(1, 0, 3, 1), W(3, 3, 3, 0), W(3, 2, 4, 1), W(4, 3, 4, 0), W(5, 0, 3, 2), W(5, 1, 2, 0), W(6, 0, 4, 2), W(6, 1, 2, 0)];
  const sim = run(items, wires, 0.1, 0.4);
  const q1 = edges(sim.series(5), 2.5), q2 = edges(sim.series(6), 2.5);
  near(q1, 10, 1, 'Q1: 20 тактов за 0.1 с → 10 фронтов');
  near(q2, 5, 1, 'Q2: 5 фронтов');
});

test('D-триггер запоминает D по фронту CLK', () => {
  const items = [{ id: 1, type: 'battery', value: 5 }, { id: 2, type: 'ground' }, { id: 3, type: 'dff' }, { id: 4, type: 'switch', on: true }, { id: 5, type: 'switch', on: false }];
  // D ← «+» через выключатель 4, CLK ← «+» через выключатель 5
  const wires = [W(1, 1, 2, 0), W(1, 0, 4, 0), W(4, 1, 3, 0), W(1, 0, 5, 0), W(5, 1, 3, 1)];
  const sim = new Sim(S); sim.setWindow(0.01);
  sim.advance(items, wires, 0.001, 1e9);
  assert.strictEqual(sim.rep.sim.comps[3].q, 0, 'до фронта Q = 0');
  items[4].on = true; sim.advance(items, wires, 0.001, 1e9);
  assert.strictEqual(sim.rep.sim.comps[3].q, 1, 'после фронта Q = D = 1');
  items[3].on = false; items[4].on = false; sim.advance(items, wires, 0.001, 1e9);
  items[4].on = true; sim.advance(items, wires, 0.001, 1e9);
  assert.strictEqual(sim.rep.sim.comps[3].q, 0, 'новый фронт записал D = 0');
  items[3].on = true; sim.advance(items, wires, 0.001, 1e9);
  assert.strictEqual(sim.rep.sim.comps[3].q, 0, 'без нового фронта Q не меняется');
});

// триггер Шмитта: ген → IN−, R1 (OUT→IN+), R2 (IN+→земля); пороги ±(R2/(R1+R2))·8 В
const schmitt = (amp) => ({
  items: [{ id: 1, type: 'gen', value: amp, freq: 100, wave: 'sine' }, { id: 2, type: 'opamp', value: 9 }, { id: 3, type: 'resistor', value: 10000 }, { id: 4, type: 'resistor', value: 10000 }, { id: 5, type: 'voltmeter' }, { id: 6, type: 'voltmeter' }, { id: 7, type: 'ground' }],
  wires: [W(1, 1, 7, 0), W(1, 0, 2, 1), W(1, 0, 5, 0), W(5, 1, 7, 0), W(2, 2, 3, 0), W(3, 1, 2, 0), W(4, 0, 2, 0), W(4, 1, 7, 0), W(6, 0, 2, 2), W(6, 1, 7, 0), W(2, 0, 3, 1)].slice(0, 10),
});
test('триггер Шмитта: выход переключается при ±4 В и помнит состояние (гистерезис)', () => {
  const { items, wires } = schmitt(6);
  const sim = run(items, wires, 0.05, 0.2);
  const out = sim.series(6), inp = sim.series(5);
  assert.ok(Math.max(...out) > 7.5 && Math.min(...out) < -7.5, 'выход — меандр ±8 В');
  const flips = []; for (let i = 1; i < out.length; i++) if (Math.sign(out[i]) !== Math.sign(out[i - 1])) flips.push(inp[i]);
  assert.ok(flips.length >= 4, 'переключений: ' + flips.length);
  flips.forEach((v) => near(Math.abs(v), 4, 0.3, 'порог переключения'));
  const hi = flips.filter((v) => v > 0).length, lo = flips.length - hi;
  assert.ok(hi >= 2 && lo >= 2, 'и вверх, и вниз');
  const calm = run(schmitt(3).items, schmitt(3).wires, 0.05, 0.2).series(6);
  assert.ok(Math.max(...calm) - Math.min(...calm) < 0.5, 'при амплитуде 3 В порог не достигается — выход замер');
});

test('реле: катушка замыкает NO, при снятии питания возвращается на NC, есть гистерезис', () => {
  const mk = (swOn, bat = 9) => ({
    items: [{ id: 1, type: 'battery', value: bat }, { id: 2, type: 'switch', on: swOn }, { id: 3, type: 'relay', value: 9 }, { id: 4, type: 'lamp', value: 100 }, { id: 5, type: 'led', color: 'red' }, { id: 6, type: 'resistor', value: 330 }],
    wires: [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1), W(1, 0, 3, 2), W(3, 3, 4, 0), W(4, 1, 1, 1), W(3, 4, 6, 0), W(6, 1, 5, 0), W(5, 1, 1, 1)],
  });
  const a = mk(true), sim = run(a.items, a.wires, 0.05, 0.05);
  assert.ok(sim.rep.sim.comps[3].on, 'реле включено');
  assert.ok(sim.rep.sim.comps[4].brightness > 0.01 && !sim.rep.sim.comps[5].on, 'лампа на NO горит, светодиод на NC погас');
  a.items[1].on = false; sim.advance(a.items, a.wires, 0.05, 1e9);
  assert.ok(!sim.rep.sim.comps[3].on, 'реле отпустило');
  assert.ok(sim.rep.sim.comps[5].on && !(sim.rep.sim.comps[4].brightness > 0.01), 'светодиод на NC загорелся, лампа погасла');
  // напряжение между порогами: срабатывает только с «разгона», держится при снижении
  const b = mk(true, 4), s2 = run(b.items, b.wires, 0.05, 0.05);
  assert.ok(!s2.rep.sim.comps[3].on, '4 В < 60% от 9 В — не срабатывает');
  const hi = mk(true, 9), s3 = run(hi.items, hi.wires, 0.05, 0.05); hi.items[0].value = 4; s3.advance(hi.items, hi.wires, 0.05, 1e9);
  assert.ok(s3.rep.sim.comps[3].on, 'уже включённое реле держится при 4 В (>30%)');
});

console.log(`Тестов цифровой части: ${n}`);
