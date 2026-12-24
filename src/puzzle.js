/* Режим «Собери схему 3D»: готовая игра (puzzle3d.html) открывается во весь экран в отдельном окне-фрейме.
   Фрейм создаётся при открытии и удаляется при закрытии, чтобы 3D-сцена не занимала память в фоне. */
(function () {
  'use strict';
  const btn = document.getElementById('puzzleBtn'); if (!btn) return;
  let ov = null;
  function close() { if (!ov) return; ov.remove(); ov = null; if (window.Game && window.Game.refresh) window.Game.refresh(true); document.removeEventListener('keydown', onKey, true); }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
  function open() {
    if (ov) return;
    ov = document.createElement('div'); ov.className = 'pz-ov';
    ov.innerHTML = '<div class="pz-bar"><b>🧩 Собери схему 3D</b><span>43 уровня: от лампочки до таймера 555</span><button class="btn inline" id="pzX">✕ Закрыть</button></div><iframe class="pz-frame" title="Собери схему 3D" allow="fullscreen" src="puzzle3d.html"></iframe>';
    document.body.appendChild(ov);
    ov.querySelector('#pzX').onclick = close;
    document.addEventListener('keydown', onKey, true);
    if (window.Sound && Sound.click) { try { Sound.click(); } catch (e) { /* не критично */ } }
  }
  btn.onclick = open;
  window.Puzzle3D = { open, close };
})();
