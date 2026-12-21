/* Лаборатория: свободная сборка схем из выбранных деталей (номинал и количество) + мультиметр,
   щупы которого ставятся на любой вывод цепи (В, А, Ω). Работает поверх основного поля схем. */
(function () {
  'use strict';
  const EA = window.EA, S = window.Solver;
  if (!EA || !S) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sfx = (n) => { if (window.Sound) Sound.sfx(n); };
  const NUM = (v, d) => String(+v.toFixed(d === undefined ? 3 : d)).replace('.', ',');
  const fR = (r) => (r >= 1e6 ? NUM(r / 1e6) + ' МОм' : r >= 1e3 ? NUM(r / 1e3) + ' кОм' : NUM(r, 1) + ' Ом');
  const fV = (v) => { const a = Math.abs(v); return (v < 0 ? '−' : '') + (a < 1 ? NUM(a * 1000, a < 0.01 ? 2 : 1) + ' мВ' : NUM(a, 3) + ' В'); };
  const fA = (v) => { const a = Math.abs(v); return a < 1e-9 ? '0 А' : a < 1e-3 ? NUM(a * 1e6, 1) + ' мкА' : a < 1 ? NUM(a * 1000, 2) + ' мА' : NUM(a, 3) + ' А'; };

  const R_VALS = [1, 10, 22, 47, 100, 150, 220, 330, 470, 680, 1000, 2200, 4700, 10000, 22000, 47000, 100000, 1000000];
  const rl = (v) => fR(v);
  // каталог: тип → значок, свойство, варианты
  const CAT = [
    ['Источники', [['battery', '🔋', 'value', [1.5, 3, 5, 9, 12, 24], (v) => v + ' В'], ['gen', '∿', 'value', [3, 5, 12], (v) => 'амплитуда ' + v + ' В']]],
    ['Пассивные', [['resistor', '〰', 'value', R_VALS, rl], ['pot', '🎛', 'value', [1000, 10000, 100000], rl], ['capacitor', '⫴', 'value', [1, 10, 47, 100, 470, 1000], (v) => v + ' мкФ'], ['inductor', 'ʃ', 'value', [10, 100, 470], (v) => v + ' мГн'], ['ldr', '☀'], ['ntc', '🌡'], ['lamp', '💡', 'value', [45, 90, 180], (v) => v + ' Ом']]],
    ['Полупроводники', [['diode', '▶|'], ['led', '🔴', 'color', ['red', 'yellow', 'green', 'blue'], (v) => ({ red: 'красный', yellow: 'жёлтый', green: 'зелёный', blue: 'синий' }[v])], ['zener', '▶|Z', 'value', [3.3, 5.1, 9.1], (v) => v + ' В'], ['npn', 'Ⓠ'], ['nmos', 'Ⓜ'], ['opamp', '▷', 'value', [5, 9, 12], (v) => 'питание ±' + v + ' В']]],
    ['Нагрузка и управление', [['switch', '⏻'], ['motor', '🌀', 'value', [3, 5, 9, 12], (v) => v + ' В'], ['buzzer', '🔔'], ['relay', '🧲', 'value', [5, 9, 12], (v) => 'катушка ' + v + ' В'], ['ground', '⏚'], ['voltmeter', 'Ⓥ']]],
    ['Цифровые', [['gate', '&', 'kind', ['and', 'or', 'nand', 'nor', 'xor', 'not'], (v) => v.toUpperCase()], ['dff', '⎍'], ['timer555', '⏲'], ['bar', '▤'], ['seg7', '8']]],
  ];
  const find = (t) => { for (const g of CAT) for (const p of g[1]) if (p[0] === t) return p; return null; };

  // наборы: готовые схемы-заготовки, чтобы сразу замерять
  const KITS = {
    div: { name: 'Делитель напряжения', build() { const [b, r1, r2, g] = [EA.addItems('battery', { value: 9 }, 1)[0], EA.addItems('resistor', { value: 10000 }, 1)[0], EA.addItems('resistor', { value: 10000 }, 1)[0], 0]; w(b, 0, r1, 0); w(r1, 1, r2, 0); w(r2, 1, b, 1); } },
    serial: { name: '3 резистора последовательно', build() { const b = EA.addItems('battery', { value: 12 }, 1)[0], r = [100, 220, 330].map((v) => EA.addItems('resistor', { value: v }, 1)[0]); w(b, 0, r[0], 0); w(r[0], 1, r[1], 0); w(r[1], 1, r[2], 0); w(r[2], 1, b, 1); } },
    par: { name: '2 резистора параллельно', build() { const b = EA.addItems('battery', { value: 9 }, 1)[0], r1 = EA.addItems('resistor', { value: 330 }, 1)[0], r2 = EA.addItems('resistor', { value: 680 }, 1)[0]; w(b, 0, r1, 0); w(b, 0, r2, 0); w(r1, 1, b, 1); w(r2, 1, b, 1); } },
  };
  function w(a, ai, b, bi) { EA.addWireBetween(a, ai, b, bi); }

  let mdial = null, panel = null, isOpen = false, selType = 'resistor', selVal = {}, qty = 1, probeMode = true, mode = 'V', red = null, black = null, target = null, reading = null, rCache = { key: '', val: null }, lastText = '', warn = '';

  const exists = (p) => p && EA.snapshot().items.some((i) => i.id === p.id);

  // ---------- измерения ----------
  function pinVolt(sim, p) {
    if (sim.pinV) return sim.pinV(p.id, p.pin);
    return NaN;
  }
  function measure() {
    const snap = EA.snapshot(), rep = snap.report, items = snap.items;
    if (red && !exists(red)) red = null; if (black && !exists(black)) black = null; if (target && !items.some((i) => i.id === target)) target = null;
    warn = '';
    if (mode === 'V') {
      if (!red) return { text: '— — —', hint: 'Поставь красный щуп на любой вывод детали (клик по кружку вывода). Чёрный по умолчанию на «земле» схемы (минус источника).' };
      if (!rep || rep.voltage === null) return { text: '0,00 В', hint: 'В схеме нет источника питания.' };
      const vr = pinVolt(rep.sim, red), vb = black ? pinVolt(rep.sim, black) : 0;
      if (isNaN(vr) || isNaN(vb)) return { text: 'нет контакта', hint: 'Этот вывод ни к чему не подключён.' };
      const d = vr - vb;
      return { text: fV(d), v: d, hint: black ? 'Разность напряжений между красным и чёрным щупом.' : 'Напряжение относительно «земли» (минуса источника). Поставь чёрный щуп, чтобы мерить на детали.' };
    }
    if (mode === 'A') {
      if (target === null) return { text: '— — —', hint: 'Кликни на деталь: амперметр включается «в разрыв» последовательно с ней.' };
      const c = rep.sim.comps[target], it = items.find((i) => i.id === target);
      if (!c) return { text: '0 А', hint: '' };
      return { text: fA(c.i), hint: 'Ток через ' + (it.ref || S.TYPES[it.type].name) + '.' };
    }
    // сопротивление
    if (!red || !black) return { text: '— — —', hint: 'Омметр: поставь красный и чёрный щупы на два вывода. Питание в цепи должно быть отключено (разомкни выключатель или убери источник).' };
    const act = items.filter(S.isSource).reduce((a, it) => a + Math.abs((rep.sim.comps[it.id] || {}).i || 0), 0);
    if (act > 1e-6) { warn = '⚠ Цепь под напряжением! Омметр нужно подключать только к обесточенной цепи — разомкни выключатель.'; return { text: 'ОТКЛЮЧИ ПИТАНИЕ', hint: warn, bad: true }; }
    const key = JSON.stringify([items.map((i) => [i.id, i.type, i.value, i.on, i.light, i.temp, i.pos, i.color, i.kind]), snap.wires.map((x) => [x.a, x.ai, x.b, x.bi]), red, black]);
    if (rCache.key === key) return rCache.val;
    const its = items.filter((i) => !S.isSource(i)).map((i) => ({ ...i })), keep = new Set(its.map((i) => i.id));
    const wires = snap.wires.filter((x) => keep.has(x.a) && keep.has(x.b)).map((x) => ({ ...x }));
    its.push({ id: 99999, type: 'battery', value: 1, rint: 0.2, ref: 'TEST' });
    wires.push({ id: 99991, a: 99999, ai: 0, b: red.id, bi: red.pin }, { id: 99992, a: 99999, ai: 1, b: black.id, bi: black.pin });
    let val;
    if (!keep.has(red.id) || !keep.has(black.id)) val = { text: 'OL', hint: 'Обрыв: цепь между щупами не замкнута.' };
    else {
      let i = 0; try { i = Math.abs(S.solve(its, wires, {}).comps[99999].i); } catch (e) { i = 0; }
      if (i < 1e-6) val = { text: 'OL', hint: 'Обрыв (бесконечное сопротивление): цепь между щупами не замкнута.' };
      else { const r = Math.max(0, 1 / i - 0.2); val = { text: fR(r), r, beep: r < 30, hint: r < 30 ? 'Цепь целая (прозвонка пищит).' : 'Сопротивление между точками. У диодов и светодиодов показание зависит от направления.' }; }
    }
    rCache = { key, val }; return val;
  }

  // ---------- щупы на поле ----------
  function overlay() {
    if (!isOpen) return '';
    const snap = EA.snapshot(); let o = '';
    const posOf = (p) => { const it = snap.items.find((i) => i.id === p.id); return it ? EA.pinPos(it, p.pin) : null; };
    const probe = (p, col, sign) => {
      const q = p && posOf(p); if (!q) return '';
      return `<g pointer-events="none"><path d="M${q.x} ${q.y}L${q.x + 26} ${q.y - 30}" stroke="${col}" stroke-width="5" stroke-linecap="round"/><path d="M${q.x + 26} ${q.y - 30}L${q.x + 58} ${q.y - 70}" stroke="#32302e" stroke-width="9" stroke-linecap="round"/><circle cx="${q.x}" cy="${q.y}" r="9" fill="${col}" stroke="#ffffff" stroke-width="2.5"/><text x="${q.x + 62}" y="${q.y - 72}" font-size="15" font-weight="700" fill="${col}" stroke="#000000" stroke-width=".6">${sign}</text></g>`;
    };
    if (mode !== 'A') { o += probe(black, '#202020', '−'); o += probe(red, '#ff3b4e', '+'); }
    else if (target !== null) { const it = snap.items.find((i) => i.id === target); if (it) o += `<g pointer-events="none"><rect x="${it.x - 50}" y="${it.y - 36}" width="100" height="72" rx="10" fill="none" stroke="#52c5ff" stroke-width="3" stroke-dasharray="7 5"/><text x="${it.x}" y="${it.y - 42}" text-anchor="middle" font-size="13" font-weight="700" fill="#52c5ff">A</text></g>`; }
    // обновим дисплей прямо во время рисования, чтобы показания «жили»
    reading = measure(); paintLcd(); return o;
  }
  window.LabOverlay = overlay;

  function paintLcd() {
    const l = $('labLcd'); if (!l || !reading) return;
    if (window.Instruments) {
      const key = mode + '|' + mdial + '|' + reading.text + '|' + (reading.beep ? 1 : 0) + (red || black ? 1 : 0);
      if (l.dataset.key !== key) { const f = Instruments.fromText(reading.text); l.dataset.key = key; l.innerHTML = Instruments.multimeter({ mode, dial: mdial && window.MMMeter && MMMeter.modeOf(mdial) === mode ? mdial : null, num: f.num, unit: f.unit, beep: !!reading.beep, probes: !!(red || black), attrs: { V: 'data-m="V"', A: 'data-m="A"', R: 'data-m="R"' } }); if (reading.beep) sfx('beep'); }
    } else if (l.textContent !== reading.text) { l.textContent = reading.text; if (reading.beep) sfx('beep'); }
    l.classList.toggle('bad', !!reading.bad); l.classList.toggle('beep', !!reading.beep);
    const h = $('labHint'); if (h && h.textContent !== reading.hint) h.textContent = reading.hint || '';
  }

  function capture(e) {
    if (!isOpen || !probeMode || e.button > 0) return;
    const p = EA.toSvg(e), pin = EA.hitPin(p, 18), it = EA.hitItem(p);
    if (it && it.type === 'switch' && !pin) return; // выключателем можно щёлкать и во время замеров
    e.stopImmediatePropagation(); e.preventDefault();
    if (mode === 'A') { if (it) { target = it.id; sfx('probe'); EA.redraw(); } return; }
    if (!pin) return;
    sfx('probe');
    if (!red) red = pin; else if (!black) black = pin; else { red = pin; black = null; }
    if (mode === 'R' && red && black) rCache.key = '';
    EA.redraw();
  }
  function bindCapture() { $('work').addEventListener('pointerdown', capture, true); }

  // ---------- панель ----------
  function render() {
    const cur = find(selType), vals = cur && cur[2] ? cur[3] : null, key = cur && cur[2];
    const val = selVal[selType] !== undefined ? selVal[selType] : (key ? (S.TYPES[selType].defaults[key] !== undefined && vals.includes(S.TYPES[selType].defaults[key]) ? S.TYPES[selType].defaults[key] : vals[0]) : null);
    let h = '<div class="lab-head"><b>🧪 Лаборатория</b><button class="btn inline" id="labX">✕</button></div>';
    h += '<div class="lab-sec"><b>Склад деталей</b>';
    CAT.forEach(([g, list]) => { h += `<div class="lab-grp">${g}</div><div class="lab-parts">${list.map((p) => `<button class="lab-p${p[0] === selType ? ' on' : ''}" data-t="${p[0]}" title="${esc(S.TYPES[p[0]].name)}"><span>${p[1]}</span>${esc(S.TYPES[p[0]].name)}</button>`).join('')}</div>`; });
    h += `</div><div class="lab-sec lab-add"><b>${esc(S.TYPES[selType].name)}</b>`;
    if (vals) h += `<label>Номинал <select id="labVal">${vals.map((v) => `<option value="${v}"${String(v) === String(val) ? ' selected' : ''}>${esc(cur[4](v))}</option>`).join('')}</select></label>`;
    h += `<label>Количество <span class="lab-qty"><button class="btn inline" data-q="-1">−</button><b id="labQty">${qty}</b><button class="btn inline" data-q="1">+</button></span></label><button class="btn primary" id="labAdd">➕ Положить на стол</button></div>`;
    h += `<div class="lab-sec"><b>Наборы</b><div class="lab-kits">${Object.entries(KITS).map(([k, v]) => `<button class="btn inline" data-kit="${k}">${v.name}</button>`).join('')}</div><button class="btn inline" id="labClear">🧹 Очистить стол</button></div>`;
    h += `<div class="lab-sec lab-meter"><b>Мультиметр</b><div class="mm-real" id="labLcd" data-lcd>${window.Instruments ? Instruments.multimeter({ mode, num: '', unit: '', probes: !!(red || black), attrs: { V: 'data-m="V"', A: 'data-m="A"', R: 'data-m="R"' } }) : '— — —'}</div><div class="lab-modes"><button class="btn inline${mode === 'V' ? ' on' : ''}" data-m="V">V</button><button class="btn inline${mode === 'A' ? ' on' : ''}" data-m="A">A</button><button class="btn inline${mode === 'R' ? ' on' : ''}" data-m="R">Ω</button></div><div class="lab-modes"><button class="btn inline${probeMode ? ' on' : ''}" id="labProbe">${probeMode ? '🔴⚫ Режим замеров' : '✋ Режим правки'}</button><button class="btn inline" id="labReset">Снять щупы</button></div><small id="labHint"></small></div>`;
    h += '<small class="lab-note">Режим замеров: клик по выводу детали ставит щуп (красный, затем чёрный). Режим правки: перетаскивай детали и соединяй выводы проводами, как обычно. Выключатель можно щёлкать в обоих режимах.</small>';
    panel.innerHTML = h; reading = null; paintLcd(); const l = measure(); reading = l; paintLcd();
  }
  function build() {
    panel = document.createElement('div'); panel.id = 'lab'; panel.hidden = true; document.body.appendChild(panel);
    panel.addEventListener('click', (e) => {
      const dd = e.target.closest('[data-dial]');
      if (dd) { const md = MMMeter.modeOf(dd.dataset.dial); if (md === 'V' || md === 'A' || md === 'R') { mode = md; mdial = dd.dataset.dial; rCache.key = ''; probeMode = true; sfx('tick'); render(); EA.redraw(); } return; }
      const t = e.target.closest('button'); if (!t) return;
      if (t.id === 'labX') return toggle(false);
      if (t.dataset.t) { selType = t.dataset.t; render(); return; }
      if (t.dataset.q) { qty = Math.max(1, Math.min(12, qty + +t.dataset.q)); $('labQty').textContent = qty; return; }
      if (t.id === 'labAdd') {
        const p = find(selType), props = {};
        if (p && p[2]) { const raw = $('labVal').value; props[p[2]] = p[2] === 'color' || p[2] === 'kind' ? raw : +raw; }
        EA.addItems(selType, props, qty); probeMode = false; sfx('snap'); if (window.FX) { const r = $('work').getBoundingClientRect(); FX.sparks(r.left + r.width / 2, r.top + r.height / 2); } render(); return;
      }
      if (t.dataset.kit) { KITS[t.dataset.kit].build(); sfx('ok'); render(); return; }
      if (t.id === 'labClear') { EA.clearAll(); red = black = target = null; sfx('off'); render(); return; }
      if (t.dataset.m) { mode = t.dataset.m; mdial = null; rCache.key = ''; probeMode = true; render(); EA.redraw(); return; }
      if (t.id === 'labProbe') { probeMode = !probeMode; render(); return; }
      if (t.id === 'labReset') { red = black = target = null; render(); EA.redraw(); return; }
    });
    panel.addEventListener('change', (e) => { if (e.target.id === 'labVal') selVal[selType] = e.target.value; });
  }
  function toggle(on) {
    if (!panel) build();
    isOpen = on === undefined ? !isOpen : on; panel.hidden = !isOpen; document.body.classList.toggle('lab-open', isOpen);
    if (isOpen) { render(); sfx('ok'); } sfx(isOpen ? 'tick' : 'off'); EA.redraw();
  }
  bindCapture();
  window.Lab = { open: () => toggle(true), toggle };
  const b = $('labBtn'); if (b) b.onclick = () => toggle();
})();
