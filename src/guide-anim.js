/* Анимации и интерактивные иллюстрации путеводителя. Каждая: GuideAnim.name(контейнер) → функция очистки. */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const A = {};
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f1 = (v, d) => String(+(+v).toFixed(d === undefined ? 1 : d)).replace('.', ',');

  // менеджер кадров: все анимации останавливаются при смене шага
  function ticker(fn) { let id = 0, last = performance.now(), alive = true; const loop = (t) => { if (!alive) return; fn((t - last) / 1000, t / 1000); last = t; id = requestAnimationFrame(loop); }; id = requestAnimationFrame(loop); return () => { alive = false; cancelAnimationFrame(id); }; }
  const sv = (w, h, inner, cls) => `<svg viewBox="0 0 ${w} ${h}" class="ga-svg ${cls || ''}" xmlns="${NS}">${inner}</svg>`;
  const DEFS = `<defs><radialGradient id="ga-glow"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/></radialGradient><linearGradient id="ga-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f4f9"/><stop offset=".5" stop-color="#8b95a7"/><stop offset="1" stop-color="#4a4643"/></linearGradient><linearGradient id="ga-cu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf9e"/><stop offset=".5" stop-color="#c8742f"/><stop offset="1" stop-color="#7a3d12"/></linearGradient><filter id="ga-blur"><feGaussianBlur stdDeviation="5"/></filter></defs>`;
  const panel = (el, html) => { el.innerHTML = `<div class="ga">${html}</div>`; return el.firstChild; };
  const bus = [];
  // электроны вдоль пути: движение по замкнутому контуру, dir=±1; amp>0 — колебания (переменный ток)
  function Flow(svgEl, d, n, color) {
    const path = document.createElementNS(NS, 'path'); path.setAttribute('d', d); path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'none'); svgEl.appendChild(path);
    const len = path.getTotalLength(), dots = [];
    for (let i = 0; i < n; i++) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', 4.2); c.setAttribute('fill', color || '#52c5ff'); c.setAttribute('stroke', '#ffffff'); c.setAttribute('stroke-opacity', '.8'); c.setAttribute('stroke-width', '1'); svgEl.appendChild(c); dots.push(c); }
    let pos = 0;
    return {
      len, path,
      step(dt, speed, amp, phase) { pos += dt * speed; dots.forEach((c, i) => { let s = (i / n) * len + (amp ? 0 : pos); if (amp) s += amp * Math.sin(phase); s = ((s % len) + len) % len; const p = path.getPointAtLength(s); c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); }); },
      show(v) { dots.forEach((c) => { c.style.display = v ? '' : 'none'; }); },
    };
  }
  const LOOP = 'M70 60H330V170H70Z';
  const lamp = (cx, cy, b) => `<g transform="translate(${cx} ${cy})"><circle r="${34 + 26 * b}" fill="url(#ga-glow)" opacity="${b.toFixed(2)}"/><circle r="22" fill="${b > 0.05 ? '#fff2b8' : '#383533'}" stroke="#aeb9cc" stroke-width="3"/><path d="M-9 10L-6-4L-3 5L0-6L3 5L6-4L9 10" stroke="${b > 0.05 ? '#ff9d2e' : '#6b7589'}" stroke-width="2.4" fill="none" stroke-linecap="round"/><rect x="-10" y="20" width="20" height="10" fill="url(#ga-metal)"/></g>`;
  const battery = (cx, cy) => `<g transform="translate(${cx} ${cy})"><rect x="-8" y="-30" width="16" height="60" rx="3" fill="#1a1614" stroke="#aeb9cc" stroke-width="2.4" opacity="0"/><path d="M-12-26V26" stroke="#ff7a85" stroke-width="5" stroke-linecap="round"/><path d="M12-14V14" stroke="#9fb4d0" stroke-width="5" stroke-linecap="round"/><text x="-26" y="-16" font-size="15" font-weight="700" fill="#ff7a85">+</text><text x="20" y="-18" font-size="18" font-weight="700" fill="#9fb4d0">−</text></g>`;
  const wires = (d) => `<path d="${d}" stroke="#3d3834" stroke-width="9" fill="none" stroke-linejoin="round"/><path d="${d}" stroke="#7f93b3" stroke-width="3.5" fill="none" stroke-linejoin="round"/>`;
  const graphBox = (w, h) => `<rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="#1a1613" stroke="#463f3a"/><path d="M0 ${h / 2}H${w}" stroke="#463f3a" stroke-dasharray="4 4"/>`;
  const slider = (id, label, min, max, step, val) => `<label class="ga-sl">${label}: <b id="${id}v"></b><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
  const $ = (el, q) => el.querySelector(q);

  // ===== 1. Атом меди и свободные электроны =====
  A.atom = (el) => {
    const r = panel(el, sv(400, 230, DEFS + '<rect width="400" height="230" rx="12" fill="#1a1613"/><g id="at"></g><g id="el"></g>') + '<div class="ga-btns"><button class="btn inline on" data-m="c">🔶 Медь (проводник)</button><button class="btn inline" data-m="r">⬜ Резина (изолятор)</button><label class="ga-chk"><input type="checkbox" id="bat"> подключить батарею</label></div><div class="ga-cap" id="cap"></div>');
    const svg = $(r, 'svg'), at = $(r, '#at'), els = $(r, '#el'); let mode = 'c', bat = false;
    const atoms = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) atoms.push([60 + i * 92, 50 + j * 64]);
    const dots = Array.from({ length: 16 }, () => ({ x: Math.random() * 400, y: 20 + Math.random() * 190, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40 }));
    const draw = () => { at.innerHTML = atoms.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="20" fill="${mode === 'c' ? '#c8742f' : '#6a7384'}" opacity=".75"/><circle cx="${x}" cy="${y}" r="20" fill="url(#ga-glow)" opacity="0"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" fill="#ffffff" font-weight="700">${mode === 'c' ? 'Cu⁺' : 'ядро'}</text>`).join(''); els.innerHTML = dots.map(() => '<circle r="4.5" fill="#52c5ff" stroke="#ffffff" stroke-opacity=".8"/>').join(''); };
    const cap = () => { $(r, '#cap').innerHTML = mode === 'c' ? (bat ? '<b>Батарея подключена:</b> свободные электроны меди дружно дрейфуют от «−» к «+». Это и есть электрический ток.' : '<b>В меди есть свободные электроны.</b> Они хаотично бегают между атомами, но общего направления нет — тока нет.') : '<b>В резине электроны привязаны к атомам.</b> Даже при подключении батареи свободных «бегунов» нет — ток не идёт. Поэтому резиной изолируют провода.'; };
    draw(); cap();
    r.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { mode = b.dataset.m; r.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b)); draw(); cap(); }; });
    $(r, '#bat').onchange = (e) => { bat = e.target.checked; cap(); };
    const stop = ticker((dt, t) => { const cs = els.children; dots.forEach((d, i) => { if (mode === 'r') { d.x = atoms[i % 12][0] + 28 * Math.cos(t * 3 + i); d.y = atoms[i % 12][1] + 28 * Math.sin(t * 3 + i); } else { d.x += d.vx * dt + (bat ? 70 * dt : 0); d.y += d.vy * dt; if (Math.random() < 0.03) { d.vx = (Math.random() - 0.5) * 60; d.vy = (Math.random() - 0.5) * 60; } if (d.x > 410) d.x = -10; if (d.x < -10) d.x = 410; if (d.y < 10 || d.y > 220) d.vy *= -1; } const c = cs[i]; if (c) { c.setAttribute('cx', d.x); c.setAttribute('cy', d.y); } }); });
    return stop;
  };

  // ===== 2. Водяная аналогия: напряжение, ток, сопротивление =====
  A.water = (el) => {
    const r = panel(el, sv(400, 200, DEFS + `<rect width="400" height="200" rx="12" fill="#1a1613"/><rect x="26" y="30" width="80" height="120" rx="8" fill="#392f28" stroke="#52c5ff" stroke-width="2"/><rect id="lvl" x="28" y="40" width="76" height="108" fill="#2a8fd6" opacity=".8"/><text x="66" y="22" text-anchor="middle" font-size="12" fill="#9ad8ff">бак = батарея</text><path id="pipe" d="M106 140H370" stroke="#564f4a" stroke-width="30" stroke-linecap="round"/><path d="M106 140H370" stroke="#1a1613" stroke-width="22" stroke-linecap="round"/><rect id="narrow" x="220" y="116" width="40" height="48" rx="6" fill="#564f4a"/><text x="240" y="108" text-anchor="middle" font-size="12" fill="#ffd166">сужение = R</text><g id="drops"></g><text x="330" y="182" text-anchor="middle" font-size="12" fill="#9ad8ff">ток = поток воды</text>`) + slider('wv', 'Напряжение («высота бака»), В', 1, 12, 1, 6) + slider('wr', 'Сопротивление («узость трубы»), Ом', 10, 100, 10, 40) + '<div class="ga-read" id="rd"></div>');
    const drops = $(r, '#drops'); const D = Array.from({ length: 26 }, (_, i) => i * 10.5); drops.innerHTML = D.map(() => '<circle r="3.4" fill="#7fd0ff"/>').join('');
    let off = 0; const U = () => { const v = +$(r, '#wv').value, R = +$(r, '#wr').value; $(r, '#wvv').textContent = v + ' В'; $(r, '#wrv').textContent = R + ' Ом'; $(r, '#lvl').setAttribute('y', 148 - v * 9); $(r, '#lvl').setAttribute('height', v * 9); const nh = 52 - R * 0.36; $(r, '#narrow').setAttribute('y', 140 - (48 - nh) / 2 - nh / 2 - 0); $(r, '#narrow').setAttribute('height', 48); const I = v / R; $(r, '#rd').innerHTML = `Ток I = U / R = ${v} / ${R} = <b>${f1(I * 1000, 0)} мА</b>`; return I; };
    $(r, '#wv').oninput = U; $(r, '#wr').oninput = U; let I = U();
    return ticker((dt) => { I = U(); off += dt * I * 900; [...drops.children].forEach((c, i) => { const x = 110 + ((i * 10.5 + off) % 260); c.setAttribute('cx', x); c.setAttribute('cy', 140 + (x > 215 && x < 265 ? 0 : Math.sin(i) * 2)); }); });
  };

  // ===== 3. Постоянный ток =====
  A.dc = (el) => {
    const r = panel(el, sv(400, 250, DEFS + `<rect width="400" height="250" rx="12" fill="#1a1613"/>${wires(LOOP)}<g id="lp"></g>${battery(70, 115)}<g transform="translate(0 0)"><text x="200" y="48" text-anchor="middle" font-size="12" fill="#9fb4d0">условный ток I (от «+» к «−») →</text></g><g transform="translate(60 190)">${graphBox(280, 50)}<path d="M0 12H280" stroke="#4bd49a" stroke-width="4"/><text x="8" y="40" font-size="11" fill="#9fb4d0">напряжение во времени: ровная линия</text></g>`) + '<div class="ga-cap"><b>Постоянный ток (DC)</b> всегда течёт в одну сторону. Источники: батарейки, аккумуляторы, солнечные панели. Электроны бегут от «−» к «+» (стрелка тока в схемах принята от «+» к «−»).</div>');
    const svg = $(r, 'svg'), fl = Flow(svg, 'M70 170H330V60H70', 12), lp = $(r, '#lp'); lp.innerHTML = lamp(330, 115, 0.9);
    return ticker((dt) => { fl.step(dt, 70, 0, 0); });
  };

  // ===== 4. Переменный ток =====
  A.ac = (el) => {
    const r = panel(el, sv(400, 250, DEFS + `<rect width="400" height="250" rx="12" fill="#1a1613"/>${wires(LOOP)}<g id="lp"></g><g transform="translate(70 115)"><circle r="22" fill="#1a1614" stroke="#aeb9cc" stroke-width="3"/><path d="M-12 0Q-6-14 0 0T12 0" stroke="#ffd166" stroke-width="3" fill="none"/></g><g transform="translate(60 190)">${graphBox(280, 50)}<path id="sin" d="" stroke="#ffd166" stroke-width="3" fill="none"/><circle id="cur" r="5" fill="#ffffff"/></g>`) + slider('af', 'Частота (замедленно)', 0.3, 3, 0.1, 1) + '<div class="ga-cap"><b>Переменный ток (AC)</b> меняет направление много раз в секунду. Электроны не «убегают» по цепи, а покачиваются туда-сюда — но лампа светит! В розетке — 50 колебаний в секунду (50 Гц).</div>');
    const svg = $(r, 'svg'), fl = Flow(svg, 'M70 170H330V60H70', 12), lp = $(r, '#lp'); let ph = 0;
    $(r, '#sin').setAttribute('d', 'M0 25' + Array.from({ length: 57 }, (_, i) => `L${i * 5} ${25 - 20 * Math.sin((i / 56) * Math.PI * 4)}`).join(''));
    return ticker((dt) => { const fr = +$(r, '#af').value; $(r, '#afv').textContent = f1(fr) + ' Гц'; ph += dt * fr * Math.PI * 2; fl.step(dt, 0, 22, ph); const s = Math.sin(ph); lp.innerHTML = lamp(330, 115, 0.35 + 0.6 * Math.abs(s)); const x = ((ph / (Math.PI * 4)) % 1) * 280; $(r, '#cur').setAttribute('cx', x); $(r, '#cur').setAttribute('cy', 25 - 20 * Math.sin((x / 280) * Math.PI * 4)); });
  };

  // ===== 5. Сравнение графиков DC и AC + действующее значение =====
  A.dcac = (el) => {
    const r = panel(el, sv(420, 250, `<rect width="420" height="250" rx="12" fill="#1a1613"/>
    <g transform="translate(20 20)">${graphBox(380, 90)}<path d="M0 25H380" stroke="#4bd49a" stroke-width="4"/><text x="8" y="80" font-size="12" fill="#4bd49a">Постоянный: например 9 В от батарейки — не меняется</text></g>
    <g transform="translate(20 130)">${graphBox(380, 100)}<path id="s2" d="" stroke="#ffd166" stroke-width="3" fill="none"/><path d="M0 12H380" stroke="#ff7a85" stroke-dasharray="3 4"/><path d="M0 50H380M0 88H380" stroke="#463f3a" stroke-dasharray="1 5"/><text x="8" y="10" font-size="11" fill="#ff7a85">амплитуда 311 В</text><text x="372" y="62" text-anchor="end" font-size="11" fill="#9fb4d0">0</text><text x="8" y="94" font-size="12" fill="#ffd166">Переменный: розетка 220 В, 50 Гц</text></g>`) + '<div class="ga-cap">Розетка «220 В» — это <b>действующее значение</b>: такое же нагревающее действие, как у постоянных 220 В. Реальная синусоида доходит до ±311 В. А за секунду она делает 50 полных колебаний.</div>');
    $(r, '#s2').setAttribute('d', 'M0 50' + Array.from({ length: 77 }, (_, i) => `L${i * 5} ${50 - 38 * Math.sin((i / 76) * Math.PI * 6)}`).join(''));
    let t = 0; return ticker((dt) => { t += dt; $(r, '#s2').setAttribute('transform', `translate(${-(t * 40) % 126.7} 0)`); });
  };

  // ===== 6. Где применяются AC / DC =====
  A.uses = (el) => {
    const items = [['🔌', 'Розетка дома', 'AC', '220 В, 50 Гц: по проводам в дом приходит переменный ток — его легко повышать и понижать трансформатором.'], ['🔋', 'Батарейка', 'DC', 'Химическая реакция гонит электроны в одну сторону.'], ['📱', 'Телефон и зарядка', 'DC', 'Зарядка превращает 220 В AC в 5 В DC.'], ['🚗', 'Автомобиль', 'DC', 'Бортовая сеть 12 В постоянного тока от аккумулятора.'], ['☀️', 'Солнечная панель', 'DC', 'Свет выбивает электроны — получается постоянный ток.'], ['⚡', 'Линии электропередач', 'AC', 'Высокое напряжение AC выгодно для передачи на сотни километров.'], ['💻', 'Компьютер', 'DC', 'Внутри блока питания — выпрямитель, а микросхемам нужен ровный DC.'], ['🧊', 'Холодильник, стиралка', 'AC', 'Моторы и компрессоры дома работают прямо от AC сети.']];
    const r = panel(el, '<div class="ga-btns"><button class="btn inline on" data-f="*">Все</button><button class="btn inline" data-f="AC">∿ Переменный</button><button class="btn inline" data-f="DC">⎓ Постоянный</button></div><div class="ga-cards">' + items.map((q, i) => `<button class="ga-card" data-k="${q[2]}" data-i="${i}"><span class="ga-ico">${q[0]}</span><b>${q[1]}</b><i class="tag ${q[2]}">${q[2] === 'AC' ? '∿ AC' : '⎓ DC'}</i></button>`).join('') + '</div><div class="ga-cap" id="uc">Нажми на карточку — расскажу подробнее.</div>');
    r.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { r.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === b)); r.querySelectorAll('.ga-card').forEach((c) => { c.style.opacity = b.dataset.f === '*' || c.dataset.k === b.dataset.f ? 1 : 0.2; }); }; });
    r.querySelectorAll('.ga-card').forEach((c) => { c.onclick = () => { $(r, '#uc').innerHTML = '<b>' + items[c.dataset.i][1] + ':</b> ' + items[c.dataset.i][3]; }; });
    return () => {};
  };

  // ===== 7. От розетки к телефону: преобразование AC → DC =====
  A.adapter = (el) => {
    const stages = [['Розетка', '∿ 220 В', 'M0 25' + Array.from({ length: 30 }, (_, i) => `L${i * 3} ${25 - 18 * Math.sin(i / 29 * Math.PI * 4)}`).join('')], ['Трансформатор', '∿ 9 В', 'M0 25' + Array.from({ length: 30 }, (_, i) => `L${i * 3} ${25 - 8 * Math.sin(i / 29 * Math.PI * 4)}`).join('')], ['Выпрямитель', '⎍ пульсации', 'M0 25' + Array.from({ length: 30 }, (_, i) => `L${i * 3} ${42 - 34 * Math.abs(Math.sin(i / 29 * Math.PI * 2))}`).join('')], ['Конденсатор', '≈ почти ровно', 'M0 14' + Array.from({ length: 30 }, (_, i) => `L${i * 3} ${14 + 5 * Math.abs(Math.sin(i / 29 * Math.PI * 4 + 1))}`).join('')], ['Стабилизатор', '⎓ 5 В ровно', 'M0 14H90']];
    const r = panel(el, '<div class="ga-pipe">' + stages.map((s, i) => `<div class="ga-stage" data-s="${i}"><b>${s[0]}</b><svg viewBox="0 0 90 50"><path d="${s[2]}" stroke="${i === 4 ? '#4bd49a' : '#ffd166'}" stroke-width="2.6" fill="none"/></svg><small>${s[1]}</small></div>${i < 4 ? '<span class="ga-arrow">➜</span>' : ''}`).join('') + '</div><div class="ga-cap" id="ac"></div>');
    const txt = ['Из розетки приходит опасное переменное 220 В.', 'Трансформатор понижает напряжение (по-прежнему переменное).', 'Диоды выпрямителя «переворачивают» нижние половинки волны — ток теперь течёт в одну сторону, но с пульсациями.', 'Конденсатор «сглаживает» пульсации, как бак сглаживает рывки воды.', 'Стабилизатор делает напряжение ровным — теперь им можно питать телефон.'];
    let k = 0; const show = () => { r.querySelectorAll('.ga-stage').forEach((s, i) => s.classList.toggle('on', i === k)); $(r, '#ac').innerHTML = `<b>${k + 1}. ${stages[k][0]}.</b> ${txt[k]}`; }; show();
    r.querySelectorAll('.ga-stage').forEach((s) => { s.onclick = () => { k = +s.dataset.s; show(); }; });
    let acc = 0; return ticker((dt) => { acc += dt; if (acc > 2.6) { acc = 0; k = (k + 1) % 5; show(); } });
  };

  // ===== 8. Символы и реальные детали =====
  A.symbols = (el) => {
    const L = [['battery', 'Батарея', {}], ['switch', 'Выключатель', {}], ['resistor', 'Резистор', { value: 330 }], ['lamp', 'Лампа', {}], ['led', 'Светодиод', {}], ['diode', 'Диод', {}], ['capacitor', 'Конденсатор', {}], ['ground', 'Земля', {}]];
    const EA = root.EA; const r = panel(el, '<div class="ga-cards sym">' + L.map((q, i) => `<button class="ga-card" data-i="${i}"><div class="ga-pic">${EA ? EA.partSvg(q[0], q[2], 'real') : ''}</div><div class="ga-pic sch">${EA ? EA.partSvg(q[0], q[2], 'schematic') : ''}</div><b>${q[1]}</b></button>`).join('') + '</div><div class="ga-cap">Слева — как деталь выглядит в жизни, справа — как её рисуют на схеме. Схема — это «язык» электриков: он одинаковый в любой стране.</div>');
    return () => {};
  };

  // ===== 9. Пересечение и соединение проводов на схеме =====
  A.junction = (el) => {
    const r = panel(el, sv(400, 180, `<rect width="400" height="180" rx="12" fill="#1a1613"/><g transform="translate(20 10)"><text x="80" y="14" text-anchor="middle" font-size="12" fill="#ff7a85">Провода НЕ соединены</text><path d="M10 90H150" stroke="#9fb4d0" stroke-width="4"/><path d="M80 40V140" stroke="#9fb4d0" stroke-width="4"/><path d="M80 82a8 8 0 0 1 0 16" stroke="#1a1613" stroke-width="6" fill="none"/></g><g transform="translate(220 10)"><text x="80" y="14" text-anchor="middle" font-size="12" fill="#4bd49a">Провода СОЕДИНЕНЫ (точка)</text><path d="M10 90H150" stroke="#9fb4d0" stroke-width="4"/><path d="M80 40V140" stroke="#9fb4d0" stroke-width="4"/><circle cx="80" cy="90" r="7" fill="#4bd49a"><animate attributeName="r" values="7;10;7" dur="1.4s" repeatCount="indefinite"/></circle></g>`) + '<div class="ga-cap">На схеме два пересекающихся провода — <b>не</b> соединены, если нет жирной точки. Точка — это «спайка», узел, где токи делятся или встречаются.</div>');
    return () => {};
  };

  // ===== 10. Резистор: цветовые полоски =====
  A.rescode = (el) => {
    const COL = [['чёрный', '#111111', 0, 1], ['коричневый', '#7a4b21', 1, 10], ['красный', '#e0353f', 2, 100], ['оранжевый', '#f08a1f', 3, 1e3], ['жёлтый', '#f2d21b', 4, 1e4], ['зелёный', '#2fa84f', 5, 1e5], ['синий', '#2e6fe0', 6, 1e6], ['фиолетовый', '#8a49c9', 7, 1e7], ['серый', '#8a8f99', 8, 1e8], ['белый', '#f2f4f7', 9, 1e9]];
    const sel = (id, v) => `<select id="${id}">${COL.map((c, i) => `<option value="${i}"${i === v ? ' selected' : ''}>${c[0]}</option>`).join('')}</select>`;
    const r = panel(el, sv(360, 100, `<rect width="360" height="100" rx="12" fill="#1a1613"/><path d="M10 50H70M290 50H350" stroke="#aeb9cc" stroke-width="5"/><rect x="70" y="26" width="220" height="48" rx="22" fill="#d9c59a" stroke="#8a7440" stroke-width="2"/><rect id="b1" x="105" y="26" width="18" height="48" fill="#7a4b21"/><rect id="b2" x="140" y="26" width="18" height="48" fill="#111111"/><rect id="b3" x="175" y="26" width="18" height="48" fill="#e0353f"/><rect x="250" y="26" width="14" height="48" fill="#d4a31a"/>`) + `<div class="ga-btns">1-я ${sel('c1', 1)} 2-я ${sel('c2', 0)} множитель ${sel('c3', 2)}</div><div class="ga-read" id="rv"></div><div class="ga-cap">Первые две полоски — цифры, третья — сколько нулей приписать. Золотая в конце — точность ±5%. Так резистор «подписан», потому что цифры на нём не поместились бы.</div>`);
    const U = () => { const a = +$(r, '#c1').value, b = +$(r, '#c2').value, m = +$(r, '#c3').value; ['b1', 'b2', 'b3'].forEach((k, i) => $(r, '#' + k).setAttribute('fill', COL[[a, b, m][i]][1])); const v = (a * 10 + b) * COL[m][3]; $(r, '#rv').innerHTML = `${COL[a][2]}, ${COL[b][2]}, ×${COL[m][3] >= 1000 ? f1(COL[m][3] / 1000, 0) + 'к' : COL[m][3]} → <b>${v >= 1e6 ? f1(v / 1e6, 2) + ' МОм' : v >= 1e3 ? f1(v / 1e3, 2) + ' кОм' : v + ' Ом'}</b>`; };
    ['c1', 'c2', 'c3'].forEach((k) => { $(r, '#' + k).onchange = U; }); U(); return () => {};
  };

  // ===== 11. Типы проводов =====
  A.wiretypes = (el) => {
    const T = [
      ['Одножильный (монолитный)', 'Одна толстая медная жила в изоляции. Жёсткий, держит форму. Для стационарной проводки в стенах.', (c) => `<circle r="30" fill="${c}" stroke="#222222" stroke-width="2"/><circle r="17" fill="url(#ga-cu)"/>`],
      ['Многожильный (гибкий)', 'Много тонких проволочек в одной изоляции. Гибкий, не ломается от изгибов. Шнуры приборов, наушники, провода к платам.', (c) => `<circle r="30" fill="${c}" stroke="#222222" stroke-width="2"/>${[[0, 0], [8, 0], [-8, 0], [4, 7], [-4, 7], [4, -7], [-4, -7]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="url(#ga-cu)" stroke="#7a3d12" stroke-width=".5"/>`).join('')}`],
      ['Плоский кабель (ШВВП, ПВС)', 'Две-три жилы под общей оболочкой. Для удлинителей и подключения бытовых приборов.', () => `<rect x="-46" y="-20" width="92" height="40" rx="18" fill="#f0f0f0" stroke="#999999" stroke-width="2"/><circle cx="-18" r="11" fill="url(#ga-cu)"/><circle cx="18" r="11" fill="url(#ga-cu)"/>`],
      ['Витая пара', 'Две жилы скручены друг с другом — помехи гасятся. Интернет-кабель, сигнальные линии.', () => `<path d="M-40 -10Q-20 14 0 -10T40 10" stroke="#ff9f5a" stroke-width="9" fill="none"/><path d="M-40 10Q-20 -14 0 10T40 -10" stroke="#ffffff" stroke-width="9" fill="none"/>`],
      ['Коаксиальный', 'Центральная жила, изоляция, экран-оплётка и внешняя оболочка. Антенны и телевидение: экран защищает слабый сигнал.', () => `<circle r="32" fill="#222222"/><circle r="26" fill="#9fb4d0"/><circle r="19" fill="#eeeeee"/><circle r="7" fill="url(#ga-cu)"/>`],
      ['Эмалевый (обмоточный)', 'Тонкая медь, покрытая лаком. Из него наматывают катушки, моторы, трансформаторы. Лак — это изоляция между витками.', () => `<circle r="26" fill="#d4852f"/><circle r="19" fill="#e9a35a"/><circle r="12" fill="url(#ga-cu)"/>`],
    ];
    const r = panel(el, '<div class="ga-btns wrap">' + T.map((t, i) => `<button class="btn inline${i === 0 ? ' on' : ''}" data-i="${i}">${t[0].split(' (')[0]}</button>`).join('') + '</div>' + sv(240, 100, DEFS + '<g id="wt" transform="translate(120 50)"></g>', 'wt') + '<div class="ga-cap" id="wc"></div>');
    const show = (i) => { r.querySelectorAll('[data-i]').forEach((b) => b.classList.toggle('on', +b.dataset.i === i)); $(r, '#wt').innerHTML = T[i][2]('#3b82f6'); $(r, '#wc').innerHTML = `<b>${T[i][0]}.</b> ${T[i][1]}`; }; show(0);
    r.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => show(+b.dataset.i); }); return () => {};
  };

  // ===== 12. Сечение провода и нагрев =====
  A.gauge = (el) => {
    const S = [[0.5, 3], [0.75, 6], [1.5, 16], [2.5, 25], [4, 32], [6, 40]];
    const r = panel(el, sv(400, 150, DEFS + '<rect width="400" height="150" rx="12" fill="#1a1613"/><rect id="wr" x="20" y="60" width="360" height="30" rx="15" fill="#c8742f"/><rect id="wh" x="20" y="60" width="360" height="30" rx="15" fill="#ff3b2e" opacity="0"/><text id="wt" x="200" y="120" text-anchor="middle" font-size="14" fill="#cfe3ff"></text><g id="sm"></g>') + `<label class="ga-sl">Сечение провода: <b id="svv"></b><input id="ss" type="range" min="0" max="5" step="1" value="2"></label>` + slider('sa', 'Ток через провод, А', 1, 45, 1, 10) + '<div class="ga-read" id="gr"></div><div class="ga-cap">Чем толще провод, тем легче течёт ток и тем меньше он греется. Провод тоньше нужного нагревается, плавится изоляция — возможен пожар. Поэтому на удлинителях пишут допустимую мощность.</div>');
    const U = (t) => { const k = +$(r, '#ss').value, a = +$(r, '#sa').value, lim = S[k][1], ratio = a / lim; $(r, '#svv').textContent = S[k][0] + ' мм²'; $(r, '#sav').textContent = a + ' А'; $(r, '#wr').setAttribute('height', 8 + S[k][0] * 5); $(r, '#wr').setAttribute('y', 75 - (8 + S[k][0] * 5) / 2); $(r, '#wh').setAttribute('height', 8 + S[k][0] * 5); $(r, '#wh').setAttribute('y', 75 - (8 + S[k][0] * 5) / 2); const heat = Math.max(0, Math.min(1, (ratio - 0.6) / 0.8)); $(r, '#wh').setAttribute('opacity', (heat * (0.75 + 0.25 * Math.sin((t || 0) * 8))).toFixed(2)); $(r, '#gr').innerHTML = `Допустимый ток для ${S[k][0]} мм² — около <b>${lim} А</b> (≈ ${f1(lim * 0.22, 1)} кВт при 220 В). ` + (ratio > 1 ? '<span class="bad">⚠ Перегрузка! Провод греется.</span>' : ratio > 0.8 ? '<span class="warn">Почти на пределе.</span>' : '<span class="ok">Запас есть.</span>'); $(r, '#wt').textContent = ratio > 1 ? '🔥 провод раскаляется' : ''; };
    $(r, '#ss').oninput = () => U(); $(r, '#sa').oninput = () => U(); U(); return ticker((dt, t) => U(t));
  };

  // ===== 13. Цвета проводов =====
  A.wirecolors = (el) => {
    const r = panel(el, '<div class="ga-cols"><div><b>Бытовая сеть 220 В (AC)</b>' + [['#7a4b21', 'Фаза (L)', 'опасная — под напряжением; коричневый, чёрный, серый'], ['#2e6fe0', 'Ноль (N)', 'рабочий; всегда синий'], ['repeating-linear-gradient(90deg,#f2d21b 0 8px,#2fa84f 8px 16px)', 'Земля (PE)', 'защитный; жёлто-зелёный']].map(([c, n, d]) => `<div class="ga-wire"><i style="background:${c}"></i><span><b>${n}</b> — ${d}</span></div>`).join('') + '</div><div><b>Низковольтная электроника (DC)</b>' + [['#e0353f', 'Плюс (+)', 'красный'], ['#111111', 'Минус (−)', 'чёрный'], ['#f2d21b', 'Сигнал', 'жёлтый, белый, зелёный — по-разному']].map(([c, n, d]) => `<div class="ga-wire"><i style="background:${c}"></i><span><b>${n}</b> — ${d}</span></div>`).join('') + '</div></div><div class="ga-cap">Цвета — договорённость, она спасает от ошибок. Но проверять всё равно нужно прибором: в старой проводке цвета бывают перепутаны.</div>');
    return () => {};
  };

  // ===== 14. Выключатель + кольцо =====
  A.switch = (el) => {
    const r = panel(el, sv(400, 220, DEFS + `<rect width="400" height="220" rx="12" fill="#1a1613"/>${wires('M70 60H150M250 60H330V170H70V60')}<g id="lp"></g>${battery(70, 115)}<g id="sw"></g>`) + '<div class="ga-btns"><button class="btn primary" id="tg">🔘 Замкнуть выключатель</button></div><div class="ga-cap" id="cp"></div>');
    const svg = $(r, 'svg'), fl = Flow(svg, 'M70 170H330V60H250M150 60H70V170', 14); let on = false;
    const U = () => { $(r, '#sw').innerHTML = `<circle cx="150" cy="60" r="6" fill="#aeb9cc"/><circle cx="250" cy="60" r="6" fill="#aeb9cc"/><path d="M150 60L${on ? '244 60' : '236 30'}" stroke="#ffd166" stroke-width="6" stroke-linecap="round"/>`; $(r, '#lp').innerHTML = lamp(330, 115, on ? 0.9 : 0); $(r, '#tg').textContent = on ? '🔘 Разомкнуть выключатель' : '🔘 Замкнуть выключатель'; $(r, '#cp').innerHTML = on ? '<b>Кольцо замкнуто</b> — электроны бегут, лампа горит.' : '<b>Кольцо разорвано</b> — электроны стоят, лампа не горит.'; fl.show(on); }; U();
    $(r, '#tg').onclick = () => { on = !on; U(); if (root.Sound) root.Sound.sfx(on ? 'snap' : 'tick'); };
    return ticker((dt) => { if (on) fl.step(dt, 70, 0, 0); });
  };

  // ===== 15. Закон Ома: лампа и ползунки =====
  A.ohm = (el) => {
    const r = panel(el, sv(400, 220, DEFS + `<rect width="400" height="220" rx="12" fill="#1a1613"/>${wires(LOOP)}<g id="lp"></g>${battery(70, 115)}<text x="200" y="200" text-anchor="middle" font-size="16" font-weight="700" fill="#ffd166" id="fm"></text>`) + slider('ov', 'Напряжение U, В', 1, 24, 1, 9) + slider('or', 'Сопротивление R, Ом', 10, 500, 10, 100) + '<div class="ga-cap">Закон Ома: <b>I = U / R</b>. Больше напряжение — больше ток. Больше сопротивление — меньше ток. Сопротивление — как «узкое место» для электронов.</div>');
    const fl = Flow($(r, 'svg'), 'M70 170H330V60H70', 14);
    return ticker((dt) => { const U = +$(r, '#ov').value, R = +$(r, '#or').value, I = U / R; $(r, '#ovv').textContent = U + ' В'; $(r, '#orv').textContent = R + ' Ом'; $(r, '#fm').textContent = `I = ${U} / ${R} = ${f1(I * 1000, 0)} мА   (P = ${f1(U * I, 2)} Вт)`; $(r, '#lp').innerHTML = lamp(330, 115, Math.min(1, U * I / 1.5)); fl.step(dt, Math.min(260, I * 900), 0, 0); });
  };

  // ===== 16. Как устроена батарейка =====
  A.cell = (el) => {
    const r = panel(el, sv(400, 220, DEFS + `<rect width="400" height="220" rx="12" fill="#1a1613"/><rect x="80" y="50" width="240" height="120" rx="10" fill="#3a2f1a" stroke="#aeb9cc" stroke-width="3"/><rect x="100" y="60" width="50" height="100" fill="#9aa4b4"/><text x="125" y="115" text-anchor="middle" font-size="12" fill="#1a1715" font-weight="700">цинк</text><text x="125" y="130" text-anchor="middle" font-size="11" fill="#1a1715">(−)</text><rect x="250" y="60" width="50" height="100" fill="#333130"/><text x="275" y="115" text-anchor="middle" font-size="12" fill="#cfe3ff" font-weight="700">уголь</text><text x="275" y="130" text-anchor="middle" font-size="11" fill="#cfe3ff">(+)</text><text x="200" y="45" text-anchor="middle" font-size="12" fill="#ffd166">электролит (паста)</text><g id="io"></g><path d="M125 50V20H275V50" stroke="#7f93b3" stroke-width="4" fill="none"/><g id="ew"></g><text x="200" y="196" text-anchor="middle" font-size="12" fill="#9fb4d0">цинк отдаёт электроны, химия «качает» ионы</text>`) + '<div class="ga-cap">Внутри батарейки идёт химическая реакция: цинк растворяется и отдаёт электроны. Им некуда деваться, кроме как по проводу к «+». Когда цинк кончился — батарейка села.</div>');
    const io = $(r, '#io'); io.innerHTML = Array.from({ length: 10 }, () => '<circle r="5" fill="#ffd166" opacity=".8"/>').join(''); const fl = Flow($(r, 'svg'), 'M125 50V20H275V50', 6);
    return ticker((dt, t) => { [...io.children].forEach((c, i) => { const p = ((t * 0.25 + i * 0.1) % 1); c.setAttribute('cx', 155 + p * 90); c.setAttribute('cy', 75 + (i % 5) * 18 + Math.sin(t * 2 + i) * 4); }); fl.step(dt, 60, 0, 0); });
  };

  // ===== 17. Лампа накаливания и светодиод =====
  A.bulb = (el) => {
    const r = panel(el, '<div class="ga-two"><div><b>Лампа накаливания</b>' + sv(120, 120, DEFS + '<circle cx="60" cy="50" r="38" fill="url(#ga-glow)" id="gb1"/><circle cx="60" cy="50" r="30" fill="#fff6d0" fill-opacity=".25" stroke="#aeb9cc" stroke-width="3"/><path d="M48 82L52 52L56 66L60 48L64 66L68 52L72 82" stroke="#ff9d2e" stroke-width="2.6" fill="none"/><rect x="48" y="82" width="24" height="22" rx="3" fill="url(#ga-metal)"/>') + '<div class="ga-meter"><i style="--w:10%;background:#ffd166"></i><small>10% — свет, 90% — тепло</small></div></div><div><b>Светодиод</b>' + sv(120, 120, DEFS + '<circle cx="60" cy="48" r="40" fill="url(#ga-glow)" id="gb2" opacity=".9"/><path d="M36 82V48A24 24 0 0 1 84 48V82Z" fill="#ff6978" fill-opacity=".75" stroke="#ffffff" stroke-opacity=".5" stroke-width="2"/><path d="M52 82V60M68 82V60" stroke="#c8d0dd" stroke-width="3"/><path d="M44 88V108M76 88V108" stroke="#aeb9cc" stroke-width="3"/>') + '<div class="ga-meter"><i style="--w:40%;background:#4bd49a"></i><small>~40% — свет, меньше тепла</small></div></div></div><div class="ga-cap">Лампа накаливания греет нить до 2500 °C — почти вся энергия уходит в тепло. Светодиод светится «холодно», поэтому экономичнее и живёт в десятки раз дольше. Лампы накаливания потому и ушли с рынка.</div>');
    return ticker((dt, t) => { $(r, '#gb1').setAttribute('opacity', (0.7 + 0.3 * Math.sin(t * 6)).toFixed(2)); });
  };

  // ===== 18. Светодиод: p-n переход и цвета =====
  A.ledpn = (el) => {
    const C = [['Красный', '#ff4d5e', 1.9, 'самый простой и самый первый (1962 год): материал давно освоен, кристаллы выращивать легко'], ['Жёлтый/оранжевый', '#ffb000', 2.1, 'чуть сложнее красного, 1970-е'], ['Зелёный', '#35d07f', 2.3, 'появился в 1970-х, но яркий — позже'], ['Синий', '#4d7bff', 3.2, 'самый трудный: нужен нитрид галлия, а хороший кристалл не получался 30 лет. В 2014 году за это дали Нобелевскую премию'], ['Белый', '#f4f7ff', 3.2, 'это синий светодиод + жёлтый люминофор: смешение даёт белый']];
    const r = panel(el, sv(400, 170, DEFS + `<rect width="400" height="170" rx="12" fill="#1a1613"/><rect x="40" y="40" width="150" height="70" fill="#594d45"/><rect x="210" y="40" width="150" height="70" fill="#7a3f3f"/><text x="115" y="130" text-anchor="middle" font-size="12" fill="#9ad8ff">область n: электроны</text><text x="285" y="130" text-anchor="middle" font-size="12" fill="#ffb3b3">область p: «дырки»</text><rect x="190" y="40" width="20" height="70" fill="#1a1715" stroke="#ffffff" stroke-opacity=".3"/><g id="pn"></g><g id="ph"></g>`) + '<div class="ga-btns wrap">' + C.map((c, i) => `<button class="btn inline${i === 0 ? ' on' : ''}" data-i="${i}" style="border-color:${c[1]}">${c[0]}</button>`).join('') + '</div><div class="ga-read" id="lr"></div><div class="ga-cap" id="lc"></div>');
    let col = 0; const pn = $(r, '#pn'); const P = Array.from({ length: 7 }, (_, i) => ({ y: 52 + i * 9, p: i / 7 })); pn.innerHTML = P.map(() => '<circle r="5" fill="#52c5ff" stroke="#ffffff" stroke-opacity=".7"/><circle r="5" fill="none" stroke="#ffb3b3" stroke-width="2"/>').join('');
    const show = (i) => { col = i; r.querySelectorAll('[data-i]').forEach((b) => b.classList.toggle('on', +b.dataset.i === i)); $(r, '#lr').innerHTML = `Прямое напряжение ≈ <b>${f1(C[i][2])} В</b> — чем выше, тем «тяжелее» цвет`; $(r, '#lc').innerHTML = `<b>${C[i][0]}:</b> ${C[i][3]}.`; }; show(0);
    r.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => show(+b.dataset.i); });
    const flashes = []; const ph = $(r, '#ph');
    return ticker((dt, t) => { [...pn.children].forEach((c, k) => { const i = (k / 2) | 0, e = k % 2 === 0; const p = (t * 0.4 + P[i].p) % 1; const x = e ? 40 + p * 150 : 360 - p * 150; c.setAttribute('cx', x); c.setAttribute('cy', P[i].y + (e ? 0 : 3)); }); if (Math.random() < 0.18) flashes.push({ y: 50 + Math.random() * 50, a: 1 }); ph.innerHTML = flashes.map((f) => `<g transform="translate(200 ${f.y})" opacity="${f.a.toFixed(2)}"><circle r="${3 + (1 - f.a) * 14}" fill="${C[col][1]}" opacity=".7"/><path d="M0 -4L0 -22" stroke="${C[col][1]}" stroke-width="3"/></g>`).join(''); flashes.forEach((f) => { f.a -= dt * 2.2; }); while (flashes.length && flashes[0].a <= 0) flashes.shift(); });
  };

  // ===== 19. Простая цепь по шагам =====
  A.steps = (el) => {
    const steps = ['Батарея создаёт «давление»: на «−» много электронов, на «+» мало.', 'Электроны уходят с «−» по проводу к выключателю.', 'Выключатель замкнут — путь свободен.', 'В лампе нить сопротивляется току, раскаляется и светится.', 'Электроны возвращаются к «+» батареи. Круг замкнулся — поэтому он и называется цепью.'];
    const r = panel(el, sv(400, 230, DEFS + `<rect width="400" height="230" rx="12" fill="#1a1613"/>${wires('M70 60H150M250 60H330V170H70V60')}<g id="hl"></g><g id="lp"></g>${battery(70, 115)}<circle cx="150" cy="60" r="6" fill="#aeb9cc"/><circle cx="250" cy="60" r="6" fill="#aeb9cc"/><path d="M150 60H244" stroke="#ffd166" stroke-width="6" stroke-linecap="round"/><text x="200" y="215" text-anchor="middle" font-size="12" fill="#9fb4d0">электроны: от «−» к «+»</text>`) + '<div class="ga-cap" id="sc"></div><div class="ga-btns"><button class="btn inline" id="pv">←</button><span id="si"></span><button class="btn inline" id="nx">→</button></div>');
    const hlPath = [['M70 140V170H330', 0], ['M70 60H150', 1], ['M150 60H250', 2], ['M250 60H330V115', 3], ['M330 170V115', 4]]; let k = 0; const fl = Flow($(r, 'svg'), 'M70 170H330V60H70', 12);
    const U = () => { $(r, '#sc').innerHTML = `<b>Шаг ${k + 1} из 5.</b> ${steps[k]}`; $(r, '#si').textContent = (k + 1) + '/5'; $(r, '#hl').innerHTML = `<path d="${['M70 170H330', 'M70 115V60H150', 'M150 60H250', 'M330 60V115', 'M330 170V115'][k]}" stroke="#ffd166" stroke-width="12" fill="none" opacity=".35" stroke-linecap="round"><animate attributeName="opacity" values=".15;.6;.15" dur="1.2s" repeatCount="indefinite"/></path>`; $(r, '#lp').innerHTML = lamp(330, 115, k >= 3 ? 0.9 : 0.1); }; U();
    $(r, '#pv').onclick = () => { k = (k + 4) % 5; U(); }; $(r, '#nx').onclick = () => { k = (k + 1) % 5; U(); };
    return ticker((dt) => fl.step(dt, 70, 0, 0));
  };

  // ===== 20. Измерительные приборы: как подключать =====
  A.meters = (el) => {
    const r = panel(el, sv(400, 230, DEFS + `<rect width="400" height="230" rx="12" fill="#1a1613"/>${wires('M60 60H120M220 60H340V150H60V60')}<g id="lp"></g><g id="mt"></g>${battery(60, 105)}`) + '<div class="ga-btns"><button class="btn inline on" data-k="v">🅥 Вольтметр: параллельно</button><button class="btn inline" data-k="a">🅐 Амперметр: последовательно</button></div><div class="ga-cap" id="mc"></div>');
    let k = 'v'; const fl = Flow($(r, 'svg'), 'M60 150H340V60H220M120 60H60V150', 12);
    const U = () => { r.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('on', b.dataset.k === k)); $(r, '#lp').innerHTML = lamp(340, 105, 0.9) + `<g transform="translate(170 60)"><rect x="-50" y="-14" width="100" height="28" rx="6" fill="#1a1613" stroke="#aeb9cc" stroke-width="2"/><text y="5" text-anchor="middle" font-size="12" fill="#9fb4d0">${k === 'a' ? '' : 'участок цепи'}</text></g>`; $(r, '#mt').innerHTML = k === 'v' ? `<path d="M120 60V100H220V60" stroke="#ff7a85" stroke-width="3" fill="none" stroke-dasharray="5 4"/><g transform="translate(170 100)"><circle r="26" fill="#10241a" stroke="#4bd49a" stroke-width="3"/><text y="7" text-anchor="middle" font-size="22" font-weight="700" fill="#4bd49a">V</text></g>` : `<g transform="translate(170 60)"><circle r="24" fill="#2a2010" stroke="#ffd166" stroke-width="3"/><text y="7" text-anchor="middle" font-size="22" font-weight="700" fill="#ffd166">A</text></g>`; $(r, '#mc').innerHTML = k === 'v' ? '<b>Вольтметр</b> меряет разницу между двумя точками, поэтому его подключают «рядом» с деталью — параллельно. У него огромное внутреннее сопротивление: он почти не влияет на цепь.' : '<b>Амперметр</b> меряет ток, который через него проходит, поэтому его включают «в разрыв» — последовательно. У него крошечное сопротивление. Если подключить его параллельно, получится короткое замыкание!'; }; U();
    r.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { k = b.dataset.k; U(); }; });
    return ticker((dt) => fl.step(dt, 70, 0, 0));
  };

  // ===== 21. Последовательно и параллельно =====
  A.sp = (el) => {
    const r = panel(el, '<div class="ga-btns"><button class="btn inline on" data-m="s">➡ Последовательно</button><button class="btn inline" data-m="p">⇉ Параллельно</button><button class="btn inline" id="rm">🔧 Выкрутить лампу 1</button></div>' + sv(400, 210, DEFS + '<rect width="400" height="210" rx="12" fill="#1a1613"/><g id="wr"></g><g id="l1"></g><g id="l2"></g>') + '<div class="ga-cap" id="sc"></div>');
    let m = 's', out = false; const svg = $(r, 'svg');
    const U = () => { r.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === m)); $(r, '#rm').textContent = out ? '🔧 Вкрутить лампу 1' : '🔧 Выкрутить лампу 1'; const b1 = out ? 0 : m === 's' ? 0.55 : 0.9, b2 = m === 's' ? (out ? 0 : 0.55) : 0.9; if (m === 's') { $(r, '#wr').innerHTML = wires('M40 105H110M170 105H230M290 105H360V185H40V105'); $(r, '#l1').innerHTML = lamp(140, 105, b1); $(r, '#l2').innerHTML = lamp(260, 105, b2); } else { $(r, '#wr').innerHTML = wires('M40 105H90M40 105V185H360V105H320M90 40H320M90 40V170M320 40V170'); $(r, '#wr').innerHTML = wires('M40 70H360M40 150H360M110 70V150M290 70V150M40 70V150M360 70V150'); $(r, '#l1').innerHTML = lamp(110, 110, b1); $(r, '#l2').innerHTML = lamp(290, 110, b2); } $(r, '#sc').innerHTML = m === 's' ? '<b>Последовательно:</b> один путь для тока. Выкрутишь одну лампу — кольцо разорвано, гаснут <b>обе</b>. Напряжение делится, лампы светят тусклее. (Так были устроены старые ёлочные гирлянды.)' : '<b>Параллельно:</b> у тока несколько путей. Выкрутишь одну лампу — вторая светит как ни в чём не бывало. Каждая получает полное напряжение. Так подключены все розетки в доме.'; }; U();
    r.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { m = b.dataset.m; U(); }; }); $(r, '#rm').onclick = () => { out = !out; U(); }; return () => {};
  };

  // ===== 22. Диод как клапан =====
  A.diode = (el) => {
    const r = panel(el, sv(400, 170, DEFS + `<rect width="400" height="170" rx="12" fill="#1a1613"/><path d="M30 85H370" stroke="#564f4a" stroke-width="26" stroke-linecap="round"/><path d="M30 85H370" stroke="#1a1613" stroke-width="18" stroke-linecap="round"/><g transform="translate(200 85)"><path d="M-22-26V26L24 0Z" fill="#aeb9cc" stroke="#ffffff" stroke-width="2"/><path d="M28-28V28" stroke="#ffffff" stroke-width="6"/></g><text x="200" y="30" text-anchor="middle" font-size="12" fill="#9fb4d0">диод пропускает только так →</text><g id="dr"></g><text id="dx" x="200" y="150" text-anchor="middle" font-size="16" font-weight="700"></text>`) + '<div class="ga-btns"><button class="btn inline on" data-d="1">Ток вперёд (A → K)</button><button class="btn inline" data-d="-1">Ток назад (K → A)</button></div><div class="ga-cap"><b>Диод — обратный клапан для тока.</b> Вперёд — пропускает (теряя около 0,7 В), назад — закрыт. Из этого свойства получаются выпрямители, защита от переполюсовки и многое другое.</div>');
    let d = 1; const dr = $(r, '#dr'); dr.innerHTML = Array.from({ length: 14 }, () => '<circle r="5" fill="#52c5ff" stroke="#ffffff" stroke-opacity=".7"/>').join('');
    r.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { d = +b.dataset.d; r.querySelectorAll('[data-d]').forEach((x) => x.classList.toggle('on', x === b)); }; });
    let off = 0; const N = 14, WALL = 168;
    return ticker((dt) => {
      off += dt * 90; $(r, '#dx').textContent = d === 1 ? '✔ проходит' : '✖ заперт'; $(r, '#dx').setAttribute('fill', d === 1 ? '#4bd49a' : '#ff6978');
      [...dr.children].forEach((c, i) => {
        const base = (i * 26 + off) % 340; let x = base;
        if (d === -1) x = base < WALL - 30 - (i % 4) * 7 ? base : WALL - 30 - (i % 4) * 7 + Math.sin(off * 0.1 + i) * 2; // упираются в «стенку»
        c.setAttribute('cx', d === 1 ? 30 + x : 370 - x); c.setAttribute('cy', 85);
        if (d === -1) c.setAttribute('cx', 370 - Math.min(base, 170 - (i % 4) * 8 + Math.sin(off * 0.1 + i) * 2));
      });
    });
  };

  // ===== 23. Предохранитель =====
  A.fuse = (el) => {
    const r = panel(el, sv(400, 140, DEFS + '<rect width="400" height="140" rx="12" fill="#1a1613"/><rect x="120" y="45" width="160" height="50" rx="10" fill="#e8ecf4" fill-opacity=".2" stroke="#aeb9cc" stroke-width="3"/><rect x="100" y="55" width="30" height="30" fill="url(#ga-metal)"/><rect x="270" y="55" width="30" height="30" fill="url(#ga-metal)"/><path id="fw" d="M130 70H270" stroke="#ffd166" stroke-width="3"/><text id="fs" x="200" y="125" text-anchor="middle" font-size="14" font-weight="700" fill="#4bd49a">целый</text>') + slider('fa', 'Ток, А', 1, 20, 1, 5) + '<div class="ga-btns"><button class="btn inline" id="fr">🔁 Заменить предохранитель</button></div><div class="ga-cap">Предохранитель — тонкая проволочка, рассчитанная на ток (здесь 10 А). Если ток больше — она перегорает и разрывает цепь, спасая провода и приборы. Он принимает удар на себя.</div>');
    let blown = 0; $(r, '#fr').onclick = () => { blown = 0; };
    return ticker((dt, t) => { const a = +$(r, '#fa').value; $(r, '#fav').textContent = a + ' А'; if (a > 10 && !blown) blown = Math.max(0.0001, blown + dt); if (a > 10 && blown) blown += dt; const dead = blown > 0.8; $(r, '#fw').setAttribute('stroke', dead ? '#494543' : a > 10 ? '#ff5a3a' : '#ffd166'); $(r, '#fw').setAttribute('d', dead ? 'M130 70H180M220 70H270' : 'M130 70H270'); $(r, '#fw').setAttribute('stroke-width', a > 10 && !dead ? 4 + Math.sin(t * 30) : 3); const s = $(r, '#fs'); s.textContent = dead ? '💥 перегорел' : a > 10 ? 'нагревается…' : 'целый'; s.setAttribute('fill', dead ? '#ff6978' : a > 10 ? '#ffb000' : '#4bd49a'); });
  };

  // ===== 24. Диагностика: алгоритм поиска неисправности =====
  A.diagflow = (el) => {
    const N = { s: ['Прибор не работает', [['Питание есть?', 'p']]], p: ['Проверь питание: батарея, вилка, предохранитель. Мультиметр на «V» между + и −.', [['Напряжения нет', 'n'], ['Напряжение есть', 'y']]], n: ['Нет напряжения → причина в источнике или в обрыве «до» него. Проверь батарею, предохранитель, шнур, выключатель.', [['Заново', 's']]], y: ['Питание есть → идём по цепи от источника к нагрузке и ищем место, где напряжение «пропало».', [['Напряжение пропало на детали', 'd'], ['Напряжение есть везде, но не работает', 'l']]], d: ['Деталь, после которой напряжения нет, — обрыв или плохой контакт. Выключи прибор, проверь деталь омметром/прозвонкой и замени.', [['Заново', 's']]], l: ['Нагрузка (лампа, мотор, светодиод) неисправна или включена неправильно (полярность!). Проверь направление и сам прибор.', [['Заново', 's']]] };
    const r = panel(el, '<div class="ga-chat" id="ch"></div><div class="ga-btns wrap" id="op"></div>'); let hist = [];
    const go = (k) => { const n = N[k]; $(r, '#ch').insertAdjacentHTML('beforeend', `<div class="ga-b me">${n[0]}</div>`); $(r, '#ch').scrollTop = 9e4; $(r, '#op').innerHTML = n[1].map((o) => `<button class="btn inline" data-k="${o[1]}">${o[0]}</button>`).join(''); $(r, '#op').querySelectorAll('button').forEach((b) => { b.onclick = () => { $(r, '#ch').insertAdjacentHTML('beforeend', `<div class="ga-b you">${b.textContent}</div>`); if (b.dataset.k === 's') $(r, '#ch').innerHTML = ''; go(b.dataset.k); }; }); };
    go('s'); return () => {};
  };

  // ===== 25. Выпрямитель =====
  A.rectifier = (el) => {
    const r = panel(el, sv(400, 220, `<rect width="400" height="220" rx="12" fill="#1a1613"/><g transform="translate(20 15)">${graphBox(360, 80)}<path id="in" stroke="#ffd166" stroke-width="3" fill="none"/><text x="6" y="14" font-size="11" fill="#ffd166">вход: переменный</text></g><g transform="translate(20 120)">${graphBox(360, 80)}<path id="out" stroke="#4bd49a" stroke-width="3" fill="none"/><text x="6" y="14" font-size="11" fill="#4bd49a">после диода: только «плюсовые» половинки</text></g>`) + '<div class="ga-btns"><button class="btn inline on" data-m="h">Один диод</button><button class="btn inline" data-m="f">Диодный мост (две полуволны)</button></div><div class="ga-cap">Диод пропускает только положительные половинки волны. Диодный мост «переворачивает» и отрицательные — на выходе ток всегда одного знака, а конденсатор потом его сгладит.</div>');
    let m = 'h', t = 0; const pts = (fn) => 'M0 40' + Array.from({ length: 73 }, (_, i) => `L${i * 5} ${40 - fn(i)}`).join('');
    r.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { m = b.dataset.m; r.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b)); }; });
    return ticker((dt) => { t += dt * 2; const s = (i) => Math.sin(i / 72 * Math.PI * 4 - t); $(r, '#in').setAttribute('d', pts((i) => 32 * s(i))); $(r, '#out').setAttribute('d', pts((i) => (m === 'h' ? Math.max(0, 32 * s(i)) - 0 : Math.abs(32 * s(i))) - (m === 'h' ? 0 : 0) )); });
  };

  // ===== 26. Печатная плата и деталь «вживую» (приближение) =====
  A.pcb = (el) => {
    const r = panel(el, sv(400, 220, `<defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f7a45"/><stop offset="1" stop-color="#0f4a28"/></linearGradient></defs><rect width="400" height="220" rx="12" fill="url(#g1)"/><g stroke="#4fd286" stroke-width="5" fill="none" stroke-linejoin="round"><path d="M60 110H140M200 110H260M320 110V60H260M60 110V170H320V110"/></g><g fill="#d9c27a" stroke="#6b5a22"><circle cx="60" cy="110" r="9"/><circle cx="140" cy="110" r="9"/><circle cx="200" cy="110" r="9"/><circle cx="260" cy="110" r="9"/><circle cx="260" cy="60" r="9"/><circle cx="320" cy="110" r="9"/></g><rect x="140" y="98" width="60" height="24" rx="10" fill="#d9c59a" stroke="#8a7440"/><rect x="156" y="98" width="8" height="24" fill="#7a4b21"/><rect x="170" y="98" width="8" height="24" fill="#111111"/><rect x="184" y="98" width="8" height="24" fill="#e0353f"/><g fill="#ffffff" font-size="11" font-family="monospace"><text x="150" y="90">R1</text><text x="46" y="96">+</text></g>`) + '<div class="ga-cap">Печатная плата — это те же провода, только «нарисованные» медной дорожкой на пластине. Детали вставляют в отверстия и припаивают к площадкам. Схема в голове электрика превращается в плату в руках.</div>');
    return () => {};
  };

  // ===== Часть 2 =====
  // 27. Конденсатор: заряд и разряд (RC)
  A.rc = (el) => {
    const r = panel(el, sv(420, 250, DEFS + `<rect width="420" height="250" rx="12" fill="#1a1613"/><g transform="translate(30 20)"><rect x="0" y="0" width="90" height="120" rx="8" fill="#392f28" stroke="#52c5ff" stroke-width="2"/><rect id="fill" x="3" y="117" width="84" height="0" fill="#2a8fd6"/><text x="45" y="138" text-anchor="middle" font-size="11" fill="#9ad8ff">конденсатор = бачок</text></g><g transform="translate(160 20)">${graphBox(240, 120)}<path id="cv" d="" stroke="#ffd166" stroke-width="3" fill="none"/><path d="M0 12H240" stroke="#4bd49a" stroke-dasharray="3 4"/><text x="236" y="10" text-anchor="end" font-size="10" fill="#4bd49a">напряжение источника</text><circle id="cd" r="5" fill="#ffffff"/><text x="6" y="112" font-size="10" fill="#9fb4d0">время →</text></g><text id="vt" x="210" y="180" text-anchor="middle" font-size="15" font-weight="700" fill="#ffd166"></text>`) + '<div class="ga-btns"><button class="btn primary" id="go">⚡ Зарядить</button><button class="btn inline" id="rs">⤵ Разрядить</button></div>' + slider('rr', 'Резистор R, кОм', 1, 100, 1, 20) + slider('rcap', 'Ёмкость C, мкФ', 10, 470, 10, 100) + '<div class="ga-cap">Конденсатор — «бачок» для заряда. Через резистор он наполняется не сразу: сначала быстро, потом всё медленнее. Время, за которое он набирает ≈63% напряжения, называют <b>τ = R × C</b>. Больше R или C — дольше заряд.</div>');
    let mode = 'c', t = 0, v = 0; $(r, '#go').onclick = () => { mode = 'c'; t = 0; v = 0; if (root.Sound) root.Sound.sfx('power'); }; $(r, '#rs').onclick = () => { mode = 'd'; t = 0; v = 1; if (root.Sound) root.Sound.sfx('off'); };
    const pts = [];
    return ticker((dt) => { const R = +$(r, '#rr').value, C = +$(r, '#rcap').value, tau = R * C / 1000; $(r, '#rrv').textContent = R + ' кОм'; $(r, '#rcapv').textContent = C + ' мкФ'; t += dt * 1; const x = Math.min(240, t / (tau * 5) * 240); const val = mode === 'c' ? 1 - Math.exp(-t / tau) : Math.exp(-t / tau); v = val; if (t < tau * 5 + 0.1) { if (!pts.length || pts[pts.length - 1][0] < x) pts.push([x, 108 - val * 96]); } $(r, '#cv').setAttribute('d', pts.length ? 'M' + pts.map((p) => p.join(' ')).join('L') : ''); $(r, '#cd').setAttribute('cx', Math.min(240, x)); $(r, '#cd').setAttribute('cy', 108 - val * 96); $(r, '#fill').setAttribute('height', val * 114); $(r, '#fill').setAttribute('y', 117 - val * 114); $(r, '#vt').textContent = `τ = R×C = ${f1(tau, 2)} с · заряд ${Math.round(val * 100)}%`; if (t < 0.02) pts.length = 0; });
  };
  // 28. Катушка: «инерция» тока
  A.ind = (el) => {
    const r = panel(el, sv(420, 220, `<rect width="420" height="220" rx="12" fill="#1a1613"/><g transform="translate(30 20)">${graphBox(360, 140)}<path id="iv" d="" stroke="#ff9f5a" stroke-width="3" fill="none"/><path d="M0 14H360" stroke="#4bd49a" stroke-dasharray="3 4"/><text x="354" y="10" text-anchor="end" font-size="10" fill="#4bd49a">ток без катушки</text><circle id="id" r="5" fill="#ffffff"/></g><g id="wheel" transform="translate(210 190)"><circle r="16" fill="#3c342f" stroke="#52c5ff" stroke-width="3"/><path d="M-16 0H16M0-16V16" stroke="#52c5ff" stroke-width="3"/></g><text x="240" y="195" font-size="11" fill="#9fb4d0">← катушка = тяжёлый маховик</text>`) + '<div class="ga-btns"><button class="btn primary" id="go">⚡ Включить ток</button></div>' + slider('ll', 'Индуктивность L, мГн', 10, 500, 10, 100) + '<div class="ga-cap">Катушка не любит резких перемен: ток в ней нарастает медленно, как раскручивается тяжёлый маховик. А если ток резко оборвать, катушка выдаст всплеск напряжения — поэтому рядом с реле ставят диод.</div>');
    let t = 0, pts = [], rot = 0; $(r, '#go').onclick = () => { t = 0; pts = []; if (root.Sound) root.Sound.sfx('power'); };
    return ticker((dt) => { const L = +$(r, '#ll').value; $(r, '#llv').textContent = L + ' мГн'; t += dt; const tau = L / 400, x = Math.min(360, t / (tau * 5) * 360), val = 1 - Math.exp(-t / tau); if (t < tau * 5 + 0.1 && (!pts.length || pts[pts.length - 1][0] < x)) pts.push([x, 126 - val * 112]); $(r, '#iv').setAttribute('d', pts.length ? 'M' + pts.map((p) => p.join(' ')).join('L') : ''); $(r, '#id').setAttribute('cx', Math.min(360, x)); $(r, '#id').setAttribute('cy', 126 - val * 112); rot += dt * val * 400; $(r, '#wheel').setAttribute('transform', `translate(210 190) rotate(${rot % 360})`); });
  };
  // 29. Транзистор — кран, управляемый слабой струйкой
  A.transistor = (el) => {
    const r = panel(el, sv(420, 230, DEFS + `<rect width="420" height="230" rx="12" fill="#1a1613"/><path d="M60 40H200V120" stroke="#564f4a" stroke-width="16" fill="none" stroke-linejoin="round"/><path d="M60 40H200V120" stroke="#1a1613" stroke-width="9" fill="none" stroke-linejoin="round"/><path d="M200 160V210H60" stroke="#564f4a" stroke-width="16" fill="none"/><path d="M200 160V210H60" stroke="#1a1613" stroke-width="9" fill="none"/><path d="M360 140H235" stroke="#564f4a" stroke-width="9"/><g id="dr"></g><rect x="176" y="118" width="48" height="44" rx="8" fill="#423c38" stroke="#aeb9cc" stroke-width="2"/><rect id="gt" x="182" y="123" width="36" height="${0}" fill="#1a1613"/><text x="200" y="146" text-anchor="middle" font-size="13" font-weight="700" fill="#ffd166">NPN</text><text x="360" y="128" text-anchor="end" font-size="11" fill="#9fb4d0">слабый ток базы ↓</text><text x="80" y="30" font-size="11" fill="#9fb4d0">большой ток коллектора</text><g id="lp"></g>`) + slider('ib', 'Ток базы (слабая струйка), мкА', 0, 100, 1, 20) + '<div class="ga-read" id="tr"></div><div class="ga-cap">Транзистор — кран, который управляется почти невесомым током. Маленький ток базы открывает большой ток коллектора (в сотню раз больше!). При нуле — кран закрыт, при достаточном токе — открыт полностью. Из таких «кранов» построены усилители и компьютеры.</div>');
    const dr = $(r, '#dr'); dr.innerHTML = Array.from({ length: 18 }, () => '<circle r="3.6" fill="#7fd0ff"/>').join(''); const path = document.createElementNS(NS, 'path'); path.setAttribute('d', 'M60 40H200V120M200 160V210H60'); path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'none'); dr.appendChild(path); const len = path.getTotalLength(); let off = 0;
    return ticker((dt) => { const ib = +$(r, '#ib').value, ic = Math.min(ib * 100, 8000), pct = ic / 8000; $(r, '#ibv').textContent = ib + ' мкА'; $(r, '#tr').innerHTML = `Ток базы ${ib} мкА → ток коллектора ≈ <b>${f1(ic / 1000, 1)} мА</b> (усиление ×100${ib * 100 > 8000 ? ', предел: транзистор открыт полностью' : ''})`; off += dt * pct * 260; [...dr.children].forEach((c, i) => { if (c.tagName !== 'circle') return; const s = ((i * (len / 18) + off) % len); const p = path.getPointAtLength(s); c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); c.style.display = pct > 0.02 ? '' : 'none'; }); });
  };
  // 30. ШИМ
  A.pwm = (el) => {
    const r = panel(el, sv(420, 230, DEFS + `<rect width="420" height="230" rx="12" fill="#1a1613"/><g transform="translate(20 15)">${graphBox(300, 90)}<path id="sq" d="" stroke="#ffd166" stroke-width="3" fill="none"/></g><g id="lp"></g><g transform="translate(20 120)"><rect width="380" height="14" rx="7" fill="#181412" stroke="#463f3a"/><rect id="avg" width="0" height="14" rx="7" fill="#4bd49a"/><text y="32" font-size="12" fill="#9fb4d0" id="at"></text></g>`) + slider('du', 'Скважность (доля «включено»), %', 5, 95, 5, 50) + '<div class="ga-cap">ШИМ (PWM) — как быстро щёлкать выключателем: чем дольше «включено» в каждом периоде, тем ярче лампа и быстрее мотор. Глаз не видит мигания, а средняя мощность плавно меняется. Так диммируют светодиоды и регулируют скорость вентиляторов.</div>');
    let ph = 0; return ticker((dt) => { const d = +$(r, '#du').value / 100; $(r, '#duv').textContent = Math.round(d * 100) + '%'; ph = (ph + dt * 1.2) % 1; let s = 'M0 80'; for (let i = 0; i < 4; i++) { const x0 = ((i - ph + 1) % 4) * 75; const a = Math.max(0, x0), b = Math.min(300, x0 + 75 * d), c = Math.min(300, x0 + 75); } const pts = []; for (let x = 0; x <= 300; x += 3) { const t = ((x / 75) + ph) % 1; pts.push(`${x} ${t < d ? 14 : 76}`); } $(r, '#sq').setAttribute('d', 'M' + pts.join('L')); $(r, '#avg').setAttribute('width', d * 380); $(r, '#at').textContent = `среднее напряжение ≈ ${f1(9 * d, 1)} В из 9 В`; $(r, '#lp').innerHTML = `<g transform="translate(360 60)">${lamp(0, 0, d).replace('translate(0 0)', '')}</g>`; });
  };
  // 31. Таймер 555: мигалка
  A.t555 = (el) => {
    const r = panel(el, sv(420, 230, DEFS + `<rect width="420" height="230" rx="12" fill="#1a1613"/><g transform="translate(20 15)">${graphBox(300, 90)}<path id="sq" d="" stroke="#52c5ff" stroke-width="3" fill="none"/></g><g id="lp"></g><text x="360" y="120" text-anchor="middle" font-size="11" fill="#9fb4d0">светодиод</text><g transform="translate(20 125)"><rect width="100" height="64" rx="6" fill="#23211f" stroke="#aeb9cc" stroke-width="2"/><text x="50" y="30" text-anchor="middle" font-size="22" font-weight="700" fill="#cfe3ff">555</text><text x="50" y="50" text-anchor="middle" font-size="10" fill="#9fb4d0">таймер</text></g>`) + slider('r1', 'R1, кОм', 1, 100, 1, 10) + slider('r2', 'R2, кОм', 1, 100, 1, 47) + slider('cc', 'C, мкФ', 1, 100, 1, 10) + '<div class="ga-read" id="fq"></div><div class="ga-cap">Таймер 555 — самая популярная микросхема-мигалка. Конденсатор то заряжается, то разряжается через резисторы, а микросхема переключает выход. Частота: <b>f ≈ 1,44 / ((R1 + 2·R2)·C)</b>. Больше R или C — реже мигает.</div>');
    let t = 0; return ticker((dt) => { const R1 = +$(r, '#r1').value, R2 = +$(r, '#r2').value, C = +$(r, '#cc').value; $(r, '#r1v').textContent = R1 + ' кОм'; $(r, '#r2v').textContent = R2 + ' кОм'; $(r, '#ccv').textContent = C + ' мкФ'; const f = 1.44 / ((R1 + 2 * R2) * 1000 * C * 1e-6), T = 1 / f, hi = (R1 + R2) / (R1 + 2 * R2); $(r, '#fq').innerHTML = `Частота ≈ <b>${f1(f, 2)} Гц</b>, период ${f1(T, 2)} с, «включено» ${Math.round(hi * 100)}%`; t += dt; const ph = (t / T) % 1, on = ph < hi; const pts = []; for (let x = 0; x <= 300; x += 3) { const tt = (((x / 300) * Math.min(4 * T, 8) / T) + ph) % 1; pts.push(`${x} ${tt < hi ? 14 : 76}`); } $(r, '#sq').setAttribute('d', 'M' + pts.join('L')); $(r, '#lp').innerHTML = `<g transform="translate(360 60)">${lamp(0, 0, on ? 0.95 : 0.0).replace('translate(0 0)', '')}</g>`; });
  };
  // 32. Логические вентили
  A.gates = (el) => {
    const G = { AND: [(a, b) => a & b, 'И: 1 только если оба входа = 1'], OR: [(a, b) => a | b, 'ИЛИ: 1, если хотя бы один вход = 1'], NAND: [(a, b) => 1 - (a & b), 'И-НЕ: наоборот от И'], XOR: [(a, b) => a ^ b, 'исключающее ИЛИ: 1, если входы разные'], NOT: [(a) => 1 - a, 'НЕ: переворачивает вход'] };
    const r = panel(el, '<div class="ga-btns wrap">' + Object.keys(G).map((g, i) => `<button class="btn inline${i === 0 ? ' on' : ''}" data-g="${g}">${g}</button>`).join('') + '</div>' + sv(420, 160, DEFS + '<rect width="420" height="160" rx="12" fill="#1a1613"/><g id="gv"></g>') + '<div class="ga-btns"><button class="btn" id="ba"></button><button class="btn" id="bb"></button></div><div id="tt"></div><div class="ga-cap" id="gc"></div>');
    let g = 'AND', a = 0, b = 0;
    const U = () => { r.querySelectorAll('[data-g]').forEach((x) => x.classList.toggle('on', x.dataset.g === g)); const fn = G[g][0], o = fn(a, b), two = g !== 'NOT'; $(r, '#ba').textContent = 'A = ' + a; $(r, '#bb').textContent = 'B = ' + b; $(r, '#bb').style.display = two ? '' : 'none'; $(r, '#gv').innerHTML = `<g stroke="#7f93b3" stroke-width="4" fill="none"><path d="M30 ${two ? 55 : 80}H150"/>${two ? '<path d="M30 105H150"/>' : ''}<path d="M270 80H370"/></g><rect x="150" y="35" width="120" height="90" rx="12" fill="#3c342f" stroke="#52c5ff" stroke-width="3"/><text x="210" y="88" text-anchor="middle" font-size="26" font-weight="700" fill="#cfe3ff">${g}</text><circle cx="22" cy="${two ? 55 : 80}" r="10" fill="${a ? '#4bd49a' : '#494543'}"/>${two ? `<circle cx="22" cy="105" r="10" fill="${b ? '#4bd49a' : '#494543'}"/>` : ''}<circle cx="385" cy="80" r="14" fill="${o ? '#ffd166' : '#494543'}" ${o ? 'filter="url(#ga-blur)"' : ''}/><circle cx="385" cy="80" r="12" fill="${o ? '#ffe9a0' : '#383533'}"/>`; const rows = two ? [[0, 0], [0, 1], [1, 0], [1, 1]] : [[0], [1]]; $(r, '#tt').innerHTML = '<table class="ga-tt"><tr>' + (two ? '<th>A</th><th>B</th>' : '<th>A</th>') + '<th>выход</th></tr>' + rows.map((x) => `<tr class="${(x[0] === a && (!two || x[1] === b)) ? 'on' : ''}">${x.map((v) => '<td>' + v + '</td>').join('')}<td><b>${fn(x[0], x[1])}</b></td></tr>`).join('') + '</table>'; $(r, '#gc').innerHTML = '<b>' + g + ':</b> ' + G[g][1] + '. Нажимай A и B — таблица подсветит строку.'; };
    U(); r.querySelectorAll('[data-g]').forEach((x) => { x.onclick = () => { g = x.dataset.g; U(); }; }); $(r, '#ba').onclick = () => { a ^= 1; U(); if (root.Sound) root.Sound.sfx('tick'); }; $(r, '#bb').onclick = () => { b ^= 1; U(); if (root.Sound) root.Sound.sfx('tick'); }; return () => {};
  };
  // 33. Операционный усилитель
  A.opamp = (el) => {
    const r = panel(el, sv(420, 220, DEFS + `<rect width="420" height="220" rx="12" fill="#1a1613"/><path d="M110 60L110 160L250 110Z" fill="#3c342f" stroke="#52c5ff" stroke-width="3"/><text x="130" y="82" font-size="16" fill="#cfe3ff">+</text><text x="130" y="148" font-size="18" fill="#cfe3ff">−</text><path d="M40 80H110M250 110H380" stroke="#7f93b3" stroke-width="4"/><g transform="translate(20 15)">${graphBox(160, 40)}<path id="vi" d="" stroke="#ffd166" stroke-width="2.5" fill="none"/></g><g transform="translate(240 150)">${graphBox(160, 60)}<path id="vo" d="" stroke="#4bd49a" stroke-width="2.5" fill="none"/><path d="M0 6H160M0 54H160" stroke="#ff6978" stroke-dasharray="3 4"/><text x="4" y="-4" font-size="10" fill="#ff6978">предел = питание</text></g><text x="40" y="70" font-size="10" fill="#ffd166">вход</text><text x="330" y="102" font-size="10" fill="#4bd49a">выход</text>`) + slider('ga', 'Усиление ×', 1, 20, 1, 5) + '<div class="ga-cap">Операционный усилитель делает копию сигнала побольше. Выход не может превысить напряжение питания — тогда вершинки волны «срезаются» (клиппинг), и звук начинает хрипеть. Попробуй поднять усиление.</div>');
    let t = 0; return ticker((dt) => { const g = +$(r, '#ga').value; $(r, '#gav').textContent = '×' + g; t += dt * 2; const pi = [], po = []; for (let x = 0; x <= 160; x += 4) { const v = Math.sin((x / 160) * Math.PI * 4 - t); pi.push(`${x} ${20 - v * 14}`); const o = Math.max(-1, Math.min(1, v * g * 0.2)); po.push(`${x} ${30 - o * 24}`); } $(r, '#vi').setAttribute('d', 'M' + pi.join('L')); $(r, '#vo').setAttribute('d', 'M' + po.join('L')); });
  };
  // 34. Делитель с датчиком (ночник)
  A.sensor = (el) => {
    const r = panel(el, sv(420, 220, DEFS + `<rect width="420" height="220" rx="12" fill="#1a1613"/><g id="sun" transform="translate(60 50)"></g><path d="M200 20V70" stroke="#7f93b3" stroke-width="4"/><rect x="180" y="70" width="40" height="40" rx="6" fill="#423c38" stroke="#ffd166" stroke-width="2"/><text x="200" y="96" text-anchor="middle" font-size="10" fill="#ffd166">фото-</text><text x="200" y="107" text-anchor="middle" font-size="10" fill="#ffd166">резистор</text><path d="M200 110V130" stroke="#7f93b3" stroke-width="4"/><rect x="180" y="130" width="40" height="30" rx="6" fill="#423c38" stroke="#aeb9cc" stroke-width="2"/><text x="200" y="150" text-anchor="middle" font-size="11" fill="#cfe3ff">R</text><path d="M200 160V200" stroke="#7f93b3" stroke-width="4"/><path d="M200 120H290" stroke="#4bd49a" stroke-width="3" stroke-dasharray="4 3"/><text x="294" y="124" font-size="12" font-weight="700" fill="#4bd49a" id="vo"></text><g id="lp"></g><text x="212" y="18" font-size="11" fill="#ff7a85">+9 В</text><text x="212" y="206" font-size="11" fill="#9fb4d0">0 В</text>`) + slider('li', 'Освещённость, %', 0, 100, 5, 70) + '<div class="ga-read" id="rd"></div><div class="ga-cap">Фоторезистор при свете — маленькое сопротивление, в темноте — большое. В паре с обычным резистором он делит напряжение: <b>в середине напряжение зависит от света</b>. Это сигнал, по которому транзистор или компаратор включает лампу. Именно так работает ночник.</div>');
    return ticker(() => { const l = +$(r, '#li').value / 100; $(r, '#liv').textContent = Math.round(l * 100) + '%'; const Rl = 100000 * Math.pow(0.012, l) + 500, R = 10000, vo = 9 * R / (R + Rl); $(r, '#vo').textContent = f1(vo, 2) + ' В'; $(r, '#rd').innerHTML = `Фоторезистор ≈ ${f1(Rl / 1000, 1)} кОм → в точке «середина» ${f1(vo, 2)} В · лампа ${vo > 4.5 ? '<b class="ok">включена</b> (темно)' : 'выключена (светло)'}`; $(r, '#sun').innerHTML = `<circle r="${14 + l * 12}" fill="#ffd166" opacity="${0.3 + l * 0.7}"/>${Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${i * 45})" d="M0-${24 + l * 14}V-${32 + l * 18}" stroke="#ffd166" stroke-width="3" opacity="${l}"/>`).join('')}`; $(r, '#lp').innerHTML = `<g transform="translate(350 130)">${lamp(0, 0, vo > 4.5 ? 0.95 : 0.05).replace('translate(0 0)', '')}</g>`; });
  };
  // 35. Реле
  A.relay = (el) => {
    const r = panel(el, sv(420, 230, DEFS + `<rect width="420" height="230" rx="12" fill="#1a1613"/><g transform="translate(30 30)"><text x="0" y="-8" font-size="11" fill="#9fb4d0">управление: слабая цепь 5 В</text><rect x="20" y="20" width="110" height="60" rx="8" fill="#3c342f" stroke="#52c5ff" stroke-width="2"/><path d="M34 50H116" stroke="#ffd166" stroke-width="3" stroke-dasharray="8 4"/><text x="75" y="95" text-anchor="middle" font-size="10" fill="#9fb4d0">катушка (электромагнит)</text></g><g transform="translate(230 30)"><text x="0" y="-8" font-size="11" fill="#9fb4d0">рабочая цепь: сильная нагрузка</text><circle cx="20" cy="70" r="5" fill="#aeb9cc"/><circle cx="130" cy="70" r="5" fill="#aeb9cc"/><path id="arm" d="" stroke="#ffd166" stroke-width="6" stroke-linecap="round"/><path d="M20 70H0M130 70H150V130" stroke="#7f93b3" stroke-width="3" fill="none"/></g><g id="lp"></g>`) + '<div class="ga-btns"><button class="btn primary" id="tg">🔘 Подать ток на катушку</button></div><div class="ga-cap" id="cp"></div>');
    let on = false; const U = () => { $(r, '#arm').setAttribute('d', on ? 'M20 70L130 70' : 'M20 70L112 36'); $(r, '#tg').textContent = on ? '🔘 Отключить катушку' : '🔘 Подать ток на катушку'; $(r, '#lp').innerHTML = `<g transform="translate(375 165)">${lamp(0, 0, on ? 0.95 : 0).replace('translate(0 0)', '')}</g>`; $(r, '#cp').innerHTML = on ? '<b>Катушка стала магнитом</b> — притянула пластину, контакты замкнулись, сильная цепь включилась.' : '<b>Катушка обесточена</b> — пружина отжала контакт, рабочая цепь разомкнута. Реле — «выключатель, которым управляет ток». Слабым сигналом включаем мощную нагрузку (и цепи при этом изолированы друг от друга).'; }; U();
    $(r, '#tg').onclick = () => { on = !on; U(); if (root.Sound) root.Sound.sfx(on ? 'snap' : 'tick'); }; return () => {};
  };
  // 36. Мотор: вращение и смена полярности
  A.motor = (el) => {
    const r = panel(el, sv(400, 220, DEFS + `<rect width="400" height="220" rx="12" fill="#1a1613"/><rect x="30" y="60" width="70" height="100" rx="8" fill="#e0353f"/><text x="65" y="118" text-anchor="middle" font-size="26" font-weight="700" fill="#ffffff">N</text><rect x="300" y="60" width="70" height="100" rx="8" fill="#2e6fe0"/><text x="335" y="118" text-anchor="middle" font-size="26" font-weight="700" fill="#ffffff">S</text><g id="ro" transform="translate(200 110)"><rect x="-70" y="-14" width="140" height="28" rx="14" fill="url(#ga-cu)" stroke="#7a3d12" stroke-width="2"/><circle r="10" fill="#aeb9cc"/></g><text id="mt" x="200" y="205" text-anchor="middle" font-size="13" fill="#ffd166"></text>`) + slider('mv', 'Напряжение, В (минус — наоборот)', -12, 12, 1, 6) + '<div class="ga-cap">Мотор — электромагнит между двух магнитов. Ток делает ротор магнитом, и он поворачивается, отталкиваясь и притягиваясь. Больше напряжение — быстрее вращение. Поменяешь полярность — мотор крутится в другую сторону. А если мотор вращать руками, он сам станет генератором!</div>');
    let a = 0; return ticker((dt) => { const v = +$(r, '#mv').value; $(r, '#mvv').textContent = v + ' В'; a += dt * v * 40; $(r, '#ro').setAttribute('transform', `translate(200 110) rotate(${a % 360})`); $(r, '#mt').textContent = v === 0 ? 'стоит' : (v > 0 ? '↻ вперёд, ' : '↺ назад, ') + Math.abs(v * 250) + ' об/мин'; });
  };
  // 37. Читаем схему ночника по блокам
  A.nightmap = (el) => {
    const B = [['Датчик', 'Фоторезистор + резистор: делитель напряжения. Свет меняется — меняется напряжение в середине.', 40, '#ffd166'], ['Усилитель (ключ)', 'Транзистор: слабый сигнал от датчика открывает сильный ток к лампе.', 160, '#52c5ff'], ['Нагрузка', 'Светодиод и резистор-ограничитель: загорается, когда транзистор открыт.', 280, '#ff6978']];
    const r = panel(el, sv(420, 150, DEFS + `<rect width="420" height="150" rx="12" fill="#1a1613"/>${B.map((b, i) => `<g class="nm" data-i="${i}" style="cursor:pointer"><rect x="${b[2]}" y="40" width="110" height="70" rx="12" fill="#3c342f" stroke="${b[3]}" stroke-width="3"/><text x="${b[2] + 55}" y="80" text-anchor="middle" font-size="13" font-weight="700" fill="${b[3]}">${b[0]}</text></g>`).join('')}<path d="M150 75H160M270 75H280" stroke="#7f93b3" stroke-width="3"/><text x="210" y="25" text-anchor="middle" font-size="12" fill="#9fb4d0">блок-схема ночника</text>`) + '<div class="ga-cap" id="nc">Любое устройство — набор блоков. Нажми на блок, чтобы узнать, что он делает.</div>');
    r.querySelectorAll('.nm').forEach((g) => { g.onclick = () => { $(r, '#nc').innerHTML = `<b>${B[g.dataset.i][0]}.</b> ${B[g.dataset.i][1]}`; r.querySelectorAll('.nm rect').forEach((x, i) => x.setAttribute('fill', i === +g.dataset.i ? '#2f4a7a' : '#3c342f')); if (root.Sound) root.Sound.sfx('tick'); }; });
    return () => {};
  };


  // ===== v3.9: анимации для практикума (часть 3) =====
  const BG = (w, h) => `<rect width="${w}" height="${h}" rx="12" fill="#1a1613"/>`;
  const sfx = (n) => { if (root.Sound) root.Sound.sfx(n); };
  // Потенциометр / делитель: движок снимает часть напряжения
  A.divider = (el) => {
    const r = panel(el, sv(420, 230, BG(420, 230) + `<text x="40" y="26" font-size="12" fill="#9fb4d0">Вход 9 В</text><rect x="70" y="40" width="40" height="150" rx="8" fill="#6b4a2e" stroke="#c9a06a" stroke-width="3"/><g id="wp"><path id="wpa" d="" fill="#ffd166"/></g><rect id="wf" x="76" y="46" width="28" height="0" fill="#ffb84a" opacity=".55"/><path d="M110 115H210" stroke="#ffd166" stroke-width="4"/><circle id="wd" cx="110" cy="115" r="6" fill="#ffd166"/><g transform="translate(230 40)"><rect width="150" height="150" rx="10" fill="#241e1a" stroke="#463f3a"/><rect id="vb" x="40" y="140" width="70" height="0" fill="#4bd49a"/><text x="75" y="22" text-anchor="middle" font-size="12" fill="#9fb4d0">выход</text><text id="vt" x="75" y="80" text-anchor="middle" font-size="26" font-weight="800" fill="#fff"></text></g>`) + slider('dp', 'Положение движка, %', 0, 100, 1, 50) + slider('dr', 'Нагрузка на выходе, кОм (∞ = 100)', 1, 100, 1, 100) + '<div class="ga-cap">Потенциометр — резистор с подвижным контактом. Движок делит его на две части, и на выходе получается часть входного напряжения. Подключённая нагрузка «подтягивает» выход вниз: чем она легче, тем сильнее.</div>');
    return ticker(() => {
      const f = +$(r, '#dp').value / 100, Rl = +$(r, '#dr').value, Rt = 10, R2 = Rt * f, R1 = Rt * (1 - f);
      const Rp = Rl >= 100 ? R2 : (R2 * Rl) / ((R2 || 1e-9) + Rl), v = 9 * Rp / (R1 + Rp || 1e-9);
      $(r, '#dpv').textContent = Math.round(f * 100) + '%'; $(r, '#drv').textContent = Rl >= 100 ? '∞' : Rl + ' кОм';
      const y = 190 - 150 * f; $(r, '#wd').setAttribute('cy', y); $(r, '#wd').setAttribute('cx', 90); $(r, '#wpa').setAttribute('d', `M60 ${y}L72 ${y - 7}V${y + 7}Z`);
      $(r, '#wf').setAttribute('y', y); $(r, '#wf').setAttribute('height', 190 - y - 0);
      $(r, '#vb').setAttribute('y', 140 - v / 9 * 100); $(r, '#vb').setAttribute('height', v / 9 * 100); $(r, '#vt').textContent = f1(v, 2) + ' В';
    });
  };
  // Нагрев резистора: P = U²/R, бюджет мощности
  A.heat = (el) => {
    const r = panel(el, sv(420, 220, BG(420, 220) + `<g transform="translate(40 60)"><rect x="20" y="30" width="140" height="40" rx="14" fill="#d9a35a" stroke="#8a5a1f" stroke-width="3"/><g id="rb"></g><circle id="rg" cx="90" cy="50" r="60" fill="#ff5a2a" opacity="0"/><g id="sm"></g></g><g transform="translate(250 30)"><rect width="140" height="150" rx="10" fill="#241e1a" stroke="#463f3a"/><text x="70" y="22" text-anchor="middle" font-size="12" fill="#9fb4d0">выделяется</text><text id="pw" x="70" y="62" text-anchor="middle" font-size="24" font-weight="800" fill="#ffd166"></text><text x="70" y="96" text-anchor="middle" font-size="11" fill="#9fb4d0">бюджет резистора 0,25 Вт</text><rect x="20" y="108" width="100" height="14" rx="7" fill="#3a332d"/><rect id="pb" x="20" y="108" width="0" height="14" rx="7" fill="#4bd49a"/><text id="pv" x="70" y="142" text-anchor="middle" font-size="12" font-weight="700"></text></g>`) + slider('hu', 'Напряжение U, В', 1, 24, 1, 9) + slider('hr', 'Сопротивление R, Ом', 20, 1000, 10, 100) + '<div class="ga-cap">Мощность нагрева P = U² / R. У каждого резистора есть бюджет: превысишь — он раскалится, почернеет и перегорит. Напряжение вырастило вдвое — нагрев вырос вчетверо.</div>');
    const sm = $(r, '#sm'), rb = $(r, '#rb'); rb.innerHTML = ['#c0392b', '#2c2c2c', '#8a5a1f'].map((c, i) => `<rect x="${60 + i * 22}" y="30" width="8" height="40" fill="${c}"/>`).join('');
    let acc = 0;
    return ticker((dt, t) => {
      const U = +$(r, '#hu').value, R = +$(r, '#hr').value, P = U * U / R, k = Math.min(P / 0.25, 3);
      $(r, '#huv').textContent = U + ' В'; $(r, '#hrv').textContent = R + ' Ом'; $(r, '#pw').textContent = f1(P, 2) + ' Вт';
      $(r, '#pb').setAttribute('width', Math.min(1, P / 0.25) * 100); $(r, '#pb').setAttribute('fill', k < 0.8 ? '#4bd49a' : k < 1 ? '#ffd166' : '#ff4d5e');
      $(r, '#pv').textContent = k < 0.8 ? 'холодный' : k < 1 ? 'тёплый' : k < 2 ? 'ПЕРЕГРЕВ!' : 'ДЫМ!'; $(r, '#pv').setAttribute('fill', k < 1 ? '#9fe0b0' : '#ff8a8a');
      $(r, '#rg').setAttribute('opacity', Math.max(0, Math.min(0.6, (k - 0.6) * 0.5)) * (0.8 + 0.2 * Math.sin(t * 8)));
      acc += dt; if (k > 1 && acc > 0.12) { acc = 0; const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', 90 + (Math.random() - .5) * 50); c.setAttribute('cy', 30); c.setAttribute('r', 5); c.setAttribute('fill', '#8a8a8a'); c.setAttribute('opacity', '.6'); c.dataset.y = 30; sm.appendChild(c); }
      [...sm.children].forEach((c) => { const y = +c.dataset.y - dt * 50; c.dataset.y = y; c.setAttribute('cy', y); c.setAttribute('r', 5 + (30 - y) / 6); c.setAttribute('opacity', Math.max(0, 0.6 - (30 - y) / 90)); if (y < -50) c.remove(); });
    });
  };
  // Просадка батареи: внутреннее сопротивление
  A.sag = (el) => {
    const r = panel(el, sv(420, 220, BG(420, 220) + `<g transform="translate(30 30)"><rect width="150" height="130" rx="10" fill="#241e1a" stroke="#463f3a"/><rect x="45" y="22" width="60" height="86" rx="6" fill="#3a2f1a" stroke="#aeb9cc" stroke-width="3"/><rect x="62" y="12" width="26" height="12" fill="#aeb9cc"/><rect id="ir" x="45" y="22" width="60" height="0" fill="#ff5a2a" opacity=".55"/><text x="75" y="130" text-anchor="middle" font-size="10" fill="#9fb4d0"></text></g><g transform="translate(210 30)"><rect width="180" height="130" rx="10" fill="#241e1a" stroke="#463f3a"/><text x="90" y="24" text-anchor="middle" font-size="12" fill="#9fb4d0">напряжение на клеммах</text><text id="sv" x="90" y="66" text-anchor="middle" font-size="28" font-weight="800" fill="#ffd166"></text><text id="sl" x="90" y="92" text-anchor="middle" font-size="11" fill="#9fb4d0"></text><rect x="20" y="104" width="140" height="10" rx="5" fill="#3a332d"/><rect id="sb" x="20" y="104" width="140" height="10" rx="5" fill="#4bd49a"/></g>`) + slider('sI', 'Ток нагрузки, мА', 0, 500, 10, 100) + slider('sr', 'Внутреннее сопротивление r, Ом', 0, 10, 0.5, 2) + '<div class="ga-cap">У настоящей батареи есть внутреннее сопротивление r. Течёт ток — часть напряжения теряется на самой батарее: U = E − I·r. Поэтому севшая батарея «держит» лампочку хуже, чем светодиод.</div>');
    return ticker(() => {
      const E = 9, I = +$(r, '#sI').value / 1000, rr = +$(r, '#sr').value, U = Math.max(0, E - I * rr), drop = E - U;
      $(r, '#sIv').textContent = Math.round(I * 1000) + ' мА'; $(r, '#srv').textContent = rr + ' Ом';
      $(r, '#sv').textContent = f1(U, 2) + ' В'; $(r, '#sl').textContent = 'потеряно внутри: ' + f1(drop, 2) + ' В'; $(r, '#sb').setAttribute('width', 140 * U / E); $(r, '#sb').setAttribute('fill', U > 7.5 ? '#4bd49a' : U > 5 ? '#ffd166' : '#ff4d5e');
      $(r, '#ir').setAttribute('height', 86 * drop / E);
    });
  };
  // Фильтры: ФНЧ и ФВЧ
  A.filter = (el) => {
    const r = panel(el, sv(420, 250, BG(420, 250) + `<g transform="translate(24 16)">${graphBox(372, 90)}<path id="fi" d="" stroke="#52c5ff" stroke-width="2" fill="none"/><path id="fo" d="" stroke="#ffd166" stroke-width="3" fill="none"/><text x="6" y="14" font-size="10" fill="#52c5ff">вход</text><text x="40" y="14" font-size="10" fill="#ffd166">выход</text></g><g transform="translate(24 124)"><rect width="372" height="74" rx="8" fill="#1a1613" stroke="#463f3a"/><path id="fc" d="" stroke="#c792ea" stroke-width="3" fill="none"/><circle id="fp" r="5" fill="#fff"/><text x="6" y="14" font-size="10" fill="#c792ea">усиление по частотам</text><path id="fcut" d="" stroke="#4bd49a" stroke-dasharray="3 4"/></g>`) + '<div class="ga-btns"><button class="btn primary" id="fl">Пропускает низкие (ФНЧ)</button><button class="btn inline" id="fh">Пропускает высокие (ФВЧ)</button></div>' + slider('ff', 'Частота сигнала, Гц', 10, 10000, 10, 200) + slider('fcr', 'Частота среза RC, Гц', 50, 2000, 10, 500) + '<div class="ga-cap">Резистор и конденсатор вместе — фильтр. ФНЧ «гасит» быстрые колебания (как стена, глушащая высокие звуки). ФВЧ, наоборот, срезает медленные изменения и постоянную составляющую. На частоте среза сигнал слабеет примерно до 70%.</div>');
    let lp = true; $(r, '#fl').onclick = () => { lp = true; sfx('tick'); }; $(r, '#fh').onclick = () => { lp = false; sfx('tick'); };
    const gain = (f, fc) => (lp ? 1 / Math.sqrt(1 + (f / fc) ** 2) : (f / fc) / Math.sqrt(1 + (f / fc) ** 2));
    let ph = 0;
    return ticker((dt) => {
      const f = +$(r, '#ff').value, fc = +$(r, '#fcr').value; $(r, '#ffv').textContent = f + ' Гц'; $(r, '#fcrv').textContent = fc + ' Гц';
      ph += dt * Math.min(12, 1.5 + Math.log10(f) * 2.2) * 2;
      const g = gain(f, fc), cyc = 2 + Math.log10(f / 10) * 1.2; let di = '', dO = '';
      for (let x = 0; x <= 372; x += 4) { const a = (x / 372) * cyc * 2 * Math.PI - ph; di += (x ? 'L' : 'M') + x + ' ' + (45 - 34 * Math.sin(a)); dO += (x ? 'L' : 'M') + x + ' ' + (45 - 34 * g * Math.sin(a - 0.6)); }
      $(r, '#fi').setAttribute('d', di); $(r, '#fo').setAttribute('d', dO);
      let dc = ''; for (let i = 0; i <= 100; i++) { const ff = Math.pow(10, 1 + 3 * i / 100), x = i / 100 * 372; dc += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (68 - 58 * gain(ff, fc)).toFixed(1); }
      $(r, '#fc').setAttribute('d', dc); const px = (Math.log10(f) - 1) / 3 * 372; $(r, '#fp').setAttribute('cx', px); $(r, '#fp').setAttribute('cy', 68 - 58 * g);
      const cx = (Math.log10(fc) - 1) / 3 * 372; $(r, '#fcut').setAttribute('d', `M${cx} 4V70`);
    });
  };
  // Резонанс LC-контура
  A.resonance = (el) => {
    const r = panel(el, sv(420, 230, BG(420, 230) + `<g transform="translate(24 16)"><rect width="372" height="130" rx="8" fill="#1a1613" stroke="#463f3a"/><path id="rc" d="" stroke="#c792ea" stroke-width="3" fill="none"/><circle id="rp" r="6" fill="#ffd166"/><text id="rt" x="186" y="120" text-anchor="middle" font-size="11" fill="#9fb4d0"></text><text x="8" y="16" font-size="10" fill="#c792ea">отклик контура</text></g>`) + slider('rl', 'Индуктивность L, мГн', 1, 100, 1, 20) + slider('rcc', 'Ёмкость C, нФ', 10, 1000, 10, 100) + slider('rf', 'Частота сигнала, кГц', 1, 50, 0.5, 5) + '<div class="ga-cap">Катушка и конденсатор «перекидывают» энергию туда-обратно, как качели. У такого контура есть своя частота f = 1 / (2π√LC). Сигнал той же частоты раскачивает его сильнее всего — так радиоприёмник выбирает одну станцию из многих.</div>');
    const f0 = () => 1 / (2 * Math.PI * Math.sqrt(+$(r, '#rl').value / 1000 * +$(r, '#rcc').value * 1e-9)) / 1000;
    return ticker(() => {
      const L = +$(r, '#rl').value, C = +$(r, '#rcc').value, fs = +$(r, '#rf').value, fr = f0(); $(r, '#rlv').textContent = L + ' мГн'; $(r, '#rccv').textContent = C + ' нФ'; $(r, '#rfv').textContent = fs + ' кГц';
      const resp = (f) => 1 / Math.sqrt(1 + (4 * ((f - fr) / fr) * 4) ** 2 * 1);
      let d = ''; for (let i = 0; i <= 100; i++) { const f = 0.5 + 49.5 * i / 100; d += (i ? 'L' : 'M') + (i / 100 * 372).toFixed(1) + ' ' + (112 - 90 * Math.max(0, resp(f))).toFixed(1); }
      $(r, '#rc').setAttribute('d', d); $(r, '#rp').setAttribute('cx', (fs - 0.5) / 49.5 * 372); $(r, '#rp').setAttribute('cy', 112 - 90 * resp(fs));
      $(r, '#rt').textContent = 'собственная частота ≈ ' + f1(fr, 1) + ' кГц'; $(r, '#rt').setAttribute('fill', Math.abs(fs - fr) / fr < 0.08 ? '#4bd49a' : '#9fb4d0');
    });
  };
  // Компаратор и триггер Шмитта
  A.comparator = (el) => {
    const r = panel(el, sv(420, 230, BG(420, 230) + `<g transform="translate(24 14)"><rect width="372" height="110" rx="8" fill="#1a1613" stroke="#463f3a"/><path id="cin" d="" stroke="#52c5ff" stroke-width="2.5" fill="none"/><path id="cth" d="" stroke="#4bd49a" stroke-dasharray="4 4"/><path id="cth2" d="" stroke="#4bd49a" stroke-dasharray="4 4"/><path id="cout" d="" stroke="#ffd166" stroke-width="3" fill="none" transform="translate(0 0)"/><text x="6" y="14" font-size="10" fill="#52c5ff">вход</text><text x="46" y="14" font-size="10" fill="#ffd166">выход (да/нет)</text></g><g transform="translate(170 138)"><circle id="lt" cx="40" cy="30" r="22" fill="#383533"/><circle id="lg" cx="40" cy="30" r="46" fill="url(#ga-glow)" opacity="0"/><text x="40" y="76" text-anchor="middle" font-size="11" fill="#9fb4d0">лампа</text></g>`) + slider('cr', 'Порог (опорное напряжение), %', 20, 80, 1, 50) + '<div class="ga-btns"><button class="btn primary" id="cs">Гистерезис: выкл</button></div>' + '<div class="ga-cap">Компаратор сравнивает два напряжения и отвечает только «да» или «нет». Вход плавно ползёт вверх-вниз, а выход мгновенно щёлкает. Триггер Шмитта использует два порога: вниз выключается ниже, вверх включается выше — шум на входе уже не заставляет дребезжать.</div>');
    let hys = false, out = 0, ph = 0, pts = []; $(r, '#cs').onclick = () => { hys = !hys; $(r, '#cs').textContent = 'Гистерезис: ' + (hys ? 'вкл' : 'выкл'); sfx('tick'); };
    return ticker((dt, t) => {
      const th = +$(r, '#cr').value / 100; $(r, '#crv').textContent = Math.round(th * 100) + '%';
      ph += dt; const v = 0.5 + 0.38 * Math.sin(ph * 1.2) + 0.07 * Math.sin(ph * 17) + 0.04 * Math.sin(ph * 31), hi = hys ? Math.min(0.95, th + 0.12) : th, lo = hys ? Math.max(0.05, th - 0.12) : th;
      if (v > hi) out = 1; else if (v < lo) out = 0;
      pts.push([v, out]); if (pts.length > 186) pts.shift();
      $(r, '#cin').setAttribute('d', 'M' + pts.map((p, i) => (i * 2) + ' ' + (100 - 85 * p[0]).toFixed(1)).join('L'));
      $(r, '#cout').setAttribute('d', 'M' + pts.map((p, i) => (i * 2) + ' ' + (p[1] ? 22 : 40)).join('L'));
      $(r, '#cth').setAttribute('d', `M0 ${100 - 85 * hi}H372`); $(r, '#cth2').setAttribute('d', hys ? `M0 ${100 - 85 * lo}H372` : '');
      $(r, '#lt').setAttribute('fill', out ? '#fff2b8' : '#383533'); $(r, '#lg').setAttribute('opacity', out ? 0.9 : 0);
    });
  };
  // D-триггер и счётчик
  A.flipflop = (el) => {
    const r = panel(el, sv(420, 240, BG(420, 240) + `<g transform="translate(24 14)"><rect width="372" height="104" rx="8" fill="#1a1613" stroke="#463f3a"/><text x="6" y="14" font-size="10" fill="#52c5ff">такт</text><path id="wc" d="" stroke="#52c5ff" stroke-width="2" fill="none"/><text x="6" y="46" font-size="10" fill="#c792ea">D</text><path id="wd" d="" stroke="#c792ea" stroke-width="2" fill="none"/><text x="6" y="78" font-size="10" fill="#ffd166">Q — память</text><path id="wq" d="" stroke="#ffd166" stroke-width="3" fill="none"/></g><g transform="translate(24 134)" id="bits"></g>`) + '<div class="ga-btns"><button class="btn primary" id="fd">D = 0</button><button class="btn inline" id="fk">⏱ Такт ↑</button><button class="btn inline" id="fa">▶ Авто-счёт</button></div>' + '<div class="ga-cap">D-триггер запоминает один бит. Он смотрит на вход D только в миг, когда такт идёт вверх, и запоминает увиденное. Если соединить его выход с собственным входом (через инвертор), он начнёт делить частоту на 2. Цепочка таких триггеров — двоичный счётчик.</div>');
    let D = 0, Q = 0, clk = 0, auto = false, tm = 0, cnt = 0; const W = [[], [], []];
    const push = () => { W[0].push(clk); W[1].push(D); W[2].push(Q); if (W[0].length > 93) W.forEach((a) => a.shift()); };
    const edge = () => { Q = D; cnt = (cnt + 1) % 16; sfx('tick'); };
    $(r, '#fd').onclick = () => { D = 1 - D; $(r, '#fd').textContent = 'D = ' + D; sfx('tick'); };
    $(r, '#fk').onclick = () => { clk = 1; edge(); setTimeout(() => { clk = 0; }, 160); };
    $(r, '#fa').onclick = () => { auto = !auto; $(r, '#fa').textContent = auto ? '⏸ Стоп' : '▶ Авто-счёт'; };
    return ticker((dt) => {
      tm += dt; if (auto && tm > 0.5) { tm = 0; D = 1 - Q; $(r, '#fd').textContent = 'D = ' + D; clk = 1; edge(); setTimeout(() => { clk = 0; }, 200); }
      if (tm > 0.1 || true) push();
      const draw = (a, y0, id) => $(r, id).setAttribute('d', 'M' + a.map((v, i) => (i * 4) + ' ' + (y0 - 14 * v)).join('L'));
      draw(W[0], 34, '#wc'); draw(W[1], 66, '#wd'); draw(W[2], 98, '#wq');
      $(r, '#bits').innerHTML = [3, 2, 1, 0].map((b, i) => { const on = (cnt >> b) & 1; return `<g transform="translate(${20 + i * 90} 6)"><circle cx="30" cy="26" r="24" fill="${on ? '#fff2b8' : '#383533'}" stroke="#7f93b3" stroke-width="2"/><text x="30" y="32" text-anchor="middle" font-size="18" font-weight="800" fill="${on ? '#3a2f10' : '#7f93b3'}">${on}</text><text x="30" y="68" text-anchor="middle" font-size="10" fill="#9fb4d0">бит ${b}</text></g>`; }).join('') + `<text x="330" y="40" text-anchor="middle" font-size="22" font-weight="800" fill="#ffd166">= ${cnt}</text>`;
    });
  };
  // Зуммер: колебания мембраны и звуковые волны
  A.buzzer = (el) => {
    const r = panel(el, sv(420, 220, BG(420, 220) + `<g transform="translate(60 110)"><g id="wv"></g><circle r="38" fill="#2c2825" stroke="#7f93b3" stroke-width="4"/><ellipse id="mb" rx="26" ry="3" cy="0" fill="#ffd166"/><text y="64" text-anchor="middle" font-size="11" fill="#9fb4d0">мембрана</text></g><g transform="translate(250 30)">${graphBox(150, 130)}<path id="bw" d="" stroke="#ffd166" stroke-width="2.5" fill="none"/><text x="75" y="120" text-anchor="middle" font-size="11" fill="#9fb4d0" id="bt"></text></g>`) + '<div class="ga-btns"><button class="btn primary" id="bs">🔊 Звук вкл/выкл</button></div>' + slider('bf', 'Частота, Гц', 200, 4000, 50, 1000) + '<div class="ga-cap">Внутри зуммера пластинка-мембрана. Электрический сигнал тянет её то вверх, то вниз, мембрана толкает воздух — получаются волны давления. Чем выше частота, тем выше тон. Громкость зависит от размаха колебаний.</div>');
    let on = true, ph = 0, snd = 0, wv = $(r, '#wv'); wv.innerHTML = Array.from({ length: 5 }, () => '<circle fill="none" stroke="#52c5ff" stroke-width="2"/>').join('');
    $(r, '#bs').onclick = () => { on = !on; };
    return ticker((dt, t) => {
      const f = +$(r, '#bf').value; $(r, '#bfv').textContent = f + ' Гц'; ph += dt * (3 + f / 160);
      const a = on ? Math.sin(ph * 2) : 0; $(r, '#mb').setAttribute('cy', a * 10);
      [...wv.children].forEach((c, i) => { const p = ((t * (0.5 + f / 4000) + i / 5) % 1); c.setAttribute('r', 40 + p * 90); c.setAttribute('opacity', on ? (1 - p) * 0.8 : 0); });
      let d = ''; const cy = 65, cyc = 2 + f / 900; for (let x = 0; x <= 150; x += 3) d += (x ? 'L' : 'M') + x + ' ' + (cy - (on ? 40 : 0) * Math.sin(x / 150 * cyc * 2 * Math.PI - ph * 2)); $(r, '#bw').setAttribute('d', d);
      $(r, '#bt').textContent = f < 600 ? 'низкий тон' : f < 2000 ? 'средний тон' : 'писк';
      snd += dt; if (on && snd > 0.6 && root.Sound) { snd = 0; sfx('beep'); }
    });
  };
  // Семисегментный индикатор
  A.seg7 = (el) => {
    const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
    const P = { a: 'M44 16H96L88 28H52Z', b: 'M100 20L92 32V70L100 78L108 70V28Z', c: 'M100 82L92 90V128L100 136L108 128V86Z', d: 'M44 138H96L88 150H52Z', e: 'M40 82L48 90V128L40 136L32 128V86Z', f: 'M40 20L48 32V70L40 78L32 70V28Z', g: 'M44 76H96L88 88H52Z' };
    const r = panel(el, sv(420, 230, BG(420, 230) + `<g id="sg" transform="translate(30 16) scale(.95)"></g><g transform="translate(200 24)"><rect width="190" height="170" rx="10" fill="#241e1a" stroke="#463f3a"/><text x="95" y="24" text-anchor="middle" font-size="12" fill="#9fb4d0">зажжённые сегменты</text><g id="sl"></g><text id="sd" x="95" y="160" text-anchor="middle" font-size="13" font-weight="700" fill="#ffd166"></text></g>`) + '<div class="ga-btns">' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button class="btn inline" data-d="${d}">${d}</button>`).join('') + '</div>' + '<div class="ga-cap">Семь светодиодных палочек a–g (плюс точка) складываются в любую цифру. Нужно зажечь нужные сегменты — остальные оставить тёмными. Поэтому для одной цифры нужно 7 управляющих выводов, а для часов с четырьмя цифрами их мультиплексируют.</div>');
    let d = 8; const draw = () => { const on = SEG[d]; $(r, '#sg').innerHTML = `<rect x="14" y="6" width="120" height="156" rx="12" fill="#0c0a09" stroke="#463f3a"/>` + Object.keys(P).map((k) => `<path d="${P[k]}" fill="${on.includes(k) ? '#ff4d3a' : '#2a1613'}" ${on.includes(k) ? 'filter="url(#ga-blur)"' : ''}/>`).join(''); $(r, '#sl').innerHTML = 'abcdefg'.split('').map((k, i) => { const x = 22 + i * 22; return `<circle cx="${x}" cy="62" r="9" fill="${on.includes(k) ? '#ff4d3a' : '#3a332d'}"/><text x="${x}" y="88" text-anchor="middle" font-size="11" fill="#9fb4d0">${k}</text>`; }).join(''); $(r, '#sd').textContent = 'цифра ' + d + ' — ' + on.length + ' сегм.'; };
    r.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { d = +b.dataset.d; draw(); sfx('tick'); }; }); draw();
    return () => {};
  };
  // Светодиодная шкала
  A.barled = (el) => {
    const r = panel(el, sv(420, 230, BG(420, 230) + `<g id="bl" transform="translate(40 24)"></g><g transform="translate(250 24)"><rect width="140" height="130" rx="10" fill="#241e1a" stroke="#463f3a"/><text x="70" y="22" text-anchor="middle" font-size="12" fill="#9fb4d0">входное напряжение</text><text id="bv" x="70" y="60" text-anchor="middle" font-size="26" font-weight="800" fill="#ffd166"></text><text id="bn" x="70" y="92" text-anchor="middle" font-size="12" fill="#9fb4d0"></text></g>`) + slider('bu', 'Входное напряжение, В', 0, 10, 0.1, 4) + '<div class="ga-cap">Шкала — это 10 светодиодов в ряд. Каждый зажигается, когда вход перешагнул свой порог: чем выше напряжение, тем больше светодиодов горит. Так рисуют уровень звука, заряд батареи и громкость.</div>');
    const C = ['#2bd36b', '#2bd36b', '#2bd36b', '#2bd36b', '#2bd36b', '#c8d32b', '#c8d32b', '#ffb02b', '#ff5a2b', '#ff3030'];
    return ticker((dt, t) => {
      const u = +$(r, '#bu').value; $(r, '#buv').textContent = f1(u, 1) + ' В'; const n = Math.floor(u + 1e-6); $(r, '#bv').textContent = f1(u, 1) + ' В'; $(r, '#bn').textContent = 'горит ' + n + ' из 10';
      $(r, '#bl').innerHTML = C.map((c, i) => { const on = i < n; return `<rect x="${(i % 1) * 0}" y="${164 - i * 15}" width="70" height="11" rx="3" fill="${on ? c : '#2a2420'}" stroke="#463f3a"/>${on ? `<rect x="-6" y="${162 - i * 15}" width="82" height="15" rx="4" fill="${c}" opacity="${(0.18 + 0.05 * Math.sin(t * 5 + i)).toFixed(2)}"/>` : ''}<text x="82" y="${173 - i * 15}" font-size="9" fill="#9fb4d0">${i + 1} В</text>`; }).join('');
    });
  };

  root.GuideAnim = A;
  root.GuideAnim.NAMES = Object.keys(A);
})(typeof window !== 'undefined' ? window : globalThis);
