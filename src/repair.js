/* Мастерская ремонта: берём заказ, осматриваем прибор, вскрываем корпус, мерим мультиметром, меняем детали.
   Физику даёт repair-core.js (тот же решатель, что и в симуляторе). */
(function () {
  'use strict';
  const R = window.RepairCore, EA = window.EA;
  if (!R || !EA) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let quiet = false;
  const sfx = (n) => { if (quiet && n === 'screw') return; if (window.Sound) Sound.sfx(n); };
  const SK = 'ea_repair_v1';
  let st = { coins: 50, done: {}, stats: { jobs: 0, burnt: 0 }, stock: Object.assign({}, R.STARTER) };
  try { const s = JSON.parse(localStorage.getItem(SK)); if (s && typeof s === 'object') st = { coins: s.coins === undefined ? 50 : s.coins, done: s.done || {}, stats: Object.assign({ jobs: 0, burnt: 0 }, s.stats), stock: s.stock && typeof s.stock === 'object' ? s.stock : Object.assign({}, R.STARTER) }; } catch (e) { /* первый запуск */ }
  const save = () => { try { localStorage.setItem(SK, JSON.stringify(st)); } catch (e) { /* не критично */ } };
  const doneCount = () => Object.keys(st.done).length;
  const TIER_NEED = { 1: 0, 2: 2, 3: 5, 4: 9, 5: 14 };
  const RANK = [[0, 'Подмастерье'], [3, 'Мастер по мелочам'], [8, 'Мастер'], [15, 'Мастер-диагност'], [22, 'Электрик-легенда']];
  const rankName = () => { let r = RANK[0][1]; RANK.forEach((x) => { if (doneCount() >= x[0]) r = x[1]; }); return r; };

  let ov = null, body = null;
  let view = 'orders', job = null, dev = null, res = null;
  let caseOpen = false, board = 0, mode = 'V', blackSel = false, probe = { red: null, black: null }, first = null, reading = null, popup = null, logs = [], msg = '', raf = 0, last = 0, ang = {}, busy = false;

  const SC = window.RepairScene;
  let use3d = true, scene3d = null;
  try { use3d = localStorage.getItem('ea_rp3d') !== '0'; } catch (e) { /* не критично */ }
  let amb = { buzz: false, motor: 0, radio: false, tv: 0 };
  const ambient = (z) => { if (window.Sound) Sound.update(z || amb); };
  let lnkOff = {}, tool = 'meter', screwsIn = 4, inBoard = false, layout = {}, asmN = 0, asmP = [], looked = false, shakeZone = false;
  const dtype = (idx) => dev.items[idx][0];
  const o0 = () => job.order;
  const refOf = (idx) => R.refs(dev)[idx];
  const pinCount = (idx) => (window.Solver.TYPES[dtype(idx)].pins || ['A', 'B']).length;
  const money = (n) => '🪙 ' + n;

  // ---------- каркас ----------
  function build() {
    ov = document.createElement('div'); ov.id = 'rp'; ov.hidden = true;
    ov.innerHTML = '<div class="rp-box"><div class="rp-head"><h2>🔧 Мастерская</h2><span class="rp-chip" id="rpCoins"></span><span class="rp-chip" id="rpRank"></span><span class="rp-sp"></span><button class="btn inline rp-shopbtn" id="rpShopBtn">🛒 Запчасти <i id="rpStockN"></i></button><button class="btn inline" id="rpBack" hidden>← К заказам</button><button class="btn inline" id="rpClose">✕ Закрыть</button></div><div class="rp-body" id="rpBody"></div></div>';
    document.body.appendChild(ov); body = $('rpBody');
    $('rpShopBtn').onclick = () => { if (!busy) openShop(); }; $('rpClose').onclick = close; $('rpBack').onclick = () => { if (busy) return; stop(); view = 'orders'; job = null; render(); };
    ov.addEventListener('click', onClick); ov.addEventListener('pointerdown', onPointerDown); ov.addEventListener('input', onInput);
  }
  function open() { if (!ov) build(); ov.hidden = false; document.body.classList.add('rp-open'); view = job ? 'bench' : 'orders'; render(); sfx('tick'); }
  function close() { if (!ov) return; ov.hidden = true; document.body.classList.remove('rp-open'); stop(); save(); }
  function head() {
    $('rpCoins').textContent = money(st.coins); $('rpRank').textContent = '⭐ ' + rankName() + ' · заказов: ' + doneCount() + '/' + R.ORDERS.length;
    $('rpBack').hidden = view !== 'bench'; const sn = stockTotal(); $('rpStockN').textContent = sn ? '(' + sn + ')' : '';
  }

  // ---------- список заказов ----------
  function ordersView() {
    let h = '<div class="rp-room">' + (SC ? SC.room(st.coins) : '') + '</div><p class="rp-intro">Приносят сломанные приборы. Выслушай клиента, осмотри прибор, вскрой корпус и найди неисправную деталь мультиметром. Заменишь не то — потратишь деньги из заработка.</p>';
    [1, 2, 3, 4, 5].forEach((tier) => {
      const need = TIER_NEED[tier], locked = doneCount() < need, list = R.ORDERS.filter((o) => R.DEVICES[o.dev].tier === tier);
      h += `<h3 class="rp-tier">${['', 'Простые приборы', 'Моторчики и диоды', 'Схемы с транзистором', 'Радио и сложные устройства', 'Бытовая техника и оргтехника'][tier]}${locked ? ` <span class="rp-lock">🔒 нужно заказов: ${need}</span>` : ''}</h3><div class="rp-orders">`;
      list.forEach((o, k) => {
        const d = R.DEVICES[o.dev], c = R.CLIENTS[(R.ORDERS.indexOf(o)) % R.CLIENTS.length], dn = st.done[o.id];
        h += `<div class="rp-order${locked ? ' locked' : ''}${dn ? ' done' : ''}"><div class="rp-who">${c[1]}</div><div class="rp-ob"><b>${esc(o.title)}</b><small>${d.icon} ${esc(d.name)} · ${esc(c[0])}</small><p>«${esc(R.sayOf(o))}»</p><div class="rp-pay">${money(o.pay)} ${dn ? '<span class="rp-st">' + '★'.repeat(dn.stars) + '☆'.repeat(3 - dn.stars) + '</span>' : ''}${o.faults.length > 1 ? ' · <span class="rp-two">несколько поломок</span>' : ''}</div></div><button class="btn inline" data-act="take" data-id="${o.id}" ${locked ? 'disabled' : ''}>${dn ? 'Ещё раз' : 'Взять'}</button></div>`;
      });
      h += '</div>';
    });
    return h;
  }


  // ---------- магазин запчастей и склад ----------
  let shopOpen = false, shopCat = 'Резисторы';
  const stockOf = (key) => (st.stock && st.stock[key]) || 0;
  const stockTotal = () => Object.keys(st.stock || {}).reduce((a, k) => a + (st.stock[k] || 0), 0);
  function buyPart(key, n) {
    const it = R.catalog().find((x) => x.key === key); if (!it) return false; n = n || 1;
    if (st.coins < it.price * n) { sfx('bad'); return false; }
    st.coins -= it.price * n; st.stock[key] = stockOf(key) + n; st.stats.bought = (st.stats.bought || 0) + n; save(); sfx('coin'); return true;
  }
  function openShop() { shopOpen = true; renderShop(); sfx('tick'); }
  function closeShop() { shopOpen = false; const el = ov.querySelector('#rpShopBox'); if (el) el.remove(); head(); if (view === 'bench') render(); }
  function renderShop(note) {
    let el = ov.querySelector('#rpShopBox'); if (!el) { el = document.createElement('div'); el.id = 'rpShopBox'; ov.appendChild(el); }
    const cats = R.CATS.concat(['🎒 Мой склад']), items = shopCat === '🎒 Мой склад' ? R.catalog().filter((x) => stockOf(x.key) > 0) : R.catalog().filter((x) => x.cat === shopCat);
    let h = `<div class="shop-card"><div class="shop-head"><h3>🛒 Радиорынок «Транзистор»</h3><span class="rp-chip">${money(st.coins)}</span><span class="rp-sp"></span><button class="btn inline" data-act="shopx">✕ Закрыть</button></div>`;
    h += `<div class="shop-sign">Запчасти покупаются заранее и лежат на складе. Нужной детали нет — нечем чинить. Гонорар за заказ идёт на закупку.</div>`;
    h += `<div class="shop-tabs">${cats.map((c) => `<button class="${c === shopCat ? 'on' : ''}" data-act="shopcat" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
    h += `<div class="shop-grid">` + (items.length ? items.map((x) => { const n = stockOf(x.key), can = st.coins >= x.price; return `<div class="shop-item${n ? ' have' : ''}"><span class="shop-img">${EA.partSvg(x.type, x.props, 'real', null)}</span><b>${esc(x.label)}</b><small>${money(x.price)}${n ? ' · на складе: <u>' + n + '</u>' : ''}</small><div class="shop-btns"><button class="btn inline" data-act="buy" data-k="${esc(x.key)}" data-n="1"${can ? '' : ' disabled'}>Купить</button><button class="btn inline" data-act="buy" data-k="${esc(x.key)}" data-n="5"${st.coins >= x.price * 5 ? '' : ' disabled'}>×5 · ${money(x.price * 5)}</button></div></div>`; }).join('') : '<p class="rp-small">Склад пуст. Купи нужные детали на вкладках выше.</p>') + '</div>';
    h += `<div class="shop-note">${note ? esc(note) : 'Подсказка: резисторы, светодиоды и батареи нужны чаще всего. Перед вскрытием прибора подумай, что понадобится.'}</div></div>`;
    el.innerHTML = h; head();
  }

  // ---------- стол ----------
  function simNow() { res = R.simulate(dev, job, { power: job.powered }); handleBurn(); }
  function handleBurn() {
    const bad = [];
    dev.items.forEach((_, idx) => { const c = res.sim.comps[idx + 1]; if (c && c.burnt && !R.activeFault(job, idx)) bad.push(idx); });
    if (!bad.length || !job.powered) return;
    bad.forEach((idx) => { job.faults.push({ i: idx, kind: 'open', clue: 'burnt', desc: refOf(idx) + ' сгорела при включении (неверная деталь или схема)', fixed: false, extra: true }); job.wasted++; });
    job.powered = false; st.stats.burnt++; sfx('pop'); if (window.FX) FX.smoke(innerWidth / 2, innerHeight / 2);
    msg = '💥 Деталь сгорела! Прибор отключён. Найди причину, прежде чем снова включать.'; res = R.simulate(dev, job, { power: false });
  }
  function takeOrder(id) {
    const o = R.ORDERS.find((x) => x.id === id); if (!o) return;
    dev = R.DEVICES[o.dev]; job = R.makeJob(o); lnkOff = {}; tool = 'meter'; screwsIn = 4; inBoard = false; layout = {}; asmN = 0; asmP = []; looked = false; caseOpen = false; board = 0; mode = 'V'; blackSel = false; probe = { red: null, black: null }; first = null; reading = null; popup = null; logs = []; ang = {};
    msg = (R.clientOf(o)[2] === 'f' ? 'Клиентка' : 'Клиент') + ': «' + R.sayOf(o) + '»'; (dev.env || []).forEach((e) => { job.env[e.item] = { [e.prop]: e.val }; });
    view = 'bench'; simNow(); render(); sfx('ok'); startLoop();
  }

  const devKey = () => Object.keys(R.DEVICES).find((k) => R.DEVICES[k] === dev);
  const MUSIC_DEVS = ['radio', 'tv', 'cassette', 'tape', 'cd', 'headphones', 'speaker', 'console'];
  const MASK_BY = { flash: ['green'], tester: ['blue'], fan: ['green'], night: ['black', 'purple'], supply5: ['red'], thermofan: ['blue', 'green'], radio: ['green', 'red'], tv: ['blue', 'purple', 'black'], cassette: ['blue'], tape: ['green', 'black'], cd: ['red', 'blue', 'green'], tetris: ['green', 'purple'], joystick: ['black'], blender: ['purple', 'red'], printer: ['green', 'blue', 'black'], monitor: ['black', 'blue', 'purple'], headphones: ['blue'], mixer: ['purple', 'red'], kettle: ['red', 'black'], scales: ['green'], clock: ['red', 'purple'], speaker: ['black', 'blue'], console: ['purple', 'blue', 'black'], printer3d: ['red', 'green', 'black'] };
  function exteriorSvg() {
    const st = { pw: job.powered, open: caseOpen, b: 0, col: '#ffd166', speed: 0, k: 0, buzz: false, volts: 0, lightOn: true, sp: {}, bz: {}, env: job.env || {} };
    dev.outside.forEach((p) => {
      const t = dtype(p.i), cc = R.compOf(dev, job, p.i, res);
      if (t === 'led' || t === 'lamp') { st.b = Math.min(1, cc.brightness || 0); st.col = (window.Solver.LED_COLORS[(job.props[p.i] || {}).color || dev.items[p.i][1].color] || { hex: '#ffd166' }).hex; }
      else if (t === 'motor') { st.speed = cc.speed || 0; st.k = p.i; st.sp[p.i] = cc.speed || 0; }
      else if (t === 'buzzer') { st.buzz = !!cc.on; st.bz[p.i] = !!cc.on; }
      else if (t === 'voltmeter') st.volts = cc.v || 0;
      else if (t === 'ldr') st.lightOn = ((job.env[p.i] || {}).light === undefined ? 0.5 : (job.env[p.i] || {}).light) > 0.4;
    });
    const k = devKey(), lb = (i) => Math.min(1, (R.compOf(dev, job, i, res).brightness) || 0);
    st.leds = {}; dev.outside.forEach((p) => { if (['led', 'lamp'].includes(dtype(p.i))) st.leds[p.i] = lb(p.i); });
    amb = { buzz: !!(job.powered && st.buzz && !MUSIC_DEVS.includes(k)), motor: job.powered ? Math.abs(st.speed) : 0, radio: !!(job.powered && st.buzz && MUSIC_DEVS.includes(k)), tv: (k === 'tv' || k === 'monitor') && job.powered && Object.values(st.leds).some((v) => v > 0.3) ? 1 : 0 };
    return window.RepairArt.exterior(k, st);
  }

  // ---------- рабочий стол ----------
  const seq = () => {
    const DV = window.Workshop3DDevs, L = DV && DV.list(devKey(), dev.boards);
    if (L) return L.concat({ id: 'scr', t: 'Винты ×4', icon: '🔩' });
    const l = [{ id: 'bot', t: 'Нижний корпус', icon: '▭' }]; dev.boards.forEach((n, k) => l.push({ id: 'pcb' + k, t: dev.boards.length > 1 ? 'Плата «' + n + '»' : 'Плата', icon: '▦' })); l.push({ id: 'top', t: 'Верхняя крышка', icon: '▭' }, { id: 'scr', t: 'Винты ×4', icon: '🔩' }); return l;
  };
  const hasBP = () => !!(window.Workshop3DDevs && window.Workshop3DDevs.BP[devKey()]);
  // соединения (шлейфы между платами, провода к деталям); пока целое — плату/деталь не вынуть
  const linkList = () => (window.Workshop3DDevs && window.Workshop3DDevs.links ? window.Workshop3DDevs.links(devKey(), dev.boards) : []);
  const linkedIds = () => { const s = new Set(); linkList().forEach((l) => { s.add(l.a); s.add(l.b); }); return [...s]; };
  const anyOff = () => linkList().some((l) => lnkOff[l.id]);
  const nameOf = (id) => { const q = seq().find((x) => x.id === id); return q ? q.t.toLowerCase() : id; };
  function seedOpen() { lnkOff = {}; asmP = linkedIds(); asmN = asmP.length; }
  const WIRE_SVG = '<svg viewBox="0 0 200 70" style="width:200px;height:70px"><rect x="8" y="30" width="22" height="14" rx="3" fill="#c8a050"/><path d="M30 37 C70 8 120 66 170 37" stroke="#d83a2e" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M170 37 L186 37" stroke="#d6dae2" stroke-width="3"/><circle cx="19" cy="37" r="5" fill="#9aa0aa"/><circle cx="190" cy="37" r="5" fill="#9aa0aa"/></svg>';
  const noteOf = (l) => { const f = R.linkFaultOf(job, l.id); return f ? 'Осмотр: ' + f.desc + '.' : 'Осмотр: контакт в порядке.'; };
  function toggleLink(id) {
    if (busy) return;
    const l = linkList().find((x) => x.id === id); if (!l) return;
    const verb = l.kind === 'ribbon' ? ['Шлейф отсоединён', 'Шлейф подключён'] : ['Провод отпаян', 'Провод припаян'];
    if (!lnkOff[id]) {
      lnkOff[id] = true; sfx(l.kind === 'ribbon' ? 'snap' : 'solder');
      [l.a, l.b].forEach((e) => { if (asmP.includes(e) && linkList().filter((x) => x.a === e || x.b === e).every((x) => lnkOff[x.id])) asmP = asmP.filter((i) => i !== e); });
      asmN = asmP.length; setMsg(verb[0] + '. ' + noteOf(l)); return render();
    }
    if (!asmP.includes(l.a) || !asmP.includes(l.b)) { setMsg('Сначала поставь на место: ' + [l.a, l.b].filter((e) => !asmP.includes(e)).map(nameOf).join(', ') + '.'); sfx('beep'); return render(); }
    const finish = () => {
      delete lnkOff[id]; const fx = R.fixLink(dev, job, id); job.powered = false; simNow(); busy = false; probe = { red: null, black: null }; first = null; reading = null; sfx(fx.fixed ? 'ok' : (l.kind === 'ribbon' ? 'snap' : 'solder'));
      setMsg(verb[1] + '.' + (fx.fixed ? ' ✔ Неисправность соединения устранена — включи прибор и проверь.' : '') + (anyOff() ? ' Осталось неподключённых: ' + linkList().filter((x) => lnkOff[x.id]).length + '.' : '')); render();
    };
    if (l.kind === 'wire') solderGame(null, 'reflow', null, finish, { title: 'Припаять провод', n: 2, label: l.t.replace(/^Провода: /, ''), svg: WIRE_SVG }); else finish();
  }
  const tileOf = (q) => `<div class="rp-tile"><i>${q.icon || '◻'}</i></div>`;
  const defPos = (id) => {
    const f = { top: [20, 26], bot: [80, 26], pcb0: [50, 80], pcb1: [20, 80], pcb2: [80, 80] }[id]; if (f && !hasBP()) return f;
    const q = seq().filter((x) => x.id !== 'scr'), i = q.findIndex((x) => x.id === id), n = Math.max(1, q.length), c = 4, row = Math.floor(i / c), col = i % c, inRow = Math.min(c, n - row * c);
    return [(col + 0.5) * 100 / inRow * 0.8 + 10, 22 + row * 30];
  };
  const posOf = (id) => layout[id] || defPos(id);
  const cleanOf = (k) => (job.clean && job.clean[k]) || 0;
  const placedIds = () => asmP.slice();
  function closedView(adding) {
    let h = `<div class="rp-extwrap"><div class="rp-devbox" id="rpExt">${exteriorSvg()}</div>`;
    [[11, 13], [89, 13], [11, 87], [89, 87]].forEach(([x, y], k) => { const has = k < screwsIn; h += `<button class="rp-screw${has ? '' : ' hole'}" data-act="screw" data-k="${k}" style="left:${x}%;top:${y}%" title="${has ? 'Выкрутить винт' : 'Вкрутить винт'}">${has ? SC.screw(26) : ''}</button>`; });
    return h + '</div>' + (adding ? '<div class="rp-say">Все детали на месте — вкрути 4 винта отвёрткой.</div>' : '');
  }
  function openView() {
    const placed = new Set(placedIds()), sq = seq();
    let h = '';
    const card = (id, svgHtml, label, extra) => placed.has(id) ? '' : `<div class="rp-pt" data-pt="${id}" style="left:${posOf(id)[0]}%;top:${posOf(id)[1]}%">${svgHtml}<span class="rp-ptl">${esc(label)}</span>${extra || ''}</div>`;
    if (hasBP()) sq.forEach((q) => { if (q.id === 'scr' || q.id.startsWith('pcb')) return; h += card(q.id, tileOf(q), q.t, `<button class="rp-ptb" data-act="place" data-id="${q.id}">⬇</button>`); });
    else {
      h += card('top', SC.shellTop(devKey()), 'Верхняя крышка', '<button class="rp-ptb" data-act="place" data-id="top">⬇</button>');
      h += card('bot', SC.shellBottom(devKey()), 'Нижний корпус', '<button class="rp-ptb" data-act="place" data-id="bot">⬇</button>');
    }
    dev.boards.forEach((n, k) => { h += card('pcb' + k, SC.pcbThumb((MASK_BY[devKey()] || ['green'])[k] || 'green', n.toUpperCase(), k), dev.boards.length > 1 ? 'Плата «' + n + '»' : 'Плата', `<button class="rp-ptb" data-act="place" data-id="pcb${k}">⬇</button><button class="rp-ptb l" data-act="look" data-k="${k}">🔍</button>`); });
    const pl = placedIds();
    h += `<div class="rp-zone${shakeZone ? ' shake' : ''}" id="rpZone"><span class="rp-zl">${asmN ? 'Собрано: ' + pl.length + '/' + (sq.length - 1) : 'Собирать здесь'}</span>${pl.map((id, i) => `<div class="rp-layer" style="left:${8 + i * 4}%;top:${14 + i * 5}%">${hasBP() && !id.startsWith('pcb') ? tileOf(sq.find((x) => x.id === id) || {}) : id === 'bot' ? SC.shellBottom(devKey()) : id === 'top' ? SC.shellTop(devKey()) : SC.pcbThumb('green', '', 1)}</div>`).join('')}</div>`;
    const lk = linkList(); if (lk.length) h += `<div class="rp-links"><b>Платы</b>${dev.boards.map((n, k) => `<button class="btn inline" data-act="look" data-k="${k}">🔍 Осмотреть плату «${esc(n)}»</button>`).join('')}<b>Соединения</b>${lk.map((l) => `<button class="btn inline${lnkOff[l.id] ? '' : ' on'}" data-act="link" data-id="${l.id}" title="${esc(l.t)}">${lnkOff[l.id] ? '✖' : '✔'} ${esc(l.t)} — ${lnkOff[l.id] ? (l.kind === 'ribbon' ? 'подключить' : 'припаять') : (l.kind === 'ribbon' ? 'отсоединить' : 'отпаять')}</button>`).join('')}</div>`;
    h += `<div class="rp-tray"><b>Лоток</b><div>${Array.from({ length: 4 - screwsIn }, () => SC.screw(18)).join('') || '<small>пусто</small>'}</div></div>`;
    return h;
  }
  function matView() {
    if (use3d && window.Workshop3D && !(inBoard && caseOpen)) return '<div class="rp-mat w3on" id="rpMat"><div id="w3host"></div></div>';
    let inner;
    if (inBoard && caseOpen) inner = `<div class="rp-matboard"><button class="btn inline" data-act="toTable">← На стол</button>${boardView()}</div>`;
    else if (!caseOpen) inner = closedView(false);
    else if (asmN >= seq().length - 1) inner = closedView(true);
    else inner = openView();
    const keys = '<div class="rp-keys"><span>☝ Перетащить деталь</span><span>🔍 Выбери нужную плату</span><span>⬇ Собирай в центре</span></div>';
    const t3 = window.Workshop3D ? '<button class="rp-tool" data-act="to3d" title="3D-стол: можно вращать и приближать"><i style="font-size:22px">🎲</i><small>3D стол</small></button>' : '';
    const tools = `<div class="rp-tools">${caseOpen ? '' : `<button class="rp-tool" data-act="case" title="Открутить все винты сразу">${SC.driverSvg}<small>Все винты</small></button>`}${t3}</div>`;
    return `<div class="rp-mat${inBoard && caseOpen ? ' board' : ''}" id="rpMat">${keys}${inner}${tools}</div>`;
  }
  function todo() {
    const L = (window.LibExtra && window.LibExtra.LEARN[job.order.dev]) || [], X = window.LibExtra;
    const H = window.LibHacks, hk = H ? '<div class="rp-learn"><b>🧰 Лайфхаки электрика:</b>' + H.ITEMS.map((it) => '<button class="btn inline" data-act="learn" data-ty="' + it.type + '">' + esc(it.name) + '</button>').join('') + '</div>' : '';
    return todo0() + hk + (L.length ? '<div class="rp-learn"><b>📖 Что почитать об этом приборе:</b>' + L.map((ty) => '<button class="btn inline" data-act="learn" data-ty="' + ty + '">' + esc(X.byType(ty).name) + '</button>').join('') + '</div>' : '');
  }
  function todo0() {
    const fixed = job.faults.every((f) => f.fixed);
    return `<div class="rp-note"><h4>Список дел:</h4><div class="rp-td${looked ? ' ok' : ''}">1) Осмотреть прибор снаружи</div><div class="rp-td${caseOpen || job.opened ? ' ok' : ''}">2) Открутить винты (${4 - screwsIn}/4)</div><div class="rp-td${job.measured ? ' ok' : ''}">3) Измерить мультиметром</div><div class="rp-td${fixed ? ' ok' : ''}">4) Найти неисправность и устранить (замена или пайка)</div><div class="rp-td${!caseOpen && job.opened ? ' ok' : ''}">5) Собрать обратно</div><div class="rp-td">6) Сдать работу</div></div>`;
  }
  function benchView() {
    const o = job.order, c = R.CLIENTS[R.ORDERS.indexOf(o) % R.CLIENTS.length], sq = seq();
    const paper = SC.orderPaper({ title: esc(dev.name), from: esc(c[0]) + '@mail.ea', price: o.pay, works: ['диагностика', 'ремонт (замена или пайка)'], steps: sq.map((x) => ({ t: x.t, icon: x.icon, done: x.id === 'scr' ? (!caseOpen && !!job.opened) : asmP.includes(x.id) })), doneN: asmP.length + (!caseOpen && job.opened ? 1 : 0) });
    let h = `<div class="rp-bench"><div class="rp-stage"><div class="rp-msg">${esc(msg)}</div>${matView()}`;
    (dev.env || []).forEach((e, k) => { const v = (job.env[e.item] || {})[e.prop]; h += `<label class="rp-env">${e.label}: <b id="rpEnv${k}">${e.fmt(v)}</b><input type="range" data-env="${k}" min="${e.min}" max="${e.max}" step="${e.step}" value="${v}"></label>`; });
    h += `<div class="rp-btns"><button class="btn inline" data-act="pw">${job.powered ? '⏻ Выключить' : '⏻ Включить'}</button></div></div><div class="rp-side">${paper}${todo()}`;
    h += `<div class="rp-panel"><b>Паспорт прибора</b><small>Напряжения исправного прибора (включён, относительно минуса батареи):</small><table class="rp-doc">${R.docVoltages(dev).map((d) => `<tr><td>${d.name}</td><td>${esc(d.desc)}</td><td>${d.volts.toFixed(2).replace('.', ',')} В</td></tr>`).join('')}</table></div>`;
    h += `<div class="rp-panel"><b>Проверка</b>${dev.tests.map((t) => `<div class="rp-test">▫ ${esc(t.label)}</div>`).join('')}<button class="btn primary" data-act="submit">✅ Сдать работу</button><div class="rp-sub">${money(o.pay)} − запчасти ${money(job.spent)} · зря заменено: ${job.wasted} · подсказок: ${job.hints}</div></div>`;
    h += `<div class="rp-panel"><b>💡 Подсказка</b> <button class="btn inline" data-act="hint">Получить (−${money(15)})</button><div class="rp-hint">${job.hintTexts ? job.hintTexts.map(esc).join('<br>') : ''}</div></div></div></div>`;
    return h;
  }
  // ----- перетаскивание деталей, кисть -----
  const hashS = (t) => { let x = 7; for (const ch of String(t)) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return x; };
  function afterRender() { /* зарезервировано */ }
  function partTap(id) {
    if (id.startsWith('pcb')) return lookAt(+id.slice(3));
    tryPlace(id);
  }
  function lookAt(k) { board = k; inBoard = true; popup = null; sfx('tick'); render(); }
  function tryPlace(id) {
    if (asmP.includes(id)) return;
    asmP.push(id); asmN = asmP.length; job.opened = true; sfx('snap');
    setMsg(asmN >= seq().length - 1 ? (anyOff() ? '👍 Всё на месте. Подключи шлейфы и припаяй провода, потом вкручивай винты.' : '👍 Всё на месте. Теперь вкрути винты.') : 'Деталь на месте. Осталось деталей: ' + (seq().length - 1 - asmN) + '.');
    render();
  }
  function onPointerDown(e) {
    const el = e.target.closest('.rp-pt'); if (!el || e.target.closest('.rp-ptb') || !job) return;
    const mat = $('rpMat'); if (!mat) return; e.preventDefault();
    const id = el.dataset.pt, mr = mat.getBoundingClientRect(), sx = e.clientX, sy = e.clientY; let moved = false;
    try { el.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } el.classList.add('drag');
    const pc = (ev) => [Math.max(10, Math.min(90, (ev.clientX - mr.left) / mr.width * 100)), Math.max(12, Math.min(88, (ev.clientY - mr.top) / mr.height * 100))];
    const mv = (ev) => { if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) moved = true; if (moved) { const q = pc(ev); el.style.left = q[0] + '%'; el.style.top = q[1] + '%'; } };
    const up = (ev) => {
      el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.classList.remove('drag');
      if (!moved) return partTap(id);
      layout[id] = pc(ev); sfx('tick');
      const z = $('rpZone'); if (z) { const r = z.getBoundingClientRect(); if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) return tryPlace(id); }
    };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  function screwClick(k) {
    const sq = seq();
    if (!caseOpen) { if (k >= screwsIn) return; screwsIn--; sfx('screw'); if (screwsIn === 0) { caseOpen = true; seedOpen(); sfx('snap'); setMsg('Корпус открыт. Детали разложены на коврике. Нажми на плату, чтобы осмотреть её.'); } else setMsg('Винтов осталось: ' + screwsIn); return render(); }
    if (asmN >= sq.length - 1 && k >= screwsIn && anyOff()) { setMsg('Сначала подключи шлейфы и припаяй провода — иначе прибор не заработает.'); sfx('beep'); return render(); }
    if (asmN >= sq.length - 1 && k >= screwsIn) { screwsIn++; sfx('screw'); if (screwsIn === 4) { caseOpen = false; inBoard = false; asmN = 0; asmP = []; job.opened = true; sfx('ok'); setMsg('Прибор собран. Включи и проверь, потом сдавай работу.'); } return render(); }
  }


  // ---------- 3D-стол (workshop3d.js) ----------
  function itemOf(idx) { return { id: idx + 1, type: dtype(idx), x: dev.items[idx][2], y: dev.items[idx][3], flip: false, ...(window.Solver.TYPES[dtype(idx)].defaults), ...dev.items[idx][1], ...(job.props[idx] || {}) }; }
  function boardTex(bk) {
    const mk = (MASK_BY[devKey()] || ['green'])[bk] || 'green', base = RepairArt.pcbBase(mk, dev.name.toUpperCase() + ' · ' + dev.boards[bk].toUpperCase(), 940, 460);
    const mine = new Set(); dev.items.forEach((d, idx) => { if ((d[4] ? d[4].b : 0) === bk) mine.add(idx); });
    let svg = `<svg viewBox="0 0 940 460" preserveAspectRatio="none" style="width:100%;height:100%;display:block;max-width:none;aspect-ratio:auto">${base.svg}`;
    dev.wires.forEach((w) => { const ma = mine.has(w[0]), mb = mine.has(w[2]); if (ma && mb) { const A = EA.pinPos(itemOf(w[0]), w[1]), B = EA.pinPos(itemOf(w[2]), w[3]); svg += RepairArt.trace(A, B, Math.max(A.y, B.y) + 46 + ((w[0] * 7 + w[2] * 5) % 4) * 11, base.trace, 6); } });
    mine.forEach((idx) => { const p = itemOf(idx); for (let i = 0; i < pinCount(idx); i++) svg += RepairArt.pad(EA.pinPos(p, i)); svg += RepairArt.silk(p, refOf(idx)); });
    return svg + '</svg>';
  }
  function w3Data() {
    const boards = dev.boards.map((n, bk) => {
      const comps = [];
      dev.items.forEach((d, idx) => {
        if ((d[4] ? d[4].b : 0) !== bk || dtype(idx) === 'ground') return;
        const c = R.compOf(dev, job, idx, res) || {}, f = R.activeFault(job, idx), p = itemOf(idx);
        comps.push({ idx, type: dtype(idx), x: p.x, y: p.y, value: p.value, color: p.color, on: idx === dev.power ? job.powered : p.on, lit: Math.min(1, c.brightness || 0), speed: c.speed || 0, burnt: !!(c.burnt || (f && f.clue === 'burnt')) });
      });
      return { name: n, tex: boardTex(bk), comps, ok: boardOk(bk) };
    });
    return { dev: devKey(), name: dev.name || '', key: job.order.id + ':' + devKey(), ext: exteriorSvg(), boards, screwsIn, caseOpen, placed: asmP.slice(), total: seq().length - 1, powered: !!job.powered, stockN: stockTotal(), links: linkList().map((l) => Object.assign({}, l, { off: !!lnkOff[l.id], note: lnkOff[l.id] ? noteOf(l) : '' })) };
  }
  function attach3d() {
    const h = $('w3host'); if (!h || !job || !window.Workshop3D) return;
    if (!scene3d) scene3d = window.Workshop3D.create({
      sfx: (n) => sfx(n),
      onScrew: (i) => { quiet = true; try { screwClick(i); } finally { quiet = false; } },
      onPlace: (id) => tryPlace(id),
      onLink: (id) => toggleLink(id),
      onShop: () => { if (!busy) openShop(); },
      onLook: (k) => lookAt(k),
      onPart: (idx, k) => { board = k; inBoard = true; popup = idx; sfx('tick'); render(); },
      onFlat: () => { use3d = false; try { localStorage.setItem('ea_rp3d', '0'); } catch (e) { /* ok */ } render(); }
    });
    scene3d.start(); scene3d.attach(h); scene3d.sync(w3Data());
  }

  // ---------- плата ----------
  function bItems() { const out = []; dev.items.forEach((d, idx) => { if ((d[4] ? d[4].b : 0) === board) out.push(idx); }); return out; }
  function boardView() {
    let tabs = '';
    if (dev.boards.length > 1) tabs = '<div class="rp-tabs">' + dev.boards.map((n, k) => { const ok = boardOk(k); return `<button class="btn inline${k === board ? ' on' : ''}" data-act="board" data-k="${k}">${esc(n)} <span class="rp-dot ${ok === null ? '' : ok ? 'g' : 'r'}"></span></button>`; }).join('') + '<button class="btn inline" data-act="bcheck">🔍 Тест платы (−🪙 10)</button></div>';
    const TOOLS = [['meter', '📟', 'Мультиметр'], ['loupe', '🔍', 'Лупа'], ['iron', '🔥', 'Паяльник'], ['tweez', '🧲', 'Пинцет']];
    const THINT = { meter: 'Мультиметр: нажимай на выводы деталей (V — напряжение, Ω — сопротивление).', loupe: 'Лупа: видны трещины пайки, окисление и повреждения. Нажми на деталь, чтобы рассмотреть.', iron: 'Паяльник: нажми на деталь, чтобы перепаять её выводы.', tweez: 'Пинцет: нажми на деталь, чтобы прочитать её маркировку. Менять детали — через меню детали.' };
    tabs = '<div class="rp-belt">' + TOOLS.map((x) => `<button class="rp-bt${tool === x[0] ? ' on' : ''}" data-act="tool" data-t="${x[0]}"><i>${x[1]}</i><small>${x[2]}</small></button>`).join('') + `<span class="rp-bhint">${THINT[tool]}</span></div>` + tabs;
    const mine = new Set(bItems());
    const it = (idx) => ({ id: idx + 1, type: dtype(idx), x: dev.items[idx][2], y: dev.items[idx][3], flip: false, ...(window.Solver.TYPES[dtype(idx)].defaults), ...dev.items[idx][1], ...(job.props[idx] || {}), ...(idx === dev.power ? { on: job.powered } : {}), ...(job.env[idx] || {}) });
    const mk = (MASK_BY[devKey()] || ['green'])[board] || 'green', base = RepairArt.pcbBase(mk, dev.name.toUpperCase() + ' · ' + dev.boards[board].toUpperCase(), 940, 460);
    let svg = `<svg viewBox="0 0 940 460" class="rp-board" id="rpBoard">${EA.defsSvg()}${base.svg}`;
    // дорожки (медь под маской), с разными «полосами» прокладки
    const wire = (w) => {
      const a = it(w[0]), b = it(w[2]); const A = EA.pinPos(a, w[1]), B = EA.pinPos(b, w[3]);
      const ma = mine.has(w[0]), mb = mine.has(w[2]);
      if (!ma && !mb) return '';
      if (ma && mb) { const lane = Math.max(A.y, B.y) + 46 + ((w[0] * 7 + w[2] * 5) % 4) * 11; return RepairArt.trace(A, B, lane, base.trace, 6); }
      const P = ma ? A : B, to = ma ? w[2] : w[0];
      return RepairArt.connector(P, 'J → ' + dev.boards[(dev.items[to][4] ? dev.items[to][4].b : 0)]);
    };
    dev.wires.forEach((w) => { svg += wire(w); });
    bItems().forEach((idx) => { const p = it(idx); for (let i = 0; i < pinCount(idx); i++) svg += RepairArt.pad(EA.pinPos(p, i)); });
    bItems().forEach((idx) => {
      const p = it(idx), f = R.activeFault(job, idx);
      let c = R.compOf(dev, job, idx, res); c = { ...c };
      if (f && f.clue === 'burnt') c.burnt = true;
      let g = EA.partG({ ...p, ref: refOf(idx) }, c);
      if (f && f.clue === 'cracked' && tool === 'loupe') g += `<path transform="translate(${p.x} ${p.y})" d="M-14-12L-4-2L-12 4L2 14" stroke="#ffffff" stroke-width="2" fill="none" opacity=".8"/>`;
      if (f && f.clue === 'oxid' && tool === 'loupe') g += `<g transform="translate(${p.x} ${p.y})" fill="#5dd6a8" opacity=".85"><circle cx="-8" cy="-6" r="3"/><circle cx="6" cy="4" r="4"/><circle cx="-2" cy="9" r="2.5"/><circle cx="10" cy="-8" r="2"/></g>`;
      if (f && f.clue === 'cold' && tool === 'loupe') for (let i = 0; i < pinCount(idx); i++) { const P = EA.pinPos(p, i); g += `<g transform="translate(${P.x - p.x} ${P.y - p.y})"><circle r="11" fill="none" stroke="#b8b8b8" stroke-width="2.5" stroke-dasharray="4 3" opacity=".85"/><path d="M-7 -4L0 1L6 -7" stroke="#222222" stroke-width="1.4" fill="none"/></g>`; }
      if (f && f.clue === 'bulged' && tool === 'loupe') g += `<g transform="translate(${p.x} ${p.y})"><ellipse cx="0" cy="-12" rx="9" ry="5" fill="#b9885a" opacity=".9"/></g>`;
      if (tool === 'loupe' && f && f.clue !== 'none') g += `<ellipse cx="${0}" cy="0" rx="46" ry="34" transform="translate(${p.x} ${p.y})" fill="none" stroke="#ffb84a" stroke-width="3" stroke-dasharray="6 4" class="rp-lring"/>`;
      svg += RepairArt.silk(p, refOf(idx)) + `<g class="rp-part" data-act="part" data-i="${idx}" style="cursor:pointer"><g filter="url(#ra-pds)">${g}</g><rect x="${p.x - 40}" y="${p.y - 34}" width="80" height="68" fill="transparent"/></g>`;
      for (let i = 0; i < pinCount(idx); i++) {
        const P = EA.pinPos(p, i), isR = probe.red && probe.red[0] === idx && probe.red[1] === i, isB = probe.black && probe.black[0] === idx && probe.black[1] === i, isF = first && first[0] === idx && first[1] === i;
        svg += `<circle class="rp-pin${isR || isF ? ' red' : ''}${isB ? ' blk' : ''}" cx="${P.x}" cy="${P.y}" r="${isR || isB || isF ? 10 : 8}"/><circle data-act="pin" data-i="${idx}" data-p="${i}" cx="${P.x}" cy="${P.y}" r="17" fill="transparent" style="cursor:pointer"/>`;
      }
    });
    const lead = (pos, red) => { const P = EA.pinPos(it(pos[0]), pos[1]), col = red ? '#e0353f' : '#2a2a30'; return `<path d="M${P.x} ${P.y}Q${P.x + 50} ${P.y - 90} ${red ? 880 : 925} -20" stroke="${col}" stroke-width="5" fill="none" stroke-linecap="round" opacity=".92"/><g transform="translate(${P.x} ${P.y}) rotate(-35)"><rect x="-3.5" y="-36" width="7" height="28" rx="3" fill="${col}" stroke="#000000" stroke-opacity=".4"/><path d="M-2 -8L0 1L2 -8Z" fill="#e6eaf0"/></g>`; };
    const gp = R.gndPin(dev);
    if (probe.red && mine.has(probe.red[0])) svg += lead(probe.red, true);
    if (probe.black && mine.has(probe.black[0])) svg += lead(probe.black, false);
    else if (mode === 'V' && !blackSel && probe.red && mine.has(gp[0])) svg += lead(gp, false);
    (dev.tp || []).forEach(([idx, pin, name]) => { if (!mine.has(idx)) return; svg += RepairArt.tpad(EA.pinPos(it(idx), pin), name); });
    svg += '</svg>';
    // мультиметр
    const rd = reading ? reading.text : '— — —';
    const hintTxt = mode === 'V' ? (blackSel ? 'Нажми точку для красного щупа, затем для чёрного.' : 'Красный щуп — на вывод детали. Чёрный — автоматически на минус батареи.') : 'Омметр: прибор должен быть выключен. Нажми два вывода: красный, затем чёрный. Писк = цепь целая.';
    const rf = window.Instruments ? Instruments.fromText(rd) : { num: '', unit: '' };
    const meter = `<div class="rp-meter2"><div class="mm-real">${window.Instruments ? Instruments.multimeter({ mode: mode === 'V' ? 'V' : 'R', num: reading ? rf.num : '', unit: reading ? rf.unit : '', beep: !!(reading && reading.beep), probes: !!probe.red, attrs: { V: 'data-act="mode" data-m="V"', R: 'data-act="mode" data-m="R"' } }) : ''}</div>${mode === 'V' ? `<label class="rp-chk"><input type="checkbox" data-blk ${blackSel ? 'checked' : ''}> чёрный щуп ставлю сам</label>` : ''}<small class="mm-hint">${hintTxt}</small></div>`;
    const log = logs.length ? '<div class="rp-log">' + logs.slice(-4).map((l) => '<div>' + esc(l) + '</div>').join('') + '</div>' : '';
    let pop = '';
    if (popup !== null) pop = partPopup(popup);
    return tabs + '<div class="rp-boardwrap"><div class="rp-bin">' + svg + '</div></div>' + meter + log + pop;
  }
  // диагностика платы: показывает, исправна ли плата (стоит денег)
  function boardOk(k) {
    if (!job.checked || !job.checked[k]) return null;
    return !job.faults.some((f) => !f.fixed && (dev.items[f.i][4] ? dev.items[f.i][4].b : 0) === k);
  }
  function partPopup(idx) {
    const f = R.activeFault(job, idx), cur = { ...R.nominal(dev, idx), ...(job.props[idx] || {}) };
    const clues = { cold: 'Вокруг выводов тусклая пайка с кольцевой трещиной — контакт ненадёжный.', burnt: 'Корпус почернел, пахнет гарью.', cracked: 'На корпусе трещина.', oxid: 'Выводы покрыты зелёным налётом.', torn: 'Медная дорожка у вывода оторвана и висит. Склеить её нельзя: нужна перемычка из провода.', wire: 'Провод у пайки перетёрт: жила лопнула внутри изоляции. Надо перепаять.', bulged: 'Корпус вздулся.', none: 'Внешне деталь выглядит нормально.' };
    const info = idx === dev.power ? 'Кнопка питания' : R.REFP[dtype(idx)] ? window.Solver.TYPES[dtype(idx)].name : '';
    const val = cur.value !== undefined ? ' · номинал ' + cur.value : '';
    let h = `<div class="rp-pop"><div class="rp-pophead"><b>${refOf(idx)}</b> · ${esc(window.Solver.TYPES[dtype(idx)].name)}${val}<button class="btn inline" data-act="popx">✕</button></div>`;
    h += `<div class="rp-svg">${EA.partSvg(dtype(idx), cur, 'real', R.compOf(dev, job, idx, res))}</div>`;
    h += `<p>${f ? esc(clues[f.clue] || clues.none) : esc(clues.none)}</p><button class="btn inline" data-act="resold" data-i="${idx}">🔥 Перепаять выводы (бесплатно)</button><button class="btn inline" data-act="jump" data-i="${idx}">🧵 Поставить перемычку</button><button class="btn inline" data-act="info" data-i="${idx}">📖 Что это за деталь?</button><p class="rp-small">Склад запчастей — выбери деталь и впаяй её (нет в наличии — купи сразу или зайди в 🛒 магазин):</p><div class="rp-opts rp-drawer">`;
    R.options(dev, idx).forEach((o, k) => { const pr = { ...R.nominal(dev, idx), ...o.props }, key = R.partKey(dev, idx, o), n = stockOf(key); h += `<button class="rp-pcard${n ? '' : ' nostock'}" data-act="${n ? 'repl' : 'buyrepl'}" data-i="${idx}" data-k="${k}"><span class="rp-pimg">${EA.partSvg(dtype(idx), pr, 'real', null)}</span><b>${esc(o.label)}</b><small>${n ? 'на складе: ' + n : 'нет · купить ' + money(o.price)}</small></button>`; });
    return h + '</div></div>';
  }

  // ---------- действия ----------
  function render() {
    if (!ov) return; head();
    body.innerHTML = view === 'orders' ? ordersView() : benchView();
    if (view === 'orders') stop(); else attach3d();
  }
  function setMsg(m) { msg = m; const e = ov.querySelector('.rp-msg'); if (e) e.textContent = m; }
  function togglePower(on) {
    job.powered = on === undefined ? !job.powered : on; looked = true; sfx(['tv', 'monitor'].includes(devKey()) ? (job.powered ? 'tvon' : 'tvoff') : MUSIC_DEVS.filter((x) => x !== 'tv').includes(devKey()) && job.powered ? 'tune' : job.powered ? 'power' : 'off'); simNow();
    if (job.powered && !msg.startsWith('💥')) setMsg(describe());
    render();
  }
  function describe() {
    const o = [];
    dev.outside.forEach((p) => { const c = R.compOf(dev, job, p.i, res), t = dtype(p.i);
      const nm = p.name;
      if (nm && (t === 'led' || t === 'lamp')) o.push(nm + (c.brightness > 0.35 ? ' горит' : c.brightness > 0.05 ? ' еле тлеет' : ' не горит'));
      else if (nm && t === 'buzzer') o.push(nm + (c.on ? ' играет' : ' молчит'));
      else if (t === 'led' || t === 'lamp') o.push(c.brightness > 0.35 ? 'светодиод горит' : c.brightness > 0.05 ? 'светодиод еле тлеет' : 'светодиод не горит');
      else if (t === 'motor') o.push(Math.abs(c.speed) > 0.5 ? 'вентилятор крутится' : Math.abs(c.speed) > 0.05 ? 'вентилятор вяло вращается' : 'вентилятор стоит');
      else if (t === 'buzzer') o.push(c.on ? 'зуммер пищит' : 'зуммер молчит');
      else if (t === 'voltmeter') o.push('на дисплее ' + Math.abs(c.v || 0).toFixed(2).replace('.', ',') + ' В'); });
    return 'Наблюдение: ' + o.join(', ') + '.';
  }
  function markOf(idx) {
    const t = dtype(idx), pr = { ...R.nominal(dev, idx), ...(job.props[idx] || {}) }, f = R.activeFault(job, idx);
    if (f && f.clue === 'burnt') return 'корпус обуглен, маркировку не прочитать.';
    const C = ['чёрный', 'коричневый', 'красный', 'оранжевый', 'жёлтый', 'зелёный', 'синий', 'фиолетовый', 'серый', 'белый'];
    if (t === 'resistor') { let v = pr.value, m = 0; while (v >= 100) { v /= 10; m++; } const d = String(Math.round(v)).padStart(2, '0'); return 'резистор ' + (pr.value >= 1000 ? pr.value / 1000 + ' кОм' : pr.value + ' Ом') + ' (полосы: ' + C[+d[0]] + ', ' + C[+d[1]] + ', ' + C[m] + ').'; }
    if (t === 'led') return 'светодиод, цвет ' + ({ red: 'красный', yellow: 'жёлтый', green: 'зелёный', blue: 'синий' }[pr.color] || '—') + '.';
    if (t === 'battery') return 'батарея ' + pr.value + ' В.';
    if (t === 'zener') return 'стабилитрон на ' + pr.value + ' В.';
    if (t === 'npn') return 'транзистор NPN: база — слева, коллектор — сверху, эмиттер — снизу.';
    if (t === 'diode') return 'диод: полоса на корпусе — катод.';
    if (t === 'buzzer') return 'зуммер/динамик, полярность важна: «+» к питанию.';
    if (t === 'motor') return 'моторчик на ' + pr.value + ' В.';
    return window.Solver.TYPES[t].name || t;
  }
  function pinClick(idx, p) {
    if (tool !== 'meter') { tool = 'meter'; setMsg('Взял мультиметр. Нажми на вывод ещё раз.'); sfx('probe'); return render(); }
    sfx('probe'); job.measured = true;
    if (mode === 'V') {
      if (!job.powered) { reading = { text: '0,00 В (включи прибор)', beep: false }; setMsg('Прибор выключен — напряжения нет. Включи его.'); sfx('bad'); return render(); }
      if (blackSel) {
        if (!first) { first = [idx, p]; probe.red = first; reading = null; return render(); }
        probe.black = [idx, p]; reading = R.measure(dev, job, 'V', first, [idx, p]); logs.push(refOf(first[0]) + '.' + (first[1] + 1) + ' → ' + refOf(idx) + '.' + (p + 1) + ': ' + reading.text); first = null; return render();
      }
      probe.red = [idx, p]; probe.black = null; reading = R.measure(dev, job, 'V', [idx, p]); logs.push(refOf(idx) + '.' + (p + 1) + ': ' + reading.text);
    } else {
      if (job.powered) { setMsg('Омметр нельзя подключать к включённому прибору! Выключи его.'); sfx('bad'); return; }
      if (!first) { first = [idx, p]; probe.red = first; probe.black = null; reading = null; return render(); }
      probe.black = [idx, p]; reading = R.measure(dev, job, 'R', first, [idx, p]); logs.push(refOf(first[0]) + '.' + (first[1] + 1) + ' ↔ ' + refOf(idx) + '.' + (p + 1) + ': ' + reading.text);
      first = null; if (reading.beep) sfx('beep');
    }
    render();
  }
  function replacePart(idx, k) {
    if (busy) return; const opt = R.options(dev, idx)[k]; if (!opt) return;
    popup = null;
    const pkey = R.partKey(dev, idx, opt); if (stockOf(pkey) < 1) { setMsg('Такой детали нет на складе. Купи её в магазине.'); sfx('bad'); return render(); }
    solderGame(idx, 'replace', { ...R.nominal(dev, idx), ...opt.props }, () => {
      const wasPow = job.powered; job.powered = false;
      st.stock[pkey] = Math.max(0, stockOf(pkey) - 1); save();
      const r = R.replace(dev, job, idx, { ...opt, price: 0 }); simNow();
      busy = false; probe = { red: null, black: null }; first = null; reading = null;
      setMsg(r.fixed ? '🔧 Деталь ' + refOf(idx) + ' заменена. Включи прибор и проверь.' : '⚠ ' + refOf(idx) + ' была исправна — запчасть потрачена зря.');
      sfx(r.fixed ? 'ok' : 'bad'); if (wasPow) logs.push('Прибор отключён на время ремонта'); render();
    });
  }
  function resoldPart(idx) {
    if (busy) return; popup = null;
    solderGame(idx, 'resolder', null, () => {
      job.powered = false; const r = R.resolder(dev, job, idx); simNow(); busy = false; probe = { red: null, black: null }; first = null; reading = null;
      setMsg(r.fixed ? '🔥 Пайка ' + refOf(idx) + ' восстановлена. Включи прибор и проверь.' : 'Пайка ' + refOf(idx) + ' была нормальной — зря грели. Ищи дальше.'); sfx(r.fixed ? 'ok' : 'bad'); render();
    });
  }
  // мини-игра «паяльник»: держи площадку, пока нагрев в зелёной зоне, и отпусти
  function solderGame(idx, mode, newProps, done, opt) {
    busy = true; const n = opt ? opt.n : pinCount(idx), phases = mode === 'replace' ? ['desolder', 'solder'] : ['reflow'];
    const names = { desolder: '1) Выпаять старую деталь', solder: '2) Впаять новую деталь', reflow: opt ? opt.title : 'Перепаять выводы' };
    let ph = 0, oks = new Array(n).fill(false), heat = 0, hold = -1, last = 0, raf2 = 0, note = '', snd = 0;
    const el = document.createElement('div'); el.id = 'rpSol'; ov.appendChild(el);
    const cur = () => (opt ? {} : { ...R.nominal(dev, idx), ...(job.props[idx] || {}) });
    const draw = () => {
      el.innerHTML = `<div class="sol-card"><h3>🔥 ${names[phases[ph]]} · ${opt ? esc(opt.label) : refOf(idx)}</h3><div class="sol-part">${opt ? opt.svg : EA.partSvg(dtype(idx), phases[ph] === 'solder' ? newProps : cur(), 'real', null)}</div><div class="sol-pads">${oks.map((v, i) => `<button class="sol-pad${v ? ' ok' : ''}${hold === i ? ' hot' : ''}" data-p="${i}">${v ? '✔' : 'вывод ' + (i + 1)}</button>`).join('')}</div><div class="sol-bar"><i class="sol-zone"></i><i class="sol-fill" id="solF" style="width:${Math.min(100, heat)}%"></i></div><p class="sol-msg">${note || 'Зажми вывод и держи паяльник: шкала должна войти в зелёную зону. Отпусти внутри зоны.'}</p><button class="btn inline" data-sol="x">Отмена</button></div>`;
    };
    const stopLoop = () => { cancelAnimationFrame(raf2); raf2 = 0; };
    const finish = (p) => {
      stopLoop(); hold = -1;
      if (p > 90) { job.spent += 5; sfx('pop'); if (window.FX) FX.smoke(innerWidth / 2, innerHeight / 2); note = '💥 Перегрев! Площадка обгорела, −🪙 5. Попробуй ещё раз.'; }
      else if (p < 55) { sfx('bad'); note = '❄ Холодная пайка: мало прогрел. Держи дольше.'; }
      else { const i = fin; oks[i] = true; sfx('ok'); note = '✔ Хорошая пайка.'; }
      heat = 0; draw();
      if (oks.every(Boolean)) {
        ph++; if (ph >= phases.length) { note = '✔ Готово!'; draw(); setTimeout(() => { el.remove(); done(); }, 500); return; }
        setTimeout(() => { oks = new Array(n).fill(false); note = ''; draw(); }, 600);
      }
    };
    let fin = 0;
    const tick = (t) => {
      if (hold < 0) return; const dt = Math.min(0.1, (t - (last || t)) / 1000); last = t; heat += dt * 38;
      const f = el.querySelector('#solF'); if (f) { f.style.width = Math.min(100, heat) + '%'; f.classList.toggle('over', heat > 90); }
      if (t - snd > 450) { snd = t; sfx('solder'); }
      if (heat >= 100) { fin = hold; finish(heat); return; }
      raf2 = requestAnimationFrame(tick);
    };
    el.addEventListener('pointerdown', (e) => { const b = e.target.closest('.sol-pad'); if (!b || b.classList.contains('ok') || hold >= 0) return; e.preventDefault(); hold = +b.dataset.p; heat = 0; last = 0; b.classList.add('hot'); raf2 = requestAnimationFrame(tick); });
    const rel = () => { if (hold < 0) return; fin = hold; finish(heat); };
    window.addEventListener('pointerup', rel); window.addEventListener('pointercancel', rel);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-sol="x"]')) { stopLoop(); window.removeEventListener('pointerup', rel); window.removeEventListener('pointercancel', rel); el.remove(); busy = false; render(); } });
    draw();
  }
  function submit() {
    if (busy) return; if (caseOpen) { sfx('bad'); setMsg('Сначала собери прибор и закрути винты — разобранный прибор не сдают.'); return render(); }
    job.powered = false;
    const t = R.runTests(dev, job);
    // проверка «под нагрузкой» может сжечь деталь
    if (t.burnt.length) { t.burnt.forEach((idx) => { if (!R.activeFault(job, idx)) job.faults.push({ i: idx, kind: 'open', clue: 'burnt', desc: refOf(idx) + ' сгорела при проверке', fixed: false, extra: true }); }); job.wasted += t.burnt.length; sfx('pop'); if (window.FX) FX.smoke(innerWidth / 2, innerHeight / 2); setMsg('💥 При проверке сгорела деталь ' + t.burnt.map(refOf.bind(null)).join(', ') + '. Причина всё ещё не устранена.'); simNow(); return render(); }
    simNow();
    const lines = t.results.map((r) => (r.ok ? '✅ ' : '❌ ') + r.label);
    if (!t.pass) { sfx('bad'); setMsg('Проверка не пройдена: ' + lines.join(' | ')); const b = ov.querySelector('.rp-devbox'); if (b) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } return render(); }
    const stars = R.orderStars(job), cb = 0, earn = Math.max(10, job.order.pay - job.spent - job.wasted * 5 - job.hints * 15 + (stars === 3 ? 20 : 0) + cb);
    const prev = st.done[job.order.id]; st.coins += earn; st.stats.jobs++; if (!prev || prev.stars < stars) st.done[job.order.id] = { stars };
    save(); sfx('win'); sfx('coin'); if (window.FX) { FX.confetti(); FX.float('+' + earn + ' 🪙', innerWidth / 2, innerHeight / 3); }
    if (window.Game && Game.refresh) { try { Game.refresh(true); } catch (e) { /* не критично */ } }
    view = 'done'; stop(); head();
    body.innerHTML = `<div class="rp-win"><div class="rp-bigicon">${dev.icon}</div><h2>Прибор починен!</h2><p class="rp-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</p><p>${R.clientOf(job.order)[2] === 'f' ? 'Клиентка довольна' : 'Клиент доволен'}. Заработано: <b>${money(earn)}</b></p><div class="rp-sub">Гонорар ${money(job.order.pay)} − расходы ${money(job.spent)}${job.wasted ? ' − штраф за лишние замены ' + money(job.wasted * 5) : ''}${job.hints ? ' − подсказки ' + money(job.hints * 15) : ''}${stars === 3 ? ' + премия 🪙 20' : ''}${cb ? ' + за чистую плату 🪙 10' : ''}</div><h3>Что было не так</h3><ul class="rp-why">${job.faults.map((f) => `<li><b>${refOf(f.i)}</b>: ${esc(f.desc)}</li>`).join('')}</ul><button class="btn primary" data-act="orders">К заказам</button></div>`;
  }
  function onClick(e) {
    const t = e.target.closest('[data-act]'); if (!t || busy && t.dataset.act !== 'x') return;
    const a = t.dataset.act;
    if (a === 'shop') return openShop();
    if (a === 'shopx') return closeShop();
    if (a === 'shopcat') { shopCat = t.dataset.c; return renderShop(); }
    if (a === 'buy') { const k = t.dataset.k, n = +t.dataset.n || 1, it = R.catalog().find((x) => x.key === k); const ok = buyPart(k, n); return renderShop(ok ? 'Куплено: ' + it.label + ' ×' + n + '. Деталь на складе.' : 'Не хватает монет на ' + (it ? it.label : 'деталь') + '.'); }
    if (a === 'buyrepl') { const idx = +t.dataset.i, k = +t.dataset.k, o = R.options(dev, idx)[k]; if (!o) return; if (!buyPart(R.partKey(dev, idx, o), 1)) { setMsg('Не хватает монет. Нужно ' + money(o.price) + '. Закончи заказ или проверь магазин.'); return render(); } head(); return replacePart(idx, k); }
    if (a === 'take') return takeOrder(t.dataset.id);
    if (a === 'orders') { view = 'orders'; job = null; return render(); }
    if (!job) return;
    if (a === 'pw') return togglePower();
    if (a === 'to3d') { use3d = true; try { localStorage.setItem('ea_rp3d', '1'); } catch (x) { /* ok */ } return render(); }
    if (a === 'screw') return screwClick(+t.dataset.k);
    if (a === 'place') { e.stopPropagation(); return tryPlace(t.dataset.id); }
    if (a === 'look') { e.stopPropagation(); return lookAt(+t.dataset.k); }
    if (a === 'link') return toggleLink(t.dataset.id);
    if (a === 'toTable') { inBoard = false; return render(); }
    if (a === 'case') { if (!caseOpen) { screwsIn = 0; caseOpen = true; seedOpen(); sfx('screw'); sfx('snap'); setMsg('Корпус открыт. Детали на коврике.'); } else { caseOpen = false; inBoard = false; screwsIn = 4; asmN = 0; asmP = []; sfx('screw'); setMsg('Корпус закрыт.'); } return render(); }
    if (false) { caseOpen = !caseOpen; popup = null; sfx('screw'); if (caseOpen) { sfx('snap'); setMsg('Корпус открыт. Перед ремонтом лучше выключить прибор.'); } return render(); }
    if (a === 'bcheck') { job.checked = job.checked || {}; if (!job.checked[board]) { job.checked[board] = true; job.hints += 0; job.spent += 10; } sfx('beep'); const ok = boardOk(board); setMsg(ok ? '✅ Плата «' + dev.boards[board] + '» работает исправно.' : '❌ На плате «' + dev.boards[board] + '» есть неисправность.'); return render(); }
    if (a === 'board') { board = +t.dataset.k; popup = null; sfx('tick'); return render(); }
    if (a === 'mode') { mode = t.dataset.m; probe = { red: null, black: null }; first = null; reading = null; return render(); }
    if (a === 'pin') { e.stopPropagation(); return pinClick(+t.dataset.i, +t.dataset.p); }
    if (a === 'tool') { tool = t.dataset.t; sfx({ meter: 'probe', loupe: 'loupe', iron: 'iron', tweez: 'tweezers' }[tool]); setMsg({ meter: 'Мультиметр в руке: нажимай на выводы.', loupe: 'Лупа: ищи трещины пайки и окисление (оранжевая рамка — деталь с видимым дефектом).', iron: 'Паяльник нагрет. Нажми на деталь, чтобы перепаять выводы.', tweez: 'Пинцет: нажми на деталь, чтобы прочитать маркировку.' }[tool]); return render(); }
    if (a === 'part') {
      const idx = +t.dataset.i;
      if (tool === 'loupe') { const f = R.activeFault(job, idx); sfx('loupe'); setMsg(refOf(idx) + ' под лупой: ' + (f && f.clue !== 'none' ? ({ cold: 'тусклая пайка с кольцевой трещиной вокруг вывода.', burnt: 'корпус почернел, обуглен.', oxid: 'контакты в зелёном окисле.', cracked: 'на корпусе трещина.', torn: 'дорожка оторвана, виден голый край фольги.', wire: 'жила провода перетёрта у пайки.', bulged: 'корпус вздулся.' }[f.clue] || 'видимых повреждений нет.') : 'видимых повреждений нет.')); return render(); }
      if (tool === 'iron') return resoldPart(idx);
      if (tool === 'tweez') { sfx('tweezers'); setMsg(refOf(idx) + ': ' + markOf(idx)); return render(); }
      popup = idx; sfx('tick'); return render();
    }
    if (a === 'info') { const i = +t.dataset.i, ty = (window.LibExtra && window.LibExtra.infoFor(o0().dev, i, dtype(i))) || dtype(i); if (window.Library) window.Library.open('comp', ty); return; }
    if (a === 'learn') { if (window.Library) window.Library.open('comp', t.dataset.ty); return; }
    if (a === 'popx') { popup = null; return render(); }
    if (a === 'repl') return replacePart(+t.dataset.i, +t.dataset.k);
    if (a === 'resold') return resoldPart(+t.dataset.i);
    if (a === 'jump') { const i = +t.dataset.i, r = R.jumper(dev, job, i); sfx('solder'); job.powered = false; simNow(); setMsg(r.fixed ? refOf(i) + ': перемычка припаяна, связь восстановлена.' : 'Здесь дорожка цела, перемычка не нужна.'); popup = null; return render(); }
    if (a === 'submit') return submit();
    if (a === 'hint') {
      const lvl = job.hints; if (lvl > 3) return; job.hintTexts = job.hintTexts || []; job.hintTexts.push(R.hint(dev, job, Math.min(lvl, 3))); job.hints++; sfx('coin'); return render();
    }
  }
  function onInput(e) {
    const t = e.target;
    if (t.dataset && t.dataset.env !== undefined && job) {
      const k = +t.dataset.env, en = dev.env[k]; job.env[en.item] = { [en.prop]: +t.value };
      const l = $('rpEnv' + k); if (l) l.textContent = en.fmt(+t.value);
      simNow(); const ext = $('rpExt'); if (ext) ext.innerHTML = exteriorSvg();
    }
    if (t.dataset && t.dataset.blk !== undefined) { blackSel = t.checked; probe = { red: null, black: null }; first = null; render(); }
  }

  // ---------- анимация ----------
  function loop(now) {
    if (!job || ov.hidden || view !== 'bench') { raf = 0; ambient({}); return; }
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    ov.querySelectorAll('.rp-fan').forEach((g) => { const k = g.dataset.k, s = +g.dataset.s; ang[k] = ((ang[k] || 0) + s * dt * 900) % 360; g.setAttribute('transform', 'rotate(' + ang[k].toFixed(1) + ')'); });
    ov.querySelectorAll('.rp-glow').forEach((g) => { const b = +g.dataset.b; if (b > 0.05) g.setAttribute('opacity', (0.5 * b * (0.9 + 0.1 * Math.sin(now / 90))).toFixed(2)); });
    ambient(); raf = requestAnimationFrame(loop);
  }
  function startLoop() { last = 0; if (!raf) raf = requestAnimationFrame(loop); }
  function stop() { cancelAnimationFrame(raf); raf = 0; ambient({}); }
  // после каждого render нужно, чтобы анимация шла
  const _render = render; render = function () { _render(); if (view === 'bench') { afterRender(); startLoop(); } };

  const xp = () => ({ now: Object.values(st.done).reduce((a, d) => a + 20 + 10 * (d.stars || 0), 0), max: R.ORDERS.length * 50 });
  window.Repair = { open, close, state: () => st, orders: () => R.ORDERS.length, xp, count: doneCount };
  const btn = $('repairBtn'); if (btn) btn.onclick = open;
})();
