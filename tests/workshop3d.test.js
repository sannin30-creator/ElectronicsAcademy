// Чертежи 3D-мастерской: у каждого прибора есть свой чертёж из настоящих деталей
const fs = require('fs'), vm = require('vm'), path = require('path');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
global.window = global; const R = require('../src/repair-core.js'); const DEV = (window.RepairCore || R).DEVICES || R.DEVICES;
const stub = new Proxy({}, { get: () => () => ({}) });
const sandbox = { window: {}, document: { createElement: () => ({ style: {}, appendChild() {}, classList: { add() {} } }) } };
sandbox.window.Workshop3D = { kit: stub }; sandbox.window.window = sandbox.window; vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/workshop3d-devs.js'), 'utf8'), sandbox);
const D = sandbox.window.Workshop3DDevs; ok(D && D.BP, 'экспорт Workshop3DDevs');
const keys = Object.keys(DEV);
keys.forEach((k) => {
  const bp = D.BP[k]; if (!bp) { ok(false, 'нет чертежа: ' + k); return; }
  const ids = new Set(); let boards = 0, covers = 0, bases = 0;
  bp.parts.forEach((q) => { if (q.board !== undefined) { boards++; return; } ok(q.id && q.t && typeof q.build === 'function' && Array.isArray(q.asm), k + ': деталь ' + q.id); ok(!ids.has(q.id), k + ': дубль id ' + q.id); ids.add(q.id); if (q.cover) covers++; if (q.base) bases++; });
  ok(boards === 1, k + ': одно место платы'); ok(covers === 1, k + ': одна крышка'); ok(bases >= 1, k + ': есть основной корпус');
  const NS = { mixer: 3, scales: 5, speaker: 3, radio: 3, tetris: 6, headphones: 5 }[k] || 4; ok(bp.screws && bp.screws.length === NS, k + ': ' + NS + ' винта(ов) по фото'); ok(bp.zone && bp.zone.length === 2, k + ': зона');
  ok(bp.parts.length >= 5, k + ': деталей не меньше 5 (с платой)');
  const l = D.list(k, DEV[k].boards); ok(l && l.length >= 5, k + ': список сборки'); ok(l.filter((x) => x.id.startsWith('pcb')).length === DEV[k].boards.length, k + ': платы в списке');
  ok(!ids.has('scr') && ![...ids].some((i) => /^pcb\d/.test(i)), k + ': id не пересекаются со служебными');
});
ok(D.list('нет такого', []) === null, 'list для неизвестного прибора');
console.log(fails ? fails + ' ошибок' : 'workshop3d: ' + keys.length + ' приборов OK'); if (fails) process.exit(1);
// соединения: шлейфы между платами и провода к деталям
{
  let f2 = 0; const ok2 = (c, m) => { if (!c) { f2++; console.log('FAIL', m); } };
  Object.keys(DEV).forEach((k) => {
    const L = D.links(k, DEV[k].boards), ids = new Set(L.map((l) => l.id)); const bp = D.BP[k], pids = new Set(bp.parts.filter((q) => q.id).map((q) => q.id));
    ok2(ids.size === L.length, k + ': id соединений уникальны');
    ok2(L.filter((l) => l.id.startsWith('lnB')).length === DEV[k].boards.length - 1, k + ': шлейф между каждой парой плат');
    L.forEach((l) => { const okEnd = (e) => /^pcb\d$/.test(e) ? +e.slice(3) < DEV[k].boards.length : pids.has(e); ok2(okEnd(l.a) && okEnd(l.b), k + ': концы соединения ' + l.id); ok2(l.kind === 'wire' || l.kind === 'ribbon', k + ': тип ' + l.id); });
  });
  ok2(D.links('flash', ['Плата']).some((l) => l.b === 'bat'), 'у фонарика провод к батарейке');
  ok2(D.links('tv', DEV.tv.boards).filter((l) => l.kind === 'ribbon').length >= 3, 'у ТВ шлейфы');
  if (f2) process.exit(1); console.log('workshop3d links OK');
}
// поломки соединений: оборванный провод / шлейф лечатся только пайкой или переустановкой, а не заменой детали
{
  let f3 = 0; const ok3 = (c, m) => { if (!c) { f3++; console.log('FAIL', m); } };
  const Rc = window.RepairCore || R, orders = Rc.ORDERS.filter((o) => o.faults.some((f) => f.link));
  ok3(orders.length >= 9, 'заказов с поломкой соединения не меньше 9: ' + orders.length);
  orders.forEach((o) => {
    const dev = Rc.DEVICES[o.dev], L = D.links(o.dev, dev.boards);
    o.faults.forEach((f) => { ok3(L.some((l) => l.id === f.link), o.id + ': соединение ' + f.link + ' есть в чертеже'); ok3(f.clue === 'linkw' || f.clue === 'linkr', o.id + ': clue'); const l = L.find((x) => x.id === f.link); ok3(l && ((f.clue === 'linkr') === (l.kind === 'ribbon')), o.id + ': тип соединения совпадает с поломкой'); });
    let job = Rc.makeJob(o); ok3(!Rc.runTests(dev, job).pass, o.id + ': с поломкой тесты не проходят');
    o.faults.forEach((f) => { const r = Rc.replace(dev, job, f.i, { props: {}, price: 10 }); ok3(!r.fixed && r.linkFault, o.id + ': замена детали не лечит соединение'); });
    ok3(!Rc.runTests(dev, job).pass, o.id + ': после замены детали всё ещё не работает');
    job = Rc.makeJob(o); ok3(!Rc.resolder(dev, job, o.faults[0].i).fixed, o.id + ': перепайка платы не лечит соединение');
    ok3(Rc.fixLink(dev, job, o.faults[0].link).fixed, o.id + ': fixLink'); ok3(Rc.runTests(dev, job).pass, o.id + ': после ремонта соединения всё работает');
  });
  if (f3) process.exit(1); console.log('workshop3d link faults OK (' + orders.length + ')');
}

// ---- геометрия: платы стоят на полу и не налезают друг на друга
{
  if (D && D.BP) {
    let f4 = 0; const ok4 = (c, m) => { if (!c) { console.error('FAIL ' + m); f4++; } };
    Object.keys(D.BP).forEach((k) => {
      const b = D.BP[k].board || {}, a = b.asm || [0, 6, 0], bs = b.bs || 1;
      ok4(a[1] >= 5, k + ': плата не ниже пола корпуса (y>=5)');
      if (b.dz || b.dx) ok4((b.dz && Math.abs(b.dz) >= 106 * bs) || (b.dx && Math.abs(b.dx) >= 216 * bs), k + ': соседние платы не пересекаются (dz/dx >= размер платы)');
    });
    if (f4) process.exit(1); console.log('workshop3d geometry OK');
  }
}
// фонарик собирается на резьбе: крышка и голова откручиваются, винты держат только плату
{
  const bp = D.BP.flash; let bad = 0; const no = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
  no(bp.thread && Array.isArray(bp.thread.parts) && bp.thread.parts.length >= 2, 'flash: thread.parts');
  no(bp.thread.parts.every((id) => bp.parts.some((p) => p.id === id)), 'flash: детали резьбы существуют');
  no(bp.screws && bp.screws.length === 4 && bp.screws.every((q) => q[1] <= 40), 'flash: четыре винта на плате');
  const tester = D.BP.tester; no(!tester.thread, 'tester: плоская крышка с винтами, без резьбы');
  if (bad) process.exit(1); console.log('workshop3d thread OK');
}
