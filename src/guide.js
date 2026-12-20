/* Путеводитель: пошаговый курс от нуля. Слайды с анимациями, проверочные вопросы, задания в редакторе и головоломки. */
(function () {
  'use strict';
  const GD = window.GuideData, GA = window.GuideAnim, EA = window.EA;
  if (!GD || !GA || !EA) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sfx = (n) => { if (window.Sound) Sound.sfx(n); };
  const KEY = 'ea_guide_v1', CH = GD.CHAPTERS;
  let st = { ch: 0, st: 0, done: {}, quiz: {}, started: false, finished: false };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object') st = Object.assign(st, s, { done: s.done || {}, quiz: s.quiz || {} }); } catch (e) { /* первый запуск */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* не критично */ } };
  const k = (c, s) => c + ':' + s;
  const isDone = (c, s) => !!st.done[k(c, s)];
  const chDone = (c) => CH[c].steps.every((_, s) => isDone(c, s));
  const chCount = (c) => CH[c].steps.filter((_, s) => isDone(c, s)).length;
  const total = () => CH.reduce((a, c) => a + c.steps.length, 0), doneAll = () => Object.keys(st.done).length;
  // первая невыполненная позиция — дальше пока нельзя
  const frontier = () => { for (let c = 0; c < CH.length; c++) for (let s = 0; s < CH[c].steps.length; s++) if (!isDone(c, s)) return [c, s]; return [CH.length - 1, CH[CH.length - 1].steps.length - 1]; };
  const reach = (c, s) => { const f = frontier(); return c < f[0] || (c === f[0] && s <= f[1]); };

  let ov, stopAnim = null, qi = 0, score = 0, answered = false, pending = null;

  function build() {
    ov = document.createElement('div'); ov.id = 'gd'; ov.hidden = true;
    ov.innerHTML = '<div class="gd-box"><div class="gd-top"><b class="gd-logo">🧭 Путеводитель</b><div class="gd-bar"><i id="gdBar"></i></div><span class="gd-pct" id="gdPct"></span><button class="btn inline" id="gdMenu">☰ Главы</button><button class="btn inline" id="gdX">✕</button></div><div class="gd-main"><nav class="gd-nav" id="gdNav"></nav><section class="gd-card" id="gdCard"></section></div></div>';
    document.body.appendChild(ov);
    $('gdX').onclick = close; $('gdMenu').onclick = () => ov.classList.toggle('nav-open');
    ov.addEventListener('click', onClick);
  }
  function open(c, s) {
    if (!ov) build();
    if (c !== undefined) { st.ch = c; st.st = s || 0; } else if (!st.started) { st.ch = 0; st.st = 0; }
    st.started = true; save(); ov.hidden = false; document.body.classList.add('gd-open'); ov.classList.remove('nav-open');
    const b = $('guideBtn'); if (b) b.classList.remove('pulse');
    render(); sfx('tick');
  }
  function close() { if (!ov) return; killAnim(); ov.hidden = true; document.body.classList.remove('gd-open'); save(); }
  const killAnim = () => { if (stopAnim) { try { stopAnim(); } catch (e) { /* не критично */ } stopAnim = null; } };

  // ---------- меню глав ----------
  function nav() {
    $('gdNav').innerHTML = CH.map((c, i) => { const p = chCount(i), n = c.steps.length, f = frontier(), lock = i > f[0]; return `<button class="gd-ch${i === st.ch ? ' on' : ''}${lock ? ' lock' : ''}${p === n ? ' ok' : ''}" data-ch="${i}" style="--c:${c.color}"><span class="gd-ico">${lock ? '🔒' : p === n ? '✅' : c.icon}</span><span><b>${i + 1}. ${esc(c.title)}</b><small>${p}/${n} шагов</small></span><i class="gd-mini"><u style="width:${(p / n) * 100}%"></u></i></button>`; }).join('');
    const pct = Math.round((doneAll() / total()) * 100); $('gdBar').style.width = pct + '%'; $('gdPct').textContent = pct + '%';
  }

  // ---------- рендер шага ----------
  function render() {
    killAnim(); nav(); const c = CH[st.ch], s = c.steps[st.st], card = $('gdCard'); card.scrollTop = 0;
    const dots = c.steps.map((x, i) => `<i class="gd-dot${i === st.st ? ' cur' : ''}${isDone(st.ch, i) ? ' ok' : ''}" data-s="${i}" title="${i + 1}"></i>`).join('');
    const head = `<div class="gd-head" style="--c:${c.color}"><span class="gd-big">${c.icon}</span><div><small>Глава ${st.ch + 1} из ${CH.length} · шаг ${st.st + 1} из ${c.steps.length}</small><h2>${esc(s.title || c.title)}</h2></div></div><div class="gd-dots">${dots}</div>`;
    if (s.t === 'slide') {
      card.innerHTML = head + (s.anim ? '<div class="gd-anim" id="gdAnim"></div>' : '') + `<div class="gd-text">${s.text.map((p) => '<p>' + p + '</p>').join('')}${s.fact ? '<div class="gd-fact"><b>💡 Интересный факт.</b> ' + s.fact + '</div>' : ''}</div>` + foot();
      if (s.anim && GA[s.anim]) stopAnim = GA[s.anim]($('gdAnim'));
      if (st.st === 0 && st.ch === 0 && !isDone(0, 0)) sfx('ok');
    } else if (s.t === 'mm') {
      if (!isDone(st.ch, st.st) && window.MMSchool && MMSchool.isDone(s.lesson)) { st.done[k(st.ch, st.st)] = true; save(); }
      const done = isDone(st.ch, st.st);
      card.innerHTML = head + `<div class="gd-task"><div class="gd-taskico">🎛️</div><div><h3>${esc(s.title)}</h3><p>${s.text}</p>${done ? '<p class="gd-ok">✅ Урок пройден!</p>' : '<p class="gd-note">Нажми кнопку: откроется «Школа мультиметра» на этом уроке. Пройди его, и путеводитель отметит шаг сам. Опытным можно пропустить.</p>'}</div></div><div class="gd-foot"><button class="btn inline" data-a="prev"${st.st === 0 && st.ch === 0 ? ' disabled' : ''}>← Назад</button><span class="gd-sp"></span>${done ? '' : '<button class="btn primary" data-a="mm">🎛️ Открыть урок</button><button class="btn inline" data-a="skip">Пропустить</button>'}${done ? '<button class="btn primary" data-a="next">Дальше →</button>' : ''}</div>`;
    } else if (s.t === 'quiz') { qi = 0; score = 0; answered = false; quizQ(head, s); }
    else if (s.t === 'build' || s.t === 'puzzle') {
      const lesson = (window.Lessons.LESSONS.find((l) => l.id === s.lesson)) || {}, done = !!EA.progress().done[s.lesson];
      card.innerHTML = head + `<div class="gd-task"><div class="gd-taskico">${s.t === 'puzzle' ? '🧩' : '🛠️'}</div><div><h3>${esc(lesson.title || s.title)}</h3><p>${s.text}</p>${lesson.goal ? '<p class="gd-goal"><b>Цель:</b> ' + esc(lesson.goal) + '</p>' : ''}<ul>${(lesson.tasks || []).map((t) => '<li>' + esc(t.text) + '</li>').join('')}</ul>${done ? '<p class="gd-ok">✅ Задание уже выполнено!</p>' : '<p class="gd-note">Нажми кнопку — откроется редактор. Когда выполнишь все пункты, путеводитель вернётся сам. Подсказки — в панели уроков справа.</p>'}</div></div><div class="gd-foot"><button class="btn inline" data-a="prev"${st.st === 0 && st.ch === 0 ? ' disabled' : ''}>← Назад</button><span class="gd-sp"></span>${done ? '' : `<button class="btn primary" data-a="task">${s.t === 'puzzle' ? '🧩 Решать головоломку' : '🛠️ Открыть редактор'}</button>`}<button class="btn inline" data-a="${done ? 'next' : 'skip'}">${done ? 'Дальше →' : 'Пропустить'}</button></div>`;
    }
  }
  function foot() {
    const last = st.st === CH[st.ch].steps.length - 1 && st.ch === CH.length - 1;
    return `<div class="gd-foot"><button class="btn inline" data-a="prev"${st.st === 0 && st.ch === 0 ? ' disabled' : ''}>← Назад</button><span class="gd-sp"></span><button class="btn primary" data-a="next">${last ? 'Завершить 🎓' : 'Дальше →'}</button></div>`;
  }

  // ---------- викторина ----------
  function quizQ(head, s) {
    const q = s.qs[qi], card = $('gdCard'); answered = false;
    card.innerHTML = head + `<div class="gd-quiz"><div class="gd-qn">Вопрос ${qi + 1} из ${s.qs.length}</div><h3>${esc(q.q)}</h3><div class="gd-opts">${q.opts.map((o, i) => `<button class="gd-opt" data-o="${i}">${esc(o)}</button>`).join('')}</div><div class="gd-why" id="gdWhy"></div></div><div class="gd-foot"><span class="gd-sp"></span><button class="btn primary" data-a="qnext" id="gdQn" hidden>${qi === s.qs.length - 1 ? 'Результат' : 'Следующий вопрос →'}</button></div>`;
    card.dataset.head = head;
  }
  function answer(o) {
    if (answered) return; answered = true; const s = CH[st.ch].steps[st.st], q = s.qs[qi], ok = o === q.a; if (ok) score++;
    document.querySelectorAll('.gd-opt').forEach((b, i) => { b.classList.add(i === q.a ? 'right' : i === o ? 'wrong' : 'dim'); b.disabled = true; });
    $('gdWhy').innerHTML = (ok ? '<b class="ok">Верно!</b> ' : '<b class="bad">Не совсем.</b> ') + esc(q.why); sfx(ok ? 'ok' : 'bad');
    if (ok && window.FX) { const r = document.querySelector('.gd-opt.right').getBoundingClientRect(); FX.sparks(r.left + r.width / 2, r.top + r.height / 2); }
    $('gdQn').hidden = false;
  }
  function quizEnd() {
    const s = CH[st.ch].steps[st.st], card = $('gdCard'), n = s.qs.length, head = card.dataset.head, pass = score >= Math.ceil(n * 0.6), stars = score === n ? 3 : pass ? 2 : 1;
    st.quiz[k(st.ch, st.st)] = Math.max(st.quiz[k(st.ch, st.st)] || 0, score);
    if (pass) { st.done[k(st.ch, st.st)] = true; sfx('win'); if (window.FX) FX.confetti(); } else sfx('bad'); save(); nav(); pokeGame();
    card.innerHTML = head + `<div class="gd-result"><div class="gd-bigstars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div><h3>${score} из ${n}</h3><p>${pass ? (score === n ? 'Безупречно! Всё понял с первого раза.' : 'Хорошо! Тема усвоена.') : 'Пока рано идти дальше. Перечитай шаги главы и попробуй ещё раз — это нормально.'}</p></div><div class="gd-foot"><button class="btn inline" data-a="${pass ? 'prev' : 'back'}">${pass ? '← Назад' : '↺ К материалу'}</button><span class="gd-sp"></span>${pass ? '<button class="btn primary" data-a="next">Дальше →</button>' : '<button class="btn primary" data-a="retry">Пройти заново</button>'}</div>`;
  }

  // ---------- навигация ----------
  const pokeGame = () => { if (window.Game && Game.refresh) { try { Game.refresh(true); } catch (e) { /* не критично */ } } };
  function go(c, s) { st.ch = c; st.st = s; save(); render(); }
  function next() {
    const c = CH[st.ch]; st.done[k(st.ch, st.st)] = true;
    if (st.st < c.steps.length - 1) { st.st++; sfx('tick'); }
    else {
      if (chDone(st.ch)) { chapterDone(); const dp = CH[st.ch].diploma; if (st.ch < CH.length - 1) { st.ch++; st.st = 0; } if (dp) { finish(dp); return; } }
    }
    save(); pokeGame(); render();
  }
  function chapterDone() { sfx('rank'); if (window.FX) FX.confetti(); const t = document.createElement('div'); t.className = 'gd-toast'; t.innerHTML = `🏅 Глава пройдена: <b>${esc(CH[st.ch].title)}</b>`; document.body.appendChild(t); setTimeout(() => t.remove(), 3200); }
  function finish(part) {
    part = part || 2; st.finished = true; if (part === 2) st.finished2 = true; if (part === 3) st.finished3 = true; if (part === 4) st.finished4 = true; save(); pokeGame(); killAnim(); nav(); sfx('win'); if (window.FX) { FX.confetti(); setTimeout(FX.confetti, 600); }
    const quizTotal = Object.values(st.quiz).reduce((a, b) => a + b, 0);
    const nm = CH.findIndex((c) => c.diploma === part) + 1;
    const txt = part === 1 ? 'Ты прошёл путь от «что такое ток» до поиска неисправностей. Теперь ты читаешь схемы, собираешь цепи и ищешь в них поломки. Впереди — часть 2: транзисторы, датчики, таймер 555 и логика.' : part === 4 ? 'Ты прошёл Школу мультиметра: от «что такое ток» до измерения тока в разрыве, прозвонки кабелей и поиска ложных показаний. Теперь прибор в твоих руках не тайна: ты знаешь, куда втыкать щупы, на что ставить ручку и чему верить на экране.' : part === 3 ? 'Ты прошёл весь учебник: практикум по датчикам, фильтрам, усилителям, цифровой логике, десятки головоломок на поиск неисправностей и итоговые проекты. Теперь ты можешь разбирать и проектировать схемы сам.' : 'Ты освоил конденсаторы, катушки, транзисторы, датчики, реле, таймер 555, логику и усилители. Теперь ты умеешь читать сложные схемы по блокам. Впереди — часть 3: практикум из учебника и головоломки.';
    $('gdCard').innerHTML = `<div class="gd-diploma"><div class="gd-seal">${part === 1 ? '🎓' : part === 2 ? '🏆' : part === 3 ? '👑' : '🎛️'}</div><h2>${part === 1 ? 'Диплом: основы электричества' : part === 2 ? 'Диплом профи' : part === 3 ? 'Диплом мастера' : 'Диплом мастера мультиметра'}</h2><p>${txt}</p><div class="gd-stats"><div><b>${nm}</b><small>глав</small></div><div><b>${total()}</b><small>шагов</small></div><div><b>${quizTotal}</b><small>верных ответов</small></div></div><p>Что дальше?</p><div class="gd-next">${part === 1 ? '<button class="btn primary" data-a="cont">➡ Часть 2: продвинутый курс</button>' : part === 2 ? '<button class="btn primary" data-a="cont">➡ Часть 3: практикум из учебника</button>' : part === 3 ? '<button class="btn primary" data-a="cont">➡ Часть 4: Школа мультиметра</button>' : ''}<button class="btn ${part < 4 ? '' : 'primary'}" data-a="path">🎮 Дорога к профи</button><button class="btn" data-a="lab">🧪 Лаборатория</button><button class="btn" data-a="repair">🔧 Мастерская</button><button class="btn inline" data-a="restart">↺ Заново</button></div></div>`;
  }

  // ---------- задания в редакторе ----------
  function startTask(lessonId) {
    const s = CH[st.ch].steps[st.st]; pending = { ch: st.ch, st: st.st, lesson: lessonId };
    close(); EA.gotoLesson(lessonId); showTaskBar(s);
  }
  function showTaskBar(s) {
    let b = $('gdTask'); if (!b) { b = document.createElement('div'); b.id = 'gdTask'; document.body.appendChild(b); }
    b.innerHTML = `<span>🧭 Задание путеводителя: <b>${esc(s.title)}</b></span><button class="btn inline" data-a="ret">Вернуться к путеводителю</button>`; b.hidden = false;
    b.onclick = (e) => { if (e.target.closest('[data-a="ret"]')) { hideTaskBar(); open(pending.ch, pending.st); } };
  }
  const hideTaskBar = () => { const b = $('gdTask'); if (b) b.hidden = true; };
  // вызывается приложением после каждого сохранения прогресса
  function onProgress() {
    if (!pending) return; if (!EA.progress().done[pending.lesson]) return;
    const p = pending; pending = null; hideTaskBar(); st.done[k(p.ch, p.st)] = true; save(); sfx('win'); if (window.FX) FX.confetti();
    setTimeout(() => { open(p.ch, p.st); const t = document.createElement('div'); t.className = 'gd-toast'; t.textContent = '✅ Задание выполнено!'; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }, 900);
  }

  function onClick(e) {
    const ch = e.target.closest('[data-ch]'); if (ch) { const i = +ch.dataset.ch; if (i > frontier()[0]) { sfx('bad'); return; } go(i, i === frontier()[0] ? frontier()[1] : 0); ov.classList.remove('nav-open'); sfx('tick'); return; }
    const dot = e.target.closest('[data-s]'); if (dot && dot.classList.contains('gd-dot')) { const i = +dot.dataset.s; if (reach(st.ch, i)) go(st.ch, i); else sfx('bad'); return; }
    const o = e.target.closest('[data-o]'); if (o) return answer(+o.dataset.o);
    const a = e.target.closest('[data-a]'); if (!a) return;
    const act = a.dataset.a, s = CH[st.ch].steps[st.st];
    if (act === 'next') return next();
    if (act === 'prev') { if (st.st > 0) go(st.ch, st.st - 1); else if (st.ch > 0) go(st.ch - 1, CH[st.ch - 1].steps.length - 1); return; }
    if (act === 'qnext') { if (qi < s.qs.length - 1) { qi++; quizQ($('gdCard').dataset.head, s); } else quizEnd(); return; }
    if (act === 'retry') { qi = 0; score = 0; quizQ($('gdCard').dataset.head, s); return; }
    if (act === 'back') { if (st.st > 0) go(st.ch, st.st - 1); return; }
    if (act === 'task') return startTask(s.lesson);
    if (act === 'mm') { const id = s.lesson; close(); if (window.MMSchool) MMSchool.open(id); return; }
    if (act === 'skip') { st.done[k(st.ch, st.st)] = true; save(); sfx('tick'); return next(); }
    if (act === 'path') { close(); if (window.Game && Game.open) Game.open(); return; }
    if (act === 'lab') { close(); if (window.Lab) Lab.open(); return; }
    if (act === 'repair') { close(); if (window.Repair) Repair.open(); return; }
    if (act === 'cont') { save(); render(); sfx('tick'); return; }
    if (act === 'restart') { st = { ch: 0, st: 0, done: {}, quiz: {}, started: true, finished: false }; save(); render(); return; }
  }

  // опыт для общего ранга: слайд 5, тест 15, задание 10
  const XPV = { slide: 5, quiz: 15, build: 10, puzzle: 10, mm: 10 };
  const xp = () => { let now = 0, max = 0; CH.forEach((c, i) => c.steps.forEach((s, j) => { max += XPV[s.t]; if (isDone(i, j)) now += XPV[s.t]; })); return { now, max }; };
  // школа мультиметра сообщает о пройденном уроке
  function markMM(id) { let ch = false; CH.forEach((c, i) => c.steps.forEach((x, j) => { if (x.t === 'mm' && x.lesson === id && !isDone(i, j)) { st.done[k(i, j)] = true; ch = true; } })); if (ch) { save(); if (ov && !ov.hidden) render(); } }
  window.Guide = { open, close, onProgress, markMM, state: () => st, total, xp };
  // самый первый запуск: сразу ведём в путеводитель (он заменяет вводную экскурсию)
  try {
    const camp = JSON.parse(localStorage.getItem('ea_camp_v1') || '{}'), progD = JSON.parse(localStorage.getItem('ea_progress_v1') || '{"done":{}}');
    const fresh = !Object.keys(camp.k || {}).length && !Object.keys(camp.ch || {}).length && !Object.keys(progD.done || {}).length;
    if (!localStorage.getItem(KEY) && fresh) {
      if (!localStorage.getItem('ea_tours_v1')) localStorage.setItem('ea_tours_v1', JSON.stringify({ done: {}, offered: true }));
      setTimeout(() => { if (!window.__noGuideAuto) open(); }, 900);
    }
  } catch (e) { /* не критично */ }
  const b = $('guideBtn'); if (b) { b.onclick = () => open(); if (!st.started) b.classList.add('pulse'); }
})();
