/*
 * Проверка новой версии (для Android-приложения). Смотрит последний релиз на GitHub и, если он новее,
 * показывает окно «Доступна версия … — Скачать». Скачанный APK ставится поверх старого (подпись постоянная).
 * Ничего не скачивает и не ставит сам; без сети молча пропускает.
 */
(function () {
  'use strict';
  const APP = window.EA_APP || { version: '0.0.0', repo: '' };
  const KEY = 'ea_upd_v1';
  const num = (v) => String(v).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const newer = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const get = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const set = (o) => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(get(), o))); } catch (e) { /* не критично */ } };
  const isDesktop = () => !!window.eaSave; // Electron
  const isApp = () => !!window.Capacitor || (window.Mobile && window.Mobile.on) || isDesktop();
  const toast = (t) => { if (window.Mobile && window.Mobile.toast) return window.Mobile.toast(t); const d = document.createElement('div'); d.className = 'upd-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); };

  function dialog(info) {
    const old = document.getElementById('updOv'); if (old) old.remove();
    const d = document.createElement('div'); d.id = 'updOv'; d.className = 'upd-ov';
    const apk = info.apk;
    d.innerHTML = `<div class="upd-box"><h3>🔄 Доступна версия ${esc(info.version)}</h3><p>У вас ${esc(APP.version)}. ${isDesktop() ? 'Скачай установщик и запусти его: он обновит программу поверх старой. Прогресс сохранится.' : 'Новая версия ставится поверх старой, удалять приложение и терять прогресс не нужно.'}</p>` +
      (info.notes ? `<p class="upd-n">${esc(info.notes).slice(0, 300)}</p>` : '') +
      `<div class="upd-b">${apk ? `<a class="btn primary" href="${esc(apk)}" target="_blank" rel="noopener">⬇ Скачать обновление</a>` : `<a class="btn primary" href="${esc(info.page)}" target="_blank" rel="noopener">Открыть страницу релиза</a>`}<button class="btn" id="updLater">Позже</button><button class="btn" id="updSkip">Пропустить эту версию</button></div></div>`;
    document.body.appendChild(d);
    d.querySelector('#updLater').onclick = () => d.remove();
    d.querySelector('#updSkip').onclick = () => { set({ skip: info.version }); d.remove(); };
  }
  // manual=true: показать результат даже если обновления нет
  async function check(manual) {
    if (!APP.repo) return null;
    if (!manual) { const s = get(); if (s.at && Date.now() - s.at < 6 * 3600e3) return null; }
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, t = setTimeout(() => ctl && ctl.abort(), 7000);
    try {
      const r = await fetch('https://api.github.com/repos/' + APP.repo + '/releases/latest', { headers: { Accept: 'application/vnd.github+json' }, signal: ctl ? ctl.signal : undefined });
      clearTimeout(t); if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json(), v = String(j.tag_name || '').replace(/^v/, '');
      set({ at: Date.now() });
      const asset = (j.assets || []).find((a) => (isDesktop() ? /\.exe$/i.test(a.name) : /\.apk$/i.test(a.name)));
      const info = { version: v, apk: asset ? asset.browser_download_url : '', page: j.html_url, notes: j.body || '' };
      if (v && newer(v, APP.version)) { if (manual || get().skip !== v) dialog(info); return info; }
      if (manual) toast('У вас последняя версия ' + APP.version);
      return null;
    } catch (e) { clearTimeout(t); if (manual) toast('Не удалось проверить обновление: нет сети или релиза ещё нет.'); return null; }
  }
  window.Updater = { check, newer, current: APP.version };
  const start = () => { if (isApp()) setTimeout(() => check(false), 2500); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(start, 400)); else setTimeout(start, 400);
})();
