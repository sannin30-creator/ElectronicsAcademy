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
  ok(bp.screws && bp.screws.length === 4, k + ': 4 винта'); ok(bp.zone && bp.zone.length === 2, k + ': зона');
  ok(bp.parts.length >= 5, k + ': деталей не меньше 5 (с платой)');
  const l = D.list(k, DEV[k].boards); ok(l && l.length >= 5, k + ': список сборки'); ok(l.filter((x) => x.id.startsWith('pcb')).length === DEV[k].boards.length, k + ': платы в списке');
  ok(!ids.has('scr') && ![...ids].some((i) => /^pcb\d/.test(i)), k + ': id не пересекаются со служебными');
});
ok(D.list('нет такого', []) === null, 'list для неизвестного прибора');
console.log(fails ? fails + ' ошибок' : 'workshop3d: ' + keys.length + ' приборов OK'); if (fails) process.exit(1);
