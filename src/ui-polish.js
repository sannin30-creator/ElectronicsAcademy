/*
 * Оформление интерфейса: вместо эмодзи в палитре деталей рисуем миниатюры настоящих деталей
 * (те же картинки, что в реальном виде), чтобы список выглядел как ящик с радиодеталями.
 */
(function () {
  'use strict';
  function thumbs() {
    const pal = document.getElementById('palette'); if (!pal || !window.EA || !window.EA.partSvg) return;
    pal.querySelectorAll('button[data-type]').forEach((b) => {
      if (b.querySelector('.pthumb')) return;
      const type = b.dataset.type; let svg = '';
      try { svg = window.EA.partSvg(type, {}, 'real', null); } catch (e) { svg = ''; }
      if (!svg) return;
      // убираем ведущий эмодзи/значок, оставляем подпись
      const label = b.textContent.replace(/^[^\p{L}\p{N}]+/u, '').trim();
      b.innerHTML = `<span class="pthumb">${svg.replace('viewBox="-70 -62 140 124"', 'viewBox="-52 -36 104 72"')}</span><span class="plabel">${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span>`;
      b.classList.add('ptile');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(thumbs, 0)); else setTimeout(thumbs, 0);
})();
