/* Справочник: компоненты, чтение схем, маркировка и калькуляторы, проверка знаний, прогресс. */
(function () {
  'use strict';
  const D = window.LibData, Q = window.LibQuiz, AN = window.LibAnim, EX = window.LibExtra || { GROUP: '', ITEMS: [] }, HK = window.LibHacks || { GROUP: '', ITEMS: [] };
  // «детали из приборов» живут в том же списке, но в отдельной группе и со своими картинками
  const GROUPS = D.GROUPS.concat(EX.ITEMS.length ? [EX.GROUP] : [], HK.ITEMS.length ? [HK.GROUP] : []);
  const ALLC = D.COMPONENTS.concat(EX.ITEMS.map((x) => Object.assign({}, x, { group: D.GROUPS.length, lessons: [], ex: null, anim: x.type, extra: true }))).concat(HK.ITEMS.map((x) => Object.assign({}, x, { group: D.GROUPS.length + (EX.ITEMS.length ? 1 : 0), lessons: [], ex: null, anim: x.type, extra: true })));
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fnum = (v, d = 3) => { if (!isFinite(v)) return '—'; const a = Math.abs(v); const p = a >= 100 ? 1 : a >= 10 ? 2 : d; return String(+v.toPrecision(p + (a >= 100 ? 2 : 0))).replace('.', ','); };
  const fR = (r) => (r >= 1e6 ? fnum(r / 1e6) + ' МΩ' : r >= 1e3 ? fnum(r / 1e3) + ' кΩ' : fnum(r) + ' Ω');
  const fC = (c) => (c >= 1e-6 ? fnum(c * 1e6) + ' мкФ' : c >= 1e-9 ? fnum(c * 1e9) + ' нФ' : fnum(c * 1e12) + ' пФ');
  const NAMES = {}; // type → русское имя
  const QK = 'ea_quiz_v1';
  let quiz = { topics: {}, exam: null, tries: {} };
  try { const q = JSON.parse(localStorage.getItem(QK)); if (q && typeof q === 'object') quiz = { topics: q.topics || {}, exam: q.exam || null, tries: q.tries || {} }; } catch (e) { /* первый запуск */ }
  const saveQuiz = () => { try { localStorage.setItem(QK, JSON.stringify(quiz)); } catch (e) { /* не критично */ } };

  let overlay = null, body = null, tab = 'comp', cur = null, anim = null, raf = 0, last = 0, search = '';

  function stopAnim() { if (anim && anim.stop) anim.stop(); anim = null; cancelAnimationFrame(raf); raf = 0; }
  function loop(now) {
    if (!anim) return;
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    try { anim.tick(dt, now); } catch (e) { /* анимация не должна ломать окно */ }
    raf = requestAnimationFrame(loop);
  }
  function startAnim(host, comp, host2) {
    stopAnim();
    const list = [];
    const f = AN.A[comp.anim]; if (f && host) list.push(f(host, comp));
    const st = window.LibStory && window.LibStory.STORY[comp.type], f2 = st && st.anim2 && AN.A[st.anim2];
    if (f2 && host2) list.push(f2(host2, comp));
    if (!list.length) return;
    anim = { tick(dt, now) { list.forEach((a) => { try { a.tick(dt, now); } catch (e) { /* ignore */ } }); }, stop() { list.forEach((a) => a.stop && a.stop()); } };
    last = 0; raf = requestAnimationFrame(loop);
  }
  function storyHtml(comp) {
    const st = window.LibStory && window.LibStory.STORY[comp.type];
    if (!st) return { mid: '', end: '' };
    const mid = `<div class="sec story-an"><b>💡 Аналогия: ${esc(st.analogy.title)}</b><p>${esc(st.analogy.text)}</p>${st.anim2 ? '<div id="libAnim2"></div>' : ''}</div>`;
    const end = `<div class="sec story-hist"><b>📜 Как это появилось</b><ol class="tl">${st.history.map((h) => `<li><span>${esc(h[0])}</span>${esc(h[1])}</li>`).join('')}</ol></div>
      <div class="sec story-facts"><b>✨ Интересные факты</b><ul>${st.facts.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>
      <div class="sec story-quirks"><b>🔧 Особенности работы</b><ul>${st.quirks.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>`;
    return { mid, end };
  }

  // ---------- каркас ----------
  function build() {
    overlay = document.createElement('div'); overlay.id = 'lib'; overlay.hidden = true;
    overlay.innerHTML = `<div class="lib-box"><div class="lib-head"><h2>📚 Справочник</h2><nav class="lib-tabs">
      <button data-t="comp">Компоненты</button><button data-t="read">Как читать схемы</button><button data-t="mark">Маркировка и расчёты</button><button data-t="quiz">Проверка знаний</button><button data-t="prog">Мой прогресс</button></nav>
      <button class="btn inline" id="libClose">✕ Закрыть</button></div><div class="lib-body" id="libBody"></div></div>`;
    document.body.appendChild(overlay);
    body = overlay.querySelector('#libBody');
    overlay.querySelectorAll('.lib-tabs button').forEach((b) => { b.onclick = () => go(b.dataset.t); });
    $('libClose').onclick = close;
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !overlay.hidden) close(); });
  }
  function open(t, type) { if (!overlay) build(); overlay.hidden = false; if (type) cur = type; go(t || tab); }
  function close() { stopAnim(); if (overlay) overlay.hidden = true; }
  function go(t) {
    tab = t; stopAnim();
    overlay.querySelectorAll('.lib-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.t === t));
    body.scrollTop = 0;
    ({ comp: viewComp, read: viewRead, mark: viewMark, quiz: viewQuiz, prog: viewProg }[t])();
  }

  // ---------- компоненты ----------
  const partStates = {
    led: [{ type: 'led', color: 'red' }, { on: true, brightness: 0.9 }], motor: [{}, { speed: 0.7, dir: 1 }], buzzer: [{}, { sound: 1, on: true }],
    relay: [{}, { on: true, active: true }], seg7: [{}, { segs: [1, 1, 0, 1, 1, 0, 1], on: true }], bar: [{}, { level: 5, on: true, segs: [1, 1, 1, 1, 1, 0, 0, 0] }],
  };
  function partCard(comp) {
    if (comp.extra) return `<div class="pics"><figure>${comp.schematic}<figcaption>Условное обозначение на схеме</figcaption></figure><figure>${comp.real}<figcaption>Как выглядит в жизни</figcaption></figure></div>`;
    const st = partStates[comp.type], svg = (m, c) => window.EA.partSvg(comp.type, st ? st[0] : {}, m, c);
    return `<div class="pics"><figure>${svg('schematic', st && st[1])}<figcaption>Условное обозначение на схеме</figcaption></figure><figure>${svg('real', st && st[1])}<figcaption>Как выглядит в жизни</figcaption></figure></div>`;
  }
  function viewComp() {
    const q = search.trim().toLowerCase();
    const list = GROUPS.map((g, gi) => {
      const items = ALLC.filter((c) => c.group === gi && (!q || (NAMES[c.type] || '').toLowerCase().includes(q) || c.what.toLowerCase().includes(q)));
      return items.length ? `<h4>${esc(g)}</h4>` + items.map((c) => `<button class="li${cur === c.type ? ' active' : ''}" data-c="${c.type}">${esc(NAMES[c.type])}</button>`).join('') : '';
    }).join('') || '<p class="muted">Ничего не найдено</p>';
    body.innerHTML = `<div class="lib-cols"><aside class="lib-list"><input id="libSearch" placeholder="Поиск детали…" value="${esc(search)}">${list}</aside><section class="lib-main" id="libMain"></section></div>`;
    $('libSearch').oninput = (e) => { search = e.target.value; const p = e.target.selectionStart; viewComp(); const s = $('libSearch'); s.focus(); s.setSelectionRange(p, p); };
    body.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { cur = b.dataset.c; viewComp(); }; });
    if (!cur) cur = ALLC[0].type;
    const comp = ALLC.find((c) => c.type === cur) || ALLC[0];
    const lessonsHtml = comp.lessons.length ? `<div class="chips">Уроки: ${comp.lessons.map((id) => `<button class="chip" data-l="${id}">№${id}</button>`).join('')}</div>` : '';
    const pins = comp.extra ? comp.pins : window.Solver.TYPES[comp.type].pins;
    const story = storyHtml(comp);
    $('libMain').innerHTML = `<h3>${esc(NAMES[comp.type])}</h3>${partCard(comp)}
      <div class="sec"><b>${comp.hack ? 'В чём суть.' : 'Что это.'}</b> ${esc(comp.what)}</div><div class="sec"><b>${comp.hack ? 'Почему это важно.' : 'Зачем нужно.'}</b> ${esc(comp.why)}</div>
      <div class="sec"><b>${comp.hack ? 'Как делать.' : 'Как работает.'}</b> ${esc(comp.how)}</div>
      ${story.mid}
      ${comp.hack ? '' : '<h4>Попробуй сам</h4><div id="libAnim"></div>'}
      ${story.end}
      <div class="sec"><b>${comp.hack ? 'Что понадобится.' : 'Какие бывают.'}</b><ul>${comp.kinds.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>
      <div class="sec"><b>${comp.hack ? 'Как проверить.' : 'Как читать маркировку и выбирать.'}</b> ${esc(comp.read)}</div>
      ${comp.hack ? '' : `<div class="sec"><b>Выводы.</b> ${pins.map((p) => `<span class="pin">${esc(p)}</span>`).join(' ')}</div>`}
      <div class="sec bad"><b>Частые ошибки.</b><ul>${comp.mistakes.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>
      ${comp.extra && !comp.hack ? `<div class="sec"><b>Где встречается.</b> ${comp.apps.map(esc).join(', ')}. Отдельной детали в симуляторе нет: эти компоненты ты увидишь в приборах режима «Мастерская».</div>` : ''}<div class="sec rule"><b>Запомни.</b> ${esc(comp.rule)}</div>
      <div class="actions">${comp.ex ? '<button class="btn primary inline" id="libShow">▶ Показать в симуляторе</button>' : comp.extra ? '<button class="btn primary inline" id="libWork">🔧 Открыть Мастерскую</button>' : '<span class="muted">Отдельной готовой схемы нет: найди деталь на палитре слева и собери свою.</span>'}${lessonsHtml}</div>`;
    startAnim($('libAnim'), comp, $('libAnim2'));
    if (comp.extra && $('libWork')) $('libWork').onclick = () => { close(); const b = document.getElementById('repairBtn'); if (b) b.click(); };
    if (comp.ex) $('libShow').onclick = () => { close(); window.EA.loadExample(comp.ex); };
    body.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => { close(); window.EA.gotoLesson(+b.dataset.l); }; });
    const act = body.querySelector('.li.active'); if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest' });
  }

  // ---------- как читать схемы ----------
  function viewRead() {
    const legend = D.COMPONENTS.map((c) => `<div class="lg"><div class="mini">${window.EA.partSvg(c.type, (partStates[c.type] || [{}])[0], 'schematic')}</div><span>${esc(NAMES[c.type])}</span></div>`).join('');
    body.innerHTML = `<div class="lib-page"><h3>Как читать и строить схемы</h3>${D.GUIDE.map((g) => `<div class="sec"><b>${esc(g.title)}</b><ul>${g.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}
      <h4>Условные обозначения</h4><div class="legend">${legend}</div>
      <h4>Словарь терминов</h4><dl class="gloss">${D.GLOSSARY.reduce((a, v, i) => (i % 2 ? a : a.concat([[v, D.GLOSSARY[i + 1]]])), []).map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl></div>`;
  }

  // ---------- маркировка и калькуляторы ----------
  const COL = [['чёрный', '#111111', 0, 1, null], ['коричневый', '#7a4a21', 1, 10, 1], ['красный', '#dd3333', 2, 100, 2], ['оранжевый', '#f08a24', 3, 1e3, null], ['жёлтый', '#f2d024', 4, 1e4, null], ['зелёный', '#2e9e4f', 5, 1e5, 0.5], ['синий', '#2f6fdb', 6, 1e6, 0.25], ['фиолетовый', '#8b44c9', 7, 1e7, 0.1], ['серый', '#888888', 8, 1e8, null], ['белый', '#eeeeee', 9, 1e9, null], ['золотой', '#c9a227', null, 0.1, 5], ['серебряный', '#c0c0c0', null, 0.01, 10]];
  const opt = (i0, filt, sel) => COL.map((c, i) => filt(c) ? `<option value="${i}"${i === sel ? ' selected' : ''}>${c[0]}</option>` : '').join('');
  const num = (id, label, v, extra = '') => `<label class="f"><span>${label}</span><input id="${id}" type="number" step="any" value="${v}" ${extra}></label>`;
  const val = (id) => parseFloat($(id).value.replace(',', '.'));

  function viewMark() {
    body.innerHTML = `<div class="lib-page"><h3>Маркировка и калькуляторы</h3>
      <div class="card"><h4>Цветовой код резистора</h4><div class="seg"><button class="btn inline active" data-n="4">4 полосы</button><button class="btn inline" data-n="5">5 полос</button></div>
        <div id="rbox"></div></div>
      <div class="card"><h4>Резистор → цветные полосы</h4><div class="calc">${num('rv', 'Сопротивление, Ω', 4700)}<button class="btn inline" id="rvGo">Показать полосы</button></div><div id="rvOut" class="out"></div></div>
      <div class="card"><h4>Код конденсатора (три цифры)</h4><div class="calc">${num('cc', 'Код (например 104)', 104, 'step="1"')}</div><div id="ccOut" class="out"></div><p class="muted">Первые две цифры — число, третья — сколько нулей дописать, результат в пикофарадах. 104 → 10 и 4 нуля = 100 000 пФ = 100 нФ. 472 → 4700 пФ = 4,7 нФ. Запись «4n7» означает 4,7 нФ, «.1» или «u1» — 0,1 мкФ.</p></div>
      <div class="card"><h4>SMD-резисторы</h4><div class="calc">${num('smd', 'Код (например 472, 1001, 4R7)', '472', 'type="text"')}</div><div id="smdOut" class="out"></div></div>
      <div class="card"><h4>Закон Ома и мощность</h4><div class="calc">${num('oU', 'U, В', 9)}${num('oR', 'R, Ω', 330)}</div><div id="oOut" class="out"></div></div>
      <div class="card"><h4>Резистор для светодиода</h4><div class="calc">${num('lU', 'Питание, В', 9)}${num('lV', 'Uпрямое, В', 2)}${num('lI', 'Ток, мА', 15)}</div><div id="lOut" class="out"></div></div>
      <div class="card"><h4>Делитель напряжения</h4><div class="calc">${num('dU', 'Uвх, В', 9)}${num('d1', 'R1, Ω', 10000)}${num('d2', 'R2, Ω', 5000)}</div><div id="dOut" class="out"></div></div>
      <div class="card"><h4>RC-цепочка</h4><div class="calc">${num('tR', 'R, Ω', 10000)}${num('tC', 'C, мкФ', 10)}</div><div id="tOut" class="out"></div></div>
      <div class="card"><h4>Таймер 555 (мультивибратор)</h4><div class="calc">${num('fa', 'R1, Ω', 1000)}${num('fb', 'R2, Ω', 10000)}${num('fc', 'C, мкФ', 10)}</div><div id="fOut" class="out"></div></div>
      <div class="card"><h4>Приставки единиц</h4><table class="tbl"><tr><th>Название</th><th>Пишут</th><th>Множитель</th></tr>${D.DEC_PREFIX.map((p) => `<tr><td>${p[0]}</td><td>${p[1]}</td><td>${p[2]}</td></tr>`).join('')}</table><p class="muted">1 кΩ = 1000 Ω; 1 мА = 0,001 А; 1 мкФ = 1000 нФ = 1 000 000 пФ.</p></div>
      <div class="card"><h4>Цвета светодиодов</h4><table class="tbl"><tr><th>Цвет</th><th>Падение напряжения</th></tr>${Object.values(window.Solver.LED_COLORS).map((c) => `<tr><td><i class="dot" style="background:${c.hex}"></i> ${c.name}</td><td>≈ ${String(c.vf).replace('.', ',')} В</td></tr>`).join('')}</table></div></div>`;
    let nb = 4;
    const sel = { 4: [2, 0, 2, 1], 5: [4, 1, 0, 1, 1] }; // старт: 4.7кΩ ±... упрощённо
    const dbands = { 4: [4, 7, 2, 10], 5: [4, 7, 0, 1, 1] };
    function rend() {
      const b = dbands[nb];
      const digitsN = nb - 2;
      const rows = [];
      for (let k = 0; k < digitsN; k++) rows.push(`<label class="f"><span>Цифра ${k + 1}</span><select data-k="${k}">${opt(0, (c) => c[2] !== null && !(k === 0 && c[2] === 0), b[k])}</select></label>`);
      rows.push(`<label class="f"><span>Множитель</span><select data-k="${digitsN}">${opt(0, () => true, b[digitsN])}</select></label>`);
      rows.push(`<label class="f"><span>Допуск</span><select data-k="${digitsN + 1}">${opt(0, (c) => c[4] !== null, b[digitsN + 1])}</select></label>`);
      $('rbox').innerHTML = `<div class="calc">${rows.join('')}</div><svg viewBox="0 0 260 60" class="rsvg"><path d="M0 30H40M220 30H260" stroke="#aaaabb" stroke-width="4"/><rect x="40" y="10" width="180" height="40" rx="16" fill="#e8d9b0" stroke="#b9a878"/>${b.map((ci, k) => `<rect data-b="${k}" x="${62 + k * 24 + (k === b.length - 1 ? 14 : 0)}" y="10" width="9" height="40" fill="${COL[ci][1]}"/>`).join('')}</svg><div class="out" id="rbOut"></div>`;
      $('rbox').querySelectorAll('select').forEach((s) => { s.onchange = () => { b[+s.dataset.k] = +s.value; upd(); }; });
      upd();
      function upd() {
        $('rbox').querySelectorAll('[data-b]').forEach((r) => { r.setAttribute('fill', COL[b[+r.dataset.b]][1]); });
        let n = 0; for (let k = 0; k < digitsN; k++) n = n * 10 + (COL[b[k]][2] || 0);
        const R = n * COL[b[digitsN]][3], tol = COL[b[digitsN + 1]][4];
        $('rbOut').textContent = `${fR(R)} ±${String(tol).replace('.', ',')}%`;
      }
    }
    body.querySelectorAll('.seg [data-n]').forEach((x) => { x.onclick = () => { nb = +x.dataset.n; body.querySelectorAll('.seg [data-n]').forEach((y) => y.classList.toggle('active', y === x)); rend(); }; });
    rend();
    $('rvGo').onclick = () => {
      const R = val('rv'); if (!(R > 0)) { $('rvOut').textContent = 'Введи положительное число.'; return; }
      let e = Math.floor(Math.log10(R)) - 1; let n = Math.round(R / Math.pow(10, e)); if (n >= 100) { n = Math.round(n / 10); e += 1; }
      const mul = COL.findIndex((c) => c[3] === Math.pow(10, e) && c[3] <= 1e9 && c[3] >= 0.01);
      if (mul < 0 || e < -2) { $('rvOut').textContent = 'Такой номинал за пределами таблицы цветов.'; return; }
      const d1 = COL.findIndex((c) => c[2] === Math.floor(n / 10)), d2 = COL.findIndex((c) => c[2] === n % 10);
      $('rvOut').innerHTML = [d1, d2, mul].map((i) => `<span class="cb"><i style="background:${COL[i][1]}"></i>${COL[i][0]}</span>`).join('') + ` + допуск (золотой — 5%, серебряный — 10%)`;
    };
    const set = (id, fn) => { const run = () => { try { $(id).innerHTML = fn(); } catch (e) { $(id).textContent = ''; } }; body.querySelectorAll(`#${id}`).forEach(() => {}); return run; };
    const bind = (ids, out, fn) => { const run = () => { let t; try { t = fn(); } catch (e) { t = ''; } $(out).innerHTML = t; }; ids.forEach((i) => { $(i).oninput = run; }); run(); };
    bind(['cc'], 'ccOut', () => { const t = String(Math.round(val('cc'))).padStart(3, '0'); if (!/^\d{3}$/.test(t)) return 'Нужен трёхзначный код.'; const pf = parseInt(t.slice(0, 2), 10) * Math.pow(10, +t[2]); return `${fC(pf * 1e-12)} (${fnum(pf)} пФ)`; });
    bind(['smd'], 'smdOut', () => {
      const t = $('smd').value.trim().toUpperCase(); let R;
      if (/^\d{3,4}$/.test(t)) R = parseInt(t.slice(0, -1), 10) * Math.pow(10, +t.slice(-1)); else if (/^\d*R\d+$/.test(t)) R = parseFloat(t.replace('R', '.')); else return 'Формат: три или четыре цифры (последняя — число нулей) или буква R как запятая (4R7 = 4,7 Ω).';
      return fR(R);
    });
    bind(['oU', 'oR'], 'oOut', () => { const U = val('oU'), R = val('oR'), I = U / R; return `I = ${fnum(I * 1000)} мА;  P = ${fnum(U * I * 1000)} мВт.${U * I > 0.25 ? ' <b class="warn">Больше 0,25 Вт: нужен мощный резистор.</b>' : ''}`; });
    bind(['lU', 'lV', 'lI'], 'lOut', () => { const U = val('lU'), V = val('lV'), I = val('lI') / 1000; if (U <= V) return 'Питание должно быть выше напряжения светодиода.'; const R = (U - V) / I, std = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82]; let best = null; for (let e = 0; e <= 6; e++) for (const s of std) { const r = s * Math.pow(10, e); if (r >= R && (best === null || r < best)) best = r; } return `R = (U − Uпр) / I = ${fR(R)}. Ближайший стандартный номинал вверх: ${fR(best)} (мощность на нём ${fnum((U - V) * I * 1000)} мВт).`; });
    bind(['dU', 'd1', 'd2'], 'dOut', () => { const U = val('dU'), a = val('d1'), b = val('d2'); return `Uвых = U · R2 / (R1 + R2) = ${fnum(U * b / (a + b))} В; ток делителя ${fnum(U / (a + b) * 1000)} мА.`; });
    bind(['tR', 'tC'], 'tOut', () => { const R = val('tR'), C = val('tC') * 1e-6, t = R * C; return `τ = R · C = ${fnum(t)} с. До 63% заряд за ${fnum(t)} с, до 99% — за ${fnum(5 * t)} с.`; });
    bind(['fa', 'fb', 'fc'], 'fOut', () => { const a = val('fa'), b = val('fb'), C = val('fc') * 1e-6, f = 1.44 / ((a + 2 * b) * C); return `f ≈ ${fnum(f)} Гц (период ${fnum(1000 / f)} мс), скважность ${fnum((a + b) / (a + 2 * b) * 100)}%.`; });
    void set;
  }

  // ---------- проверка знаний ----------
  let run = null;
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function viewQuiz() {
    run = null;
    const ex = quiz.exam;
    body.innerHTML = `<div class="lib-page"><h3>Проверка знаний</h3><p class="muted">Тема считается усвоенной, если правильных ответов не меньше 80%. Лучшие результаты сохраняются на этом устройстве.</p>
      <div class="topics">${Q.TOPICS.map((t) => { const r = quiz.topics[t.id]; return `<button class="topic${r && r.passed ? ' ok' : ''}" data-t="${t.id}"><b>${esc(t.title)}</b><span>${r ? (r.passed ? '✔ ' : '') + 'лучший: ' + r.pct + '%' : 'не пройдена'} · ${t.questions.length} вопросов</span></button>`; }).join('')}</div>
      <div class="card exam"><h4>🎓 Итоговый экзамен</h4><p>20 случайных вопросов из всех тем. ${ex ? `Лучший результат: <b>${ex.pct}%</b>${ex.passed ? ' — сдан ✔' : ''}.` : 'Ещё не сдавался.'}</p><button class="btn primary inline" id="examGo">Начать экзамен</button></div></div>`;
    body.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { const t = Q.TOPICS.find((x) => x.id === b.dataset.t); startRun(t.id, t.title, shuffle(t.questions)); }; });
    $('examGo').onclick = () => { const all = Q.TOPICS.reduce((a, t) => a.concat(t.questions), []); startRun('exam', 'Итоговый экзамен', shuffle(all).slice(0, 20)); };
  }
  function startRun(id, title, qs) {
    run = { id, title, qs: qs.map((q) => { const order = shuffle(q.a.map((_, i) => i)); return { q: q.q, e: q.e, opts: order.map((i) => q.a[i]), c: order.indexOf(q.c) }; }), i: 0, ok: 0, wrong: [] };
    showQ();
  }
  function showQ() {
    const r = run, q = r.qs[r.i];
    body.innerHTML = `<div class="lib-page"><h3>${esc(r.title)}</h3><div class="muted">Вопрос ${r.i + 1} из ${r.qs.length}</div><div class="bar"><i style="width:${r.i / r.qs.length * 100}%"></i></div>
      <div class="qq">${esc(q.q)}</div><div class="opts">${q.opts.map((o, i) => `<button class="btn" data-i="${i}">${esc(o)}</button>`).join('')}</div><div id="qfb"></div></div>`;
    body.querySelectorAll('.opts [data-i]').forEach((b) => {
      b.onclick = () => {
        const i = +b.dataset.i, good = i === q.c; if (good) r.ok++; else r.wrong.push(q);
        if (window.Sound) Sound.sfx(good ? 'ok' : 'bad');
        body.querySelectorAll('.opts [data-i]').forEach((x) => { x.disabled = true; if (+x.dataset.i === q.c) x.classList.add('ok'); });
        if (!good) b.classList.add('bad');
        $('qfb').innerHTML = `<div class="sec ${good ? 'rule' : 'bad'}"><b>${good ? 'Верно!' : 'Не совсем.'}</b> ${esc(q.e)}</div><button class="btn primary inline" id="qnext">${r.i + 1 < r.qs.length ? 'Дальше' : 'Результат'}</button>`;
        $('qnext').onclick = () => { r.i++; if (r.i < r.qs.length) showQ(); else finish(); };
      };
    });
  }
  function finish() {
    const r = run, pct = Math.round(r.ok / r.qs.length * 100), passed = pct >= Q.PASS * 100;
    const rec = { pct, passed, n: r.qs.length, ts: Date.now() };
    const old = r.id === 'exam' ? quiz.exam : quiz.topics[r.id];
    const best = old && old.pct > pct ? { ...old, passed: old.passed || passed } : rec;
    if (r.id === 'exam') quiz.exam = best; else quiz.topics[r.id] = best;
    quiz.tries[r.id] = (quiz.tries[r.id] || 0) + 1;
    if (window.Sound) Sound.sfx(passed ? 'win' : 'bad'); if (passed && window.FX) FX.confetti();
    saveQuiz(); if (window.Game) window.Game.refresh(true);
    body.innerHTML = `<div class="lib-page"><h3>${esc(r.title)}: результат</h3><div class="score ${passed ? 'ok' : 'bad'}">${pct}%</div><p>${r.ok} правильных ответов из ${r.qs.length}. ${passed ? 'Тема пройдена!' : 'Нужно хотя бы 80%. Перечитай справочник по теме и попробуй ещё раз.'}</p>
      ${r.wrong.length ? `<h4>Разбор ошибок</h4>${r.wrong.map((q) => `<div class="sec bad"><b>${esc(q.q)}</b><br>Правильно: ${esc(q.opts[q.c])}. ${esc(q.e)}</div>`).join('')}` : ''}
      <div class="actions"><button class="btn primary inline" id="again">Ещё раз</button><button class="btn inline" id="back">К списку тем</button>${window.Game ? '<button class="btn inline" id="toPath">🎮 К карте пути</button>' : ''}</div></div>`;
    const redo = r.id === 'exam' ? () => { const all = Q.TOPICS.reduce((a, t) => a.concat(t.questions), []); startRun('exam', r.title, shuffle(all).slice(0, 20)); } : () => startRun(r.id, r.title, shuffle(Q.TOPICS.find((t) => t.id === r.id).questions));
    $('again').onclick = redo; $('back').onclick = viewQuiz; if ($('toPath')) $('toPath').onclick = () => { close(); window.Game.open(); };
  }

  // ---------- прогресс ----------
  function viewProg() {
    const P = window.EA.progress(), les = P.lessons.filter((l) => !l.puzzle), pz = P.lessons.filter((l) => l.puzzle);
    const dl = les.filter((l) => P.done[l.id]).length, dp = pz.filter((l) => P.done[l.id]).length;
    const bar = (a, b) => `<div class="bar"><i style="width:${b ? a / b * 100 : 0}%"></i></div>`;
    const topics = Q.TOPICS.map((t) => ({ t, r: quiz.topics[t.id] }));
    const passedN = topics.filter((x) => x.r && x.r.passed).length;
    const weak = topics.filter((x) => x.r && !x.r.passed).sort((a, b) => a.r.pct - b.r.pct)[0], fresh = topics.find((x) => !x.r);
    const nextLesson = les.find((l) => !P.done[l.id]), nextPz = pz.find((l) => !P.done[l.id]);
    const rec = [];
    if (weak) rec.push(`Повтори тему «${weak.t.title}»: лучший результат ${weak.r.pct}%.`);
    if (fresh) rec.push(`Пройди тест «${fresh.t.title}».`);
    if (nextLesson) rec.push(`Следующий непройденный урок: ${nextLesson.id}. ${nextLesson.title}.`);
    if (nextPz) rec.push(`Следующая головоломка: ${nextPz.title}.`);
    if (!rec.length) rec.push('Всё пройдено. Собери собственную схему и проверь её в симуляторе!');
    body.innerHTML = `<div class="lib-page"><h3>Мой прогресс</h3>
      <div class="stats"><div class="stat"><b>${dl}/${les.length}</b><span>уроков пройдено</span>${bar(dl, les.length)}</div><div class="stat"><b>${dp}/${pz.length}</b><span>головоломок решено</span>${bar(dp, pz.length)}</div><div class="stat"><b>${passedN}/${topics.length}</b><span>тем в тестах</span>${bar(passedN, topics.length)}</div><div class="stat"><b>${quiz.exam && quiz.exam.passed ? '✔' : '—'}</b><span>итоговый экзамен</span></div></div>
      <h4>Результаты тестов</h4><table class="tbl">${topics.map((x) => `<tr><td>${esc(x.t.title)}</td><td>${x.r ? x.r.pct + '%' + (x.r.passed ? ' ✔' : '') : 'не пройден'}</td></tr>`).join('')}</table>
      <h4>Что делать дальше</h4><ul>${rec.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <div class="actions"><button class="btn inline" id="resetQ">Сбросить результаты тестов</button></div></div>`;
    $('resetQ').onclick = () => { if (confirm('Удалить результаты тестов?')) { quiz = { topics: {}, exam: null, tries: {} }; saveQuiz(); if (window.Game) window.Game.refresh(false); viewProg(); } };
  }

  // ---------- старт ----------
  D.COMPONENTS.forEach((c) => { NAMES[c.type] = window.Solver.TYPES[c.type].name; });
  EX.ITEMS.forEach((c) => { NAMES[c.type] = c.name; });
  HK.ITEMS.forEach((c) => { NAMES[c.type] = c.name; });
  const btn = $('libBtn'); if (btn) btn.onclick = () => open('comp');
  function openQuiz(id) {
    open('quiz');
    if (id === 'exam') { $('examGo').click(); return; }
    const b = body.querySelector(`[data-t="${id}"]`); if (b) b.click();
  }
  window.Library = { open, close, openQuiz, partCard: (type) => partCard(D.COMPONENTS.find((c) => c.type === type)) };
})();
