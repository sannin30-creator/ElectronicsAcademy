/* Графика мастерской: комната с окном, коврик, детали разобранного прибора, винты, инструменты.
   Всё нарисовано кодом (SVG/HTML), оригинальные рисунки. */
(function (root) {
  'use strict';
  const ACC = { cassette: '#4aa3ff', tape: '#c88b3a', cd: '#9a7bff', tetris: '#ffc24a', joystick: '#e0353f', blender: '#4bd49a', printer: '#8f9ab3', monitor: '#52c5ff', radio: '#d98a3a', tv: '#5aa0ff', flash: '#ff8a3d', tester: '#3da5ff', fan: '#4bd49a', night: '#9a7bff', supply5: '#ff5a6a', thermofan: '#ffc24a', headphones: '#4aa3ff', mixer: '#e0508a', kettle: '#ff8a3d', scales: '#52c5ff', clock: '#ff6978', speaker: '#4aa3ff', console: '#9a7bff', printer3d: '#ffc24a' };
  const acc = (k) => ACC[k] || '#ff8a3d';
  const rnd = (seed) => { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };

  // ---------- комната ----------
  function room(coins) {
    const r = rnd(7), W = 1000, H = 270, d = new Date(), tm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    let o = `<svg viewBox="0 0 ${W} ${H}" class="rp-roomsvg" preserveAspectRatio="xMidYMid slice"><defs>
      <linearGradient id="rs-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a22"/><stop offset="1" stop-color="#241a17"/></linearGradient>
      <linearGradient id="rs-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ecbff"/><stop offset=".6" stop-color="#cfe9ff"/><stop offset="1" stop-color="#ffe6c0"/></linearGradient>
      <linearGradient id="rs-desk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a4a2a"/><stop offset="1" stop-color="#4a2c19"/></linearGradient>
      <linearGradient id="rs-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e08a3c"/><stop offset="1" stop-color="#b8601f"/></linearGradient>
      <radialGradient id="rs-lamp" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#fff2b0" stop-opacity=".55"/><stop offset="1" stop-color="#fff2b0" stop-opacity="0"/></radialGradient>
      <pattern id="rs-grid" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M14 0H0V14" stroke="#ffffff" stroke-opacity=".25" fill="none"/></pattern></defs>
    <rect width="${W}" height="${H}" fill="url(#rs-wall)"/>`;
    // окно с городом
    o += '<rect x="250" y="14" width="500" height="170" fill="url(#rs-sky)"/>';
    for (let i = 0; i < 14; i++) { const x = 250 + i * 36 + r() * 8, h = 50 + r() * 90, w = 28 + r() * 14; o += `<rect x="${x}" y="${184 - h}" width="${w}" height="${h}" fill="${['#6d8fb5', '#7fa0c4', '#5b7ba0', '#8aa9c9'][i % 4]}"/>`; for (let k = 0; k < h / 16; k++) o += `<rect x="${x + 5}" y="${184 - h + 6 + k * 16}" width="${w - 10}" height="6" fill="#dff1ff" opacity=".7"/>`; }
    o += '<path d="M610 184V120L660 100L710 120V184Z" fill="#b9382f"/><path d="M596 122L660 90L724 122Z" fill="#7a2420"/>';
    [[640, 140], [680, 140], [660, 160]].forEach(([x, y]) => { o += `<circle cx="${x}" cy="${y}" r="7" fill="#ff6a4a"/><circle cx="${x}" cy="${y}" r="7" fill="#ffd0a0" opacity=".35"/>`; });
    o += '<rect x="250" y="150" width="500" height="34" fill="#5a6b5c" opacity=".55"/><rect x="250" y="168" width="500" height="16" fill="#cfc7b0" opacity=".7"/>';
    // жалюзи — доски с просветами
    for (let y = 14; y < 120; y += 17) o += `<rect x="248" y="${y}" width="504" height="12" fill="url(#rs-wood)"/><rect x="248" y="${y + 12}" width="504" height="2" fill="#000000" opacity=".35"/>`;
    [[252, 14], [468, 14], [684, 14], [746, 14]].forEach(([x]) => { o += `<rect x="${x - 4}" y="14" width="8" height="106" fill="#8a4c1f"/>`; });
    o += '<rect x="244" y="10" width="512" height="6" fill="#5a3418"/><rect x="244" y="184" width="512" height="8" fill="#5a3418"/><rect x="244" y="10" width="8" height="182" fill="#6a3d1c"/><rect x="748" y="10" width="8" height="182" fill="#6a3d1c"/>';
    // ретро-монитор слева
    o += `<g transform="translate(40 96)"><rect width="120" height="92" rx="10" fill="#d6c9a8" stroke="#9c8f6e" stroke-width="3"/><rect x="12" y="10" width="96" height="62" rx="6" fill="#4d7fd4"/><path d="M12 72V52L40 40L60 56L80 36L108 60V72Z" fill="#6fb04a"/><path d="M52 40L66 24L80 38Z" fill="#ffffff"/><rect x="30" y="78" width="60" height="6" rx="3" fill="#a89b78"/></g>`;
    o += '<rect x="30" y="172" width="150" height="18" rx="4" fill="#cdbf9b"/>';
    // листки на стене
    [[28, 24, -3], [86, 40, 2], [150, 20, 4]].forEach(([x, y, a]) => { o += `<g transform="translate(${x} ${y}) rotate(${a})"><rect width="52" height="64" fill="#efe7d3"/>${Array.from({ length: 7 }, (_, k) => `<rect x="6" y="${8 + k * 8}" width="${30 + (k * 7) % 16}" height="2" fill="#9a907a"/>`).join('')}<circle cx="26" cy="-2" r="3" fill="#cc3333"/></g>`; });
    // полка с розетками и катушкой
    o += '<rect x="780" y="30" width="190" height="10" fill="#8a4c1f"/><rect x="800" y="8" width="120" height="22" rx="4" fill="#e8e4d8" stroke="#9a9484"/>';
    for (let i = 0; i < 5; i++) o += `<circle cx="${818 + i * 22}" cy="19" r="6" fill="#2a2a30"/>`;
    o += '<rect x="900" y="40" width="40" height="30" rx="4" fill="#555566" /><path d="M860 40V74" stroke="#4b6cb7" stroke-width="3"/><path d="M866 40Q870 70 858 84" stroke="#4b6cb7" stroke-width="2" fill="none"/>';
    // лампа и свет
    o += '<path d="M900 188V130L870 96" stroke="#433d39" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M850 92L890 84L880 112Z" fill="#3a322d"/><circle cx="868" cy="108" r="6" fill="#fff2b0"/><path d="M850 112L800 200H920L880 112Z" fill="url(#rs-lamp)"/>';
    // часы
    o += `<g transform="translate(890 100)"><rect width="84" height="38" rx="6" fill="#16221c" stroke="#5a6a60" stroke-width="3"/><text x="42" y="27" text-anchor="middle" font-family="monospace" font-size="22" font-weight="700" fill="#7dffb0">${tm}</text></g>`;
    // стол
    o += '<rect y="190" width="1000" height="80" fill="url(#rs-desk)"/><rect y="190" width="1000" height="5" fill="#a86a3a"/>';
    // рейка с инструментами
    o += '<g transform="translate(330 168)"><rect width="300" height="9" rx="4" fill="#494543"/>';
    ['#e05a3a', '#e0b83a', '#3ab07a', '#3a7ae0', '#9a5ae0', '#dddddd', '#e05a8a'].forEach((c, i) => { o += `<rect x="${14 + i * 40}" y="-2" width="10" height="${28 + (i % 3) * 5}" rx="3" fill="${c}"/><rect x="${17 + i * 40}" y="${26 + (i % 3) * 5}" width="4" height="12" fill="#cfd4dc"/>`; });
    o += '</g>';
    // коробка с заказами + касса
    o += `<g transform="translate(250 150)"><path d="M0 40L10 0H90L100 40Z" fill="#c79552"/><rect y="40" width="100" height="22" fill="#a97a3c"/><ellipse cx="50" cy="8" rx="34" ry="8" fill="#f4ecd6"/><ellipse cx="34" cy="6" rx="12" ry="6" fill="#ffffff"/><ellipse cx="62" cy="9" rx="14" ry="6" fill="#ffffff"/></g><g transform="translate(236 210)"><rect width="120" height="30" rx="4" fill="#161b16" stroke="#4a5a4a"/><text x="60" y="22" text-anchor="middle" font-family="monospace" font-size="17" fill="#c8ffc8">🪙 ${coins}</text></g>`;
    // коврик
    o += '<g transform="translate(420 206)"><path d="M0 64L24 0H360L384 64Z" fill="#1f6ac0" stroke="#524034" stroke-width="3"/><path d="M0 64L24 0H360L384 64Z" fill="url(#rs-grid)"/><rect x="150" y="12" width="80" height="34" rx="3" fill="#cdbf9b"/><path d="M150 18H230" stroke="#6a5a3a"/></g>';
    // кружка с кистями и блокнот
    o += '<g transform="translate(830 205)"><rect width="34" height="36" rx="5" fill="#3a9a52"/>' + [-8, 2, 12, 22].map((x, i) => `<rect x="${x + 4}" y="-30" width="4" height="34" fill="${['#c98a3a', '#d8b46a', '#8a5a2a', '#e8cf8a'][i]}" transform="rotate(${-12 + i * 9} 17 0)"/>`).join('') + '</g>';
    o += '<g transform="translate(690 214) rotate(-5)"><rect width="110" height="44" rx="3" fill="#e9dfc1"/><path d="M55 0V44" stroke="#b9ad88"/></g>';
    // записка «Список дел»
    o += '<g transform="translate(848 232)"><rect width="140" height="38" fill="#f3efe4" stroke="#c9c2ac"/><path d="M12 12Q22 -4 32 12Q42 22 22 22Q10 22 12 12Z" fill="#f3efe4" stroke="#777777"/><text x="48" y="25" font-size="14" fill="#444444" font-family="\'Comic Sans MS\',\'Segoe Print\',cursive">Список дел:</text></g>';
    return o + '</svg>';
  }

  // ---------- детали на коврике ----------
  const SH = (inner, w, h) => `<svg viewBox="0 0 ${w} ${h}" class="rp-pt-svg" preserveAspectRatio="xMidYMid meet">${inner}</svg>`;
  function shellTop(key) {
    const a = acc(key);
    return SH(`<defs><linearGradient id="st-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a4038"/><stop offset="1" stop-color="#1e1a17"/></linearGradient></defs>
      <rect x="4" y="4" width="152" height="112" rx="16" fill="url(#st-g)" stroke="#0c0a09" stroke-width="3"/>
      <rect x="14" y="14" width="132" height="92" rx="10" fill="none" stroke="#000000" stroke-opacity=".4" stroke-width="2"/>
      <circle cx="80" cy="60" r="34" fill="#1a1613" stroke="${a}" stroke-width="3" stroke-dasharray="6 4"/><circle cx="80" cy="60" r="22" fill="#2a241f"/><circle cx="80" cy="60" r="10" fill="#4a4038"/>
      <circle cx="30" cy="96" r="9" fill="${a}" stroke="#ffffff" stroke-opacity=".5" stroke-width="2"/>
      <path d="M120 96H140M120 102H140" stroke="#000000" stroke-opacity=".5" stroke-width="3"/>
      ${[[18, 18], [142, 18], [18, 102], [142, 102]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#000000" opacity=".5"/>`).join('')}`, 160, 120);
  }
  function shellBottom(key) {
    return SH(`<rect x="4" y="4" width="152" height="112" rx="16" fill="#171310" stroke="#000000" stroke-width="3"/>
      <rect x="14" y="14" width="132" height="92" rx="10" fill="#211c18" stroke="#000000" stroke-opacity=".6" stroke-width="2"/>
      ${[[30, 30], [130, 30], [30, 90], [130, 90]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#2e2822" stroke="#000000"/><circle cx="${x}" cy="${y}" r="3.5" fill="#0b0908"/>`).join('')}
      <rect x="62" y="40" width="36" height="40" rx="6" fill="#2a241f" stroke="#000000" stroke-opacity=".5"/>
      <path d="M150 60H160" stroke="#2a2a30" stroke-width="8" stroke-linecap="round"/>`, 160, 120);
  }
  function pcbThumb(mask, label, k) {
    const r = rnd(31 + k * 17), g = { green: ['#1b7a44', '#0e5530', '#d9c27a'], blue: ['#1d4f9a', '#4d3d33', '#9fd0ff'], black: ['#292827', '#141312', '#c9a24a'], purple: ['#5a2d86', '#361a56', '#d9b0ff'], red: ['#a3262c', '#6a1519', '#ffb0a8'] }[mask] || ['#1b7a44', '#0e5530', '#d9c27a'];
    let o = `<rect x="4" y="4" width="152" height="112" rx="8" fill="${g[0]}" stroke="#000000" stroke-width="3"/><rect x="4" y="4" width="152" height="112" rx="8" fill="${g[1]}" opacity=".35"/>`;
    for (let i = 0; i < 7; i++) { const y = 16 + i * 14; o += `<path d="M14 ${y}H${50 + r() * 30}L${60 + r() * 30} ${y + 10}H146" stroke="${g[2]}" stroke-width="2" fill="none" opacity=".7"/>`; }
    for (let i = 0; i < 9; i++) o += `<circle cx="${18 + r() * 124}" cy="${16 + r() * 88}" r="4" fill="url(#rs-pad)" stroke="#000000" stroke-opacity=".5"/>`;
    o += `<rect x="58" y="42" width="44" height="26" rx="3" fill="#191818"/>${Array.from({ length: 6 }, (_, i) => `<rect x="${62 + i * 7}" y="68" width="3" height="5" fill="#cfd4dc"/><rect x="${62 + i * 7}" y="37" width="3" height="5" fill="#cfd4dc"/>`).join('')}`;
    o += `<rect x="16" y="86" width="28" height="12" rx="6" fill="#d8b36a"/><circle cx="128" cy="30" r="9" fill="#32302e" stroke="#99aaaa"/>`;
    o += [[14, 14], [146, 14], [14, 106], [146, 106]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#0b0b0b"/>`).join('');
    o += `<text x="80" y="112" text-anchor="middle" font-size="9" fill="#ffffff" opacity=".7" font-family="monospace">${String(label).replace(/[<>&]/g, '')}</text>`;
    return SH(`<defs><radialGradient id="rs-pad" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff6d6"/><stop offset=".6" stop-color="#d9c27a"/><stop offset="1" stop-color="#8a7430"/></radialGradient></defs>` + o, 160, 120);
  }
  const screw = (s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}"><defs><radialGradient id="sc-g" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#cfd4dc"/><stop offset="1" stop-color="#7a828f"/></radialGradient></defs><circle cx="12" cy="12" r="10" fill="url(#sc-g)" stroke="#4a505a" stroke-width="1.5"/><path d="M12 5V19M5 12H19" stroke="#4a505a" stroke-width="2.4" stroke-linecap="round"/></svg>`;
  const driverSvg = '<svg viewBox="0 0 24 64" width="22" height="58"><rect x="7" y="0" width="10" height="34" rx="5" fill="#e0b83a" stroke="#7a5a10"/><rect x="10" y="34" width="4" height="26" fill="#cfd4dc"/><path d="M10 60L12 64L14 60Z" fill="#8a909c"/></svg>';
  const brushSvg = '<svg viewBox="0 0 30 64" width="26" height="56"><path d="M4 22Q15 0 26 22Z" fill="#e8cf8a" stroke="#8a6a2a"/><rect x="9" y="22" width="12" height="14" fill="#cfd4dc" stroke="#6a7080"/><rect x="11" y="36" width="8" height="26" rx="3" fill="#b8601f"/></svg>';

  // ---------- бланк заказа ----------
  function orderPaper(o) { // o: {title, from, price, works[], steps[{t,done}], doneN}
    return `<div class="rp-paper"><i class="rp-clip"></i><h4>${o.title}</h4>
      <div class="rp-pl"><small>ЗАКАЗ ОТ:</small> <b>${o.from}</b></div><div class="rp-pl"><small>ЦЕНА:</small> <b>🪙 ${o.price}</b></div>
      <div class="rp-pl"><small>РАБОТЫ:</small></div>${o.works.map((w) => `<div class="rp-pw">— ${w}</div>`).join('')}<hr>
      <div class="rp-pl"><small>КАК СОБРАТЬ ОБРАТНО:</small> <b>${o.doneN}/${o.steps.length}</b></div>
      ${o.steps.map((s) => `<div class="rp-ps${s.done ? ' ok' : ''}">${s.icon || ''} ${s.t}${s.done ? ' ✔' : ''}</div>`).join('')}</div>`;
  }
  // ---------- грязь на плате (холст) ----------
  function dirtCanvas(W, H, seed) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), r = rnd(seed);
    for (let i = 0; i < 16; i++) { const cx = r() * W, cy = r() * H, rr = 60 + r() * 120, gr = x.createRadialGradient(cx, cy, 4, cx, cy, rr); gr.addColorStop(0, 'rgba(78,52,28,.92)'); gr.addColorStop(.6, 'rgba(96,70,40,.75)'); gr.addColorStop(1, 'rgba(110,84,52,0)'); x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); }
    for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(${50 + r() * 50},${35 + r() * 30},20,${0.2 + r() * .5})`; x.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); }
    c.__init = alphaSum(x, W, H); return c;
  }
  function alphaSum(x, W, H) { const d = x.getImageData(0, 0, W, H).data; let s = 0; for (let i = 3; i < d.length; i += 64) s += d[i]; return s || 1; }
  function cleanPct(c) { const x = c.getContext('2d'); return Math.max(0, Math.min(100, Math.round(100 - alphaSum(x, c.width, c.height) / c.__init * 100))); }

  root.RepairScene = { room, shellTop, shellBottom, pcbThumb, screw, driverSvg, brushSvg, orderPaper, dirtCanvas, cleanPct, acc };
})(window);
