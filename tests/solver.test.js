const assert = require('assert');
const S = require('../src/solver.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} != ${b}`);
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok -', name); };

const bat = (id = 1, value = 9) => ({ id, type: 'battery', value });
const W = (a, ai, b, bi) => ({ a, ai, b, bi });

test('последовательно: батарея + резистор + лампа', () => {
  const items = [bat(), { id: 2, type: 'switch', on: true }, { id: 3, type: 'resistor', value: 330 }, { id: 4, type: 'lamp', value: 90 }];
  const wires = [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 4, 0), W(4, 1, 1, 1)];
  const r = S.analyze(items, wires);
  assert.strictEqual(r.level, 'ok');
  near(r.current, 9 / 420.2, 1e-5, 'ток');
  near(r.sim.comps[3].v, 330 * r.current, 1e-4, 'падение на R');
});

test('светодиод с резистором', () => {
  const items = [bat(), { id: 2, type: 'resistor', value: 330 }, { id: 3, type: 'led', color: 'red' }];
  const wires = [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1)];
  const r = S.analyze(items, wires);
  assert.strictEqual(r.level, 'ok');
  near(r.current, (9 - 1.9) / 340.2, 1e-4, 'ток LED');
  assert.ok(r.sim.comps[3].on);
});

test('светодиод без резистора перегорает', () => {
  const items = [bat(), { id: 2, type: 'led', color: 'red' }];
  const r = S.analyze(items, [W(1, 0, 2, 0), W(2, 1, 1, 1)]);
  assert.strictEqual(r.level, 'error');
  assert.ok(/перегорел/.test(r.msg));
});

test('короткое замыкание', () => {
  const r = S.analyze([bat()], [W(1, 0, 1, 1)]);
  assert.strictEqual(r.level, 'error');
  assert.ok(/Короткое/.test(r.msg));
});

test('разомкнутый выключатель', () => {
  const items = [bat(), { id: 2, type: 'switch', on: false }, { id: 3, type: 'lamp', value: 90 }];
  const r = S.analyze(items, [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1)]);
  assert.strictEqual(r.level, 'warn');
  assert.ok(/разомкнут/.test(r.msg));
  items[1].on = true;
  assert.strictEqual(S.analyze(items, [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1)]).level, 'ok');
});

test('светодиод наоборот', () => {
  const items = [bat(), { id: 2, type: 'resistor', value: 330 }, { id: 3, type: 'led', color: 'green' }];
  const r = S.analyze(items, [W(1, 0, 2, 0), W(2, 1, 3, 1), W(3, 0, 1, 1)]);
  assert.strictEqual(r.level, 'warn');
  assert.ok(/наоборот/.test(r.msg));
  assert.strictEqual(r.flowing, false);
});

test('параллельные лампы: R = 45 Ом', () => {
  const items = [bat(), { id: 2, type: 'lamp', value: 90 }, { id: 3, type: 'lamp', value: 90 }];
  const wires = [W(1, 0, 2, 0), W(1, 0, 3, 0), W(2, 1, 1, 1), W(3, 1, 1, 1)];
  const r = S.analyze(items, wires);
  near(r.resistance, 45.2, 0.3, 'эквивалентное R');
});

test('разомкнутая цепь и непарные контакты', () => {
  const r = S.analyze([bat(), { id: 2, type: 'lamp', value: 90 }], [W(1, 0, 2, 0)]);
  assert.strictEqual(r.level, 'warn');
  assert.ok(/без провода/.test(r.msg));
});

test('земля не ломает расчёт, плавающая схема не падает', () => {
  const items = [bat(), { id: 2, type: 'lamp', value: 90 }, { id: 3, type: 'ground' }];
  const r = S.analyze(items, [W(1, 0, 2, 0), W(2, 1, 1, 1)]);
  near(r.current, 9 / 90.2, 1e-4, 'ток с плавающей землёй');
  const r2 = S.analyze(items, [W(1, 0, 2, 0), W(2, 1, 1, 1), W(1, 1, 3, 0)]);
  near(r2.current, 9 / 90.2, 1e-6, 'ток с землёй');
});

test('нет источника', () => {
  assert.strictEqual(S.analyze([{ id: 1, type: 'lamp', value: 90 }], []).level, 'idle');
});

