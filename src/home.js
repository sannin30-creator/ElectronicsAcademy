/*
 * Стартовый экран: одна кнопка «Продолжить», четыре крупных раздела и общий прогресс.
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LAST = 'ea_home_v1';
  let ov = null;
  const read = () => { try { return JSON.parse(localStorage.getItem(LAST)) || {}; } catch (e) { return {}; } };
  const write = (p) => { try { localStorage.setItem(LAST, JSON.stringify(Object.assign(read(), p))); } catch (e) { /* не критично */ } };
  const press = (id) => { const b = $(id); if (b) b.click(); };

  // куда ведёт каждая кнопка: [название, значок, действие]
  const GO = {
    guide: ['Путеводитель', '🧭', () => press('guideBtn')],
    path: ['Путь к профи', '🎮', () => press('pathBtn')],
    meter: ['Школа мультиметра', '🎛️', () => press('mmBtn')],
    lib: ['Справочник', '📚', () => press('libBtn')],
    repair: ['Мастерская', '🔧', () => press('repairBtn')],
    puzzle: ['Собери схему 3D', '🧩', () => press('puzzleBtn')],
    free: ['Своя схема', '✏️', () => {}],
    lab: ['Лаборатория', '🧪', () => { if (window.Lab) window.Lab.open(); }],
  };
  const SECTIONS = [
    { title: 'Учиться', text: 'От нуля по шагам', icon: '🎓', items: ['guide', 'path', 'meter', 'lib'], bar: ['lessons', 'уроков'] },
    { title: 'Чинить приборы', text: 'Найди поломку и заработай монеты', icon: '🔧', items: ['repair'], bar: ['repair', 'заказов'] },
    { title: 'Головоломки', text: 'Собери схему на плате', icon: '🧩', items: ['puzzle'], bar: ['puzzle', 'схем'] },
    { title: 'Творить', text: 'Своя схема и приборы', icon: '🧪', items: ['free', 'lab'] },
  ];
  const ID_KEY = { guideBtn: 'guide', pathBtn: 'path', mmBtn: 'meter', libBtn: 'lib', repairBtn: 'repair', puzzleBtn: 'puzzle', labBtn: 'lab' };

  function summary() {
    const P = window.Progress;
    return P.summary(P.get, { lessons: window.Lessons ? window.Lessons.LESSONS.length : 0, tests: window.LibQuiz ? window.LibQuiz.TOPICS.length : 0, repair: window.RepairCore ? window.RepairCore.ORDERS.length : 0, meter: window.MMSchool ? window.MMSchool.lessons() : 0 });
  }
  const bar = (d, t) => `<span class="hm-bar"><i style="width:${t ? Math.round(d / t * 100) : 0}%"></i></span>`;

  function render() {
    const s = summary(), G = window.Game, last = read().last, fresh = !last && !s.sec.lessons.done && !s.sec.repair.done && !s.sec.puzzle.done;
    let rank = '';
    if (G) { const xp = G.xp(), R = G.RANKS(); let k = 0; R.forEach((r, i) => { if (xp >= r[0]) k = i; }); const nx = R[k + 1];
      rank = `<div class="hm-rank"><span class="hm-ri">${R[k][1]}</span><span><b>${esc(R[k][2])}</b><small>${xp} XP${nx ? ' · до «' + esc(nx[2]) + '» ещё ' + (nx[0] - xp) : ''}</small>${bar(nx ? xp - R[k][0] : 1, nx ? nx[0] - R[k][0] : 1)}</span></div>`; }
    const c = last && GO[last] ? last : 'guide';
    ov.innerHTML = `<div class="hm-box" role="dialog" aria-label="Стартовый экран"><button class="hm-x" aria-label="Закрыть">✕</button>
      <div class="hm-head"><h1>⚡ Электроника <b>Academy</b></h1>${rank}<div class="hm-chips"><span title="Монеты — общий кошелёк">🪙 ${s.coins}</span><span title="Звёзды за всё">⭐ ${s.stars}</span><span title="Ремонтов с диагнозом по приборам">🩺 ${s.diag}</span></div></div>
      <button class="hm-go" data-go="${c}"><b>▶ ${fresh ? 'Начать с нуля' : 'Продолжить'}</b><small>${GO[c][1]} ${GO[c][0]}</small></button>
      <div class="hm-grid">${SECTIONS.map((x) => `<section class="hm-card"><h2><span>${x.icon}</span>${x.title}</h2><p>${x.text}</p>${x.bar ? `<div class="hm-prog">${bar(s.sec[x.bar[0]].done, s.sec[x.bar[0]].total)}<small>${s.sec[x.bar[0]].done} из ${s.sec[x.bar[0]].total} ${x.bar[1]}</small></div>` : ''}<div class="hm-items">${x.items.map((k) => `<button data-go="${k}">${GO[k][1]} ${GO[k][0]}</button>`).join('')}</div></section>`).join('')}</div>
      <label class="hm-off"><input type="checkbox" id="hmOff"${read().off ? ' checked' : ''}> Не показывать при запуске (открыть снова: кнопка 🏠)</label></div>`;
  }
  function open() {
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'home'; document.body.appendChild(ov);
      ov.addEventListener('click', (e) => {
        if (e.target.closest('.hm-x')) return close();
        const b = e.target.closest('[data-go]'); if (!b) return;
        const k = b.dataset.go; write({ last: k }); close(); GO[k][2]();
      });
      ov.addEventListener('change', (e) => { if (e.target.id === 'hmOff') write({ off: e.target.checked }); });
    }
    render(); ov.hidden = false;
  }
  function close() { if (ov) ov.hidden = true; }

  // «Продолжить» помнит последний раздел, открытый любым способом (шапка, меню телефона)
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('header button[id]'); if (b && ID_KEY[b.id]) write({ last: ID_KEY[b.id] }); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ov && !ov.hidden) close(); });
  const hb = $('homeBtn'); if (hb) hb.onclick = open;
  window.Home = { open, close };
  if (!read().off && !window.__noHome) open();
})();
