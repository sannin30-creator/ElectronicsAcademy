/* Кампания «Дорога к профи»: карта актов с замками и выборами, карточки знаний, диагностика, расчёты,
   опыт, звания и достижения. Уроки, головоломки и тесты — прежние; здесь они выстроены в одну последовательность. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CD = window.CampData, LD = window.LibData, Les = window.Lessons, QZ = window.LibQuiz, AN = window.LibAnim;
  const GK = 'ea_camp_v1';
  const FRACT = [[0, '🔰', 'Новичок'], [0.03, '💡', 'Ученик'], [0.1, '🔧', 'Монтажник'], [0.2, '🛠️', 'Техник'], [0.35, '📡', 'Радиолюбитель'], [0.52, '⚙️', 'Инженер'], [0.72, '🏆', 'Мастер'], [0.9, '⚡', 'Гуру электроники']];
  const ICON = { L: '📖', P: '🧩', K: '🎓', D: '🩺', C: '🧮', Q: '👾', X: '🏅', F: '🔀' };
  const KIND = { L: 'Урок', P: 'Головоломка', K: 'Знакомство', D: 'Диагностика', C: 'Расчёты', Q: 'Тест', X: 'Экзамен' };

  let gs = { k: {}, sk: {}, ch: {}, free: false, seen: null };
  try { const g = JSON.parse(localStorage.getItem(GK)); if (g && typeof g === 'object') gs = { k: g.k || {}, sk: g.sk || {}, ch: g.ch || {}, free: !!g.free, seen: g.seen || null, paid: g.paid }; } catch (e) { /* первый запуск */ }
  const saveG = () => { try { localStorage.setItem(GK, JSON.stringify(gs)); } catch (e) { /* не критично */ } };
  const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? v : d; } catch (e) { return d; } };
  const doneL = () => (lsGet('ea_progress_v1', {}).done) || {};
  const quizS = () => { const q = lsGet('ea_quiz_v1', {}); return { topics: q.topics || {}, exam: q.exam || null, tries: q.tries || {} }; };
  const lesById = (id) => Les.LESSONS.find((l) => l.id === +id);

  // ---------- описание шага ----------
  function info(sid) {
    const [t, id] = sid.split(':');
    let title = sid, xp = 0, stars = 0;
    if (t === 'L' || t === 'P') { const l = lesById(id); title = l ? l.title : sid; xp = t === 'P' ? 25 + 15 * ((l && l.stars) || 1) : 20; stars = (l && l.stars) || 0; }
    else if (t === 'K') { const b = CD.BASICS[id]; title = b ? b.title : window.Solver.TYPES[id].name; xp = 15; }
    else if (t === 'D') { title = CD.DIAGS[id].title; xp = 25; }
    else if (t === 'C') { title = CD.CALCS[id].title; xp = 20; }
    else if (t === 'Q') { const tp = QZ.TOPICS.find((x) => x.id === id); title = 'Тест: ' + (tp ? tp.title : id); xp = 50; }
    else if (t === 'X') { title = 'Итоговый экзамен'; xp = 150; }
    return { sid, t, id, title, xp, stars };
  }
  function isDone(sid) {
    const [t, id] = sid.split(':'), q = quizS();
    if (t === 'L' || t === 'P') return !!doneL()[+id];
    if (t === 'Q') return !!(q.topics[id] && q.topics[id].passed);
    if (t === 'X') return !!(q.exam && q.exam.passed);
    return gs.k[sid] !== undefined;
  }
  const isSkipped = (sid) => !!gs.sk[sid] || (sid[0] === 'Q' && (quizS().tries[sid.slice(2)] || 0) >= 3);
  const passedStep = (sid) => isDone(sid) || isSkipped(sid);
  const earnedXP = (sid) => (isDone(sid) ? info(sid).xp : 0);

  // ---------- карта ----------
  function actState() {
    let prevOK = true; // все предыдущие акты пройдены (нужно только для пометки «для опытных»)
    return CD.ACTS.map((a) => {
      const chainOK = true; // внутри акта шаги идут по порядку, но первый шаг каждого акта открыт всегда
      const main = [], pending = [];
      let blocked = false, pendingFork = null;
      a.steps.forEach((s) => {
        if (typeof s === 'string') { main.push(s); return; }
        const chosen = gs.ch[s.fork];
        if (!chosen) { main.push({ fork: s }); return; }
        main.push({ forkDone: s, opt: chosen });
        (s.options.find((o) => o.id === chosen) || s.options[0]).steps.forEach((x) => main.push(x));
      });
      // побочные ветки: после завершения выбранной
      const side = [];
      a.steps.forEach((s) => {
        if (typeof s === 'string' || !gs.ch[s.fork]) return;
        const chosenSteps = (s.options.find((o) => o.id === gs.ch[s.fork]) || s.options[0]).steps;
        if (!chosenSteps.every(passedStep)) return;
        s.options.filter((o) => o.id !== gs.ch[s.fork]).forEach((o) => side.push({ title: o.title, desc: o.desc, steps: o.steps }));
      });
      let cur = null;
      const nodes = [];
      main.forEach((m) => {
        let n;
        if (typeof m === 'string') { const i = info(m); n = { ...i, done: isDone(m), skipped: isSkipped(m) && !isDone(m) }; }
        else if (m.fork) { n = { sid: 'F:' + m.fork.fork, t: 'F', title: 'Выбор пути', fork: m.fork, done: false, skipped: false }; }
        else { const o = m.forkDone.options.find((x) => x.id === m.opt) || m.forkDone.options[0]; n = { sid: 'F:' + m.forkDone.fork, t: 'F', title: 'Путь: ' + o.title, done: true, skipped: false, chosen: true }; }
        n.open = gs.free || (chainOK && !blocked) || false;
        const ok = n.done || n.skipped;
        if (ok) n.open = true;
        if (!ok && !blocked) { blocked = true; if (chainOK || gs.free) { n.open = true; cur = n; } }
        else if (!ok) n.open = gs.free;
        nodes.push(n);
      });
      const complete = nodes.every((n) => n.done || n.skipped);
      const sideNodes = side.map((g) => ({ ...g, nodes: g.steps.map((s) => ({ ...info(s), done: isDone(s), skipped: isSkipped(s) && !isDone(s), open: true, side: true })) }));
      const act = { ...a, nodes, complete, cur, side: sideNodes, open: true, advanced: !prevOK, pendingFork };
      prevOK = prevOK && complete;
      return act;
    });
  }
  function allSteps() {
    const out = [];
    CD.ACTS.forEach((a) => a.steps.forEach((s) => { if (typeof s === 'string') out.push(s); else s.options.forEach((o) => o.steps.forEach((x) => out.push(x))); }));
    return out;
  }
  // дополнительные источники опыта: путеводитель и мастерская
  const own = { Meter: () => window.Progress.meterXP(window.Progress.get, window.MMSchool && window.MMSchool.lessons()), Puzzle: () => window.Progress.puzzleXP(window.Progress.get) };
  const extra = () => { const o = { now: 0, max: 0 }; ['Guide', 'Repair', 'Meter', 'Puzzle'].forEach((n) => { try { const x = own[n] ? own[n]() : window[n] && window[n].xp && window[n].xp(); if (x) { o.now += x.now; o.max += x.max; } } catch (e) { /* не критично */ } }); return o; };
  const maxXP = () => allSteps().reduce((a, s) => a + info(s).xp, 0) + extra().max;
  const RANKS = () => { const m = maxXP(); return FRACT.map((r) => [Math.round(r[0] * m), r[1], r[2]]); };
  function xpNow() { return allSteps().reduce((a, s) => a + earnedXP(s), 0) + extra().now; }
  function rankOf(xp) { let i = 0; RANKS().forEach((r, k) => { if (xp >= r[0]) i = k; }); return i; }

  // ---------- достижения ----------
  function counters() {
    const done = doneL(), q = quizS(), st = actState(), steps = allSteps();
    const cnt = (t) => steps.filter((s) => s[0] === t && isDone(s)).length, tot = (t) => steps.filter((s) => s[0] === t).length;
    const perf = steps.filter((s) => 'KDC'.includes(s[0]) && gs.k[s] === 3).length;
    const sideDone = st.some((a) => a.side.some((g) => g.nodes.some((n) => n.done)));
    return { L: cnt('L'), Lt: tot('L'), P: cnt('P'), Pt: tot('P'), K: cnt('K'), D: cnt('D'), Dt: tot('D'), C: cnt('C'), Ct: tot('C'), perf, sideDone,
      p4: steps.filter((s) => s[0] === 'P' && info(s).stars === 4 && isDone(s)).length,
      perfectQ: Object.values(q.topics).some((r) => r && r.pct === 100), topics: QZ.TOPICS.filter((t) => q.topics[t.id] && q.topics[t.id].passed).length, topicsT: QZ.TOPICS.length,
      guide: !!(window.Guide && Guide.state().finished), repairs: window.Repair ? Repair.count() : 0,
      diag: (lsGet('ea_repair_v1', {}).stats || {}).diag || 0, meter: window.MMSchool ? MMSchool.doneCount() : 0, meterT: window.MMSchool ? MMSchool.lessons() : 99, builds: Object.values(lsGet('sobery-skhemu-v1', {}).done || {}).filter(Boolean).length,
      exam: !!(q.exam && q.exam.passed), acts: st.filter((a) => a.complete).length, actsT: st.length, done };
  }
  const ACH = [
    ['spark', '✨', 'Первая искра', 'Пройди первый урок', (c) => c.L >= 1],
    ['know', '🎓', 'Эрудит', 'Получи три звезды в десяти знакомствах', (c) => c.perf >= 10],
    ['ten', '🔟', 'Десятка', 'Пройди 10 уроков', (c) => c.L >= 10],
    ['p1', '🧩', 'Починщик', 'Реши первую головоломку', (c) => c.P >= 1],
    ['p10', '🕵️', 'Детектив', 'Реши 10 головоломок', (c) => c.P >= 10],
    ['p4', '⭐', 'Четыре звезды', 'Реши головоломку высшей сложности', (c) => c.p4 >= 1],
    ['diag', '🩺', 'Диагност', 'Пройди все диагностические задачи', (c) => c.D >= c.Dt],
    ['calc', '🧮', 'Счётовод', 'Пройди все расчётные уровни', (c) => c.C >= c.Ct],
    ['side', '🗺️', 'Любопытный', 'Выполни побочное задание', (c) => c.sideDone],
    ['perfect', '💯', 'Отличник', 'Получи 100% в тесте', (c) => c.perfectQ],
    ['topics', '📘', 'Знаток', 'Сдай все тесты по темам', (c) => c.topics >= c.topicsT],
    ['exam', '🏅', 'Экзаменатор', 'Сдай итоговый экзамен', (c) => c.exam],
    ['act4', '🚩', 'В пути', 'Пройди четыре акта', (c) => c.acts >= 4],
    ['guide', '🧭', 'Выпускник путеводителя', 'Пройди путеводитель до диплома', (c) => c.guide],
    ['fixer', '🔧', 'Мастер на все руки', 'Почини 5 приборов в мастерской', (c) => c.repairs >= 5],
    ['diagpro', '🔬', 'Ставит диагноз', 'Пять раз найди причину приборами до замены', (c) => c.diag >= 5],
    ['meter', '🎛️', 'Хозяин мультиметра', 'Пройди всю школу мультиметра', (c) => c.meter >= c.meterT],
    ['builder', '🧱', 'Сборщик', 'Собери 10 схем на 3D-плате', (c) => c.builds >= 10],
    ['all', '🏁', 'Финиш', 'Пройди все акты', (c) => c.acts >= c.actsT],
  ];
  const earned = () => { const c = counters(); return ACH.filter((a) => a[4](c)).map((a) => a[0]); };

  // ---------- уведомления ----------
  let toastEl = null, toastT = 0;
  function toast(lines, action) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.id = 'gtoast'; document.body.appendChild(toastEl); }
    toastEl.innerHTML = lines.map((l) => `<div>${l}</div>`).join('') + (action ? '<button class="btn primary inline" id="gtNext"></button>' : '');
    if (action) { $('gtNext').textContent = action.label; $('gtNext').onclick = () => { toastEl.classList.remove('show'); action.fn(); }; }
    toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 9000);
  }
  function refresh(announce) {
    const xp = xpNow(), ach = earned(), rk = rankOf(xp), R = RANKS();
    if (gs.seen && announce) {
      const lines = [], dx = xp - gs.seen.xp;
      if (dx > 0) lines.push(`<b>+${dx} XP</b> · всего ${xp}`);
      if (dx > 0 && window.Sound) Sound.sfx('coin');
      if (rk > rankOf(gs.seen.xp) && window.Sound) { Sound.sfx('rank'); if (window.FX) FX.confetti(); }
      if (rk > rankOf(gs.seen.xp)) lines.push(`🎉 Новое звание: <b>${R[rk][1]} ${R[rk][2]}</b>`);
      ach.filter((a) => !gs.seen.ach.includes(a)).forEach((a) => { const d = ACH.find((x) => x[0] === a); lines.push(`${d[1]} Достижение: <b>${esc(d[2])}</b>`); });
      if (lines.length) { const nx = nextNode(); toast(lines, nx ? { label: '▶ Дальше: ' + nx.title, fn: go } : null); }
    }
    pay(announce);
    gs.seen = { xp, ach }; saveG(); chip();
  }

  // общий кошелёк: за каждые 5 XP учёбы и головоломок — 1 монета (ремонт платит сам)
  function pay(announce) {
    const R = window.Repair; if (!R || !R.addCoins) return;
    const learned = xpNow() - ((R.xp && R.xp().now) || 0);
    if (gs.paid === undefined || gs.paid === null) { gs.paid = learned; return; }
    const coins = Math.floor((learned - gs.paid) / 5); if (coins <= 0) return;
    gs.paid += coins * 5; R.addCoins(coins);
    if (announce && window.FX) FX.float('+' + coins + ' 🪙', innerWidth / 2, innerHeight / 3);
  }

  // ---------- что дальше ----------
  function nextNode() { const st = actState(); for (const a of st) { if (!a.open) break; if (a.cur) return a.cur; } return null; }
  function openNode(n) {
    if (!n || (!n.open && !gs.free)) return;
    if (n.t === 'L' || n.t === 'P') { close(); window.EA.gotoLesson(+n.id); }
    else if (n.t === 'K') { open(); runKnow(n.sid); }
    else if (n.t === 'D') { open(); runDiag(n.sid); }
    else if (n.t === 'C') { open(); runCalc(n.sid); }
    else if (n.t === 'Q') { close(); window.Library.openQuiz(n.id); }
    else if (n.t === 'X') { close(); window.Library.openQuiz('exam'); }
    else if (n.t === 'F') { open(); const f = ov.querySelector('.forkbox'); if (f && f.scrollIntoView) f.scrollIntoView({ block: 'center' }); }
  }
  function go() { openNode(nextNode()); }

  // ---------- шапка ----------
  function chip() {
    const b = $('xpChip'); if (!b) return;
    const xp = xpNow(), R = RANKS(), k = rankOf(xp), nx = R[k + 1], pct = nx ? Math.round((xp - R[k][0]) / (nx[0] - R[k][0]) * 100) : 100;
    b.innerHTML = `<span class="xr">${R[k][1]} ${R[k][2]}</span><span class="xb"><i style="width:${pct}%"></i></span><span class="xv">${xp} XP</span>`;
  }

  // ---------- окно ----------
  let ov = null, anim = null, raf = 0, last = 0;
  function stopAnim() { if (anim && anim.stop) anim.stop(); anim = null; cancelAnimationFrame(raf); }
  function startAnim(host, name, comp) {
    stopAnim(); const f = AN.A[name]; if (!f || !host) return;
    anim = f(host, comp || {}); last = 0;
    const loop = (now) => { if (!anim) return; const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now; try { anim.tick(dt, now); } catch (e) { /* не ломаем окно */ } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
  }
  function build() {
    ov = document.createElement('div'); ov.id = 'lib'; ov.className = 'gamepath'; ov.hidden = true;
    ov.innerHTML = '<div class="lib-box"><div class="lib-head"><h2>🎮 Дорога к профи</h2><div style="flex:1"></div><button class="btn inline" id="gClose">✕ Закрыть</button></div><div class="lib-body" id="gBody"></div></div>';
    document.body.appendChild(ov);
    $('gClose').onclick = close;
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ov.hidden) close(); });
  }
  function close() { stopAnim(); if (ov) ov.hidden = true; }
  function open() { if (!ov) build(); ov.hidden = false; render(); }
  const body = () => $('gBody');
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- карта ----------
  function nodeHtml(n, cur, ai, ni, side) {
    const lock = !n.open && !gs.free;
    const st = n.done && gs.k[n.sid] ? '★'.repeat(gs.k[n.sid]) : n.stars ? '★'.repeat(n.stars) : '';
    const cls = ['node', n.t, n.done ? 'done' : '', n.skipped ? 'skipped' : '', lock ? 'locked' : '', cur ? 'cur' : '', 'QX'.includes(n.t) ? 'boss' : '', n.t === 'F' ? 'forkn' : ''].filter(Boolean).join(' ');
    const icon = lock ? '🔒' : n.done ? '✔' : n.skipped ? '⏭' : ICON[n.t];
    const skip = cur && 'LPKDC'.includes(n.t) ? `<span class="skip" data-skip="${esc(n.sid)}" title="Пропустить задание">⏭</span>` : '';
    return `<span class="nw"><button class="${cls}" data-a="${ai}" data-n="${ni}"${side ? ' data-side="' + side + '"' : ''} title="${esc(KIND[n.t] || 'Выбор')}: ${esc(n.title)}"><span class="ni">${icon}</span><span class="nt">${esc(n.title)}</span>${st ? `<span class="stars">${st}</span>` : ''}</button>${skip}</span>`;
  }
  function render() {
    stopAnim();
    const st = actState(), xp = xpNow(), R = RANKS(), k = rankOf(xp), nx = R[k + 1], pct = nx ? Math.round((xp - R[k][0]) / (nx[0] - R[k][0]) * 100) : 100;
    let nn = null; for (const a of st) { if (!a.open) break; if (a.cur) { nn = a.cur; break; } }
    const got = earned(), finished = st.every((a) => a.complete);
    const steps = allSteps(), dn = steps.filter(passedStep).length;
    const b = body();
    b.innerHTML = `<div class="lib-page">
      <div class="hero"><div class="rk">${R[k][1]}</div><div class="hi"><b>${R[k][2]}</b><span>${xp} XP${nx ? ` · до звания «${nx[2]}»: ${nx[0] - xp}` : ' · высшее звание!'}</span><div class="bar"><i style="width:${pct}%"></i></div></div>
        <div class="hn">${nn ? `<button class="btn primary" id="gNext">▶ Продолжить<br><small>${ICON[nn.t]} ${esc(nn.title)}</small></button>` : finished ? '<b>🎉 Путь пройден!</b>' : ''}</div></div>
      <p class="muted">Ты идёшь от основ электричества до чтения и разработки схем. Внутри акта шаги идут по порядку: идея, практика, проверка. А первый шаг любого акта открыт сразу — если основы тебе знакомы, начинай с нужного раздела (🚀). Если задание не получается, его можно пропустить кнопкой ⏭ рядом с ним. Выполнено ${dn} из ${steps.length}.${finished ? ' Ты прошёл всё: теперь ты умеешь читать, чинить и проектировать схемы.' : ''}</p>
      ${st.map((a, ai) => {
        const d = a.nodes.filter((n) => n.done || n.skipped).length, curAct = !a.complete && a.open && nn && a.cur === nn;
        return `<details class="act${a.open ? '' : ' lock'}${a.complete ? ' ok' : ''}" data-ai="${ai}"${curAct ? ' open' : ''}><summary><span class="ai">${a.advanced && !a.complete && d === 0 ? '🚀' : a.icon}</span><b>Акт ${ai + 1}. ${esc(a.title)}</b> <small>${d}/${a.nodes.length}${a.complete ? ' ✅' : ''}</small></summary>
          <p class="story">${esc(a.story)}</p>
          ${a.advanced && !a.complete && d === 0 ? '<p class="adv">🚀 <b>Для опытных:</b> этот акт можно начать сразу. Пройди его первую задачу — откроется вторая, и так по цепочке. Основы предыдущих актов можно пройти позже.</p>' : ''}
          <div class="nodes">${a.nodes.map((n, ni) => nodeHtml(n, a.cur === n, ai, ni)).join('')}</div>
          ${a.cur && a.cur.t === 'F' && (a.open || gs.free) ? `<div class="forkbox"><h4>🔀 ${esc(a.cur.fork.prompt)}</h4><div class="forkopts">${a.cur.fork.options.map((o) => `<button class="forkopt" data-fork="${esc(a.cur.fork.fork)}" data-opt="${esc(o.id)}"><b>${esc(o.title)}</b><span>${esc(o.desc)}</span><small>${o.steps.length} шагов</small></button>`).join('')}</div></div>` : ''}
          ${a.side.length ? `<h5>Побочные задания (по желанию, дают бонусный опыт)</h5>${a.side.map((g, gi) => `<div class="side"><b>${esc(g.title)}</b> <span class="muted">${esc(g.desc)}</span><div class="nodes">${g.nodes.map((n, ni) => nodeHtml(n, false, ai, ni, gi + 1)).join('')}</div></div>`).join('')}` : ''}
        </details>`;
      }).join('')}
      <h4>Достижения <small>${got.length}/${ACH.length}</small></h4><div class="achs">${ACH.map((a) => `<div class="ach${got.includes(a[0]) ? ' on' : ''}" title="${esc(a[3])}"><i>${got.includes(a[0]) ? a[1] : '❔'}</i><b>${esc(a[2])}</b><span>${esc(a[3])}</span></div>`).join('')}</div>
      <label class="muted free"><input type="checkbox" id="gFree" ${gs.free ? 'checked' : ''}> Открыть все уровни (свободный режим: для повторения или преподавателя)</label></div>`;
    if (nn) $('gNext').onclick = go;
    b.querySelectorAll('.node').forEach((el) => {
      el.onclick = () => {
        const a = st[+el.dataset.a], n = el.dataset.side ? a.side[+el.dataset.side - 1].nodes[+el.dataset.n] : a.nodes[+el.dataset.n];
        if (!n.open && !gs.free) { toast(['🔒 Сначала пройди предыдущие шаги.'], null); return; }
        openNode(n);
      };
    });
    b.querySelectorAll('[data-skip]').forEach((el) => { el.onclick = (e) => { e.stopPropagation(); if (confirm('Пропустить это задание? Опыт за него начислен не будет.')) { gs.sk[el.dataset.skip] = true; saveG(); refresh(false); render(); } }; });
    b.querySelectorAll('[data-fork]').forEach((el) => { el.onclick = () => { gs.ch[el.dataset.fork] = el.dataset.opt; saveG(); render(); const c = ov.querySelector('.node.cur'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' }); }; });
    $('gFree').onchange = (e) => { gs.free = e.target.checked; saveG(); render(); };
    const cur = b.querySelector('.node.cur'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'center' });
  }

  // ---------- общие вспомогательные ----------
  function finishStep(sid, mistakes, title) {
    const stars = mistakes === 0 ? 3 : mistakes <= 1 ? 2 : 1;
    const had = gs.k[sid] || 0; gs.k[sid] = Math.max(had, stars); delete gs.sk[sid]; saveG();
    if (window.Sound) Sound.sfx(stars === 3 ? 'win' : 'ok'); if (stars === 3 && window.FX) FX.confetti();
    refresh(true);
    const nx = nextNode();
    body().innerHTML = `<div class="lib-page"><h3>${esc(title)}: готово!</h3><div class="score ok">${[0, 1, 2].map((k) => `<span class="st" style="animation-delay:${k * 0.18}s">${k < stars ? '★' : '☆'}</span>`).join('')}</div><p>${mistakes === 0 ? 'Без единой ошибки. Отлично!' : `Ошибок: ${mistakes}. Звёзды можно улучшить, если пройти шаг ещё раз.`}</p>
      <div class="actions">${nx ? '<button class="btn primary inline" id="rNext"></button>' : ''}<button class="btn inline" id="rMap">🗺️ К карте</button></div></div>`;
    if (nx) { $('rNext').textContent = '▶ Дальше: ' + nx.title; $('rNext').onclick = go; }
    $('rMap').onclick = render;
  }
  function backBar(sid) { return `<div class="actions"><button class="btn inline" id="rMap">← К карте</button><span class="muted">${esc(KIND[sid[0]] || '')}</span></div>`; }

  // вопросы по одному; неверный ответ объясняется, повторять нужно, пока не ответишь верно
  function askQuestions(qs, title, sid, host) {
    let i = 0, mist = 0;
    const show = () => {
      const q = qs[i], order = shuffle(q.a.map((_, k) => k));
      host.innerHTML = `<h4>Проверка: вопрос ${i + 1} из ${qs.length}</h4><div class="qq">${esc(q.q)}</div><div class="opts">${order.map((k) => `<button class="btn" data-k="${k}"></button>`).join('')}</div><div id="qfb"></div>`;
      host.querySelectorAll('.opts [data-k]').forEach((bt) => {
        bt.textContent = q.a[+bt.dataset.k];
        bt.onclick = () => {
          if (window.Sound) Sound.sfx(+bt.dataset.k === 0 ? 'ok' : 'bad');
          if (+bt.dataset.k === 0) {
            host.querySelectorAll('.opts [data-k]').forEach((x) => { x.disabled = true; if (+x.dataset.k === 0) x.classList.add('ok'); });
            host.querySelector('#qfb').innerHTML = `<div class="sec rule"><b>Верно!</b> ${esc(q.e)}</div><button class="btn primary inline" id="qn">${i + 1 < qs.length ? 'Дальше' : 'Завершить'}</button>`;
            $('qn').onclick = () => { i++; if (i < qs.length) show(); else finishStep(sid, mist, title); };
          } else { mist++; bt.classList.add('bad'); bt.disabled = true; host.querySelector('#qfb').innerHTML = `<div class="sec bad"><b>Не совсем.</b> ${esc(q.e)} Попробуй ещё раз.</div>`; }
        };
      });
    };
    show();
  }

  // ---------- карточка знаний ----------
  function runKnow(sid) {
    stopAnim();
    const key = sid.slice(2), basic = CD.BASICS[key], comp = LD.COMPONENTS.find((c) => c.type === key);
    const title = basic ? basic.title : window.Solver.TYPES[key].name;
    const checks = basic ? basic.checks : CD.CHECKS[key];
    let content;
    if (basic) {
      const guide = basic.guide ? LD.GUIDE[basic.guide] : null;
      content = `<div class="mission">🎯 ${esc(basic.mission)}</div>${basic.pages.map((p) => `<div class="sec">${esc(p)}</div>`).join('')}${guide ? `<div class="sec"><b>${esc(guide.title)}</b><ul>${guide.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${basic.anim ? '<h4>Попробуй сам</h4><div id="kAnim"></div>' : ''}`;
    } else {
      content = `<div class="mission">🎯 Знакомимся с новой деталью: что это, как выглядит и как работает.</div>${window.Library.partCard(key)}
        <div class="sec"><b>Что это.</b> ${esc(comp.what)}</div><div class="sec"><b>Зачем нужно.</b> ${esc(comp.why)}</div><div class="sec"><b>Как работает.</b> ${esc(comp.how)}</div>
        <h4>Попробуй сам</h4><div id="kAnim"></div>
        <div class="sec"><b>Как читать маркировку и выбирать.</b> ${esc(comp.read)}</div>
        <div class="sec bad"><b>Частые ошибки.</b><ul>${comp.mistakes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div><div class="sec rule"><b>Запомни.</b> ${esc(comp.rule)}</div>`;
    }
    body().innerHTML = `<div class="lib-page">${backBar(sid)}<h3>${basic ? basic.icon + ' ' : ''}${esc(title)}</h3>${content}<div id="kQ" class="card"><button class="btn primary inline" id="kGo">Проверь себя ▶</button></div></div>`;
    $('rMap').onclick = render;
    if ((basic ? basic.anim : comp.anim)) startAnim($('kAnim'), basic ? basic.anim : comp.anim, comp);
    $('kGo').onclick = () => { stopAnim(); askQuestions(checks, title, sid, $('kQ')); $('kQ').scrollIntoView({ block: 'start' }); };
  }

  // ---------- диагностика ----------
  function runDiag(sid) {
    stopAnim();
    const d = CD.DIAGS[sid.slice(2)];
    body().innerHTML = `<div class="lib-page">${backBar(sid)}<h3>🩺 ${esc(d.title)}</h3><div class="mission">${esc(d.story)}</div>
      <table class="tbl meas">${d.meas.map((m) => `<tr><td>${esc(m[0])}</td><td><b>${esc(m[1])}</b></td></tr>`).join('')}</table><div id="dq" class="card"></div></div>`;
    $('rMap').onclick = render;
    const order = shuffle(d.a.map((_, k) => k)); let mist = 0;
    const host = $('dq');
    host.innerHTML = `<div class="qq">${esc(d.q)}</div><div class="opts">${order.map((k) => `<button class="btn" data-k="${k}"></button>`).join('')}</div><div id="qfb"></div>`;
    host.querySelectorAll('[data-k]').forEach((bt) => {
      bt.textContent = d.a[+bt.dataset.k];
      bt.onclick = () => {
        if (window.Sound) Sound.sfx(+bt.dataset.k === 0 ? 'ok' : 'bad');
        if (+bt.dataset.k === 0) {
          host.querySelectorAll('[data-k]').forEach((x) => { x.disabled = true; if (+x.dataset.k === 0) x.classList.add('ok'); });
          host.querySelector('#qfb').innerHTML = `<div class="sec rule"><b>Диагноз верный.</b> ${esc(d.e)}</div><button class="btn primary inline" id="dn">Завершить</button>`;
          $('dn').onclick = () => finishStep(sid, mist, d.title);
        } else { mist++; bt.classList.add('bad'); bt.disabled = true; host.querySelector('#qfb').innerHTML = '<div class="sec bad"><b>Нет, это не причина.</b> Ещё раз посмотри на измерения: что из них противоречит этой версии?</div>'; }
      };
    });
  }

  // ---------- расчёты ----------
  function runCalc(sid) {
    stopAnim();
    const key = sid.slice(2), def = CD.CALCS[key];
    let probs = CD.makeCalc(key), i = 0, wrong = 0;
    const step = () => {
      const p = probs[i];
      body().innerHTML = `<div class="lib-page">${backBar(sid)}<h3>🧮 ${esc(def.title)}</h3><div class="muted">Задача ${i + 1} из ${probs.length}. Допустимо отклонение ${Math.round(p.tol * 100)}%.</div><div class="bar"><i style="width:${i / probs.length * 100}%"></i></div>
        <div class="card"><div class="qq">${esc(p.text)}</div><div class="calc"><label class="f"><span>Ответ, ${esc(p.unit)}</span><input id="cIn" type="text" inputmode="decimal" autocomplete="off"></label><button class="btn primary inline" id="cOk">Проверить</button></div><div id="cFb"></div></div></div>`;
      $('rMap').onclick = render;
      const inp = $('cIn'); inp.focus();
      inp.onkeydown = (e) => { if (e.key === 'Enter') $('cOk').click(); };
      $('cOk').onclick = () => {
        const v = parseFloat(inp.value.replace(',', '.').replace(/\s/g, ''));
        if (!isFinite(v)) { $('cFb').innerHTML = '<div class="sec bad">Введи число.</div>'; return; }
        const ok = Math.abs(v - p.ans) <= Math.abs(p.ans) * p.tol;
        if (!ok) wrong++;
        if (window.Sound) Sound.sfx(ok ? 'ok' : 'bad');
        const ansTxt = String(+p.ans.toPrecision(4)).replace('.', ',') + ' ' + p.unit;
        $('cFb').innerHTML = `<div class="sec ${ok ? 'rule' : 'bad'}"><b>${ok ? 'Верно!' : 'Неверно.'}</b> Правильный ответ: ${esc(ansTxt)}. ${esc(p.hint)}</div><button class="btn primary inline" id="cNx">${i + 1 < probs.length ? 'Дальше' : 'Результат'}</button>`;
        $('cOk').disabled = true; inp.disabled = true;
        $('cNx').onclick = () => {
          i++;
          if (i < probs.length) return step();
          if (wrong <= 1) finishStep(sid, wrong, def.title);
          else body().innerHTML = `<div class="lib-page">${backBar(sid)}<h3>${esc(def.title)}</h3><div class="score bad">${probs.length - wrong}/${probs.length}</div><p>Нужно не больше одной ошибки. Повтори формулы и попробуй ещё раз, числа будут другими.</p><div class="actions"><button class="btn primary inline" id="cRe">Ещё раз</button></div></div>`, $('rMap').onclick = render, $('cRe').onclick = () => { probs = CD.makeCalc(key); i = 0; wrong = 0; step(); };
        };
      };
    };
    step();
  }

  // mm-school и puzzle загружаются позже: считаем их, когда всё готово
  window.addEventListener('load', () => refresh(false));
  const btn = $('pathBtn'); if (btn) btn.onclick = open;
  const chipEl = $('xpChip'); if (chipEl) chipEl.onclick = open;
  if (!gs.seen) { gs.seen = { xp: xpNow(), ach: earned() }; saveG(); }
  chip();
  window.Game = { open, close, refresh, go, xp: xpNow, RANKS, ACH, state: actState };
})();
