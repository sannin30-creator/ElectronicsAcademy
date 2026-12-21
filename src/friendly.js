/*
 * Режим «Задачи»: дружелюбный экран в духе игры «Собери схему».
 * Не меняет логику симулятора: перекладывает поле в крупную раскладку (шапка уровня,
 * плашка задачи с «Как?», нижняя панель инструментов) и нажимает существующие кнопки.
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const LS = 'ea_friendly';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let root, slot, topT, topS, task, chip, toolsEl, sheetEl, toast, stage, scope, stageHome = null, on = false, tool = 'hand', hintN = 0, lastLesson = null, obs = [];

  function lessonNow() { const id = window.EA.snapshot().lessonId; return window.Lessons.LESSONS.find((l) => l.id === id); }
  function lsGet() { try { return localStorage.getItem(LS); } catch (e) { return null; } }
  function lsSet(v) { try { localStorage.setItem(LS, v); } catch (e) { /* не критично */ } }
  const btn = (cls, html, fn) => { const b = document.createElement('button'); b.className = cls; b.innerHTML = html; if (fn) b.onclick = fn; return b; };

  function say(t) { toast.textContent = t; toast.classList.add('show'); clearTimeout(say.t); say.t = setTimeout(() => toast.classList.remove('show'), 3200); }

  function closeSheet() { if (sheetEl) { sheetEl.remove(); sheetEl = null; } }
  function openSheet(html, onMount) {
    closeSheet();
    sheetEl = document.createElement('div'); sheetEl.className = 'fr-shade';
    sheetEl.innerHTML = '<div class="fr-sheet" role="dialog"><div class="fr-grab"></div>' + html + '</div>';
    sheetEl.addEventListener('pointerdown', (e) => { if (e.target === sheetEl) closeSheet(); });
    root.appendChild(sheetEl);
    if (onMount) onMount(sheetEl.firstChild);
  }

  function tasks() { return [...$('checklist').children].map((li) => ({ text: li.textContent, done: li.classList.contains('done') })); }

  function refreshTop() {
    const l = lessonNow(), L = window.Lessons.LESSONS, n = L.findIndex((q) => q.id === l.id) + 1;
    topS.textContent = `${l.stars ? 'Головоломка' : 'Урок'} ${n} из ${L.length}`;
    topT.textContent = l.stars ? '★'.repeat(l.stars) + ' ' + l.title : l.title;
    if (lastLesson !== l.id) { lastLesson = l.id; hintN = 0; renderTools(); }
    const ts = tasks(), cur = ts.find((t) => !t.done);
    task.firstChild.textContent = cur ? cur.text : '✔ Всё выполнено!';
    task.classList.toggle('ok', !cur);
    task.lastChild.textContent = cur ? 'Как?' : 'Дальше →';
    const a = $('amps').textContent;
    chip.innerHTML = 'Ток цепи: <b>' + esc(a) + '</b>';
    const prev = document.querySelector('#frTool_undo');
    if (prev) prev.disabled = false;
  }

  function renderTools() {
    const l = lessonNow(), types = [...new Set(l.starter.map((s) => s[0]))];
    const names = {}; document.querySelectorAll('#palette button[data-type]').forEach((b) => { names[b.dataset.type] = b.textContent.replace(/^\S+\s/, ''); });
    let h = '';
    const tile = (id, ico, lab, extra) => `<button class="fr-tile${extra || ''}" data-tool="${id}"><span class="fr-ico">${ico}</span><span>${esc(lab)}</span></button>`;
    h += tile('hand', '✋', 'Рука', tool === 'hand' ? ' on' : '') + tile('erase', '🧽', 'Ластик', tool === 'erase' ? ' on' : '') + '<i class="fr-sep"></i>';
    types.forEach((t) => { h += `<button class="fr-tile part" data-add="${t}"><span class="fr-ico">${window.EA.partSvg(t, {}, 'real')}</span><span>${esc((names[t] || t).split(' ')[0])}</span><em>＋</em></button>`; });
    h += tile('more', '➕', 'Детали');
    toolsEl.innerHTML = h;
  }

  function setTool(t) {
    tool = t; const del = /ВКЛ/.test($('deleteMode').textContent);
    if ((t === 'erase') !== del) $('deleteMode').click();
    toolsEl.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
    if (t === 'erase') say('Ластик: нажми на деталь или провод, чтобы убрать'); else if (t === 'hand') say('Рука: тяни детали; чтобы соединить, протяни провод от контакта к контакту');
  }

  const labelOf = (b) => { const l = b.querySelector('.plabel'); return l ? l.textContent.trim() : b.textContent.replace(/^\S+\s/, ''); };
  function showParts() {
    const items = [...document.querySelectorAll('#palette button[data-type]')];
    openSheet('<h3>Детали</h3><p class="fr-sub">Нажми — деталь появится на поле.</p><div class="fr-grid">' + items.map((b) => `<button class="fr-part" data-add="${b.dataset.type}"><span class="fr-ico">${window.EA.partSvg(b.dataset.type, {}, 'real')}</span><b>${esc(labelOf(b))}</b></button>`).join('') + '</div><button class="fr-btn" data-close>Закрыть</button>');
  }

  // «Новые детали» урока: детали заготовки, которых не было в более ранних уроках, с картинкой и аналогией из справочника
  function newParts(l) {
    const L = window.Lessons.LESSONS, idx = L.indexOf(l), types = (a) => [...new Set((a.starter || []).map((x) => x[0]))];
    const seen = new Set(); L.slice(0, idx).forEach((x) => types(x).forEach((t) => seen.add(t)));
    let now = types(l).filter((t) => !seen.has(t)); if (!now.length) now = types(l).slice(0, 3);
    return now.slice(0, 4).map((t) => {
      const b = document.querySelector('#palette button[data-type="' + t + '"]'), st = window.LibStory && window.LibStory.STORY[t], an = st && st.analogy ? String(st.analogy.text).split(/(?<=[.!?])\s/)[0] : '';
      return { t, name: b ? labelOf(b) : t, an };
    });
  }
  const starsN = () => (hintN === 0 ? 3 : hintN <= 2 ? 2 : 1);
  function showHow() {
    const l = lessonNow(), np = newParts(l);
    openSheet(`<small class="fr-sub">${esc(topS.textContent)}</small><h3>${esc(l.title)}</h3>
      ${np.length ? `<h4>Новые детали</h4><div class="fr-new">${np.map((x) => `<div class="fr-newc"><span class="fr-ico">${window.EA.partSvg(x.t, {}, 'real')}</span><div><b>${esc(x.name)}</b>${x.an ? `<small>${esc(x.an)}</small>` : ''}</div></div>`).join('')}</div>` : ''}
      <h4>Что делать</h4><p>${esc(l.goal)}</p>
      <h4>Задания</h4><ul class="fr-tasks">${tasks().map((t) => `<li class="${t.done ? 'd' : ''}">${esc(t.text)}</li>`).join('')}</ul>
      <h4>Как это работает</h4>${l.theory.map((p) => `<p>${esc(p)}</p>`).join('')}
      <div class="fr-row"><button class="fr-btn ghost" data-act="restart">Заново</button><button class="fr-btn" data-close>Собирать!</button></div>`);
  }

  function showHint() {
    const l = lessonNow(), ts = tasks(), cur = ts.find((t) => !t.done);
    hintN++;
    if (!cur) { say('Всё уже выполнено — жми «Дальше»'); return; }
    if (hintN === 1) say('Подсказка: ' + cur.text);
    else openSheet(`<h3>💡 Подсказка</h3><p>${esc(l.hint)}</p><p class="fr-sub">Если застрял — «Как?» покажет теорию, «Заново» вернёт заготовку.</p><button class="fr-btn" data-close>Понятно</button>`);
  }

  function showLevels() {
    const L = window.Lessons.LESSONS, pr = window.EA.progress(), cur = lessonNow().id;
    let h = `<h3>Уровни</h3><p class="fr-sub">Пройдено: <b>${Object.keys(pr.done).length}</b> из ${L.length}</p>`;
    window.Lessons.SECTIONS.forEach((name, si) => {
      const ls = L.filter((l) => l.section === si); if (!ls.length) return;
      h += `<h4>${esc(name)}</h4><div class="fr-lv">` + ls.map((l) => `<button class="fr-card${pr.done[l.id] ? ' done' : ''}${l.id === cur ? ' cur' : ''}" data-go="${l.id}"><b>${l.stars ? '★'.repeat(l.stars) : l.id}</b><span>${esc(l.title)}</span><i>${pr.done[l.id] ? '✔' : ''}</i></button>`).join('') + '</div>';
    });
    openSheet(h + '<button class="fr-btn" data-close>Закрыть</button>', (s) => { const c = s.querySelector('.cur'); if (c) c.scrollIntoView({ block: 'center' }); });
  }

  function showMenu() {
    const items = [['guideBtn', '🧭 Путеводитель'], ['libBtn', '📚 Справочник'], ['repairBtn', '🔧 Мастерская'], ['labBtn', '🧪 Лаборатория'], ['puzzleBtn', '🧩 Собери схему 3D'], ['pathBtn', '🎮 Путь и достижения'], ['saveBtn', '💾 Сохранение']];
    openSheet('<h3>Меню</h3><div class="fr-menu">' + items.map(([id, t]) => `<button class="fr-btn ghost" data-open="${id}">${t}</button>`).join('') + '<button class="fr-btn ghost" data-act="sound">🔊 Звук вкл/выкл</button><button class="fr-btn ghost" data-act="classic">🖥 Обычный режим</button></div><button class="fr-btn" data-close>Закрыть</button>');
  }

  function showDone() {
    const l = lessonNow(), t = $('lDone').textContent;
    window.EA.progress();
    openSheet(`<small class="fr-sub">${l.stars ? 'Головоломка' : 'Урок'} решён</small><h2 class="fr-win">Работает! ✨</h2><div class="fr-stars" title="Меньше подсказок — больше звёзд">${'★'.repeat(starsN())}${'☆'.repeat(3 - starsN())}</div><ul class="fr-tasks">${tasks().map((x) => `<li class="d">${esc(x.text)}</li>`).join('')}</ul><p>${esc(t)}</p><div class="fr-row"><button class="fr-btn ghost" data-close>Поиграть</button><button class="fr-btn" data-act="next">Дальше</button></div>`);
  }

  function onClick(e) {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.close !== undefined) closeSheet();
    else if (t.dataset.go) { closeSheet(); window.EA.gotoLesson(+t.dataset.go); }
    else if (t.dataset.add) { closeSheet(); $('palette').querySelector(`button[data-type="${t.dataset.add}"]`).click(); say('Деталь добавлена — перетащи её на место'); }
    else if (t.dataset.tool) { if (t.dataset.tool === 'more') showParts(); else setTool(t.dataset.tool); }
    else if (t.dataset.open) { closeSheet(); $(t.dataset.open).click(); }
    else if (t.dataset.act === 'next') { closeSheet(); $('lNext').click(); }
    else if (t.dataset.act === 'restart') { closeSheet(); $('lStart').click(); }
    else if (t.dataset.act === 'sound') $('soundBtn').click();
    else if (t.dataset.act === 'classic') { closeSheet(); set(false); }
  }

  function build() {
    root = document.createElement('div'); root.id = 'frRoot'; root.hidden = true;
    root.innerHTML = `<div class="fr-top"><button class="fr-sq" id="frLv" aria-label="Уровни">▦</button><div class="fr-ttl"><small></small><b></b></div><button class="fr-sq" id="frView" aria-label="Вид: схема / детали">👁</button><button class="fr-sq" id="frMenu" aria-label="Меню">⋯</button></div>
      <div class="fr-task"><span></span><button>Как?</button></div>
      <div class="fr-slot"><div class="fr-chip"></div><div class="fr-toast"></div></div>
      <div class="fr-tools"></div>
      <div class="fr-acts"><button class="fr-sq" id="frUndo" aria-label="Отменить">↶</button><button class="fr-btn ghost" id="frHint">💡 Подсказка</button><button class="fr-btn" id="frRun">▶ Проверить</button></div>`;
    document.body.appendChild(root);
    topS = root.querySelector('.fr-ttl small'); topT = root.querySelector('.fr-ttl b'); task = root.querySelector('.fr-task'); slot = root.querySelector('.fr-slot'); chip = root.querySelector('.fr-chip'); toast = root.querySelector('.fr-toast'); toolsEl = root.querySelector('.fr-tools');
    $('frLv').onclick = showLevels; $('frMenu').onclick = showMenu;
    $('frView').onclick = () => { const m = window.EA.snapshot().mode; window.EA.setMode(m === 'real' ? 'paper' : m === 'paper' ? 'schematic' : 'real'); say({ real: 'Сейчас: детали на плате', paper: 'Вид: лист бумаги', schematic: 'Вид: принципиальная схема' }[window.EA.snapshot().mode]); };
    task.lastChild.onclick = () => { if (task.classList.contains('ok')) $('lNext').click(); else showHow(); };
    $('frUndo').onclick = () => $('undo').click(); $('frHint').onclick = showHint;
    $('frRun').onclick = () => {
      $('run').click(); const ts = tasks(), left = ts.filter((x) => !x.done);
      say(left.length ? ($('status').textContent.trim().slice(0, 90) + ' · Осталось заданий: ' + left.length) : 'Все задания выполнены!');
    };
    root.addEventListener('click', onClick);
    stage = document.querySelector('.stage'); scope = $('scopeBox');
  }

  function watch() {
    const mo = (node, opt) => { if (!node) return; const o = new MutationObserver(refreshTop); o.observe(node, opt); obs.push(o); };
    mo($('checklist'), { childList: true }); mo($('lTitle'), { childList: true, characterData: true, subtree: true });
    mo($('amps'), { childList: true, characterData: true, subtree: true });
    const d = new MutationObserver(() => { if (!$('lDone').hidden && on) setTimeout(showDone, 700); }); d.observe($('lDone'), { attributes: true, attributeFilter: ['hidden'] }); obs.push(d);
  }

  function set(v) {
    if (!root) build();
    if (v === on) return; on = v; lsSet(v ? '1' : '0');
    document.body.classList.toggle('fr', v); root.hidden = !v;
    $('frBtn').classList.toggle('active', v);
    if (v) {
      stageHome = { parent: stage.parentNode, next: stage.nextSibling };
      slot.insertBefore(stage, slot.firstChild); slot.appendChild(scope);
      if (!lsGet.seen) { lsGet.seen = 1; try { if (!localStorage.getItem('ea_fr_seen')) { localStorage.setItem('ea_fr_seen', '1'); window.EA.setMode('real'); } } catch (e) { /* не критично */ } }
      watch(); refreshTop(); renderTools(); setTool('hand');
    } else {
      closeSheet(); obs.forEach((o) => o.disconnect()); obs = [];
      if (/ВКЛ/.test($('deleteMode').textContent)) $('deleteMode').click();
      stageHome.parent.insertBefore(stage, stageHome.next); stage.after(scope);
    }
    window.dispatchEvent(new Event('resize'));
  }

  function init() {
    const b = document.createElement('button'); b.className = 'btn inline'; b.id = 'frBtn'; b.title = 'Крупный экран в духе игры: задача, подсказки, панель деталей'; b.textContent = '🎯 Задачи';
    b.onclick = () => set(!on);
    $('guideBtn').after(b);
    const saved = lsGet();
    if (saved === '1' && !(window.Mobile && window.Mobile.on)) set(true);
  }
  window.Friendly = { set, get on() { return on; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
