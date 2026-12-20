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
    if (f.link) continue; // поломку соединения заменой детали не вылечить: её чинит R.fixLink (см. workshop3d.test.js)
    R.replace(dev, job, f.i, opt); }
  o.faults.filter((f) => f.link).forEach((f) => R.fixLink(dev, job, f.link));
  const t2 = R.runTests(dev, job);
  ok(t2.pass, o.id + ' should pass after repair ' + JSON.stringify(t2));
  ok(job.faults.every((f) => f.fixed), o.id + ' fixed');
}
for (const o of R.ORDERS.filter((x) => x.faults.some((f) => f.clue === 'torn' || f.clue === 'wire'))) {
  const dev = R.DEVICES[o.dev], job = R.makeJob(o); ok(!R.runTests(dev, job).pass, o.id + ' broken link fails');
  o.faults.forEach((f) => {
    if (f.clue === 'torn') { ok(!R.resolder(dev, job, f.i).fixed, o.id + ': перепайка не чинит дорожку'); ok(R.jumper(dev, job, f.i).fixed, o.id + ' jumper'); }
    else ok(R.resolder(dev, job, f.i).fixed, o.id + ' resolder wire');
  });
  ok(R.runTests(dev, job).pass, o.id + ' passes after link repair');
}
for (const o of R.ORDERS.filter((x) => x.faults.every((f) => f.clue === 'cold'))) {
  const dev = R.DEVICES[o.dev], job = R.makeJob(o); ok(!R.runTests(dev, job).pass, o.id + ' cold fails');
  o.faults.forEach((f) => ok((f.clue === 'torn' ? R.jumper : R.resolder)(dev, job, f.i).fixed, o.id + ' resolder fixes')); ok(R.runTests(dev, job).pass, o.id + ' passes after resolder');
}
// женские версии реплик заказчиц
{
  const ids = new Set(R.ORDERS.map((o) => o.id));
  for (const k of Object.keys(R.SAY_F)) { if (!ids.has(k)) ok(false, 'SAY_F: нет заказа ' + k); if (R.SAY_F[k] === R.ORDERS.find((o) => o.id === k).say) ok(false, 'SAY_F совпадает: ' + k); }
  // заказчица не должна «говорить» мужскими формами о себе
  for (const o of R.ORDERS) { const c = R.clientOf(o); if (c[2] !== 'f') continue; const s = R.sayOf(o); if (/(^|[^а-яё])(купил|менял|замкнул|проверял|проверил|нажал|ловил|взял|уронил|слушал|поставил|перепутал|мял)(?![а-яё])/i.test(s)) ok(false, 'мужская форма у заказчицы: ' + o.id + ' — ' + s); }
  console.log('repair: женские реплики OK');
}

