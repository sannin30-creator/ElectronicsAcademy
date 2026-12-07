/* Мастерская ремонта: берём заказ, осматриваем прибор, вскрываем корпус, мерим мультиметром, меняем детали.
   Физику даёт repair-core.js (тот же решатель, что и в симуляторе). */
(function () {
  'use strict';
  const R = window.RepairCore, EA = window.EA;
  if (!R || !EA) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sfx = (n) => { if (window.Sound) Sound.sfx(n); };
  const SK = 'ea_repair_v1';
  let st = { coins: 50, done: {}, stats: { jobs: 0, burnt: 0 } };
  try { const s = JSON.parse(localStorage.getItem(SK)); if (s && typeof s === 'object') st = { coins: s.coins === undefined ? 50 : s.coins, done: s.done || {}, stats: Object.assign({ jobs: 0, burnt: 0 }, s.stats) }; } catch (e) { /* первый запуск */ }
  const save = () => { try { localStorage.setItem(SK, JSON.stringify(st)); } catch (e) { /* не критично */ } };
  const doneCount = () => Object.keys(st.done).length;
  const TIER_NEED = { 1: 0, 2: 2, 3: 5, 4: 9 };
  const RANK = [[0, 'Подмастерье'], [3, 'Мастер по мелочам'], [8, 'Мастер'], [15, 'Мастер-диагност'], [22, 'Электрик-легенда']];
  const rankName = () => { let r = RANK[0][1]; RANK.forEach((x) => { if (doneCount() >= x[0]) r = x[1]; }); return r; };

  let ov = null, body = null;
  let view = 'orders', job = null, dev = null, res = null;
  let caseOpen = false, board = 0, mode = 'V', blackSel = false, probe = { red: null, black: null }, first = null, reading = null, popup = null, logs = [], msg = '', raf = 0, last = 0, ang = {}, busy = false;

  const dtype = (idx) => dev.items[idx][0];
  const refOf = (idx) => R.refs(dev)[idx];
  const pinCount = (idx) => (window.Solver.TYPES[dtype(idx)].pins || ['A', 'B']).length;
  const money = (n) => '🪙 ' + n;

  // ---------- каркас ----------
  function build() {
    ov = document.createElement('div'); ov.id = 'rp'; ov.hidden = true;
    ov.innerHTML = '<div class="rp-box"><div class="rp-head"><h2>🔧 Мастерская</h2><span class="rp-chip" id="rpCoins"></span><span class="rp-chip" id="rpRank"></span><span class="rp-sp"></span><button class="btn inline" id="rpBack" hidden>← К заказам</button><button class="btn inline" id="rpClose">✕ Закрыть</button></div><div class="rp-body" id="rpBody"></div></div>';
    document.body.appendChild(ov); body = $('rpBody');
    $('rpClose').onclick = close; $('rpBack').onclick = () => { if (busy) return; stop(); view = 'orders'; job = null; render(); };
    ov.addEventListener('click', onClick); ov.addEventListener('input', onInput);
  }
  function open() { if (!ov) build(); ov.hidden = false; document.body.classList.add('rp-open'); view = job ? 'bench' : 'orders'; render(); sfx('tick'); }
  function close() { if (!ov) return; ov.hidden = true; document.body.classList.remove('rp-open'); stop(); save(); }
  function head() {
    $('rpCoins').textContent = money(st.coins); $('rpRank').textContent = '⭐ ' + rankName() + ' · заказов: ' + doneCount() + '/' + R.ORDERS.length;
    $('rpBack').hidden = view !== 'bench';
  }

  // ---------- список заказов ----------
  function ordersView() {
    let h = '<p class="rp-intro">Приносят сломанные приборы. Выслушай клиента, осмотри прибор, вскрой корпус и найди неисправную деталь мультиметром. Заменишь не то — потратишь деньги из заработка.</p>';
    [1, 2, 3, 4].forEach((tier) => {
      const need = TIER_NEED[tier], locked = doneCount() < need, list = R.ORDERS.filter((o) => R.DEVICES[o.dev].tier === tier);
      h += `<h3 class="rp-tier">${['', 'Простые приборы', 'Моторчики и диоды', 'Схемы с транзистором', 'Сложные устройства'][tier]}${locked ? ` <span class="rp-lock">🔒 нужно заказов: ${need}</span>` : ''}</h3><div class="rp-orders">`;
      list.forEach((o, k) => {
        const d = R.DEVICES[o.dev], c = R.CLIENTS[(R.ORDERS.indexOf(o)) % R.CLIENTS.length], dn = st.done[o.id];
        h += `<div class="rp-order${locked ? ' locked' : ''}${dn ? ' done' : ''}"><div class="rp-who">${c[1]}</div><div class="rp-ob"><b>${esc(o.title)}</b><small>${d.icon} ${esc(d.name)} · ${esc(c[0])}</small><p>«${esc(o.say)}»</p><div class="rp-pay">${money(o.pay)} ${dn ? '<span class="rp-st">' + '★'.repeat(dn.stars) + '☆'.repeat(3 - dn.stars) + '</span>' : ''}${o.faults.length > 1 ? ' · <span class="rp-two">несколько поломок</span>' : ''}</div></div><button class="btn inline" data-act="take" data-id="${o.id}" ${locked ? 'disabled' : ''}>${dn ? 'Ещё раз' : 'Взять'}</button></div>`;
      });
      h += '</div>';
    });
    return h;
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
    dev = R.DEVICES[o.dev]; job = R.makeJob(o); caseOpen = false; board = 0; mode = 'V'; blackSel = false; probe = { red: null, black: null }; first = null; reading = null; popup = null; logs = []; ang = {};
    msg = 'Клиент: «' + o.say + '»'; (dev.env || []).forEach((e) => { job.env[e.item] = { [e.prop]: e.val }; });
    view = 'bench'; simNow(); render(); sfx('ok'); startLoop();
  }

  const benchOutside = () => {
    const c = (idx) => R.compOf(dev, job, idx, res);
    let o = '';
    dev.outside.forEach((p, k) => {
      const t = dtype(p.i), cc = c(p.i), x = 60 + k * 0, y = 0;
      if (t === 'led' || t === 'lamp') {
        const col = (window.Solver.LED_COLORS[(job.props[p.i] || {}).color || dev.items[p.i][1].color] || { hex: '#ffd166' }).hex, b = Math.min(1, cc.brightness || 0);
        o += `<g transform="translate(190 ${72 + k * 0})"><circle r="${34 + 22 * b}" fill="${col}" opacity="${(0.55 * b).toFixed(2)}" class="rp-glow" data-b="${b.toFixed(2)}"/><circle r="22" fill="${b > 0.05 ? col : '#2b2f38'}" stroke="#0e0f13" stroke-width="3"/><path d="M-10-10Q-8-17 0-18" stroke="#fff" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/></g>`;
      } else if (t === 'motor') {
        const bl = Array.from({ length: 4 }, (_, i) => `<path transform="rotate(${i * 90})" d="M0 0C6-8 24-30 12-38C-2-42-12-20 0 0Z" fill="#7c8da8" stroke="#3f4a5e"/>`).join('');
        o += `<g transform="translate(190 82)"><circle r="52" fill="#171b24" stroke="#4a5368" stroke-width="5"/><g class="rp-fan" data-s="${(cc.speed || 0).toFixed(3)}" data-k="${p.i}">${bl}</g><circle r="8" fill="#d0d6e2" stroke="#3f4a5e"/></g>`;
      } else if (t === 'buzzer') {
        const on = !!cc.on;
        o += `<g transform="translate(190 80)"><circle r="30" fill="#23262e" stroke="#0e0f13" stroke-width="3"/><circle r="6" fill="#0e0f13"/>${on ? '<circle r="40" class="rp-wave" fill="none" stroke="#9bd6ff" stroke-width="3"/><circle r="40" class="rp-wave w2" fill="none" stroke="#9bd6ff" stroke-width="3"/>' : ''}</g>`;
      } else if (t === 'voltmeter') {
        const v = job.powered ? Math.abs(cc.v || 0) : 0;
        o += `<g transform="translate(190 80)"><rect x="-70" y="-30" width="140" height="60" rx="8" fill="#1c2b1f" stroke="#0e0f13" stroke-width="3"/><text y="12" text-anchor="middle" font-size="32" font-family="monospace" fill="#8cf59a">${v.toFixed(2).replace('.', ',')} В</text></g>`;
      }
    });
    return o;
  };
  function exteriorSvg() {
    let sens = '';
    (dev.outside || []).forEach((p, k) => { const t = dtype(p.i); if ((t === 'ntc' || t === 'ldr') && k > 0) sens += `<g transform="translate(190 200)"><rect x="-26" y="-14" width="52" height="28" rx="14" fill="#1b1f29" stroke="#4a5368" stroke-width="2"/><circle r="8" fill="${t === 'ldr' ? '#c98a4b' : '#6b4423'}"/><text y="30" text-anchor="middle" font-size="11" fill="#cfd6e4">${t === 'ldr' ? 'датчик света' : 'датчик тепла'}</text></g>`; });
    const sw = job.powered;
    return `<svg viewBox="0 0 380 280" class="rp-ext"><defs><linearGradient id="rpcase" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dev.color}"/><stop offset="1" stop-color="#14161c"/></linearGradient></defs>
      <rect x="10" y="8" width="360" height="262" rx="28" fill="url(#rpcase)" stroke="#0e0f13" stroke-width="4"/>
      <rect x="22" y="20" width="336" height="238" rx="20" fill="#10131a" opacity=".55"/>
      <text x="190" y="256" text-anchor="middle" font-size="14" fill="#e8ecf4" opacity=".85">${dev.icon} ${esc(dev.name)}</text>
      ${caseOpen ? '' : [[36, 36], [344, 36], [36, 238], [344, 238]].map((q) => `<g transform="translate(${q[0]} ${q[1]})"><circle r="8" fill="#9aa3b5" stroke="#3a4152"/><path d="M-5 0H5" stroke="#3a4152" stroke-width="2"/></g>`).join('')}
      ${benchOutside()}${sens}
      <g data-act="pw" style="cursor:pointer" transform="translate(190 160)"><rect x="-44" y="-18" width="88" height="36" rx="18" fill="${sw ? '#1f6f4a' : '#3a3f4d'}" stroke="#0e0f13" stroke-width="3"/><circle cx="${sw ? 26 : -26}" r="13" fill="${sw ? '#4bd49a' : '#8d94a6'}" stroke="#0e0f13" stroke-width="2"/><text x="${sw ? -12 : 12}" y="5" text-anchor="middle" font-size="13" fill="#fff" font-weight="700">${sw ? 'ВКЛ' : 'ВЫКЛ'}</text></g></svg>`;
  }

  function benchView() {
    const o = job.order, fixedAll = job.faults.every((f) => f.fixed);
    let h = `<div class="rp-grid"><div class="rp-left"><div class="rp-msg">${esc(msg)}</div><div class="rp-devbox" id="rpExt">${exteriorSvg()}</div>`;
    (dev.env || []).forEach((e, k) => { const v = (job.env[e.item] || {})[e.prop]; h += `<label class="rp-env">${e.label}: <b id="rpEnv${k}">${e.fmt(v)}</b><input type="range" data-env="${k}" min="${e.min}" max="${e.max}" step="${e.step}" value="${v}"></label>`; });
    h += `<div class="rp-btns"><button class="btn inline" data-act="pw">${job.powered ? '⏻ Выключить' : '⏻ Включить'}</button><button class="btn inline" data-act="case">${caseOpen ? '🔩 Закрыть корпус' : '🔩 Открутить винты'}</button></div>`;
    h += `<div class="rp-panel"><b>Паспорт прибора</b><small>Напряжения исправного прибора (включён, относительно минуса батареи):</small><table class="rp-doc">${R.docVoltages(dev).map((d) => `<tr><td>${d.name}</td><td>${esc(d.desc)}</td><td>${d.volts.toFixed(2).replace('.', ',')} В</td></tr>`).join('')}</table></div>`;
    h += `<div class="rp-panel"><b>Проверка</b>${dev.tests.map((t) => `<div class="rp-test">▫ ${esc(t.label)}</div>`).join('')}<button class="btn primary" data-act="submit">✅ Сдать работу</button><div class="rp-sub">${money(o.pay)} − запчасти ${money(job.spent)} · зря заменено: ${job.wasted} · подсказок: ${job.hints}</div></div></div>`;
    h += '<div class="rp-right">';
    if (!caseOpen) h += '<div class="rp-closed"><div class="rp-bigicon">' + dev.icon + '</div><p>Корпус закрыт. Сначала проверь прибор снаружи: включи его и посмотри, что он делает.</p><p>Если снаружи причина не видна — откручивай винты и ищи неисправность на плате.</p><button class="btn primary" data-act="case">🔩 Открутить винты</button></div>';
    else h += boardView();
    h += `<div class="rp-panel"><b>💡 Подсказка</b> <button class="btn inline" data-act="hint">Получить (−${money(15)})</button><div class="rp-hint">${job.hintTexts ? job.hintTexts.map(esc).join('<br>') : ''}</div></div>`;
    h += '</div></div>';
    return h;
  }

  // ---------- плата ----------
  function bItems() { const out = []; dev.items.forEach((d, idx) => { if ((d[4] ? d[4].b : 0) === board) out.push(idx); }); return out; }
  function boardView() {
    let tabs = '';
    if (dev.boards.length > 1) tabs = '<div class="rp-tabs">' + dev.boards.map((n, k) => { const ok = boardOk(k); return `<button class="btn inline${k === board ? ' on' : ''}" data-act="board" data-k="${k}">${esc(n)} <span class="rp-dot ${ok === null ? '' : ok ? 'g' : 'r'}"></span></button>`; }).join('') + '<button class="btn inline" data-act="bcheck">🔍 Тест платы (−🪙 10)</button></div>';
    const mine = new Set(bItems());
    const it = (idx) => ({ id: idx + 1, type: dtype(idx), x: dev.items[idx][2], y: dev.items[idx][3], flip: false, ...(window.Solver.TYPES[dtype(idx)].defaults), ...dev.items[idx][1], ...(job.props[idx] || {}), ...(idx === dev.power ? { on: job.powered } : {}), ...(job.env[idx] || {}) });
    let svg = `<svg viewBox="0 0 940 460" class="rp-board" id="rpBoard">${EA.defsSvg()}<rect width="940" height="460" rx="14" fill="#14532d"/><rect x="8" y="8" width="924" height="444" rx="10" fill="none" stroke="#2d8a4f" stroke-dasharray="6 5"/>`;
    for (let x = 30; x < 920; x += 30) for (let y = 30; y < 450; y += 30) svg += `<circle cx="${x}" cy="${y}" r="1.3" fill="#2d8a4f" opacity=".6"/>`;
    // дорожки
    const wire = (w) => {
      const a = it(w[0]), b = it(w[2]); const A = EA.pinPos(a, w[1]), B = EA.pinPos(b, w[3]);
      const ma = mine.has(w[0]), mb = mine.has(w[2]);
      if (!ma && !mb) return '';
      if (ma && mb) { const my = Math.max(A.y, B.y) + 46 + ((w[0] * 7 + w[2] * 5) % 4) * 9; return `<path d="M${A.x} ${A.y}L${A.x} ${my}L${B.x} ${my}L${B.x} ${B.y}" fill="none" stroke="#e0a43a" stroke-width="5" stroke-linejoin="round" opacity=".92"/>`; }
      const P = ma ? A : B, to = ma ? w[2] : w[0];
      return `<path d="M${P.x} ${P.y}L${P.x} ${P.y + 38}" stroke="#e0a43a" stroke-width="5"/><text x="${P.x + 6}" y="${P.y + 52}" font-size="11" fill="#ffe9a8">→ ${esc(dev.boards[(dev.items[to][4] ? dev.items[to][4].b : 0)])}</text>`;
    };
    dev.wires.forEach((w) => { svg += wire(w); });
    bItems().forEach((idx) => {
      const p = it(idx), f = R.activeFault(job, idx);
      let c = R.compOf(dev, job, idx, res); c = { ...c };
      if (f && f.clue === 'burnt') c.burnt = true;
      let g = EA.partG({ ...p, ref: refOf(idx) }, c);
      if (f && f.clue === 'cracked') g += `<path transform="translate(${p.x} ${p.y})" d="M-14-12L-4-2L-12 4L2 14" stroke="#fff" stroke-width="2" fill="none" opacity=".8"/>`;
      if (f && f.clue === 'oxid') g += `<g transform="translate(${p.x} ${p.y})" fill="#5dd6a8" opacity=".85"><circle cx="-8" cy="-6" r="3"/><circle cx="6" cy="4" r="4"/><circle cx="-2" cy="9" r="2.5"/><circle cx="10" cy="-8" r="2"/></g>`;
      if (f && f.clue === 'bulged') g += `<g transform="translate(${p.x} ${p.y})"><ellipse cx="0" cy="-12" rx="9" ry="5" fill="#b9885a" opacity=".9"/></g>`;
      svg += `<g class="rp-part" data-act="part" data-i="${idx}" style="cursor:pointer">${g}<rect x="${p.x - 40}" y="${p.y - 34}" width="80" height="68" fill="transparent"/><text x="${p.x}" y="${p.y + 52}" text-anchor="middle" font-size="13" font-weight="700" fill="#fff">${refOf(idx)}</text></g>`;
      for (let i = 0; i < pinCount(idx); i++) {
        const P = EA.pinPos(p, i), isR = probe.red && probe.red[0] === idx && probe.red[1] === i, isB = probe.black && probe.black[0] === idx && probe.black[1] === i, isF = first && first[0] === idx && first[1] === i;
        svg += `<circle class="rp-pin${isR || isF ? ' red' : ''}${isB ? ' blk' : ''}" data-act="pin" data-i="${idx}" data-p="${i}" cx="${P.x}" cy="${P.y}" r="${isR || isB || isF ? 10 : 8}"/>`;
      }
    });
    (dev.tp || []).forEach(([idx, pin, name]) => { if (!mine.has(idx)) return; const P = EA.pinPos(it(idx), pin); svg += `<g pointer-events="none"><circle cx="${P.x}" cy="${P.y}" r="13" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="3 3"/><text x="${P.x + 14}" y="${P.y - 12}" font-size="12" font-weight="700" fill="#fff">${name}</text></g>`; });
    svg += '</svg>';
    // мультиметр
    const rd = reading ? reading.text : '— — —';
    const meter = `<div class="rp-meter"><div class="rp-lcd${reading && reading.beep ? ' beep' : ''}">${esc(rd)}</div><div class="rp-mbtns"><button class="btn inline${mode === 'V' ? ' on' : ''}" data-act="mode" data-m="V">V напряжение</button><button class="btn inline${mode === 'R' ? ' on' : ''}" data-act="mode" data-m="R">Ω сопротивление</button>${mode === 'V' ? `<label class="rp-chk"><input type="checkbox" data-blk ${blackSel ? 'checked' : ''}> чёрный щуп выбирать вручную</label>` : ''}</div><small>${mode === 'V' ? (blackSel ? 'Кликни точку для красного щупа, затем для чёрного.' : 'Красный щуп — клик по выводу детали. Чёрный — на минусе батареи.') : 'Омметр: прибор должен быть выключен. Кликни два вывода: сначала красный, затем чёрный. Писк = цепь целая.'}</small></div>`;
    const log = logs.length ? '<div class="rp-log">' + logs.slice(-4).map((l) => '<div>' + esc(l) + '</div>').join('') + '</div>' : '';
    let pop = '';
    if (popup !== null) pop = partPopup(popup);
    return tabs + '<div class="rp-boardwrap">' + svg + '</div>' + meter + log + pop;
  }
  // диагностика платы: показывает, исправна ли плата (стоит денег)
  function boardOk(k) {
    if (!job.checked || !job.checked[k]) return null;
    return !job.faults.some((f) => !f.fixed && (dev.items[f.i][4] ? dev.items[f.i][4].b : 0) === k);
  }
  function partPopup(idx) {
    const f = R.activeFault(job, idx), cur = { ...R.nominal(dev, idx), ...(job.props[idx] || {}) };
    const clues = { burnt: 'Корпус почернел, пахнет гарью.', cracked: 'На корпусе трещина.', oxid: 'Выводы покрыты зелёным налётом.', bulged: 'Корпус вздулся.', none: 'Внешне деталь выглядит нормально.' };
    const info = idx === dev.power ? 'Кнопка питания' : R.REFP[dtype(idx)] ? window.Solver.TYPES[dtype(idx)].name : '';
    const val = cur.value !== undefined ? ' · номинал ' + cur.value : '';
    let h = `<div class="rp-pop"><div class="rp-pophead"><b>${refOf(idx)}</b> · ${esc(window.Solver.TYPES[dtype(idx)].name)}${val}<button class="btn inline" data-act="popx">✕</button></div>`;
    h += `<div class="rp-svg">${EA.partSvg(dtype(idx), cur, 'real', R.compOf(dev, job, idx, res))}</div>`;
    h += `<p>${f ? esc(clues[f.clue] || clues.none) : esc(clues.none)}</p><p class="rp-small">Заменить деталь:</p><div class="rp-opts">`;
    R.options(dev, idx).forEach((o, k) => { h += `<button class="btn inline" data-act="repl" data-i="${idx}" data-k="${k}">${esc(o.label)} · ${money(o.price)}</button>`; });
    return h + '</div></div>';
  }

  // ---------- действия ----------
  function render() {
    if (!ov) return; head();
    body.innerHTML = view === 'orders' ? ordersView() : benchView();
    if (view === 'orders') stop();
  }
  function setMsg(m) { msg = m; const e = ov.querySelector('.rp-msg'); if (e) e.textContent = m; }
  function togglePower(on) {
    job.powered = on === undefined ? !job.powered : on; sfx(job.powered ? 'power' : 'off'); simNow();
    if (job.powered && !msg.startsWith('💥')) setMsg(describe());
    render();
  }
  function describe() {
    const o = [];
    dev.outside.forEach((p) => { const c = R.compOf(dev, job, p.i, res), t = dtype(p.i);
      if (t === 'led' || t === 'lamp') o.push(c.brightness > 0.35 ? 'светодиод горит' : c.brightness > 0.05 ? 'светодиод еле тлеет' : 'светодиод не горит');
      else if (t === 'motor') o.push(Math.abs(c.speed) > 0.5 ? 'вентилятор крутится' : Math.abs(c.speed) > 0.05 ? 'вентилятор вяло вращается' : 'вентилятор стоит');
      else if (t === 'buzzer') o.push(c.on ? 'зуммер пищит' : 'зуммер молчит');
      else if (t === 'voltmeter') o.push('на дисплее ' + Math.abs(c.v || 0).toFixed(2).replace('.', ',') + ' В'); });
    return 'Наблюдение: ' + o.join(', ') + '.';
  }
  function pinClick(idx, p) {
    sfx('probe');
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
    if (st.coins < opt.price && false) return;
    busy = true; popup = null; sfx('screw');
    setTimeout(() => { sfx('solder'); const el = ov.querySelector(`[data-act="part"][data-i="${idx}"]`); if (el && window.FX) { const r = el.getBoundingClientRect(); FX.sparks(r.left + r.width / 2, r.top + r.height / 2); } }, 450);
    setTimeout(() => {
      const wasPow = job.powered; job.powered = false;
      const r = R.replace(dev, job, idx, opt); simNow();
      busy = false; probe = { red: null, black: null }; first = null; reading = null;
      setMsg(r.fixed ? '🔧 Деталь ' + refOf(idx) + ' заменена. Включи прибор и проверь.' : '⚠ ' + refOf(idx) + ' была исправна — запчасть потрачена зря.');
      sfx(r.fixed ? 'ok' : 'bad'); if (wasPow) logs.push('Прибор отключён на время ремонта'); render();
    }, 1100);
    render();
  }
  function submit() {
    if (busy) return; job.powered = false;
    const t = R.runTests(dev, job);
    // проверка «под нагрузкой» может сжечь деталь
    if (t.burnt.length) { t.burnt.forEach((idx) => { if (!R.activeFault(job, idx)) job.faults.push({ i: idx, kind: 'open', clue: 'burnt', desc: refOf(idx) + ' сгорела при проверке', fixed: false, extra: true }); }); job.wasted += t.burnt.length; sfx('pop'); if (window.FX) FX.smoke(innerWidth / 2, innerHeight / 2); setMsg('💥 При проверке сгорела деталь ' + t.burnt.map(refOf.bind(null)).join(', ') + '. Причина всё ещё не устранена.'); simNow(); return render(); }
    simNow();
    const lines = t.results.map((r) => (r.ok ? '✅ ' : '❌ ') + r.label);
    if (!t.pass) { sfx('bad'); setMsg('Проверка не пройдена: ' + lines.join(' | ')); const b = ov.querySelector('.rp-devbox'); if (b) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } return render(); }
    const stars = R.orderStars(job), earn = Math.max(10, job.order.pay - job.spent - job.wasted * 5 - job.hints * 15 + (stars === 3 ? 20 : 0));
    const prev = st.done[job.order.id]; st.coins += earn; st.stats.jobs++; if (!prev || prev.stars < stars) st.done[job.order.id] = { stars };
    save(); sfx('win'); sfx('coin'); if (window.FX) { FX.confetti(); FX.float('+' + earn + ' 🪙', innerWidth / 2, innerHeight / 3); }
    if (window.Game && Game.refresh) { try { Game.refresh(true); } catch (e) { /* не критично */ } }
    view = 'done'; stop(); head();
    body.innerHTML = `<div class="rp-win"><div class="rp-bigicon">${dev.icon}</div><h2>Прибор починен!</h2><p class="rp-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</p><p>Клиент доволен. Заработано: <b>${money(earn)}</b></p><div class="rp-sub">Гонорар ${money(job.order.pay)} − запчасти ${money(job.spent)}${job.wasted ? ' − штраф за лишние замены ' + money(job.wasted * 5) : ''}${job.hints ? ' − подсказки ' + money(job.hints * 15) : ''}${stars === 3 ? ' + премия 🪙 20' : ''}</div><h3>Что было не так</h3><ul class="rp-why">${job.faults.map((f) => `<li><b>${refOf(f.i)}</b>: ${esc(f.desc)}</li>`).join('')}</ul><button class="btn primary" data-act="orders">К заказам</button></div>`;
  }
  function onClick(e) {
    const t = e.target.closest('[data-act]'); if (!t || busy && t.dataset.act !== 'x') return;
    const a = t.dataset.act;
    if (a === 'take') return takeOrder(t.dataset.id);
    if (a === 'orders') { view = 'orders'; job = null; return render(); }
    if (!job) return;
    if (a === 'pw') return togglePower();
    if (a === 'case') { caseOpen = !caseOpen; popup = null; sfx('screw'); if (caseOpen) { sfx('snap'); setMsg('Корпус открыт. Перед ремонтом лучше выключить прибор.'); } return render(); }
    if (a === 'bcheck') { job.checked = job.checked || {}; if (!job.checked[board]) { job.checked[board] = true; job.hints += 0; job.spent += 10; } sfx('beep'); const ok = boardOk(board); setMsg(ok ? '✅ Плата «' + dev.boards[board] + '» работает исправно.' : '❌ На плате «' + dev.boards[board] + '» есть неисправность.'); return render(); }
    if (a === 'board') { board = +t.dataset.k; popup = null; sfx('tick'); return render(); }
    if (a === 'mode') { mode = t.dataset.m; probe = { red: null, black: null }; first = null; reading = null; return render(); }
    if (a === 'pin') { e.stopPropagation(); return pinClick(+t.dataset.i, +t.dataset.p); }
    if (a === 'part') { popup = +t.dataset.i; sfx('tick'); return render(); }
    if (a === 'popx') { popup = null; return render(); }
    if (a === 'repl') return replacePart(+t.dataset.i, +t.dataset.k);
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
    if (!job || ov.hidden || view !== 'bench') { raf = 0; return; }
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    ov.querySelectorAll('.rp-fan').forEach((g) => { const k = g.dataset.k, s = +g.dataset.s; ang[k] = ((ang[k] || 0) + s * dt * 900) % 360; g.setAttribute('transform', 'rotate(' + ang[k].toFixed(1) + ')'); });
    ov.querySelectorAll('.rp-glow').forEach((g) => { const b = +g.dataset.b; if (b > 0.05) g.setAttribute('opacity', (0.5 * b * (0.9 + 0.1 * Math.sin(now / 90))).toFixed(2)); });
    raf = requestAnimationFrame(loop);
  }
  function startLoop() { last = 0; if (!raf) raf = requestAnimationFrame(loop); }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  // после каждого render нужно, чтобы анимация шла
  const _render = render; render = function () { _render(); if (view === 'bench') startLoop(); };

  window.Repair = { open, close, state: () => st, orders: () => R.ORDERS.length };
  const btn = $('repairBtn'); if (btn) btn.onclick = open;
})();