test('потенциометр: движок на 30%', () => {
  const items = [bat(), { id: 2, type: 'pot', value: 10000, pos: 0.3 }, { id: 3, type: 'voltmeter' }];
  // A -> +, B -> -, вольтметр между W и -
  const wires = [W(1, 0, 2, 0), W(2, 1, 1, 1), W(3, 0, 2, 2), W(3, 1, 1, 1)];
  const r = S.analyze(items, wires);
  near(Math.abs(r.sim.comps[3].v), 9 * 0.3, 0.02, 'U движка');
  near(r.sim.comps[2].vw, 2.7, 0.02, 'vw');
});

test('фоторезистор и NTC меняют сопротивление', () => {
  assert.ok(S.effR({ type: 'ldr', light: 0 }) > S.effR({ type: 'ldr', light: 1 }) * 100);
  near(S.effR({ type: 'ntc', temp: 25 }), 10000, 1, 'NTC 25C');
  assert.ok(S.effR({ type: 'ntc', temp: 60 }) < 3000);
});

test('делитель с вольтметром 1k/1k = 4.5 В', () => {
  const items = [bat(), { id: 2, type: 'resistor', value: 1000 }, { id: 3, type: 'resistor', value: 1000 }, { id: 4, type: 'voltmeter' }];
  const wires = [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1), W(4, 0, 3, 0), W(4, 1, 3, 1)];
  near(Math.abs(S.analyze(items, wires).sim.comps[4].v), 4.5, 0.02, 'делитель');
});

test('диод: 0.7 В вперёд, ноль назад', () => {
  const items = [bat(), { id: 2, type: 'diode' }, { id: 3, type: 'resistor', value: 1000 }];
  const fwd = S.analyze(items, [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1)]);
  near(fwd.sim.comps[2].v, 0.7 + 10 * fwd.current, 0.01, 'Uпад');
  const rev = S.analyze(items, [W(1, 0, 2, 1), W(2, 0, 3, 0), W(3, 1, 1, 1)]);
  assert.strictEqual(rev.flowing, false);
});

test('внутреннее сопротивление и перегрев резистора', () => {
  const b = { ...bat(), rint: 10 };
  const r = S.analyze([b, { id: 2, type: 'resistor', value: 100 }], [W(1, 0, 2, 0), W(2, 1, 1, 1)]);
  near(r.voltage, 9 * 100 / 110, 0.01, 'клеммы');
  const hot = S.analyze([bat(), { id: 2, type: 'resistor', value: 100 }], [W(1, 0, 2, 0), W(2, 1, 1, 1)]);
  assert.strictEqual(hot.level, 'error');
  assert.ok(/перегрелся/.test(hot.msg));
});

test('NPN: ключ со светодиодом (насыщение) и закрытый транзистор', () => {
  const mk = (on) => [bat(), { id: 2, type: 'switch', on }, { id: 3, type: 'npn' }, { id: 4, type: 'led', color: 'red' }, { id: 5, type: 'resistor', value: 10000 }, { id: 6, type: 'resistor', value: 470 }];
  const wires = [W(1, 0, 5, 0), W(5, 1, 2, 0), W(2, 1, 3, 0), W(1, 0, 6, 0), W(6, 1, 4, 0), W(4, 1, 3, 1), W(3, 2, 1, 1)];
  const r = S.analyze(mk(true), wires);
  assert.strictEqual(r.sim.comps[3].mode, 'sat');
  near(r.sim.comps[3].ib, (9 - 0.7) / 10000, 1e-4, 'ток базы');
  assert.ok(r.sim.comps[4].on);
  const off = S.analyze(mk(false), wires);
  assert.strictEqual(off.sim.comps[3].mode, 'cut');
  assert.ok(!off.sim.comps[4].on);
});

test('NPN: усиление в активном режиме Iк = 100·Iб', () => {
  const items = [bat(), { id: 2, type: 'resistor', value: 100000 }, { id: 3, type: 'resistor', value: 1000 }, { id: 4, type: 'npn' }];
  const r = S.analyze(items, [W(1, 0, 2, 0), W(2, 1, 4, 0), W(1, 0, 3, 0), W(3, 1, 4, 1), W(4, 2, 1, 1)]);
  assert.strictEqual(r.sim.comps[4].mode, 'act');
  near(r.sim.comps[4].ic, 100 * r.sim.comps[4].ib, 1e-6, 'β');
  near(r.sim.comps[4].ic, 0.0083, 5e-4, 'Iк');
});

