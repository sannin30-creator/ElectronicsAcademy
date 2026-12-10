// Тесты ядра «Мастерской»: исправные приборы работают, каждый заказ сначала не проходит, после замены деталей проходит
const R = require('../src/repair-core.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
for (const [id, dev] of Object.entries(R.DEVICES)) {
  const job = R.makeJob({ faults: [] });
  const t = R.runTests(dev, job);
  ok(t.pass, 'healthy ' + id + ' ' + JSON.stringify(t.results));
  ok(R.docVoltages(dev).length === dev.tp.length, 'doc ' + id);
}
const j0 = R.makeJob({ faults: [] }); j0.powered = true;
ok(Math.abs(R.measure(R.DEVICES.flash, j0, 'V', [0, 0]).value - 9) < 0.5, 'battery ~9V');
for (const o of R.ORDERS) {
  const dev = R.DEVICES[o.dev]; ok(!!dev, o.id + ' dev');
  const job = R.makeJob(o);
  const t = R.runTests(dev, job);
  ok(!t.pass, o.id + ' should fail initially');
  // замена каждой неисправной детали номиналом по умолчанию
  for (const f of o.faults) { const opts = R.options(dev, f.i); const nom = R.nominal(dev, f.i);
    const opt = opts.find((x) => Object.keys(x.props).every((k) => String(nom[k]) === String(x.props[k]))) || opts[0];
    R.replace(dev, job, f.i, opt); }
  const t2 = R.runTests(dev, job);
  ok(t2.pass, o.id + ' should pass after repair ' + JSON.stringify(t2));
  ok(job.faults.every((f) => f.fixed), o.id + ' fixed');
}
for (const o of R.ORDERS.filter((x) => x.faults.every((f) => f.clue === 'cold'))) {
  const dev = R.DEVICES[o.dev], job = R.makeJob(o); ok(!R.runTests(dev, job).pass, o.id + ' cold fails');
  o.faults.forEach((f) => ok(R.resolder(dev, job, f.i).fixed, o.id + ' resolder fixes')); ok(R.runTests(dev, job).pass, o.id + ' passes after resolder');
}
console.log(fails ? fails + ' repair failures' : 'repair: ' + R.ORDERS.length + ' orders OK');
process.exit(fails ? 1 : 0);
