/* Ядро «Мастерской ремонта»: приборы, неисправности, заказы и физика замеров.
   Любые показания считает тот же решатель схем (Solver), что и в симуляторе, поэтому мультиметр «не врёт».
   UMD: работает в браузере и в Node (тесты). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./solver.js'));
  else root.RepairCore = factory(root.Solver);
})(typeof self !== 'undefined' ? self : this, function (S) {
  'use strict';
  const REFP = { battery: 'BAT', switch: 'SW', resistor: 'R', lamp: 'H', led: 'LED', diode: 'D', zener: 'DZ', pot: 'RP', ldr: 'RL', ntc: 'RT', npn: 'Q', nmos: 'Q', motor: 'M', buzzer: 'BZ', voltmeter: 'PV', opamp: 'DA' };
  const PRICE = { battery: 40, switch: 15, resistor: 5, lamp: 10, led: 8, diode: 6, zener: 8, pot: 20, ldr: 10, ntc: 12, npn: 12, nmos: 15, motor: 60, buzzer: 15, voltmeter: 30, opamp: 25 };
  const E_SERIES = [10, 22, 47, 100, 150, 220, 330, 470, 680, 1000, 2200, 4700, 10000, 22000, 47000, 100000];
  const LED_NAMES = { red: 'красный', yellow: 'жёлтый', green: 'зелёный', blue: 'синий' };

  // ---------- приборы ----------
  // items: [тип, свойства, x, y, {b: номер платы}], wires: [индекс, вывод, индекс, вывод] (нумерация с нуля)
  // outside: где показать деталь на передней панели; env: ползунки окружения; tests: проверки «прибор работает»
  const DEVICES = {
    flash: {
      name: 'Светодиодный фонарик', icon: '🔦', tier: 1, color: '#c9a227', boards: ['Плата'],
      items: [['battery', { value: 9 }, 130, 260], ['switch', { on: false }, 340, 140], ['resistor', { value: 330 }, 560, 140], ['led', { color: 'yellow' }, 740, 260]],
      wires: [[0, 0, 1, 0], [1, 1, 2, 0], [2, 1, 3, 0], [3, 1, 0, 1]],
      power: 1, outside: [{ i: 3, x: 180, y: 110 }], tp: [[0, 0, 'TP1', 'плюс батареи'], [2, 1, 'TP2', 'после резистора'], [3, 1, 'TP3', 'катод светодиода']],
      tests: [{ label: 'Включить фонарик: светодиод горит', expect: [[3, 'lit']] }],
    },
    tester: {
      name: 'Пробник-прозвонка', icon: '🔔', tier: 1, color: '#3d8bfd', boards: ['Плата'],
      items: [['battery', { value: 9 }, 130, 260], ['switch', { on: false }, 340, 140], ['resistor', { value: 47 }, 560, 140], ['buzzer', {}, 740, 260]],
      wires: [[0, 0, 1, 0], [1, 1, 2, 0], [2, 1, 3, 0], [3, 1, 0, 1]],
      power: 1, outside: [{ i: 3, x: 180, y: 110 }], tp: [[0, 0, 'TP1', 'плюс батареи'], [2, 1, 'TP2', 'после резистора'], [3, 1, 'TP3', 'минус зуммера']],
      tests: [{ label: 'Нажать кнопку: зуммер звучит', expect: [[3, 'sound']] }],
    },
    fan: {
      name: 'Настольный вентилятор', icon: '🌀', tier: 2, color: '#4bd49a', boards: ['Плата'],
      items: [['battery', { value: 9 }, 130, 260], ['switch', { on: false }, 340, 140], ['diode', {}, 540, 140], ['motor', { value: 9 }, 740, 260]],
      wires: [[0, 0, 1, 0], [1, 1, 2, 0], [2, 1, 3, 0], [3, 1, 0, 1]],
      power: 1, outside: [{ i: 3, x: 180, y: 110 }], tp: [[0, 0, 'TP1', 'плюс батареи'], [1, 1, 'TP2', 'после выключателя'], [2, 1, 'TP3', 'после диода'], [3, 1, 'TP4', 'минус мотора']],
      tests: [{ label: 'Включить: вентилятор крутится уверенно', expect: [[3, 'spin']] }],
    },
    night: {
      name: 'Ночник с датчиком света', icon: '🌙', tier: 3, color: '#a87bff', boards: ['Плата датчика', 'Плата питания и света'],
      items: [
        ['battery', { value: 9 }, 150, 260, { b: 1 }], ['switch', { on: false }, 380, 140, { b: 1 }], ['resistor', { value: 10000 }, 250, 130, { b: 0 }], ['ldr', { light: 0.5 }, 450, 260, { b: 0 }],
        ['resistor', { value: 10000 }, 650, 140, { b: 0 }], ['npn', {}, 560, 280, { b: 1 }], ['resistor', { value: 330 }, 700, 140, { b: 1 }], ['led', { color: 'yellow' }, 740, 330, { b: 1 }],
      ],
      wires: [[0, 0, 1, 0], [1, 1, 2, 0], [1, 1, 6, 0], [2, 1, 3, 0], [3, 1, 0, 1], [2, 1, 4, 0], [4, 1, 5, 0], [6, 1, 7, 0], [7, 1, 5, 1], [5, 2, 0, 1]],
      power: 1, outside: [{ i: 7, x: 180, y: 90 }, { i: 3, x: 180, y: 190 }], env: [{ label: 'Освещённость комнаты', item: 3, prop: 'light', min: 0, max: 1, step: 0.05, val: 0.5, fmt: (v) => Math.round(v * 100) + '%' }],
      tp: [[1, 1, 'TP1', 'питание схемы'], [2, 1, 'TP2', 'делитель (середина)'], [4, 1, 'TP3', 'база транзистора'], [7, 1, 'TP4', 'катод светодиода']],
      tests: [{ label: 'В темноте (свет 10%): ночник горит', set: { 3: { light: 0.1 } }, expect: [[7, 'lit']] }, { label: 'Днём (свет 100%): ночник не горит', set: { 3: { light: 1 } }, expect: [[7, 'dark']] }],
    },
    supply5: {
      name: 'Блок питания 5 В', icon: '🔌', tier: 3, color: '#ff9f5a', boards: ['Плата'],
      items: [['battery', { value: 12 }, 120, 260], ['switch', { on: false }, 300, 140], ['resistor', { value: 470 }, 480, 140], ['zener', { value: 5.1 }, 640, 260], ['resistor', { value: 1000 }, 760, 200], ['voltmeter', {}, 560, 400]],
      wires: [[0, 0, 1, 0], [1, 1, 2, 0], [2, 1, 3, 1], [3, 0, 0, 1], [4, 0, 3, 1], [4, 1, 0, 1], [5, 0, 3, 1], [5, 1, 0, 1]],
      power: 1, outside: [{ i: 5, x: 180, y: 110 }], tp: [[0, 0, 'TP1', 'вход 12 В'], [2, 1, 'TP2', 'выход 5 В'], [3, 0, 'TP3', 'анод стабилитрона']],
      tests: [{ label: 'Выход держит 4,8–5,4 В', expect: [[5, 'v', 4.8, 5.4]] }],
    },
    thermofan: {
      name: 'Термовентилятор', icon: '🌡️', tier: 4, color: '#ff6978', boards: ['Плата датчика', 'Силовая плата'],
      items: [
        ['battery', { value: 9 }, 150, 260, { b: 1 }], ['switch', { on: false }, 380, 120, { b: 1 }], ['ntc', { temp: 25 }, 200, 140, { b: 0 }], ['resistor', { value: 2200 }, 250, 360, { b: 0 }],
        ['resistor', { value: 1000 }, 480, 260, { b: 0 }], ['npn', {}, 620, 300, { b: 1 }], ['motor', { value: 9 }, 740, 150, { b: 1 }], ['diode', {}, 560, 140, { b: 1 }],
      ],
      // диод включён параллельно мотору в обратном направлении: гасит выброс при отключении
      wires: [[0, 0, 1, 0], [1, 1, 2, 0], [2, 1, 3, 0], [3, 1, 0, 1], [2, 1, 4, 0], [4, 1, 5, 0], [1, 1, 6, 0], [6, 1, 5, 1], [7, 0, 5, 1], [7, 1, 1, 1], [5, 2, 0, 1]],
      power: 1, outside: [{ i: 6, x: 180, y: 110 }, { i: 2, x: 180, y: 200 }], env: [{ label: 'Температура в комнате', item: 2, prop: 'temp', min: 0, max: 80, step: 1, val: 25, fmt: (v) => v + ' °C' }],
      tp: [[1, 1, 'TP1', 'питание схемы'], [2, 1, 'TP2', 'середина делителя'], [4, 1, 'TP3', 'база транзистора'], [5, 1, 'TP4', 'коллектор (минус мотора)']],
      tests: [{ label: 'Жарко (75 °C): вентилятор крутится', set: { 2: { temp: 75 } }, expect: [[6, 'spin']] }, { label: 'Прохладно (20 °C): вентилятор почти стоит', set: { 2: { temp: 20 } }, expect: [[6, 'slow']] }],
    },
  };

  // ---------- заказы ----------
  const F = (i, kind, clue, desc, extra) => Object.assign({ i, kind, clue: clue || 'none', desc }, extra || {});
  const CLIENTS = [['Анна', '👩'], ['Игорь', '👨'], ['Маша', '👧'], ['Дед Пётр', '👴'], ['Лена', '👩‍🦰'], ['Сергей', '🧔'], ['Ольга', '👵'], ['Макс', '🧑']];
  const ORDERS = [
    { id: 'flash_dead', dev: 'flash', title: 'Фонарик едва светит', say: 'Купил фонарик месяц назад, а сейчас он вообще не светит. Батарейки я не менял.', pay: 80, faults: [F(0, 'weak', 'none', 'батарея села (около 0,8 В)', { value: 0.8 })] },
    { id: 'flash_switch', dev: 'flash', title: 'Фонарик то горит, то нет', say: 'Кнопка залипает. Нажимаю десять раз, и только тогда включается. Сейчас вообще не работает.', pay: 90, faults: [F(1, 'open', 'oxid', 'контакты выключателя окислились и не замыкаются')] },
    { id: 'flash_r', dev: 'flash', title: 'Пахнет горелым', say: 'Фонарик не светит и пахнет горелым пластиком.', pay: 100, faults: [F(2, 'open', 'burnt', 'резистор перегорел и разорвал цепь')] },
    { id: 'flash_led', dev: 'flash', title: 'Светодиод погас', say: 'Фонарик включается, кнопка щёлкает, но света нет совсем. Лампочка внутри целая?', pay: 100, faults: [F(3, 'open', 'none', 'светодиод вышел из строя (обрыв)')] },
    { id: 'tester_bz', dev: 'tester', title: 'Прозвонка молчит', say: 'Нажимаю кнопку, щупы замкнул, а звука нет. А раньше пищала громко.', pay: 100, faults: [F(3, 'open', 'none', 'зуммер вышел из строя (обрыв)')] },
    { id: 'tester_rev', dev: 'tester', title: 'После замены зуммера не пищит', say: 'Мастер из соседнего ларька поменял зуммер, а теперь он молчит. Сделайте как было!', pay: 110, faults: [F(3, 'reversed', 'none', 'зуммер впаян с обратной полярностью')] },
    { id: 'tester_r', dev: 'tester', title: 'Прозвонка не работает', say: 'Кнопка нажимается, но ничего не происходит. Батарейки свежие, проверял.', pay: 100, faults: [F(2, 'open', 'burnt', 'токоограничивающий резистор сгорел')] },
    { id: 'tester_btn', dev: 'tester', title: 'Кнопка не нажимается', say: 'Кнопка вроде нажимается, но звука нет. Подозреваю, что она не замыкает.', pay: 90, faults: [F(1, 'open', 'oxid', 'контакты кнопки окислены')] },
    { id: 'fan_weak', dev: 'fan', title: 'Вентилятор еле дует', say: 'Крутится вяло, едва ощущается ветерок. А ведь раньше сдувал бумаги со стола!', pay: 120, faults: [F(0, 'weak', 'none', 'батарея почти села (около 3 В)', { value: 3 })] },
    { id: 'fan_diode', dev: 'fan', title: 'Вентилятор не крутится', say: 'Нажал кнопку, а он стоит. Внутри слышно лёгкое жужжание? Нет, тишина.', pay: 130, faults: [F(2, 'open', 'burnt', 'диод защиты перегорел (обрыв)')] },
    { id: 'fan_diode_rev', dev: 'fan', title: 'Сборка после ремонта не работает', say: 'Приятель перепаял в вентиляторе диод, и вентилятор перестал работать.', pay: 130, faults: [F(2, 'reversed', 'none', 'диод впаян в обратном направлении')] },
    { id: 'fan_motor', dev: 'fan', title: 'Мотор заклинило', say: 'Вентилятор упал со стола, и теперь не крутится. Винты не бьются, но лопасти вроде не касаются корпуса.', pay: 150, faults: [F(3, 'open', 'none', 'обмотка мотора оборвана при падении')] },
    { id: 'night_always', dev: 'night', title: 'Ночник горит и днём', say: 'Ночник включился днём при солнце. Ночью горит нормально, а днём не гаснет!', pay: 170, faults: [F(3, 'open', 'none', 'фоторезистор оборван: датчик «всегда темно»')] },
    { id: 'night_never', dev: 'night', title: 'Ночник не включается', say: 'Раньше загорался в темноте. Теперь можно хоть всю ночь сидеть, а света нет.', pay: 170, faults: [F(4, 'open', 'none', 'резистор в цепи базы оборван')] },
    { id: 'night_q', dev: 'night', title: 'Ночник моргнул и погас', say: 'Один раз моргнул и погас навсегда. С тех пор тишина.', pay: 190, faults: [F(5, 'open', 'cracked', 'транзистор пробит и вышел из строя')] },
    { id: 'night_top', dev: 'night', title: 'Ночник не реагирует на темноту', say: 'Включается или не включается — как ему вздумается. Сегодня вообще не светит.', pay: 180, faults: [F(2, 'open', 'oxid', 'верхний резистор делителя оборван (плохая пайка)')] },
    { id: 'psu_zener_short', dev: 'supply5', title: 'Блок питания выдаёт ноль', say: 'Мой блок питания перестал давать 5 вольт. Вольтметр показывает ноль.', pay: 200, faults: [F(3, 'short', 'bulged', 'стабилитрон пробит (короткое замыкание)')] },
    { id: 'psu_zener_open', dev: 'supply5', title: 'Блок питания выдаёт много вольт', say: 'Вольтметр показывает какое-то слишком большое напряжение, а подключённый таймер греется.', pay: 220, faults: [F(3, 'open', 'none', 'стабилитрон оборван: выход не стабилизируется')] },
    { id: 'psu_r', dev: 'supply5', title: 'Блок питания молчит', say: 'Включаю, на выходе ничего. Батарея нормальная.', pay: 200, faults: [F(2, 'open', 'burnt', 'токоограничивающий резистор сгорел')] },
    { id: 'psu_rev', dev: 'supply5', title: 'Блок питания выдаёт меньше вольта', say: 'После замены стабилитрона блок выдаёт меньше вольта. Нужно 5.', pay: 220, faults: [F(3, 'reversed', 'none', 'стабилитрон впаян наоборот')] },
    { id: 'tf_ntc', dev: 'thermofan', title: 'Вентилятор не включается в жару', say: 'Жара 75 градусов, а вентилятор стоит. Должен же сам включаться?', pay: 240, faults: [F(2, 'open', 'none', 'термистор оборван: схема «не чувствует» жары')] },
    { id: 'tf_always', dev: 'thermofan', title: 'Вентилятор работает постоянно', say: 'Он крутится всегда, даже когда на улице мороз. Никакой автоматики!', pay: 240, faults: [F(2, 'short', 'none', 'термистор пробит и замкнут накоротко: на базе всегда высокое напряжение')] },
    { id: 'tf_diode', dev: 'thermofan', title: 'Горит транзистор, греется диод', say: 'После ремонта транзистор раскалился, а вентилятор не крутится.', pay: 260, faults: [F(7, 'reversed', 'burnt', 'защитный диод впаян наоборот: он закорачивает мотор')] },
    { id: 'tf_two', dev: 'thermofan', title: 'Вентилятор барахлит', say: 'Включается через раз и очень слабо. Возможно, их несколько.', pay: 320, faults: [F(0, 'weak', 'none', 'батарея почти села', { value: 5 }), F(4, 'open', 'oxid', 'резистор базы с плохой пайкой')] },
    { id: 'night_two', dev: 'night', title: 'Ночник: «починили, но не до конца»', say: 'Мастер сказал, что поменял деталь. Но ночник всё равно не работает.', pay: 300, faults: [F(0, 'weak', 'none', 'батарея села (около 1 В)', { value: 1 }), F(3, 'short', 'none', 'фоторезистор закорочен (всегда «светло»)')] },
  ];

  // ---------- физика ----------
  const refs = (dev) => { const cnt = {}; return dev.items.map((d) => { const p = REFP[d[0]] || 'X'; cnt[p] = (cnt[p] || 0) + 1; return p + cnt[p]; }); };
  function makeJob(order) {
    return { order, props: {}, faults: order.faults.map((f) => ({ ...f, fixed: false })), powered: false, env: {}, spent: 0, wasted: 0, hints: 0, replaced: [], fixedBy: {}, done: false, log: [] };
  }
  const nominal = (dev, idx) => ({ ...S.TYPES[dev.items[idx][0]].defaults, ...dev.items[idx][1] });
  const activeFault = (job, idx) => job.faults.find((f) => f.i === idx && !f.fixed);

  // сборка списка для решателя: id = индекс+1; неисправности применяются здесь
  function build(dev, job, opt) {
    opt = opt || {};
    const r = refs(dev), items = [], removed = new Set(), swapped = new Set();
    dev.items.forEach((d, idx) => {
      const it = { id: idx + 1, type: d[0], ref: r[idx], ...nominal(dev, idx), ...(job.props[idx] || {}) };
      const env = { ...(job.env || {}), ...(opt.set || {}) };
      if (env[idx]) Object.assign(it, env[idx]);
      if (idx === dev.power) it.on = opt.power !== undefined ? !!opt.power : !!job.powered;
      const f = activeFault(job, idx);
      if (f && !opt.healthy) {
        if (f.kind === 'open') removed.add(idx);
        else if (f.kind === 'short') { it.type = 'resistor'; it.value = 0.05; }
        else if (f.kind === 'reversed') swapped.add(idx);
        else if (f.kind === 'weak') it.value = f.value;
        else if (f.kind === 'value') it.value = f.value;
      }
      items.push(it);
    });
    const wires = [];
    dev.wires.forEach((w, k) => {
      if (removed.has(w[0]) || removed.has(w[2])) return;
      const ai = swapped.has(w[0]) ? 1 - w[1] : w[1], bi = swapped.has(w[2]) ? 1 - w[3] : w[3];
      wires.push({ id: k + 1, a: w[0] + 1, ai, b: w[2] + 1, bi });
    });
    return { items: items.filter((_, idx) => !removed.has(idx)), allItems: items, wires, removed };
  }
  const gndPin = (dev) => { const k = dev.items.findIndex((d) => d[0] === 'battery'); return [k, 1]; };

  function simulate(dev, job, opt) {
    const b = build(dev, job, opt);
    const sim = S.solve(b.items, b.wires, {});
    return { sim, b };
  }
  // состояние детали для рисования: у «оборванной» детали ток и напряжение нулевые
  function compOf(dev, job, idx, res) {
    const c = res.sim.comps[idx + 1];
    return c || { v: 0, i: 0, power: 0, on: false, brightness: 0, burnt: false, speed: 0, sound: 0 };
  }

  // мультиметр: V — напряжение (питание как есть), R — сопротивление (прибор обесточен, источник отключён)
  function measure(dev, job, mode, a, b2) {
    const base = build(dev, job);
    const idOf = (p) => p[0] + 1;
    if (mode === 'V') {
      const gp = b2 || gndPin(dev), items = base.items.slice(), wires = base.wires.slice();
      if (base.removed.has(a[0]) || base.removed.has(gp[0])) { /* вывод оборванной детали «висит в воздухе» */ }
      const vm = { id: 900, type: 'voltmeter', ref: 'PV' };
      const wa = a, wb = gp;
      items.push(vm);
      if (!base.removed.has(wa[0])) wires.push({ id: 901, a: 900, ai: 0, b: idOf(wa), bi: wa[1] });
      if (!base.removed.has(wb[0])) wires.push({ id: 902, a: 900, ai: 1, b: idOf(wb), bi: wb[1] });
      const sim = S.solve(items, wires, {});
      const v = sim.comps[900] ? sim.comps[900].v : 0;
      const floating = base.removed.has(wa[0]) || base.removed.has(wb[0]);
      const val = floating ? 0 : v;
      return { mode, value: val, text: (Math.abs(val) < 0.005 ? '0,00' : val.toFixed(2).replace('.', ',')) + ' В', beep: false };
    }
    // сопротивление: убираем все источники, подаём испытательный 1 В между точками
    const items = base.items.filter((it) => !S.isSource(it)), keep = new Set(items.map((it) => it.id));
    const wires = base.wires.filter((w) => keep.has(w.a) && keep.has(w.b));
    const tb = { id: 900, type: 'battery', value: 1, rint: 0.2, ref: 'TEST' };
    items.push(tb);
    const ok1 = keep.has(idOf(a)), ok2 = keep.has(idOf(b2));
    if (ok1) wires.push({ id: 901, a: 900, ai: 0, b: idOf(a), bi: a[1] });
    if (ok2) wires.push({ id: 902, a: 900, ai: 1, b: idOf(b2), bi: b2[1] });
    if (!ok1 || !ok2) return { mode, value: Infinity, text: 'OL', beep: false };
    const sim = S.solve(items, wires, {});
    const i = sim.comps[900] ? Math.abs(sim.comps[900].i) : 0;
    if (i < 1e-6) return { mode, value: Infinity, text: 'OL', beep: false };
    const R = Math.max(0, 1 / i - 0.2);
    const t = R >= 1e6 ? (R / 1e6).toFixed(1).replace('.', ',') + ' МОм' : R >= 1000 ? (R / 1000).toFixed(2).replace('.', ',') + ' кОм' : R.toFixed(R < 10 ? 1 : 0).replace('.', ',') + ' Ом';
    return { mode, value: R, text: t, beep: R < 30 };
  }

  // проверка «прибор работает»: возвращает результаты по пунктам и список сгоревших деталей
  function runTests(dev, job) {
    const results = [], burnt = new Set();
    dev.tests.forEach((t) => {
      const res = simulate(dev, job, { power: true, set: t.set });
      let ok = true;
      t.expect.forEach(([idx, what, lo, hi]) => {
        const c = compOf(dev, job, idx, res);
        if (what === 'lit') ok = ok && c.brightness > 0.35;
        else if (what === 'dark') ok = ok && c.brightness < 0.05;
        else if (what === 'spin') ok = ok && Math.abs(c.speed) > 0.5;
        else if (what === 'still') ok = ok && Math.abs(c.speed) < 0.05;
        else if (what === 'slow') ok = ok && Math.abs(c.speed) < 0.3;
        else if (what === 'sound') ok = ok && !!c.on;
        else if (what === 'quiet') ok = ok && !c.on;
        else if (what === 'v') ok = ok && Math.abs(c.v) >= lo && Math.abs(c.v) <= hi;
      });
      dev.items.forEach((_, idx) => { const c = res.sim.comps[idx + 1]; if (c && c.burnt) burnt.add(idx); });
      results.push({ label: t.label, ok });
    });
    return { pass: results.every((r) => r.ok) && burnt.size === 0, results, burnt: [...burnt] };
  }

  // варианты замены для детали: что есть в ящике запчастей
  function options(dev, idx) {
    const type = dev.items[idx][0], nom = nominal(dev, idx), price = PRICE[type] || 10;
    if (type === 'resistor') return E_SERIES.map((v) => ({ label: v >= 1000 ? v / 1000 + ' кОм' : v + ' Ом', props: { value: v }, price }));
    if (type === 'led') return Object.keys(LED_NAMES).map((c) => ({ label: 'Светодиод ' + LED_NAMES[c], props: { color: c }, price }));
    if (type === 'battery') return [{ label: 'Новая батарея ' + nom.value + ' В', props: { value: nom.value }, price }, { label: 'Батарея 4,5 В', props: { value: 4.5 }, price: 30 }, { label: 'Батарея 12 В', props: { value: 12 }, price: 45 }];
    if (type === 'zener') return [{ label: 'Стабилитрон 5,1 В', props: { value: 5.1 }, price }, { label: 'Стабилитрон 3,3 В', props: { value: 3.3 }, price }, { label: 'Стабилитрон 9,1 В', props: { value: 9.1 }, price }];
    if (type === 'motor') return [{ label: 'Мотор 9 В', props: { value: 9 }, price }, { label: 'Мотор 5 В', props: { value: 5 }, price: 55 }];
    return [{ label: 'Новая деталь (такая же)', props: {}, price }];
  }
  // замена детали: чинит неисправность, но «чужой» номинал даёт новые проблемы
  function replace(dev, job, idx, opt) {
    const f = activeFault(job, idx), nom = nominal(dev, idx);
    const cur = { ...nom, ...(job.props[idx] || {}) };
    const isNom = (p) => Object.keys(nom).every((k) => String(p[k]) === String(nom[k]));
    const next = { ...cur, ...opt.props };
    job.props[idx] = { ...(job.props[idx] || {}), ...opt.props };
    job.spent += opt.price; job.replaced.push(idx);
    // деталь исправна и уже стоит как надо: замена была зря
    if (f) f.fixed = true; else if (isNom(cur)) job.wasted++;
    return { fixed: !!f, same: isNom(next), cost: opt.price };
  }
  function hint(dev, job, level) {
    const f = job.faults.find((x) => !x.fixed); if (!f) return 'Все неисправности уже устранены: сдавай работу.';
    const r = refs(dev), board = dev.items[f.i][4] ? dev.boards[dev.items[f.i][4].b] : dev.boards[0];
    if (level === 0) return 'Сначала проверь питание: включи прибор и измерь вольтметром напряжение на батарее, затем иди вдоль цепи и ищи место, где напряжение пропадает.';
    if (level === 1) return 'Неисправность на плате: «' + board + '».';
    if (level === 2) return 'Подозрительная деталь: ' + r[f.i] + '.';
    return 'Причина: ' + f.desc + '. Замени ' + r[f.i] + ' (ref ' + r[f.i] + ').';
  }
  const orderStars = (job) => (job.wasted === 0 && job.hints <= 1 ? 3 : job.wasted <= 2 && job.hints <= 3 ? 2 : 1);
  // эталонные напряжения контрольных точек у исправного прибора (для документации)
  function docVoltages(dev) {
    const job = makeJob({ faults: [] }); job.powered = true;
    return (dev.tp || []).map(([idx, pin, name, desc]) => ({ name, desc, idx, pin, volts: measure(dev, job, 'V', [idx, pin]).value }));
  }

  return { DEVICES, ORDERS, CLIENTS, PRICE, REFP, refs, makeJob, nominal, build, simulate, compOf, measure, runTests, options, replace, hint, orderStars, docVoltages, activeFault, gndPin };
});