test('N-MOSFET: открывается выше порога 2 В', () => {
  const run = (pos) => {
    const items = [bat(), { id: 2, type: 'pot', value: 10000, pos }, { id: 3, type: 'nmos' }, { id: 4, type: 'lamp', value: 90 }];
    return S.analyze(items, [W(1, 0, 2, 0), W(2, 1, 1, 1), W(2, 2, 3, 0), W(1, 0, 4, 0), W(4, 1, 3, 1), W(3, 2, 1, 1)]);
  };
  const low = run(0.1), high = run(0.6);
  assert.ok(low.sim.comps[4].brightness < 0.01 && low.sim.comps[3].vgs < 1.5);
  assert.ok(high.sim.comps[4].brightness > 0.9 && high.sim.comps[3].vgs > 4);
});

test('стабилитрон: стабилизирует около 5.1 В', () => {
  const run = (e) => S.analyze([bat(1, e), { id: 2, type: 'resistor', value: 220 }, { id: 3, type: 'zener', value: 5.1 }], [W(1, 0, 2, 0), W(2, 1, 3, 1), W(3, 0, 1, 1)]);
  const a = run(9), b = run(15);
  assert.strictEqual(a.sim.comps[3].mode, 'zen');
  near(a.sim.comps[3].v * -1, 5.1, 0.25, 'Uст при 9 В');
  near(b.sim.comps[3].v * -1, 5.1, 0.4, 'Uст при 15 В');
  assert.ok(Math.abs(b.sim.comps[3].v - a.sim.comps[3].v) < 0.3);
  const fwd = S.analyze([bat(), { id: 2, type: 'resistor', value: 220 }, { id: 3, type: 'zener', value: 5.1 }], [W(1, 0, 2, 0), W(2, 1, 3, 0), W(3, 1, 1, 1)]);
  assert.strictEqual(fwd.sim.comps[3].mode, 'fwd');
});

test('NAND на двух NPN: таблица истинности', () => {
  const run = (a, b2) => {
    const items = [bat(), { id: 2, type: 'resistor', value: 10000 }, { id: 3, type: 'resistor', value: 10000 }, { id: 4, type: 'resistor', value: 10000 },
      { id: 5, type: 'npn' }, { id: 6, type: 'npn' }, { id: 7, type: 'switch', on: a }, { id: 8, type: 'switch', on: b2 }, { id: 9, type: 'voltmeter' }];
    const wires = [W(1, 0, 2, 0), W(2, 1, 5, 1), W(5, 2, 6, 1), W(6, 2, 1, 1), W(1, 0, 7, 0), W(7, 1, 3, 0), W(3, 1, 5, 0), W(1, 0, 8, 0), W(8, 1, 4, 0), W(4, 1, 6, 0), W(9, 0, 5, 1), W(9, 1, 1, 1)];
    return Math.abs(S.analyze(items, wires).sim.comps[9].v);
  };
  assert.ok(run(false, false) > 8.5 && run(true, false) > 8.5 && run(false, true) > 8.5);
  assert.ok(run(true, true) < 0.6);
});


