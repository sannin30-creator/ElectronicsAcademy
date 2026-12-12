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

  // ---------- перенос существующих узлов ----------
  function adopt(node, into) { if (!node || node.__mHome) { if (node && into) into.appendChild(node); return; } node.__mHome = { p: node.parentNode, n: node.nextSibling }; homes.push(node); into.appendChild(node); }
  function restoreAll() { homes.reverse().forEach((n) => { const h = n.__mHome; if (h && h.p) h.p.insertBefore(n, h.n && h.n.parentNode === h.p ? h.n : null); delete n.__mHome; }); homes = []; }

  function adoptSheet(node, into) { if (!node) return; adopt(node, into); sheetNodes.push(node); }
  // ---------- листы ----------
  function giveBack() { sheetNodes.reverse().forEach((n) => { const h = n.__mHome; if (h && h.p) h.p.insertBefore(n, h.n && h.n.parentNode === h.p ? h.n : null); delete n.__mHome; const i = homes.indexOf(n); if (i >= 0) homes.splice(i, 1); }); sheetNodes = []; }
  function closeSheet(fromPop) { if (sheet) { giveBack(); sheet.remove(); sheet = null; sheetKind = null; if (pushed && fromPop !== true) { pushed = false; try { history.back(); } catch (e) { /* ок */ } } else pushed = false; } shell && shell.querySelectorAll('.m-nav button').forEach((b) => b.classList.remove('on')); setTimeout(() => window.EA && window.EA.relayout && window.EA.relayout(), 30); }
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

  function partsSheet() {
    openSheet('parts', 'Детали', (b) => {
      b.appendChild(el('p', 'm-hint', 'Нажми на деталь — она появится на поле. Потом перетащи её пальцем.'));
      adoptSheet($('palette'), b);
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
      const tile = (g, ico, lab, fn) => { const t = el('button', 'm-tile', '<span>' + ico + '</span><b>' + esc(lab) + '</b>'); t.onclick = () => { closeSheet(); setTimeout(fn, 40); }; g.appendChild(t); };
      sec('Учёба'); let g = grid();
      tile(g, '🧭', 'Путеводитель', () => press('guideBtn')); tile(g, '🎮', 'Путь', () => press('pathBtn')); tile(g, '🎓', 'Обучение', () => press('tourBtn'));
      sec('Практика'); g = grid();
      tile(g, '🔧', 'Мастерская', () => press('repairBtn')); tile(g, '🧪', 'Лаборатория', () => press('labBtn')); tile(g, '🧩', 'Собери схему 3D', () => press('puzzleBtn')); tile(g, '📚', 'Справочник', () => press('libBtn'));
      sec('Схема'); g = grid();
      tile(g, '📂', 'Открыть схему', () => press('load')); tile(g, '💾', 'Сохранить схему', () => press('save')); tile(g, '🧹', 'Очистить поле', () => { if (confirm('Очистить поле?')) press('clear'); });
      tile(g, '⏏', 'Разомкнуть ключи', () => press('reset'));
      const ex = el('select', 'm-select'); ex.innerHTML = $('examples').innerHTML; ex.onchange = () => { const v = ex.value; if (!v) return; closeSheet(); $('examples').value = v; $('examples').dispatchEvent(new Event('change')); };
      sec('Загрузить пример'); b.appendChild(ex);
      sec('Прочее'); g = grid();
      tile(g, '💾', 'Сохранение прогресса', () => press('saveBtn')); tile(g, '🔊', 'Звук', () => press('soundBtn'));
      tile(g, '🖥', 'Версия для компьютера', () => { lsSet('off'); apply(); });
    });
  }

  // ---------- каркас ----------
  const VIEWS = ['schematic', 'breadboard', 'paperBtn'], VIEW_ICO = { schematic: '📐', breadboard: '🔌', paperBtn: '📄' }, VIEW_NAME = { schematic: 'Схема', breadboard: 'Реальный вид', paperBtn: 'Лист' };
  let viewIdx = 0;
  function build() {
    shell = el('div', 'm-shell');
    shell.innerHTML = `
      <div class="m-bar"><button class="m-ico" id="mMenu" aria-label="Меню">☰</button><div class="m-title"><small id="mSub"></small><b id="mTtl">Электроника</b></div><button class="m-view" id="mView" aria-label="Вид"></button></div>
      <button class="m-task" id="mTask"><span class="m-tk">🎯</span><span id="mTaskT">Задание</span><span class="m-more">Как? ›</span></button>
      <div class="m-left"><button id="mUndo" aria-label="Отменить">↶</button><button id="mErase" aria-label="Ластик">🧽</button></div>
      <div class="m-right"><button id="mIn" aria-label="Приблизить">＋</button><button id="mOut" aria-label="Отдалить">−</button><button id="mFit" aria-label="Показать всё">⌖</button></div>
      <div class="m-wk" id="mWk"></div>
      <div class="m-selbar" id="mSel" hidden><b id="mSelName"></b><button id="mSelProps">✏ Свойства</button><button id="mSelFlip">⇄</button><button id="mSelDel" class="danger">🗑 Удалить</button></div>
      <div class="m-nav"><button data-k="parts" id="nParts"><span>＋</span>Детали</button><button data-k="run" id="nRun" class="go"><span>▶</span>Проверить</button><button data-k="lesson" id="nLes"><span>📖</span>Урок</button><button data-k="tool" id="nTool"><span>📟</span>Прибор</button></div>
      <div class="m-toast" role="status"></div>`;
    document.body.appendChild(shell);
    const info = el('div', 'm-info'); info.id = 'mInfo'; document.querySelector('main > section.panel').appendChild(info);
    $('mMenu').onclick = menuSheet;
    $('nParts').onclick = partsSheet; $('nLes').onclick = lessonSheet; $('nTool').onclick = toolSheet;
    $('nRun').onclick = () => { closeSheet(); press('run'); vib(15); };
    $('mView').onclick = () => { viewIdx = (viewIdx + 1) % VIEWS.length; press(VIEWS[viewIdx]); refresh(true); toast(VIEW_NAME[VIEWS[viewIdx]]); };
    $('mUndo').onclick = () => { window.EA.undo(); vib(8); refresh(true); };
    $('mErase').onclick = () => { press('deleteMode'); setTimeout(() => { refresh(true); toast(window.EA.deleteMode() ? 'Ластик: касайся деталей и проводов' : 'Ластик выключен'); }, 20); };
    $('mIn').onclick = () => window.EA.zoomBy(1.4); $('mOut').onclick = () => window.EA.zoomBy(1 / 1.4); $('mFit').onclick = () => window.EA.fitView();
    $('mTask').onclick = lessonSheet;
    $('mSelProps').onclick = toolSheet;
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
    $('mView').innerHTML = VIEW_ICO[v] + '<small>' + VIEW_NAME[v] + '</small>';
    const inf = $('mInfo'); if (inf) document.body.style.setProperty('--info', inf.offsetHeight + 'px');
    const bar = $('mSel'); bar.hidden = !kind || !!sheetKind;
    if (kind) { $('mSelName').textContent = kind === 'item' && sel ? (sel.ref || '') + ' ' + (window.Solver.TYPES[sel.type] ? window.Solver.TYPES[sel.type].name : '') : 'Связь'; $('mSelFlip').hidden = !(kind === 'item' && sel && sel.type !== 'ground'); }
    // переключатель «дорожка / провод» живёт у поля, только в реальном виде
    const wk = $('wireKind'); if (wk) { if (wk.parentNode !== $('mWk')) adopt(wk, $('mWk')); wk.hidden = s.mode !== 'real'; }
    const cl = $('checklist'), cur = cl ? [...cl.children].find((li) => !li.classList.contains('done')) : null;
    $('mTaskT').textContent = cur ? cur.textContent : '✔ Все задания выполнены!'; $('mTask').classList.toggle('ok', !cur);
    const done = (s.tasksDone | 0), tot = l ? l.tasks.length : 0;
    $('nLes').classList.toggle('ok', tot > 0 && done >= tot); $('nLes').querySelector('span').textContent = tot > 0 && done >= tot ? '✅' : '📖';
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
  document.addEventListener('click', (e) => { if (!on || sheetKind !== 'parts') return; const b = e.target.closest('#palette button[data-type]'); if (b) setTimeout(() => { closeSheet(); toast('Деталь добавлена. Перетащи её на место'); vib(10); refresh(true); }, 60); }, true);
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
