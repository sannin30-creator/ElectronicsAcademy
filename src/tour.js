/* Интерактивные экскурсии: подсвечивают элемент, объясняют его и на «живых» шагах ждут действия пользователя. */
(function () {
  'use strict';
  const KEY = 'ea_tours_v1';
  const $q = (s) => document.querySelector(s);
  const EA = () => window.EA;

  let prog = { done: {}, offered: false };
  try { prog = Object.assign(prog, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* не критично */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prog)); } catch (e) { /* не критично */ } };

  // ---------- содержание экскурсий ----------
  // step: {title, body, target(селектор|функция), place, wait(c)→bool, skipIf(c), onEnter(c), assist{label,run}, then(id следующей)}
  const cnt = (c, t) => c.snap.items.filter((i) => i.type === t).length;
  const TOURS = [
    {
      id: 'start', name: 'Первая схема', summary: 'Собери цепь из батарейки, резистора и светодиода своими руками.',
      steps: [
        { title: 'Добро пожаловать в Electronics Academy', body: 'Здесь электронику не читают, а собирают: ставишь детали на поле, соединяешь их проводами, и программа считает цепь по-настоящему: ток, напряжения, перегрузки. Эта экскурсия ведёт за руку. На некоторых шагах нужно самому нажать подсвеченный элемент, и обучение продолжится само.' },
        { title: 'Начнём с чистого поля', target: '#clear', place: 'right', skipIf: (c) => c.snap.items.length === 0, wait: (c) => c.snap.items.length === 0,
          body: 'Сейчас на поле могут лежать чужие детали. Нажми подсвеченную кнопку «Очистить поле». Ничего не потеряется: вернуть всё можно кнопкой «Отменить» или клавишами Ctrl+Z.' },
        { title: 'Библиотека деталей', target: '#palette', place: 'right',
          body: 'Здесь живут все детали: от резистора до таймера 555. Один щелчок по кнопке кладёт деталь на поле. Список можно прокручивать, новые детали добавляются в конец.' },
        { title: 'Положи источник питания', target: '#palette button[data-type="battery"]', place: 'right', wait: (c) => c.added('battery'),
          body: 'Любая цепь начинается с источника: он «качает» ток. Нажми «Источник 9 В». Деталь появится на поле.' },
        { title: 'Добавь резистор', target: '#palette button[data-type="resistor"]', place: 'right', wait: (c) => c.added('resistor'),
          body: 'Резистор ограничивает ток. Без него светодиод сгорел бы за долю секунды. Нажми «Резистор 330 Ω».' },
        { title: 'Добавь светодиод', target: '#palette button[data-type="led"]', place: 'right', wait: (c) => c.added('led'),
          body: 'Светодиод светится, когда через него идёт ток, причём только в одну сторону: с анода (A) на катод (K). Нажми «Светодиод».' },
        { title: 'Выводы: кружки на концах деталей', target: '#work', place: 'left',
          body: 'Голубые кружки — это выводы. Провода соединяют именно их. Детали можно перетаскивать мышью: расставь их удобнее. У источника «+» слева, а «−» справа. У светодиода A — анод, K — катод.' },
        { title: 'Протяни первый провод', target: '#work', place: 'left', wait: (c) => c.snap.wires.length > c.base.wires,
          body: 'Зажми кнопку мыши на кружке «+» источника, протяни к выводу A резистора и отпусти. Можно и иначе: щёлкни по одному кружку, затем по другому.' },
        { title: 'Замкни цепь', target: '#work', place: 'left', wait: (c) => !!c.snap.report && c.snap.report.flowing && cnt(c, 'led') > 0,
          body: 'Ток течёт только по замкнутому кольцу: плюс → резистор → светодиод → минус. Проведи ещё два провода: от вывода B резистора к аноду A светодиода и от катода K светодиода к «−» источника. Замкнёшь кольцо, и светодиод загорится.',
          assist: { label: 'Собрать за меня', run: () => EA().loadExample('led') } },
        { title: 'Цепь работает!', target: '.readout', place: 'top', then: 'inspect',
          body: 'Внизу программа показывает напряжение источника, ток цепи и общее сопротивление. Это закон Ома в действии: ток равен напряжению, делённому на сопротивление. Дальше пройди экскурсию «Измерения и свойства» или открой уроки справа.' },
      ],
    },
    {
      id: 'inspect', name: 'Измерения и свойства', summary: 'Читай показания, выбирай детали и узнай, чем опасна цепь без резистора.',
      steps: [
        { title: 'Сначала нужна рабочая цепь', onEnter: (c) => { if (c.snap.items.length === 0) EA().loadExample('led'); },
          body: 'Если поле пустое, я поставлю пример «светодиод и резистор». Все дальнейшие шаги рассказывают, как понять, что с цепью происходит.' },
        { title: 'Три главных числа', target: '.readout', place: 'top',
          body: 'Напряжение источника, ток цепи и сопротивление всего контура. Они связаны законом Ома: I = U / R. Позже замени резистор на другой номинал, и ток изменится.' },
        { title: 'Что говорит программа', target: '#status', place: 'top',
          body: 'Здесь программа объясняет, что происходит, и предупреждает об опасности: короткое замыкание, перегрев, светодиод включён наоборот, остались свободные выводы. Если что-то не светится, сначала прочитай эту строку.' },
        { title: 'Выбери деталь', target: '#work', place: 'left', wait: (c) => !!c.snap.sel && c.snap.sel.type === 'led',
          body: 'Щёлкни по светодиоду на поле. Выбранная деталь обводится рамкой.' },
        { title: 'Свойства детали', target: '#props', place: 'left',
          body: 'Здесь параметры выбранной детали: у светодиода это цвет, у резистора номинал, у источника напряжение и внутреннее сопротивление. Меняй их и сразу смотри на результат.' },
        { title: 'Мультиметр', target: '#meter', place: 'left', wait: (c) => c.snap.meter === 'current',
          body: 'Выбери в списке режим «Ток»: мультиметр покажет ток именно через выбранную деталь. Так видно, куда течёт ток и на какой детали сколько напряжения.' },
        { title: 'Что будет без резистора?', target: '#work', place: 'left',
          body: 'Нажми «Показать, что будет». Светодиод подключится прямо к источнику, ток вырастет в десятки раз, и деталь сгорит со вспышкой и дымом. Так программа учит беречь настоящие детали.',
          assist: { label: 'Показать, что будет', run: () => EA().loadExample('noR') } },
        { title: 'Ошибся — вернись', target: '#undo', place: 'right',
          body: 'Любое действие отменяется кнопкой «Отменить» или клавишами Ctrl+Z. Не бойся экспериментировать: обучение именно на этом и строится.' },
      ],
    },
    {
      id: 'real', name: 'Реальный вид и эффекты', summary: 'Смотри на схему глазами: макетная плата, цветные кабели, искры и взрывы.',
      steps: [
        { title: 'Две картинки одной схемы', target: '#breadboard', place: 'bottom', wait: (c) => c.snap.mode === 'real',
          body: 'Принципиальная схема нужна, чтобы понимать устройство цепи. Реальный вид показывает те же детали такими, какими они бывают на столе. Нажми «Реальный вид».' },
        { title: 'Цвета проводов', target: '#work', place: 'left',
          body: 'Красный провод идёт от «+» источника, чёрный — от «−» и земли, остальные цвета — другие узлы цепи. На настоящей макетной плате так проще не запутаться. Резистор здесь в цветных полосках, светодиод в виде купола.' },
        { title: 'Включи лампу', target: '#work', place: 'left', onEnter: () => EA().loadExample('lampOff'),
          wait: (c) => !!c.snap.report && c.snap.report.flowing,
          body: 'Я поставил на поле лампу с выключателем-рубильником. Щёлкни по рубильнику: он замкнётся, по кабелям побежит ток, лампа засветится, а в момент замыкания проскочит искра.' },
        { title: 'Короткое замыкание', target: '#work', place: 'left',
          body: 'Если соединить «+» и «−» источника без нагрузки, ток станет огромным. Кабели раскалятся, посыплются искры. В жизни так выгорают провода и разряжаются аккумуляторы.',
          assist: { label: 'Показать короткое замыкание', run: () => EA().loadExample('short') } },
        { title: 'Перегрузка детали', target: '#work', place: 'left',
          body: 'Когда через деталь идёт больше тока, чем она выдерживает, она сгорает: вспышка, дым, обугленный корпус. Резистор перед этим краснеет от нагрева.',
          assist: { label: 'Показать перегрузку', run: () => EA().loadExample('noR') } },
        { title: 'Вентилятор и зуммер', target: '#work', place: 'left',
          body: 'Некоторые детали отвечают не светом, а движением и звуком. Вентилятор крутится быстрее при большем напряжении, а при смене полярности — в обратную сторону. Зуммер пищит, если «+» подан правильно. Звук включается кнопкой «Звук» в шапке.',
          assist: { label: 'Показать вентилятор', run: () => EA().loadExample('fan') } },
        { title: 'Вернись к схеме', target: '#schematic', place: 'bottom', wait: (c) => c.snap.mode !== 'real',
          body: 'Переключаться между видами можно в любой момент: расчёт один и тот же. Нажми «Принципиальная схема».' },
      ],
    },
    {
      id: 'lessons', name: 'Как проходить уроки', summary: 'Где теория, как работают задания и что делать, если застрял.',
      steps: [
        { title: 'Уроки справа', target: '#lessonPanel', place: 'left', onEnter: () => EA().gotoLesson(1),
          body: 'Я открыл урок 1: на поле появились детали-заготовки. Каждый урок состоит из цели, теории, заданий и подсказки. Задания проверяются автоматически.' },
        { title: 'Выбор урока', target: '#lessonSel', place: 'left',
          body: 'Уроки сгруппированы по разделам, пройденные отмечены галочкой. Переходить можно по списку или стрелками ← и →.' },
        { title: 'Цель урока', target: '#lGoal', place: 'left',
          body: 'Здесь одной фразой сказано, чему научит урок. Если задание кажется странным, вернись к цели.' },
        { title: 'Теория', target: '#lTheory', place: 'left',
          body: 'Короткий текст перед практикой: что за явление и какие формулы пригодятся. Его можно свернуть, нажав на слово «Теория».' },
        { title: 'Заготовка', target: '#lStart', place: 'left',
          body: 'Кнопка «Заготовка» расставляет на поле детали этого урока (пока не соединённые). Запутался или всё сломал — нажми её, и начнёшь заново.' },
        { title: 'Задания', target: '#checklist', place: 'left',
          body: 'Это чек-лист. Задание засчитывается само, как только цепь начинает ему удовлетворять, и остаётся зачтённым, даже если потом схему изменить.' },
        { title: 'Выполни первое задание', target: '#work', place: 'left', wait: (c) => c.snap.tasksDone >= 1,
          body: 'Соедини детали на поле так, чтобы выполнилось первое задание в списке. Когда получится, пункт позеленеет. Пока не выходит, загляни в подсказку на следующем шаге, нажав «Пропустить этот шаг».' },
        { title: 'Подсказка', target: () => $q('#lHint') && $q('#lHint').parentElement, place: 'left',
          body: 'Застрял — открой подсказку. Она не выдаёт решение целиком, а направляет: куда подключить, на что обратить внимание.' },
        { title: 'Прогресс и дальше', target: '#lBar', place: 'left',
          body: 'Полоса показывает, сколько уроков пройдено. Когда все задания зелёные, появится надпись «Урок пройден!»: тогда жми стрелку → и переходи к следующему.' },
        { title: 'Контроль знаний', target: () => $q('#qText') && $q('#qText').closest('.panel'), place: 'left',
          body: 'Ниже короткие вопросы, которые закрепляют пройденное. Отвечай, когда захочется проверить себя.' },
      ],
    },
    {
      id: 'scope', name: 'Осциллограф и время', summary: 'Как смотреть на сигналы, которые меняются во времени.',
      steps: [
        { title: 'Цепи, которые живут во времени', onEnter: () => EA().gotoLesson(14),
          body: 'Конденсаторы, катушки, генераторы, таймер 555 и триггеры работают не «вообще», а по ходу времени. Для них есть осциллограф. Я открыл урок 14: на поле генератор, резистор, светодиод и вольтметр.' },
        { title: 'Осциллограф', target: '#scopeBox', place: 'top',
          body: 'Горизонталь — время, вертикаль — напряжение. Для цепей, которые зависят от времени, график появляется автоматически и рисует показания вольтметров.' },
        { title: 'Вольтметры на поле', target: '#work', place: 'left',
          body: 'Каждый вольтметр рисует свою линию. Подключи его туда, где хочешь посмотреть напряжение: «+» к нужной точке, «−» к «минусу» цепи.' },
        { title: 'Окно времени', target: '#timebase', place: 'top', wait: (c) => c.snap.timebase !== c.base.timebase,
          body: 'Выбери другое окно: от миллисекунд для быстрых сигналов до десятков секунд для медленных. Подходящее окно показывает несколько периодов сигнала.' },
        { title: 'Пауза', target: '#simToggle', place: 'top', wait: (c) => !c.snap.running,
          body: 'Нажми «Пауза»: время остановится, график замрёт, и его можно рассмотреть.' },
        { title: 'Продолжить', target: '#simToggle', place: 'top', wait: (c) => c.snap.running,
          body: 'Нажми ещё раз, и расчёт пойдёт дальше.' },
        { title: 'Сброс', target: '#simReset', place: 'top',
          body: 'Кнопка «Сброс» обнуляет заряд конденсаторов, токи катушек и график. Пригодится, когда хочешь увидеть переходный процесс с самого начала.' },
        { title: 'Готово', then: null,
          body: 'Теперь ты знаешь, как устроено приложение. Дальше открывай уроки справа, а экскурсии можно повторить в любой момент кнопкой «Обучение» в шапке.' },
      ],
    },
  ];

  // ---------- движок ----------
  let cur = null, root = null, timer = 0, advancing = false;

  function counts() {
    const s = EA().snapshot(), types = {};
    s.items.forEach((i) => { types[i.type] = (types[i.type] || 0) + 1; });
    return { wires: s.wires.length, items: s.items.length, types, timebase: s.timebase, running: s.running, lessonId: s.lessonId };
  }
  function ctx() {
    const snap = EA().snapshot(), base = cur.base;
    return { snap, base, added: (t) => snap.items.filter((i) => i.type === t).length > (base.types[t] || 0) };
  }
  const stepOf = () => cur.tour.steps[cur.i];
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; };
  function targetEl() {
    const t = stepOf().target; if (!t) return null;
    const el = typeof t === 'function' ? t() : $q(t);
    return visible(el) ? el : null;
  }

  function start(id, fromBack) {
    const tour = TOURS.find((t) => t.id === id); if (!tour) return;
    stop(true);
    if (!window.EA) return;
    cur = { tour, i: 0, base: counts(), back: false };
    root = document.createElement('div'); root.className = 'tour-root'; document.body.appendChild(root);
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    window.addEventListener('keydown', onKey, true);
    timer = setInterval(tick, 250);
    enter(0, fromBack);
  }
  function stop(silent) {
    clearInterval(timer); timer = 0;
    window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); window.removeEventListener('keydown', onKey, true);
    if (root) root.remove(); root = null; cur = null; advancing = false;
    if (!silent) refreshMenu();
  }
  function finish() {
    const tour = cur.tour, then = stepOf().then;
    prog.done[tour.id] = true; save();
    stop();
    if (then) setTimeout(() => start(then), 250);
  }
  function enter(i, back) {
    cur.i = i; cur.back = !!back; advancing = false;
    const st = stepOf();
    if (!back && st.skipIf && st.skipIf(ctx())) { if (i < cur.tour.steps.length - 1) return enter(i + 1); }
    if (!back && st.onEnter) st.onEnter(ctx());
    cur.base = counts();
    const el = targetEl();
    if (el) el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    render();
  }
  function go(d) {
    if (!cur) return;
    const n = cur.i + d;
    if (n < 0) return;
    if (n >= cur.tour.steps.length) return finish();
    enter(n, d < 0);
  }
  function onKey(e) {
    if (!cur) return;
    if (e.key === 'Escape') { e.preventDefault(); stop(); }
    else if ((e.key === 'ArrowRight' || e.key === 'Enter') && !isWaiting() && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target || {}).tagName || '')) { e.preventDefault(); go(1); }
    else if (e.key === 'ArrowLeft' && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target || {}).tagName || '')) { e.preventDefault(); go(-1); }
  }
  const isWaiting = () => !!stepOf().wait && !cur.back;

  function tick() {
    if (!cur || !window.EA) return;
    place();
    const st = stepOf();
    if (isWaiting() && !advancing && st.wait(ctx())) {
      advancing = true;
      const card = root.querySelector('.tour-card'); if (card) card.classList.add('ok');
      setTimeout(() => { if (cur && cur.tour.steps[cur.i] === st) go(1); }, 750);
    }
  }

  function render() {
    const st = stepOf(), n = cur.tour.steps.length, last = cur.i === n - 1, waiting = isWaiting();
    root.innerHTML = '';
    const mk = (cls) => { const d = document.createElement('div'); d.className = cls; root.appendChild(d); return d; };
    ['top', 'bottom', 'left', 'right', 'full'].forEach((k) => mk('tour-block tb-' + k));
    mk('tour-spot' + (waiting ? ' act' : ''));
    const card = mk('tour-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', cur.tour.name);
    const dots = Array.from({ length: n }, (_, k) => `<i class="${k === cur.i ? 'on' : k < cur.i ? 'past' : ''}"></i>`).join('');
    card.innerHTML = `<div class="tour-kick"></div><h3 class="tour-h"></h3><p class="tour-p"></p>
      ${st.assist ? '<button class="tour-btn assist" data-a="assist"></button>' : ''}
      ${waiting ? '<div class="tour-wait">Твой ход: воспользуйся подсвеченным элементом, и обучение само продолжится.</div>' : ''}
      ${cur.back && st.wait ? '<div class="tour-wait soft">Этот шаг уже можно пропустить: жми «Далее».</div>' : ''}
      <div class="tour-dots">${dots}</div>
      <div class="tour-btns"><button class="tour-btn ghost" data-a="skip">Пропустить обучение</button>
        ${cur.i > 0 ? '<button class="tour-btn" data-a="back">Назад</button>' : ''}
        ${waiting ? '<button class="tour-btn" data-a="next">Пропустить этот шаг</button>' : `<button class="tour-btn primary" data-a="next">${last ? (st.then ? 'К следующей экскурсии' : 'Завершить') : 'Далее'}</button>`}</div>`;
    card.querySelector('.tour-kick').textContent = `${cur.tour.name.toUpperCase()} · ШАГ ${cur.i + 1} ИЗ ${n}`;
    card.querySelector('.tour-h').textContent = st.title;
    card.querySelector('.tour-p').textContent = st.body;
    if (st.assist) card.querySelector('[data-a="assist"]').textContent = st.assist.label;
    card.onclick = (e) => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const k = a.dataset.a;
      if (k === 'skip') stop(); else if (k === 'back') go(-1); else if (k === 'next') go(1);
      else if (k === 'assist') { st.assist.run(); setTimeout(place, 50); }
    };
    place();
    const pb = card.querySelector('.primary') || card.querySelector('[data-a="next"]'); if (pb) pb.focus({ preventScroll: true });
  }

  function place() {
    if (!cur || !root) return;
    const st = stepOf(), el = targetEl(), waiting = isWaiting();
    const q = (c) => root.querySelector(c), vw = innerWidth, vh = innerHeight;
    const spot = q('.tour-spot'), card = q('.tour-card'); if (!spot || !card) return;
    const set = (d, l, t, w, h) => { d.style.left = l + 'px'; d.style.top = t + 'px'; d.style.width = Math.max(0, w) + 'px'; d.style.height = Math.max(0, h) + 'px'; };
    const full = q('.tb-full');
    let r = null;
    if (el) { const b = el.getBoundingClientRect(), p = 6; r = { l: Math.max(0, b.left - p), t: Math.max(0, b.top - p), w: Math.min(vw, b.width + 2 * p), h: Math.min(vh, b.height + 2 * p) }; }
    if (!r) {
      spot.style.display = 'none'; set(full, 0, 0, vw, vh); full.style.display = 'block';
      ['top', 'bottom', 'left', 'right'].forEach((k) => { q('.tb-' + k).style.display = 'none'; });
      full.style.background = 'rgba(13,11,9,.82)';
    } else {
      spot.style.display = 'block'; set(spot, r.l, r.t, r.w, r.h);
      if (waiting) { // дырка пропускает клики, вокруг — блокировка
        full.style.display = 'none';
        set(q('.tb-top'), 0, 0, vw, r.t); set(q('.tb-bottom'), 0, r.t + r.h, vw, vh - r.t - r.h);
        set(q('.tb-left'), 0, r.t, r.l, r.h); set(q('.tb-right'), r.l + r.w, r.t, vw - r.l - r.w, r.h);
        ['top', 'bottom', 'left', 'right'].forEach((k) => { q('.tb-' + k).style.display = 'block'; });
      } else {
        set(full, 0, 0, vw, vh); full.style.display = 'block'; full.style.background = 'transparent';
        ['top', 'bottom', 'left', 'right'].forEach((k) => { q('.tb-' + k).style.display = 'none'; });
      }
    }
    // положение карточки
    const cw = card.offsetWidth, ch = card.offsetHeight, m = 14;
    let x = (vw - cw) / 2, y = (vh - ch) / 2;
    if (r) {
      const spots = {
        right: [r.l + r.w + m, r.t], left: [r.l - cw - m, r.t], bottom: [r.l, r.t + r.h + m], top: [r.l, r.t - ch - m],
      };
      const fits = (p) => p[0] >= 8 && p[1] >= 8 && p[0] + cw <= vw - 8 && p[1] + ch <= vh - 8;
      const order = [st.place, 'right', 'left', 'bottom', 'top'].filter(Boolean);
      let pick = null;
      for (const k of order) { const p = spots[k]; // для боковых вариантов допустим сдвиг по вертикали
        const q2 = (k === 'left' || k === 'right') ? [p[0], Math.min(Math.max(8, p[1]), vh - ch - 8)] : [Math.min(Math.max(8, p[0]), vw - cw - 8), p[1]];
        if (fits(q2)) { pick = q2; break; } }
      if (pick) { x = pick[0]; y = pick[1]; } else { x = vw - cw - 16; y = vh - ch - 16; }
    }
    card.style.left = Math.round(x) + 'px'; card.style.top = Math.round(y) + 'px';
  }

  // ---------- меню «Обучение» ----------
  let menu = null;
  function refreshMenu() { if (menu) buildMenu(); }
  function buildMenu() {
    if (!menu) { menu = document.createElement('div'); menu.className = 'tour-menu'; document.body.appendChild(menu); }
    const doneN = TOURS.filter((t) => prog.done[t.id]).length;
    menu.innerHTML = `<div class="tm-h">Экскурсии <span>${doneN} из ${TOURS.length}</span></div>` +
      TOURS.map((t) => `<button class="tm-i" data-t="${t.id}"><b>${t.name}${prog.done[t.id] ? ' <em>✓ пройдено</em>' : ''}</b><small>${t.summary}</small></button>`).join('') +
      '<button class="tm-r" data-r="1">Начать заново (сбросить отметки)</button>';
    menu.onclick = (e) => {
      const i = e.target.closest('[data-t]'), r = e.target.closest('[data-r]');
      if (i) { closeMenu(); start(i.dataset.t); }
      else if (r) { prog = { done: {}, offered: true }; save(); buildMenu(); }
    };
  }
  function openMenu(btn) {
    buildMenu();
    const b = btn.getBoundingClientRect();
    menu.style.top = (b.bottom + 6) + 'px'; menu.style.right = Math.max(8, innerWidth - b.right) + 'px'; menu.style.display = 'block';
    setTimeout(() => document.addEventListener('click', outside, true), 0);
  }
  function outside(e) { if (menu && !menu.contains(e.target) && !e.target.closest('#tourBtn')) closeMenu(); }
  function closeMenu() { if (menu) menu.style.display = 'none'; document.removeEventListener('click', outside, true); }

  function init() {
    const btn = document.getElementById('tourBtn');
    if (btn) btn.onclick = () => { if (menu && menu.style.display === 'block') closeMenu(); else openMenu(btn); };
    if (!prog.offered) { prog.offered = true; save(); setTimeout(() => { if (!cur && window.EA) start('start'); }, 800); }
  }
  window.Tour = { start, stop, TOURS, init };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
