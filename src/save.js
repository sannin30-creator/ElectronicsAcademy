/*
 * Сохранение прогресса. Всё, что программа помнит, лежит в localStorage под ключами ea_*.
 * Здесь: экспорт/импорт файлом и кодом, автокопия в файл (Windows-версия), напоминание о резервной копии.
 */
(function (root) {
  'use strict';
  const PREFIX = 'ea_';
  const NAMES = { 'sobery-skhemu-v1': 'Собери схему 3D', ea_progress_v1: 'Уроки', ea_circuit_v3: 'Схема на столе', ea_camp_v1: 'Путь и достижения', ea_repair_v1: 'Мастерская', ea_guide_v1: 'Путеводитель', ea_quiz_v1: 'Тесты', ea_tours_v1: 'Подсказки-туры', ea_sound: 'Звук', ea_view: 'Вид', ea_friendly: 'Режим «Задачи»' };
  const mine = (k) => k.startsWith(PREFIX) || k === 'sobery-skhemu-v1';
  const ls = () => { try { return root.localStorage; } catch (e) { return null; } };

  function collect() {
    const s = ls(), data = {};
    if (s) for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && mine(k)) data[k] = s.getItem(k); }
    return { app: 'electronics-academy', v: 1, at: new Date().toISOString(), data };
  }
  const toJSON = () => JSON.stringify(collect());
  function apply(text) {
    let o; try { o = JSON.parse(text); } catch (e) { throw new Error('Это не файл сохранения (не читается).'); }
    if (!o || o.app !== 'electronics-academy' || !o.data || typeof o.data !== 'object') throw new Error('Это не сохранение «Электроника Academy».');
    const s = ls(); if (!s) throw new Error('Хранилище недоступно.');
    Object.keys(o.data).forEach((k) => { if (mine(k) && typeof o.data[k] === 'string') s.setItem(k, o.data[k]); });
    return Object.keys(o.data).length;
  }
  // код сохранения (для телефона, где файлы неудобны): base64 от JSON
  const toCode = () => btoa(unescape(encodeURIComponent(toJSON())));
  const fromCode = (c) => decodeURIComponent(escape(atob(String(c).replace(/\s+/g, ''))));

  // ---------- автокопия в файл (Electron) ----------
  let t = 0, last = '';
  function mirror() {
    if (!root.eaSave) return;
    clearTimeout(t);
    t = setTimeout(() => { const j = toJSON(), cmp = j.replace(/"at":"[^"]*"/, ''); if (cmp !== last) { last = cmp; try { root.eaSave.write(j); } catch (e) { /* не критично */ } } }, 1500);
  }
  if (root.Storage && root.eaSave) {
    const orig = root.Storage.prototype.setItem;
    root.Storage.prototype.setItem = function (k, v) { orig.call(this, k, v); if (mine(String(k))) mirror(); };
    root.addEventListener('beforeunload', () => { try { root.eaSave.write(toJSON()); } catch (e) { /* не критично */ } });
    setTimeout(mirror, 3000);
  }

  // ---------- окно «Сохранение» ----------
  function ui() {
    if (document.getElementById('saveOv')) return;
    const c = collect(), n = Object.keys(c.data).length, auto = !!root.eaSave;
    const ov = document.createElement('div'); ov.id = 'saveOv'; ov.className = 'sv-ov';
    ov.innerHTML = `<div class="sv-box" role="dialog"><button class="sv-x" aria-label="Закрыть">✕</button><h3>💾 Сохранение прогресса</h3>
      <p>${auto ? '✅ <b>Автосохранение включено:</b> прогресс дублируется в файл в папке данных программы и вернётся после обновления или переустановки.' : 'Прогресс хранится в этом браузере/приложении. Чтобы не потерять его при переустановке или смене устройства, сохрани файл или код.'}</p>
      <p class="sv-sub">Сейчас сохранено разделов: <b>${n}</b>${Object.keys(c.data).map((k) => NAMES[k]).filter(Boolean).length ? ' (' + Object.keys(c.data).map((k) => NAMES[k]).filter(Boolean).join(', ') + ')' : ''}.</p>
      <div class="sv-row"><button class="btn" data-sv="file">⬇ Скачать файл сохранения</button><label class="btn sv-up">⬆ Загрузить из файла<input type="file" accept=".json,application/json" hidden></label></div>
      <details><summary>Код сохранения (для телефона)</summary><textarea class="sv-code" rows="4" readonly></textarea><div class="sv-row"><button class="btn inline" data-sv="copy">Скопировать код</button></div>
      <textarea class="sv-paste" rows="3" placeholder="Вставь сюда код сохранения и нажми «Восстановить»"></textarea><div class="sv-row"><button class="btn inline" data-sv="paste">Восстановить из кода</button></div></details>
      <div class="sv-row"><button class="btn inline" data-sv="upd">🔄 Проверить обновление программы</button></div><div class="sv-msg" role="status"></div></div>`;
    document.body.appendChild(ov);
    const msg = (t2, bad) => { const m = ov.querySelector('.sv-msg'); m.textContent = t2; m.className = 'sv-msg' + (bad ? ' bad' : ''); };
    const done = (k) => { msg('Готово: восстановлено записей — ' + k + '. Перезагружаю…'); setTimeout(() => root.location.reload(), 900); };
    ov.addEventListener('click', (e) => {
      if (e.target === ov || e.target.closest('.sv-x')) { ov.remove(); return; }
      const b = e.target.closest('[data-sv]'); if (!b) return;
      if (b.dataset.sv === 'upd') { ov.remove(); if (root.Updater) root.Updater.check(true); return; }
      try {
        if (b.dataset.sv === 'file') {
          const a = document.createElement('a'), d = new Date().toISOString().slice(0, 10);
          a.href = URL.createObjectURL(new Blob([toJSON()], { type: 'application/json' })); a.download = 'electronics-academy-save-' + d + '.json'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
          msg('Файл скачан. Храни его: из него можно восстановить прогресс.');
        } else if (b.dataset.sv === 'copy') {
          const ta = ov.querySelector('.sv-code'); ta.value = toCode(); ta.select();
          (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(() => msg('Код скопирован.'), () => { document.execCommand('copy'); msg('Код выделен — скопируй его вручную.'); });
        } else if (b.dataset.sv === 'paste') {
          done(apply(fromCode(ov.querySelector('.sv-paste').value)));
        }
      } catch (err) { msg(err.message || 'Не получилось.', true); }
    });
    ov.querySelector('input[type=file]').addEventListener('change', (e) => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader(); r.onload = () => { try { done(apply(String(r.result))); } catch (err) { msg(err.message, true); } }; r.readAsText(f);
    });
    ov.querySelector('.sv-code').value = toCode();
  }

  const hook = () => { const b = document.getElementById('saveBtn'); if (b) b.onclick = ui; };
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook(); }
  const api = { collect, toJSON, apply, toCode, fromCode, ui, mirror };
  root.Save = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = { collect: () => ({}), apply: (t2) => { JSON.parse(t2); return 0; } };
})(typeof window !== 'undefined' ? window : globalThis);
