/*
 * Мобильная оболочка (Android/телефон): поле схемы на весь экран, верхняя панель, нижняя навигация,
 * плавающие кнопки (отмена, удалить, ластик, масштаб) и выезжающие листы (детали, урок, прибор, меню).
 * Логику не дублирует: переносит существующие элементы в листы и обратно, а кнопки нажимает через .click().
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mq = window.matchMedia('(max-width: 820px)'), coarse = window.matchMedia('(pointer: coarse)');
  const FORCE = 'ea_mobile'; // 'on' | 'off' — ручное переключение из меню
  let sheetNodes = [], pushed = false, on = false, shell = null, sheet = null, sheetKind = null, homes = [], timer = 0, toastT = 0;
  const lsGet = () => { try { return localStorage.getItem(FORCE); } catch (e) { return null; } };
  const lsSet = (v) => { try { localStorage.setItem(FORCE, v); } catch (e) { /* не критично */ } };
  const shouldBeMob = () => { const f = lsGet(); if (f === 'on') return true; if (f === 'off') return false; return !!window.Capacitor || mq.matches || (coarse.matches && Math.min(innerWidth, innerHeight) < 700); };

  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const press = (id) => { const b = $(id); if (b) b.click(); };
  function toast(msg) { const t = shell && shell.querySelector('.m-toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
  const vib = (n) => { try { if (navigator.vibrate) navigator.vibrate(n || 12); } catch (e) { /* нет вибрации */ } };

  // Векторные иконки: не зависят от эмодзи-шрифта телефона (на старых Android вместо эмодзи бывают пустые квадраты)
  const IC = {
    menu: 'M4 6h16M4 12h16M4 18h16', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
    fit: '<circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>',
    eraser: 'M4 16l9-10a2 2 0 013 0l3 3a2 2 0 010 3l-6 6H8zM9 11l6 6M12 20h8',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6', flip: 'M7 8l-4 4 4 4M17 8l4 4-4 4M3 12h18', rot: 'M20 12a8 8 0 11-3-6.2M20 4v5h-5',
    edit: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4', play: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
    book: 'M3 5h7a2 2 0 012 2v13a2 2 0 00-2-2H3zM21 5h-7a2 2 0 00-2 2v13a2 2 0 012-2h7z',
    meter: '<rect x="6" y="3" width="12" height="18" rx="2"/><rect x="8.5" y="5.5" width="7" height="4"/><circle cx="12" cy="15" r="2.5"/>',
    scheme: 'M3 12h4l2-6 4 12 2-6h6', real: '<rect x="7" y="7" width="10" height="10" rx="1"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    paper: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>', flag: 'M5 21V4M5 5h12l-2 4 2 4H5',
    cap: 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.500 6-3v-5', wrench: 'M14 6a4 4 0 005 5l-9 9a2.100 2.100 0 01-3-3l9-9a4 4 0 00-2-2zM17 3l-3 3 2 2 3-3',
    gauge: 'M4 16a8 8 0 1116 0M12 16l4-5M7 19h10', flask: 'M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M8 15h8', cube: 'M12 3l8 4v10l-8 4-8-4V7zM12 12l8-5M12 12v9M12 12L4 7',
    folder: 'M3 6a2 2 0 012-2h4l2 3h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z', save: 'M5 3h12l3 3v15H5zM8 3v6h8V3M8 21v-7h8v7',
    broom: 'M14 3l5 5-7 7-5-5zM8 12l-4 8 8-4', open: 'M8 12h8M12 8v8M4 4h16v16H4z', refresh: 'M20 12a8 8 0 10-3 6.200M20 5v6h-6',
    sound: 'M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 010 6M19.500 6.500a8 8 0 010 11', desktop: '<rect x="3" y="4" width="18" height="12" rx="1.500"/><path d="M8 20h8M12 16v4"/>',
    save2: 'M12 3v12M7 10l5 5 5-5M5 21h14', close: 'M6 6l12 12M18 6L6 18', check: 'M5 13l4 4L19 7'
  };
  const ico = (k, sz) => { const d = IC[k] || ''; return '<svg class="ic" viewBox="0 0 24 24" width="' + (sz || 24) + '" height="' + (sz || 24) + '" style="width:' + (sz || 24) + 'px;height:' + (sz || 24) + 'px;max-width:none;aspect-ratio:auto" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (d[0] === '<' ? d : '<path d="' + d + '"/>') + '</svg>'; };

  // ---------- перенос существующих узлов ----------
  function adopt(node, into) { if (!node || node.__mHome) { if (node && into) into.appendChild(node); return; } node.__mHome = { p: node.parentNode, n: node.nextSibling }; homes.push(node); into.appendChild(node); }
  function restoreAll() { homes.reverse().forEach((n) => { const h = n.__mHome; if (h && h.p) h.p.insertBefore(n, h.n && h.n.parentNode === h.p ? h.n : null); delete n.__mHome; }); homes = []; }

  function adoptSheet(node, into) { if (!node) return; adopt(node, into); sheetNodes.push(node); }
  // ---------- листы ----------
  function giveBack() { sheetNodes.reverse().forEach((n) => { const h = n.__mHome; if (h && h.p) h.p.insertBefore(n, h.n && h.n.parentNode === h.p ? h.n : null); delete n.__mHome; const i = homes.indexOf(n); if (i >= 0) homes.splice(i, 1); }); sheetNodes = []; }
  function closeSheet(fromPop) { if (sheet) { if (sheet.__off) sheet.__off(); giveBack(); sheet.remove(); sheet = null; sheetKind = null; if (pushed && fromPop !== true) { pushed = false; try { history.back(); } catch (e) { /* ок */ } } else pushed = false; } shell && shell.querySelectorAll('.m-nav button').forEach((b) => b.classList.remove('on')); setTimeout(() => window.EA && window.EA.relayout && window.EA.relayout(), 30); }
  function openSheet(kind, title, build) {
    if (sheetKind === kind) return closeSheet();
    const had = pushed; closeSheet(true); sheetKind = kind;
    if (had) pushed = true; else { try { history.pushState({ m: 1 }, ''); pushed = true; } catch (e) { pushed = false; } }
    sheet = el('div', 'm-sheet m-' + kind);
    const head = el('div', 'm-shead', '<span class="m-grab"></span><b>' + esc(title) + '</b><button class="m-x" aria-label="Закрыть">✕</button>');
    const body = el('div', 'm-sbody'); sheet.append(head, body); shell.appendChild(sheet);
    build(body);
    head.querySelector('.m-x').onclick = closeSheet;
    // свайп вниз по шапке закрывает лист
    let y0 = null;
    head.addEventListener('pointerdown', (e) => { y0 = e.clientY; head.setPointerCapture(e.pointerId); });
    head.addEventListener('pointermove', (e) => { if (y0 != null && e.clientY > y0) sheet.style.transform = 'translateY(' + (e.clientY - y0) + 'px)'; });
    const end = (e) => { if (y0 == null) return; const d = e.clientY - y0; y0 = null; if (sheet) { sheet.style.transform = ''; if (d > 70) closeSheet(); } };
    head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
    shell.querySelectorAll('.m-nav button[data-k]').forEach((b) => b.classList.toggle('on', b.dataset.k === kind));
    setTimeout(() => window.EA && window.EA.relayout && window.EA.relayout(), 30);
  }

  // ---------- конструктор детали: выбор, характеристики и крупный предпросмотр рядом ----------
  let bldType = 'resistor', bldProps = null, bldView = 'real', bldPower = true;
  const DEMO = {
    led: (it) => ({ on: bldPower, brightness: 0.9 }), lamp: () => ({ brightness: bldPower ? 0.85 : 0 }), motor: () => ({ speed: bldPower ? 0.6 : 0 }),
    buzzer: () => ({ sound: bldPower ? 0.6 : 0 }), seg7: () => ({ segs: bldPower ? [1, 1, 0, 1, 1, 0, 1] : [] }), bar: () => ({ segs: bldPower ? [1, 1, 1, 1, 1, 0, 0, 0] : [] }),
    relay: () => ({ on: bldPower }), gate: () => ({ q: bldPower }), dff: () => ({ q: bldPower }), timer555: () => ({ on: bldPower, active: true }), voltmeter: () => ({ v: bldPower ? 6.3 : 0 }),
    npn: () => ({ mode: bldPower ? 'act' : 'off' }), nmos: () => ({ on: bldPower }), opamp: () => ({ sat: false })
  };
  const LIVE = ['led', 'lamp', 'motor', 'buzzer', 'seg7', 'bar', 'relay', 'gate', 'dff', 'timer555', 'voltmeter', 'npn', 'nmos'];
  function bldInfo(type) {
    const D = window.LibData; const c = D && D.COMPONENTS.find((x) => x.type === type);
    if (!c) return ''; const t = String(c.what || ''); const i = t.indexOf('. '); return i > 0 && i < 170 ? t.slice(0, i + 1) : t.slice(0, 150);
  }
  function drawBuilder(card) {
    const E = window.EA, T = window.Solver.TYPES[bldType]; if (!T) return;
    if (!bldProps || bldProps.__t !== bldType) { bldProps = Object.assign({ __t: bldType }, E.newItemDefaults(bldType)); }
    const it = bldProps;
    const prev = card.querySelector('.b-prev'), propsBox = card.querySelector('.b-props');
    const paint = () => {
      const st = LIVE.includes(bldType) && DEMO[bldType] ? DEMO[bldType](it) : null;
      prev.querySelector('.b-svg').innerHTML = E.partSvg(bldType, it, bldView, st);
      card.querySelector('.b-name').textContent = T.name + (it.value !== undefined && it.value !== null && !['ground'].includes(bldType) ? ' · ' + valueText(it) : '');
      card.querySelector('.b-pow').hidden = !LIVE.includes(bldType); card.querySelector('.b-pow').classList.toggle('on', bldPower);
      card.querySelector('.b-pow span').textContent = bldPower ? 'Включено' : 'Выключено';
      card.querySelectorAll('.b-v button').forEach((b) => b.classList.toggle('on', b.dataset.v === bldView));
    };
    const rebuild = () => { propsBox.innerHTML = ''; E.fillProps(propsBox, it, { before() {}, after: paint, again() { rebuild(); paint(); }, real: false, title: null }); if (!propsBox.children.length) propsBox.innerHTML = '<p class="m-hint">У этой детали нет настроек.</p>'; };
    card.querySelector('.b-info').textContent = bldInfo(bldType);
    rebuild(); paint(); card.__paint = paint;
  }
  function valueText(it) {
    const v = it.value, t = it.type, f = (n) => (n >= 1e6 ? n / 1e6 + ' МΩ' : n >= 1e3 ? n / 1e3 + ' кΩ' : n + ' Ω');
    if (t === 'resistor' || t === 'lamp' || t === 'pot') return f(v); if (t === 'battery' || t === 'motor' || t === 'relay' || t === 'zener' || t === 'gate' || t === 'dff' || t === 'opamp') return v + ' В';
    if (t === 'capacitor') return v + ' мкФ'; if (t === 'inductor') return v + ' мГн'; if (t === 'gen') return v + ' В · ' + it.freq + ' Гц'; return '';
  }
  function partsSheet() {
    openSheet('parts', 'Детали', (b) => {
      if (document.querySelector('.tour-root')) { // во время экскурсии палитра работает по-старому: нажал — деталь добавилась
        b.appendChild(el('p', 'm-hint', 'Нажми на деталь — она появится на поле.')); adoptSheet($('palette'), b); if (window.UIPolish) window.UIPolish.thumbs(); return;
      }
      const card = el('div', 'b-card');
      card.innerHTML = `<div class="b-prev"><div class="b-svg"></div><div class="b-ctl"><span class="b-v"><button data-v="real" class="on">Как в жизни</button><button data-v="schematic">Схема</button></span><button class="b-pow on"><span>Включено</span></button></div></div>
        <div class="b-side"><b class="b-name"></b><p class="b-info"></p><div class="b-props"></div></div>
        <button class="btn primary b-add">${ico('plus', 22)}<span>Добавить на поле</span></button>`;
      b.appendChild(card);
      const tiles = el('div', 'b-tiles'); b.appendChild(tiles);
      adoptSheet($('palette'), tiles); if (window.UIPolish) window.UIPolish.thumbs();
      const mark = () => $('palette').querySelectorAll('button[data-type]').forEach((x) => x.classList.toggle('sel', x.dataset.type === bldType));
      drawBuilder(card); mark();
      card.querySelectorAll('.b-v button').forEach((x) => { x.onclick = () => { bldView = x.dataset.v; card.__paint(); }; });
      card.querySelector('.b-pow').onclick = () => { bldPower = !bldPower; card.__paint(); vib(6); };
      card.querySelector('.b-add').onclick = () => {
        const it = bldProps, props = Object.assign({}, it); delete props.__t; ['id', 'x', 'y', 'ref', 'type', 'flip', 'rot'].forEach((k) => delete props[k]);
        window.EA.addWithProps(bldType, props); closeSheet(); toast('Добавлено: ' + window.Solver.TYPES[bldType].name + '. Перетащи на место'); vib(12); refresh(true);
      };
      // выбор детали: плитка только выбирает, а добавляет кнопка «Добавить на поле»
      $('palette').addEventListener('click', pick, true);
      function pick(e) { const x = e.target.closest('button[data-type]'); if (!x || !on || sheetKind !== 'parts' || document.querySelector('.tour-root')) return; e.stopPropagation(); e.preventDefault(); bldType = x.dataset.type; bldProps = null; drawBuilder(card); mark(); card.scrollIntoView({ block: 'nearest' }); const sb = card.parentNode; if (sb) sb.scrollTo({ top: 0, behavior: 'smooth' }); vib(5); }
      sheet.__off = () => $('palette').removeEventListener('click', pick, true);
    });
  }
  function lessonSheet() {
    openSheet('lesson', 'Урок и задания', (b) => {
      adoptSheet($('lessonPanel'), b);
      const th = $('lTheory') && $('lTheory').parentNode; if (th && th.tagName === 'DETAILS') th.open = false;
      const q = document.querySelector('#qText') ? document.querySelector('#qText').closest('.panel') : null; if (q) adoptSheet(q, b);
    });
  }
  function toolSheet() {
    openSheet('tool', 'Прибор и свойства', (b) => { const m = (document.querySelector('#meter') || {}).closest ? document.querySelector('#meter').closest('.panel') : null; if (m) adoptSheet(m, b); });
  }
  function menuSheet() {
    openSheet('menu', 'Меню', (b) => {
      const sec = (t) => b.appendChild(el('h4', 'm-sec', t));
      const grid = () => { const g = el('div', 'm-grid'); b.appendChild(g); return g; };
      const tile = (g, ik, lab, fn) => { const t = el('button', 'm-tile', '<span>' + ico(ik, 26) + '</span><b>' + esc(lab) + '</b>'); t.onclick = () => { closeSheet(); setTimeout(fn, 40); }; g.appendChild(t); };
      sec('Учёба'); let g = grid();
      tile(g, 'compass', 'Стартовый экран', () => press('homeBtn'));
      tile(g, 'compass', 'Путеводитель', () => press('guideBtn')); tile(g, 'flag', 'Путь', () => press('pathBtn')); tile(g, 'cap', 'Обучение', () => press('tourBtn'));
      sec('Практика'); g = grid();
      tile(g, 'wrench', 'Мастерская', () => press('repairBtn')); tile(g, 'flask', 'Лаборатория', () => press('labBtn')); tile(g, 'gauge', 'Мультиметр', () => press('mmBtn')); tile(g, 'cube', 'Собери схему 3D', () => press('puzzleBtn')); tile(g, 'book', 'Справочник', () => press('libBtn'));
      sec('Схема'); g = grid();
      tile(g, 'folder', 'Открыть схему', () => press('load')); tile(g, 'save2', 'Сохранить схему', () => press('save')); tile(g, 'broom', 'Очистить поле', () => { if (confirm('Очистить поле?')) press('clear'); });
      tile(g, 'open', 'Разомкнуть ключи', () => press('reset'));
      const ex = el('select', 'm-select'); ex.innerHTML = $('examples').innerHTML; ex.onchange = () => { const v = ex.value; if (!v) return; closeSheet(); $('examples').value = v; $('examples').dispatchEvent(new Event('change')); };
      sec('Загрузить пример'); b.appendChild(ex);
      sec('Прочее'); g = grid();
      tile(g, 'save', 'Сохранение прогресса', () => press('saveBtn')); tile(g, 'sound', 'Звук', () => press('soundBtn'));
      tile(g, 'desktop', 'Версия для компьютера', () => { lsSet('off'); apply(); });
      tile(g, 'refresh', 'Проверить обновление (' + (window.EA_VERSION || '?') + ')', () => { if (window.Updater) window.Updater.check(true); });
    });
  }

  // ---------- каркас ----------
  const VIEWS = ['schematic', 'breadboard', 'paperBtn'], VIEW_ICO = { schematic: 'scheme', breadboard: 'real', paperBtn: 'paper' }, VIEW_NAME = { schematic: 'Схема', breadboard: 'Реальный вид', paperBtn: 'Лист' };
  let viewIdx = 0;
  function build() {
    shell = el('div', 'm-shell');
    shell.innerHTML = `
      <div class="m-bar"><button class="m-ico" id="mMenu" aria-label="Меню">${ico('menu', 26)}</button><div class="m-title"><small id="mSub"></small><b id="mTtl">Электроника</b></div><button class="m-view" id="mView" aria-label="Вид"></button></div>
      <button class="m-task" id="mTask"><span class="m-tk">${ico('target', 22)}</span><span id="mTaskT">Задание</span><span class="m-more">Как? ›</span></button>
      <div class="m-left"><button id="mUndo" aria-label="Отменить">${ico('undo', 26)}</button><button id="mErase" aria-label="Ластик">${ico('eraser', 26)}</button></div>
      <div class="m-right"><button id="mIn" aria-label="Приблизить">${ico('plus', 26)}</button><button id="mOut" aria-label="Отдалить">${ico('minus', 26)}</button><button id="mFit" aria-label="Показать всё">${ico('fit', 26)}</button></div>
      <div class="m-wk" id="mWk"></div>
      <div class="m-selbar" id="mSel" hidden><b id="mSelName"></b><button id="mSelProps">${ico('edit', 20)}<span>Свойства</span></button><button id="mSelRot" aria-label="Повернуть">${ico('rot', 20)}<span>Повернуть</span></button><button id="mSelFlip" aria-label="Отразить">${ico('flip', 20)}</button><button id="mSelDel" class="danger">${ico('trash', 20)}<span>Удалить</span></button></div>
      <div class="m-nav"><button data-k="parts" id="nParts">${ico('plus', 26)}Детали</button><button data-k="run" id="nRun" class="go">${ico('play', 26)}Проверить</button><button data-k="lesson" id="nLes">${ico('book', 26)}Урок</button><button data-k="tool" id="nTool">${ico('meter', 26)}Прибор</button></div>
      <div class="m-toast" role="status"></div>`;
    document.body.appendChild(shell);
    const info = el('div', 'm-info'); info.id = 'mInfo'; document.querySelector('main > section.panel').appendChild(info);
    $('mMenu').onclick = menuSheet;
    $('nParts').onclick = partsSheet; $('nLes').onclick = lessonSheet; $('nTool').onclick = toolSheet;
    $('nRun').onclick = () => { closeSheet(); press('run'); vib(15); };
    $('mView').onclick = () => { viewIdx = (viewIdx + 1) % VIEWS.length; press(VIEWS[viewIdx]); refresh(true); toast('Сейчас: ' + VIEW_NAME[VIEWS[viewIdx]]); };
    $('mUndo').onclick = () => { window.EA.undo(); vib(8); refresh(true); };
    $('mErase').onclick = () => { press('deleteMode'); setTimeout(() => { refresh(true); toast(window.EA.deleteMode() ? 'Ластик: касайся деталей и проводов' : 'Ластик выключен'); }, 20); };
    $('mIn').onclick = () => window.EA.zoomBy(1.4); $('mOut').onclick = () => window.EA.zoomBy(1 / 1.4); $('mFit').onclick = () => window.EA.fitView();
    $('mTask').onclick = lessonSheet;
    $('mSelProps').onclick = toolSheet;
    $('mSelRot').onclick = () => { window.EA.rotateSelected(); vib(8); };
    $('mSelFlip').onclick = () => { window.EA.flipSelected(); vib(8); };
    $('mSelDel').onclick = () => { window.EA.deleteSelected(); vib(20); toast('Удалено'); refresh(true); };
  }

  let last = '';
  function refresh(force) {
    if (!on || !shell) return;
    const E = window.EA, s = E.snapshot(), sel = s.sel, kind = E.selKind();
    const L = window.Lessons.LESSONS, l = L.find((q) => q.id === s.lessonId), idx = L.findIndex((q) => q.id === s.lessonId) + 1;
    const key = [($('checklist') || {}).textContent, ($('checklist') || {}).innerHTML ? ($('checklist').innerHTML.length) : 0, s.lessonId, kind, sel && sel.id, E.canUndo(), E.deleteMode(), s.mode, s.tasksDone, sheetKind].join('|');
    if (key === last && !force) return; last = key;
    $('mSub').textContent = l ? (l.stars ? 'Головоломка ' : 'Урок ') + idx + ' из ' + L.length : '';
    $('mTtl').textContent = l ? l.title : 'Электроника';
    $('mUndo').disabled = !E.canUndo(); $('mErase').classList.toggle('on', E.deleteMode());
    const v = s.mode === 'real' ? 'breadboard' : s.mode === 'paper' ? 'paperBtn' : 'schematic'; viewIdx = VIEWS.indexOf(v);
    $('mView').innerHTML = ico(VIEW_ICO[v], 24) + '<span class="mv-t"><i>Сейчас:</i><b>' + VIEW_NAME[v] + '</b></span>'; $('mView').setAttribute('aria-label', 'Сейчас: ' + VIEW_NAME[v] + '. Нажми, чтобы сменить вид');
    const inf = $('mInfo'); if (inf) document.body.style.setProperty('--info', inf.offsetHeight + 'px');
    const bar = $('mSel'); bar.hidden = !kind || !!sheetKind;
    if (kind) { $('mSelName').textContent = kind === 'item' && sel ? (sel.ref || '') + ' ' + (window.Solver.TYPES[sel.type] ? window.Solver.TYPES[sel.type].name : '') : 'Связь'; $('mSelFlip').hidden = !(kind === 'item' && sel && sel.type !== 'ground'); }
    // переключатель «дорожка / провод» живёт у поля, только в реальном виде
    const wk = $('wireKind'); if (wk) { if (wk.parentNode !== $('mWk')) adopt(wk, $('mWk')); wk.hidden = s.mode !== 'real'; }
    const cl = $('checklist'), cur = cl ? [...cl.children].find((li) => !li.classList.contains('done')) : null;
    $('mTaskT').textContent = cur ? cur.textContent : '✔ Все задания выполнены!'; $('mTask').classList.toggle('ok', !cur);
    const done = (s.tasksDone | 0), tot = l ? l.tasks.length : 0;
    $('nLes').classList.toggle('ok', tot > 0 && done >= tot); $('nLes').classList.toggle('ok', tot > 0 && done >= tot);
  }

  function enter() {
    if (on) return; on = true; if (window.Friendly && window.Friendly.on) window.Friendly.set(false); document.body.classList.add('mob');
    if (!shell) build();
    shell.hidden = false;
    // показания и статус под полем — в узкую «информационную» полосу
    adopt(document.querySelector('.readout'), $('mInfo')); adopt($('status'), $('mInfo'));
    window.EA.relayout(); window.EA.fitView(); refresh(true);
    if (!enter.hinted) { enter.hinted = true; let seen = null; try { seen = localStorage.getItem('ea_mob_hint'); } catch (e) { /* нет хранилища */ } if (!seen) { setTimeout(() => toast('Тяни от кружка-контакта к другому — получится провод'), 700); try { localStorage.setItem('ea_mob_hint', '1'); } catch (e) { /* не критично */ } } }
    timer = setInterval(refresh, 300);
  }
  function leave() {
    if (!on) return; on = false; clearInterval(timer); closeSheet(); restoreAll();
    document.body.classList.remove('mob'); if (shell) shell.hidden = true; setTimeout(() => window.EA.relayout(), 30);
  }
  function apply() { shouldBeMob() ? enter() : leave(); if (!on) addDesktopSwitch(); else removeDesktopSwitch(); }
  function addDesktopSwitch() { if (!(mq.matches || coarse.matches) || $('mToMob')) return; const b = el('button', 'btn inline', '📱 Мобильный вид'); b.id = 'mToMob'; b.onclick = () => { lsSet('on'); apply(); }; const h = document.querySelector('header'); if (h) h.appendChild(b); }
  function removeDesktopSwitch() { const b = $('mToMob'); if (b) b.remove(); }

  // палитра: после добавления детали лист закрывается, чтобы сразу было видно, куда она встала
  document.addEventListener('click', (e) => { if (!on || sheetKind !== 'parts' || !document.querySelector('.tour-root')) return; const b = e.target.closest('#palette button[data-type]'); if (b) setTimeout(() => { closeSheet(); toast('Деталь добавлена. Перетащи её на место'); vib(10); refresh(true); }, 60); }, true);
  // загрузка примера или урока из любого места — закрываем лист и показываем всю схему
  ['lessonSel', 'examples'].forEach((id) => { const e = $(id); if (e) e.addEventListener('change', () => { if (!on) return; setTimeout(() => { window.EA.fitView(); refresh(true); }, 120); }); });
  window.addEventListener('resize', () => { apply(); if (on) window.EA.relayout(); });
  window.addEventListener('orientationchange', () => setTimeout(() => { apply(); if (on) { window.EA.relayout(); window.EA.fitView(); } }, 250));
  // кнопка «назад» на Android закрывает лист, а не приложение
  window.addEventListener('popstate', () => { if (on && sheet) { pushed = false; closeSheet(true); } });
  document.addEventListener('backbutton', (e) => { if (on && sheetKind) { e.preventDefault(); closeSheet(); } }, false);

  window.Mobile = { get on() { return on; }, enter() { lsSet('on'); apply(); }, leave() { lsSet('off'); apply(); }, auto() { try { localStorage.removeItem(FORCE); } catch (e) { /* ок */ } apply(); }, toast, openSheet: (k) => ({ parts: partsSheet, lesson: lessonSheet, tool: toolSheet, menu: menuSheet }[k] || (() => {}))(), closeSheet };
  function init() { apply(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 60)); else setTimeout(init, 60);
})();