// ---- операционный усилитель: 1=батарея, 2=ОУ (IN+,IN−,OUT) ----
const oaV = (r) => r.sim.comps[2].vout;
test('ОУ: повторитель', () => {
  const items = [bat(1, 3), { id: 2, type: 'opamp', value: 9 }, { id: 3, type: 'resistor', value: 1000 }];
  const wires = [W(1, 0, 2, 0), W(2, 1, 2, 2), W(2, 2, 3, 0), W(3, 1, 1, 1)];
  near(oaV(S.analyze(items, wires)), 3, 1e-3, 'Uвых');
});
test('ОУ: инвертирующий усилитель −10', () => {
  const items = [bat(1, 0.5), { id: 2, type: 'opamp', value: 9 }, { id: 3, type: 'resistor', value: 1000 }, { id: 4, type: 'resistor', value: 10000 }];
  const wires = [W(1, 0, 3, 0), W(3, 1, 2, 1), W(3, 1, 4, 0), W(4, 1, 2, 2), W(2, 0, 1, 1)];
  const r = S.analyze(items, wires);
  near(oaV(r), -5, 0.01, 'Uвых');
  assert.strictEqual(r.sim.comps[2].sat, 0);
});
test('ОУ: неинвертирующий усилитель ×10', () => {
  const items = [bat(1, 0.5), { id: 2, type: 'opamp', value: 9 }, { id: 3, type: 'resistor', value: 9000 }, { id: 4, type: 'resistor', value: 1000 }];
  const wires = [W(1, 0, 2, 0), W(2, 2, 3, 0), W(3, 1, 2, 1), W(2, 1, 4, 0), W(4, 1, 1, 1)];
  near(oaV(S.analyze(items, wires)), 5, 0.01, 'Uвых');
});
test('ОУ: насыщение выхода', () => {
  const items = [bat(1, 2), { id: 2, type: 'opamp', value: 9 }, { id: 3, type: 'resistor', value: 1000 }, { id: 4, type: 'resistor', value: 10000 }];
  const wires = [W(1, 0, 3, 0), W(3, 1, 2, 1), W(3, 1, 4, 0), W(4, 1, 2, 2), W(2, 0, 1, 1)];
  const r = S.analyze(items, wires);
  near(oaV(r), -8, 0.01, 'Uвых');
  assert.strictEqual(r.sim.comps[2].sat, -1);
});
test('ОУ: компаратор', () => {
  const mk = (v) => [bat(1, v), { id: 2, type: 'opamp', value: 9 }, { id: 3, type: 'resistor', value: 1000 }];
  const wires = [W(1, 0, 2, 0), W(2, 1, 1, 1), W(2, 2, 3, 0), W(3, 1, 1, 1)];
  near(oaV(S.analyze(mk(1), wires)), 8, 0.1, 'hi');
  near(oaV(S.analyze(mk(-1), wires)), -8, 0.1, 'lo');
});
test('мотор: скорость растёт с напряжением, реверс по полярности, перегрузка', () => {
  const run = (v, rev) => S.analyze([bat(1, v), { id: 2, type: 'motor', value: 9 }], rev ? [W(1, 0, 2, 1), W(2, 0, 1, 1)] : [W(1, 0, 2, 0), W(2, 1, 1, 1)]);
  near(run(9).sim.comps[2].speed, 1, 0.02, 'полная скорость');
  near(run(4.5).sim.comps[2].speed, 0.5, 0.02, 'половина');
  assert.strictEqual(run(0.5).sim.comps[2].speed, 0);
  assert.ok(run(9, true).sim.comps[2].speed < -0.9, 'обратное вращение');
  assert.strictEqual(run(15).level, 'error');
});
test('зуммер: порог 2.5 В, полярность, перегрузка', () => {
  const run = (v, rev) => S.analyze([bat(1, v), { id: 2, type: 'buzzer' }], rev ? [W(1, 0, 2, 1), W(2, 0, 1, 1)] : [W(1, 0, 2, 0), W(2, 1, 1, 1)]);
  assert.ok(run(9).sim.comps[2].on);
  assert.ok(!run(2).sim.comps[2].on);
  const r = run(9, true);
  assert.ok(!r.sim.comps[2].on && r.sim.comps[2].reversed && r.hints.some((h) => /полярност/.test(h)));
  assert.strictEqual(run(24).level, 'error');
});
test('семисегментник: цифры по сегментам, общий резистор, перегрузка без резистора', () => {
  const items = [bat(1, 9), { id: 2, type: 'resistor', value: 330 }, { id: 3, type: 'seg7' }];
  const digit = (pins) => S.analyze(items, [...pins.map((k) => W(1, 0, 3, k)), W(3, 7, 2, 0), W(2, 1, 1, 1)]).sim.comps[3].digit;
  assert.strictEqual(digit([0, 1, 2]), 7);
  assert.strictEqual(digit([0, 1, 3, 4, 6]), 2);
  assert.strictEqual(digit([0, 1, 2, 3, 4, 5, 6]), 8);
  assert.strictEqual(digit([0, 3]), null);
  assert.strictEqual(S.analyze([bat(1, 9), { id: 3, type: 'seg7' }], [W(1, 0, 3, 0), W(3, 7, 1, 1)]).level, 'error');
});
console.log(`\nВсе тесты пройдены: ${n}`);