// пайка по выводам: непропаянная деталь не работает, перегрев убивает нежные детали
{
  const lifted = R.ORDERS.filter((o) => o.faults.some((f) => f.clue === 'lifted'));
  ok(lifted.length >= 6, 'заказы «вывод отошёл»: ' + lifted.length);
  const npins = (dev, i) => (require('../src/solver.js').TYPES[dev.items[i][0]].pins || ['A', 'B']).length;
  for (const o of lifted) {
    const dev = R.DEVICES[o.dev], f = o.faults[0], n = npins(dev, f.i), job = R.makeJob(o);
    ok(R.unsoldered(job, f.i) && R.pinOff(job, f.i, f.pin), o.id + ': вывод изначально не припаян');
    ok(!R.runTests(dev, job).pass, o.id + ' не работает');
    ok(!R.resolder(dev, R.makeJob(o), f.i).fixed === false, o.id + ' (перепайка быстрым путём)');
    const r = R.solderPin(dev, job, f.i, f.pin, n);
    ok(r.fixed && R.runTests(dev, job).pass, o.id + ': после пайки вывода работает');
  }
  // цикл «отпаять — снять — поставить — припаять» на светодиоде фонарика
  const dev = R.DEVICES.flash, o = R.ORDERS.find((x) => x.id === 'flash_led'), job = R.makeJob(o), idx = o.faults[0].i, n = npins(dev, idx);
  ok(!R.runTests(dev, job).pass, 'flash_led: светодиод мёртв');
  ok(!R.removePart(dev, job, idx, n).ok, 'нельзя снять деталь, пока выводы припаяны');
  for (let i = 0; i < n; i++) R.desolderPin(dev, job, idx, i);
  ok(R.isLoose(job, idx, n), 'все выводы отпаяны: деталь свободна');
  ok(R.removePart(dev, job, idx, n).ok && R.jointOf(job, idx).gone, 'деталь снята');
  const opt = R.options(dev, idx)[0]; R.placePart(dev, job, idx, { ...opt, price: 0 }, n);
  let last; for (let i = 0; i < n; i++) last = R.solderPin(dev, job, idx, i, n);
  ok(last.all && last.replaced && last.replaced.fixed, 'новая деталь впаяна: поломка устранена');
  ok(R.runTests(dev, job).pass && !R.unsoldered(job, idx), 'после замены прибор работает');
  // отпаянный вывод исправной детали отключает схему
  const jb = R.makeJob(R.ORDERS.find((x) => x.id === 'flash_dead'));
  const okRun = R.simulate(dev, jb, { power: true }); ok(okRun, 'simulate работает');
  R.desolderPin(dev, jb, 0, 0); ok(R.build(dev, jb).removed.has(0), 'батарея с отпаянным выводом исключена из цепи');
  // перегрев: светодиод гибнет, резистор только портит площадку; конденсатор «взрывается»
  const jo = R.makeJob(o2()); function o2() { return R.ORDERS.find((x) => x.id === 'flash_dead'); }
  const ledIdx = dev.items.findIndex((it) => it[0] === 'led'), resIdx = dev.items.findIndex((it) => it[0] === 'resistor');
  const hot = R.overheat(dev, jo, ledIdx); ok(hot.burst && jo.sj[ledIdx].dead && R.unsoldered(jo, ledIdx), 'светодиод погиб от перегрева');
  ok(jo.faults.some((f) => f.i === ledIdx && f.clue === 'burnt' && !f.fixed), 'перегрев создал поломку «сгорела»');
  const warm = R.overheat(dev, jo, resIdx); ok(!warm.burst, 'резистор перегрев переживает');
  ok(R.burstWord('capacitor') === 'взорвался', 'конденсатор взрывается');
  console.log('repair: пайка по выводам OK');
}

// склад и магазин запчастей
{
  const cat = R.catalog(), keys = new Set(cat.map((c) => c.key));
  ok(cat.length >= 40 && keys.size === cat.length, 'каталог: ' + cat.length + ' позиций, ключи уникальны');
  Object.keys(R.STARTER).forEach((k) => ok(keys.has(k), 'стартовый набор: ' + k + ' есть в каталоге'));
  for (const o of R.ORDERS) { const dev = R.DEVICES[o.dev]; for (const f of o.faults) R.options(dev, f.i).forEach((opt) => ok(keys.has(R.partKey(dev, f.i, opt)), o.id + ': запчасть ' + R.partKey(dev, f.i, opt) + ' продаётся')); }
  cat.forEach((c) => { ok(c.price > 0 && c.label && R.CATS.includes(c.cat), 'позиция каталога ' + c.key); });
  ok(R.partKey(R.DEVICES.flash, 0, { props: {} }) === R.specKey(R.DEVICES.flash.items[0][0], R.nominal(R.DEVICES.flash, 0)), 'partKey без изменений = номинал');
  const dv = R.DEVICES.flash, ri = dv.items.findIndex((it) => it[0] === 'resistor'); if (ri >= 0) ok(R.partKey(dv, ri, { props: { value: 470 } }) === 'resistor:470', 'partKey резистора 470');
}
console.log(fails ? fails + ' repair failures' : 'repair: ' + R.ORDERS.length + ' orders OK');
process.exit(fails ? 1 : 0);

