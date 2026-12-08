/* Графика мастерской: корпуса конкретных моделей приборов и детали печатной платы (маска, дорожки, площадки, шёлкография). */
(function (root) {
  'use strict';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- общие определения ----------
  const DEFS = `<defs>
  <linearGradient id="ra-mt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7fb"/><stop offset=".22" stop-color="#aab4c4"/><stop offset=".55" stop-color="#5b6575"/><stop offset=".82" stop-color="#8d98aa"/><stop offset="1" stop-color="#3a4150"/></linearGradient>
  <linearGradient id="ra-pl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#dfe4ec"/><stop offset="1" stop-color="#aab3c3"/></linearGradient>
  <linearGradient id="ra-plv" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b9c2d0"/><stop offset=".3" stop-color="#ffffff"/><stop offset="1" stop-color="#aab3c3"/></linearGradient>
  <linearGradient id="ra-bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b505c"/><stop offset=".15" stop-color="#2b2f38"/><stop offset="1" stop-color="#0d0f13"/></linearGradient>
  <linearGradient id="ra-yl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe681"/><stop offset=".5" stop-color="#f5b800"/><stop offset="1" stop-color="#a97800"/></linearGradient>
  <linearGradient id="ra-rd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7d7d"/><stop offset="1" stop-color="#a30f1f"/></linearGradient>
  <linearGradient id="ra-bl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fb1ff"/><stop offset="1" stop-color="#1b4f9c"/></linearGradient>
  <linearGradient id="ra-beam" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#fff6c0" stop-opacity=".85"/><stop offset="1" stop-color="#fff6c0" stop-opacity="0"/></linearGradient>
  <radialGradient id="ra-sphere" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".4" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>
  <pattern id="ra-grille" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.6" fill="#0b0d11"/></pattern>
  <filter id="ra-ds" x="-30%" y="-30%" width="170%" height="180%"><feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#000" flood-opacity=".55"/></filter>
  <filter id="ra-blur"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>`;

  const screw = (x, y, gone) => (gone ? '' : `<g transform="translate(${x} ${y})"><circle r="6" fill="url(#ra-mt)" stroke="#2c3340" stroke-width="1"/><path d="M-4 -1L4 1" stroke="#2c3340" stroke-width="2" stroke-linecap="round"/><circle r="6" fill="url(#ra-sphere)"/></g>`);
  const tray = (open) => (open ? `<g transform="translate(326 24)"><rect x="-34" y="-8" width="68" height="16" rx="6" fill="#0d1017" stroke="#3a4152"/>${[-18, 0, 18].map((x) => `<circle cx="${x}" cy="0" r="4.5" fill="url(#ra-mt)" stroke="#2c3340" stroke-width=".8"/>`).join('')}<text y="20" text-anchor="middle" font-size="9" fill="#8f9ab3">снятые винты</text></g>` : '');
  const rocker = (x, y, on, w) => `<g data-act="pw" style="cursor:pointer" transform="translate(${x} ${y})"><rect x="${-(w || 34) / 2}" y="-13" width="${w || 34}" height="26" rx="5" fill="#0c0e12" stroke="#4a505c" stroke-width="1.5"/><path d="M${-(w || 34) / 2 + 3} ${on ? -10 : 10}L${(w || 34) / 2 - 3} ${on ? -10 : 10}L${(w || 34) / 2 - 3} ${on ? 3 : -3}L${-(w || 34) / 2 + 3} ${on ? 3 : -3}Z" fill="${on ? '#e8ecf4' : '#6b7383'}"/><circle cx="0" cy="${on ? -6 : 6}" r="2" fill="${on ? '#4bd49a' : '#2a2f38'}"/></g>`;
  const fanBlades = (n, rad, fill, stroke) => Array.from({ length: n }, (_, i) => `<path transform="rotate(${(360 / n) * i})" d="M0 0C${rad * 0.2} ${-rad * 0.25} ${rad * 0.7} ${-rad * 0.95} ${rad * 0.28} ${-rad}C${-rad * 0.12} ${-rad * 0.95} ${-rad * 0.22} ${-rad * 0.4} 0 0Z" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`).join('');
  const label = (x, y, t, col, size) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size || 11}" font-weight="700" letter-spacing="1" fill="${col || '#2a2f38'}" font-family="Arial,sans-serif">${esc(t)}</text>`;

  // ---------- корпуса ----------
  // s: {pw, open, b (яркость светодиода), col (цвет светодиода), speed, k (индекс мотора), buzz, volts}
  const BODY = {
    // Светодиодный фонарик «ТактикЛайт TL-9»: алюминиевый корпус, рифлёная рукоять, кнопка на хвосте
    flash(s) {
      const b = s.b || 0, col = s.col || '#ffd166', tail = s.open ? 26 : 0;
      let o = `<ellipse cx="200" cy="228" rx="150" ry="9" fill="#000" opacity=".35"/>`;
      if (b > 0.04) o += `<path d="M64 126L-4 36L-4 244L64 154Z" fill="${col}" opacity="${(0.5 * b).toFixed(2)}" filter="url(#ra-blur)"/><path d="M64 128L4 56L4 224L64 152Z" fill="url(#ra-beam)" opacity="${b.toFixed(2)}"/>`;
      o += `<g filter="url(#ra-ds)"><rect x="112" y="118" width="${204}" height="44" rx="8" fill="url(#ra-mt)"/>`;
      for (let x = 150; x < 270; x += 7) o += `<path d="M${x} 120V160" stroke="#2f3643" stroke-opacity=".55" stroke-width="2"/>`;
      o += `<path d="M62 98L120 112V168L62 182Q50 140 62 98Z" fill="url(#ra-mt)" stroke="#2c3340"/>`;
      o += `<ellipse cx="62" cy="140" rx="13" ry="42" fill="#1a1d24" stroke="#cfd6e2" stroke-width="3"/><ellipse cx="62" cy="140" rx="9" ry="31" fill="#9aa4b4"/><circle cx="62" cy="140" r="9" fill="${b > 0.04 ? col : '#d8c27a'}" stroke="#fff" stroke-opacity=".6"/>${b > 0.04 ? `<circle cx="62" cy="140" r="18" fill="${col}" opacity="${(0.6 * b).toFixed(2)}" class="rp-glow" data-b="${b.toFixed(2)}"/>` : ''}`;
      o += `<g transform="translate(${tail} 0)"><rect x="312" y="124" width="34" height="32" rx="7" fill="url(#ra-mt)" stroke="#2c3340"/><path d="M322 126V154M332 126V154" stroke="#2f3643" stroke-opacity=".5" stroke-width="2"/>${screw(329, 130, s.open)}${screw(329, 150, s.open)}</g>`;
      o += `<path d="M120 112H316" stroke="#fff" stroke-opacity=".45" stroke-width="2"/><text x="215" y="144" text-anchor="middle" font-size="12" font-weight="700" letter-spacing="3" fill="#202530" opacity=".8" font-family="Arial">TACTICLIGHT TL-9</text></g>`;
      o += `<g data-act="pw" style="cursor:pointer"><rect x="${272 - 2}" y="104" width="38" height="16" rx="8" fill="${s.pw ? '#2a8f5f' : '#3b414e'}" stroke="#0e0f13" stroke-width="2"/><circle cx="${s.pw ? 300 : 282}" cy="112" r="6" fill="${s.pw ? '#7bf0b8' : '#8d94a6'}"/></g>`;
      if (s.open) o += `<path d="M312 118V162" stroke="#52c5ff" stroke-dasharray="3 3"/>`;
      return o + label(190, 262, 'Фонарик · модель TL-9', '#aeb8cc', 12);
    },
    // Пробник-прозвонка «ПР-1»: жёлтый корпус, динамик, красная кнопка, два щупа на проводах
    tester(s) {
      const on = !!s.buzz;
      let o = `<ellipse cx="190" cy="236" rx="120" ry="9" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><rect x="90" y="30" width="200" height="170" rx="24" fill="url(#ra-yl)" stroke="#6a4a00" stroke-width="2.5"/><rect x="104" y="44" width="172" height="46" rx="10" fill="#1c2b1f" stroke="#0e0f13" stroke-width="3"/><text x="190" y="74" text-anchor="middle" font-size="26" font-family="monospace" fill="${s.pw ? '#8cf59a' : '#2c4630'}">${s.pw ? (on ? 'ПИИИ' : '- - -') : '    '}</text></g>`;
      o += `<g transform="translate(190 140)"><circle r="34" fill="#17191f" stroke="#050607" stroke-width="3"/><circle r="30" fill="url(#ra-grille)"/>${on ? '<circle r="40" class="rp-wave" fill="none" stroke="#fff4a8" stroke-width="3"/><circle r="40" class="rp-wave w2" fill="none" stroke="#fff4a8" stroke-width="3"/>' : ''}</g>`;
      o += `<g data-act="pw" style="cursor:pointer"><circle cx="252" cy="172" r="18" fill="url(#ra-rd)" stroke="#5a0a14" stroke-width="3"/><circle cx="252" cy="172" r="12" fill="${s.pw ? '#ff9a9a' : '#cc3340'}" opacity=".9"/></g>`;
      o += label(150, 190, 'ПРОЗВОНКА ПР-1', '#5a3d00', 10) + `<path d="M140 200Q120 250 70 256" stroke="#d6313d" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M240 200Q260 250 310 256" stroke="#16181d" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M70 256L52 260" stroke="#d9dee8" stroke-width="4" stroke-linecap="round"/><path d="M310 256L328 260" stroke="#d9dee8" stroke-width="4" stroke-linecap="round"/>`;
      return o + screw(104, 186, s.open) + screw(276, 186, s.open) + screw(104, 44 + 0, true);
    },
    // USB-вентилятор «Бриз»: решётка, пятилопастная крыльчатка, подставка с выключателем
    fan(s) {
      let o = `<ellipse cx="190" cy="262" rx="100" ry="8" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><path d="M168 168H212L222 236H158Z" fill="url(#ra-plv)" stroke="#8f98a8"/><rect x="108" y="232" width="164" height="26" rx="13" fill="url(#ra-bk)" stroke="#050607"/></g>`;
      o += `<g filter="url(#ra-ds)"><circle cx="190" cy="100" r="84" fill="#202530" stroke="#0c0e12" stroke-width="4"/><circle cx="190" cy="100" r="72" fill="#10131a"/></g><g transform="translate(190 100)"><g class="rp-fan" data-s="${(s.speed || 0).toFixed(3)}" data-k="${s.k}">${fanBlades(5, 68, '#5ea8ff', '#1f4f8c')}</g><circle r="13" fill="url(#ra-mt)" stroke="#2c3340"/><text y="4" text-anchor="middle" font-size="9" font-weight="700" fill="#1f2530">БРИЗ</text></g>`;
      o += `<g fill="none" stroke="#c9d0de" stroke-opacity=".55" stroke-width="1.6"><circle cx="190" cy="100" r="80"/><circle cx="190" cy="100" r="60"/><circle cx="190" cy="100" r="40"/><circle cx="190" cy="100" r="20"/>${Array.from({ length: 12 }, (_, i) => `<path d="M190 100L${190 + 80 * Math.cos(i * Math.PI / 6)} ${100 + 80 * Math.sin(i * Math.PI / 6)}"/>`).join('')}</g>`;
      o += rocker(190, 245, s.pw, 38) + screw(126, 245, s.open) + screw(254, 245, s.open) + `<path d="M222 236Q300 244 330 200" stroke="#16181d" stroke-width="4" fill="none"/><rect x="322" y="188" width="24" height="16" rx="3" fill="url(#ra-mt)" stroke="#2c3340"/>`;
      return o + label(190, 274, 'USB-вентилятор «Бриз»', '#aeb8cc', 11);
    },
    // Ночник «Лунный-2»: розеточный, с полумесяцем и датчиком света
    night(s) {
      const b = s.b || 0, col = s.col || '#ffd166';
      let o = `<ellipse cx="190" cy="258" rx="90" ry="8" fill="#000" opacity=".3"/><g filter="url(#ra-ds)"><rect x="162" y="206" width="9" height="40" rx="2" fill="url(#ra-mt)"/><rect x="209" y="206" width="9" height="40" rx="2" fill="url(#ra-mt)"/><rect x="110" y="26" width="160" height="190" rx="34" fill="url(#ra-pl)" stroke="#8f98a8" stroke-width="2"/></g>`;
      o += `<rect x="120" y="36" width="140" height="170" rx="26" fill="none" stroke="#fff" stroke-opacity=".7"/>`;
      if (b > 0.04) o += `<circle cx="190" cy="100" r="${60 + 24 * b}" fill="${col}" opacity="${(0.5 * b).toFixed(2)}" filter="url(#ra-blur)" class="rp-glow" data-b="${b.toFixed(2)}"/>`;
      o += `<path d="M205 56A46 46 0 1 0 205 144A36 36 0 1 1 205 56Z" fill="${b > 0.04 ? col : '#c9ccd4'}" stroke="#7d8696" stroke-width="2.5" opacity="${b > 0.04 ? 1 : 0.9}"/><path d="M205 56A46 46 0 1 0 205 144A36 36 0 1 1 205 56Z" fill="url(#ra-sphere)" opacity=".5"/>`;
      o += `<g transform="translate(190 172)"><circle r="9" fill="#1a1d24" stroke="#7d8696" stroke-width="2"/><circle r="5" fill="${s.lightOn ? '#b88a3a' : '#5a4220'}"/></g>` + label(190, 196, 'ЛУННЫЙ-2', '#7d8696', 9);
      return o + rocker(246, 168, s.pw, 26) + screw(130, 52, s.open) + screw(250, 52, s.open);
    },
    // Блок питания 5 В: чёрный адаптер с вилкой, USB-портом и ЖК-окошком
    supply5(s) {
      const v = s.volts || 0;
      let o = `<ellipse cx="190" cy="258" rx="110" ry="8" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><rect x="168" y="206" width="9" height="42" rx="2" fill="url(#ra-mt)"/><rect x="204" y="206" width="9" height="42" rx="2" fill="url(#ra-mt)"/><rect x="84" y="46" width="212" height="164" rx="22" fill="url(#ra-bk)" stroke="#050607" stroke-width="3"/></g><rect x="92" y="52" width="196" height="6" rx="3" fill="#fff" opacity=".12"/>`;
      o += `<rect x="108" y="70" width="104" height="48" rx="6" fill="#1c2b1f" stroke="#0e0f13" stroke-width="3"/><text x="160" y="104" text-anchor="middle" font-size="28" font-family="monospace" fill="#8cf59a">${(s.pw ? Math.abs(v) : 0).toFixed(2).replace('.', ',')}</text><text x="204" y="112" text-anchor="end" font-size="11" font-family="monospace" fill="#8cf59a">В</text>`;
      o += `<g transform="translate(236 94)"><rect x="-28" y="-18" width="56" height="36" rx="4" fill="url(#ra-mt)" stroke="#2c3340"/><rect x="-22" y="-8" width="44" height="14" fill="#1b4f9c"/><rect x="-18" y="-5" width="36" height="3" fill="#d8b24a"/></g>`;
      o += `<circle cx="116" cy="140" r="5" fill="${s.pw ? '#4bd49a' : '#2a3a33'}" ${s.pw ? 'class="rp-glow" data-b="1"' : ''}/>` + label(190, 168, 'IN 12 V  →  OUT 5 V  1 A', '#8f9ab3', 10) + label(190, 190, 'ЗАРЯДНИК «ВОЛЬТ-5»', '#8f9ab3', 10);
      return o + rocker(256, 150, s.pw, 30) + screw(100, 62, s.open) + screw(280, 62, s.open) + screw(100, 196, s.open) + screw(280, 196, s.open);
    },
    // Термовентилятор «ТермоБриз TB-2»: белый корпус, большая решётка, выносной датчик на проводе
    thermofan(s) {
      let o = `<ellipse cx="170" cy="262" rx="130" ry="8" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><rect x="40" y="18" width="240" height="226" rx="34" fill="url(#ra-pl)" stroke="#8f98a8" stroke-width="2.5"/><circle cx="160" cy="124" r="88" fill="#cfd5e0" stroke="#8f98a8" stroke-width="3"/><circle cx="160" cy="124" r="80" fill="#12151c"/></g>`;
      o += `<g transform="translate(160 124)"><g class="rp-fan" data-s="${(s.speed || 0).toFixed(3)}" data-k="${s.k}">${fanBlades(7, 74, '#e9eef7', '#8f98a8')}</g><circle r="14" fill="url(#ra-mt)" stroke="#2c3340"/></g>`;
      o += `<g fill="none" stroke="#c9d0de" stroke-opacity=".5" stroke-width="1.5"><circle cx="160" cy="124" r="78"/><circle cx="160" cy="124" r="56"/><circle cx="160" cy="124" r="34"/>${Array.from({ length: 16 }, (_, i) => `<path d="M160 124L${160 + 78 * Math.cos(i * Math.PI / 8)} ${124 + 78 * Math.sin(i * Math.PI / 8)}"/>`).join('')}</g>`;
      o += rocker(236, 34, s.pw, 32) + label(100, 38, 'TB-2', '#7d8696', 11) + screw(56, 34, s.open) + screw(264, 228, s.open) + screw(56, 228, s.open);
      o += `<path d="M280 150Q320 170 330 214" stroke="#16181d" stroke-width="4" fill="none"/><g transform="translate(330 222)"><rect x="-7" y="-4" width="14" height="22" rx="6" fill="url(#ra-mt)" stroke="#2c3340"/><circle cy="20" r="6" fill="#d9772b" stroke="#6b3410"/></g><text x="330" y="262" text-anchor="middle" font-size="9" fill="#8f9ab3">датчик</text>`;
      return o + label(160, 270, 'ТермоБриз TB-2', '#aeb8cc', 11);
    },
  };

  function exterior(key, s) {
    const f = BODY[key]; if (!f) return '';
    return `<svg viewBox="0 0 380 280" class="rp-ext">${DEFS}<ellipse cx="190" cy="150" rx="190" ry="120" fill="#1a2238" opacity=".5"/>${f(s)}${tray(s.open)}</svg>`;
  }

  // ---------- печатная плата ----------
  // mask — цвет паяльной маски, name — маркировка платы
  const MASKS = { green: ['#1f7a45', '#0f4a28', '#3fae6c'], blue: ['#1f5fb0', '#0f3a78', '#5b97e0'], black: ['#2b2d38', '#14151b', '#6c7088'], red: ['#b3262d', '#6a1218', '#e8636a'], purple: ['#5d2f93', '#35195a', '#a67bd6'] };
  function pcbBase(maskKey, title, W, H) {
    const m = MASKS[maskKey] || MASKS.green;
    let o = `<defs><linearGradient id="ra-pcb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m[0]}"/><stop offset="1" stop-color="${m[1]}"/></linearGradient>
    <pattern id="ra-weave" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0L6 6M6 0L0 6" stroke="#000" stroke-opacity=".07"/></pattern>
    <radialGradient id="ra-pad" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff6d6"/><stop offset=".5" stop-color="#d9c27a"/><stop offset="1" stop-color="#8a7430"/></radialGradient>
    <radialGradient id="ra-solder" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fafafa"/><stop offset=".5" stop-color="#b6bcc6"/><stop offset="1" stop-color="#6a7180"/></radialGradient>
    <filter id="ra-pds" x="-30%" y="-30%" width="170%" height="170%"><feDropShadow dx="1" dy="3" stdDeviation="2.4" flood-color="#000" flood-opacity=".55"/></filter></defs>`;
    o += `<rect width="${W}" height="${H}" rx="18" fill="#0a0d12"/><rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="14" fill="url(#ra-pcb)" stroke="#000" stroke-opacity=".5" stroke-width="2"/><rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="14" fill="url(#ra-weave)"/>`;
    o += `<rect x="22" y="22" width="${W - 44}" height="${H - 44}" rx="8" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.4"/>`;
    [[30, 30], [W - 30, 30], [30, H - 30], [W - 30, H - 30]].forEach(([x, y]) => { o += `<circle cx="${x}" cy="${y}" r="13" fill="url(#ra-pad)" stroke="#6b5a22"/><circle cx="${x}" cy="${y}" r="7" fill="#05070a"/>`; });
    o += `<text x="${W / 2}" y="${H - 22}" text-anchor="middle" font-size="12" fill="#fff" opacity=".7" font-family="monospace" letter-spacing="2">${esc(title)}</text>`;
    o += `<g fill="#fff" opacity=".55" font-family="monospace" font-size="10"><text x="52" y="42">REV 2.1</text><text x="${W - 52}" y="42" text-anchor="end">EA-ELECTRONICS © 2026</text></g>`;
    o += `<g transform="translate(${W - 120} ${H - 54})" opacity=".6"><path d="M0 0H16V-12H34" stroke="#fff" stroke-width="1.5" fill="none"/><text x="40" y="-4" font-size="9" fill="#fff" font-family="monospace">CE · RoHS</text></g>`;
    return { svg: o, trace: m[2], mask: m[1] };
  }
  // дорожка с изломами под 45°, три слоя: тень маски, медь, блик
  function trace(A, B, lane, col, width) {
    const w = width || 6, dx = B.x - A.x, r = 10;
    let pts;
    if (Math.abs(dx) < 2) pts = [A, B];
    else { const y = lane; pts = [A, { x: A.x, y }, { x: B.x, y }, B]; }
    const d = 'M' + pts.map((p) => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L');
    // скругление/фаски: простой round join у штриха даёт близкий вид
    return `<path d="${d}" stroke="#000" stroke-opacity=".35" stroke-width="${w + 4}" fill="none" stroke-linejoin="round" stroke-linecap="round" transform="translate(1 2)"/><path d="${d}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" stroke="#fff" stroke-opacity=".28" stroke-width="1.4" fill="none" stroke-linejoin="round" stroke-linecap="round" transform="translate(-1 -1.5)"/>`;
  }
  const pad = (P, big) => `<g pointer-events="none"><circle cx="${P.x}" cy="${P.y}" r="${big ? 13 : 11}" fill="url(#ra-pad)" stroke="#6b5a22" stroke-width="1"/><circle cx="${P.x}" cy="${P.y}" r="4.6" fill="#05070a"/><ellipse cx="${P.x}" cy="${P.y - 3}" rx="8" ry="6" fill="url(#ra-solder)" opacity=".85"/><circle cx="${P.x}" cy="${P.y}" r="2.4" fill="#2b2f38"/></g>`;
  const silk = (p, ref, extra) => `<g pointer-events="none" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.6"><rect x="${p.x - 46}" y="${p.y - 30}" width="92" height="60" rx="6" stroke-dasharray="${extra || '0'}"/></g><text x="${p.x - 44}" y="${p.y - 34}" font-size="12" font-weight="700" fill="#fff" opacity=".9" font-family="monospace" pointer-events="none">${esc(ref)}</text>`;
  const tpad = (P, name) => `<g pointer-events="none"><circle cx="${P.x}" cy="${P.y}" r="14" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.6"/><circle cx="${P.x}" cy="${P.y}" r="9" fill="url(#ra-pad)" stroke="#6b5a22"/><text x="${P.x + 16}" y="${P.y - 12}" font-size="12" font-weight="700" fill="#ffe36a" font-family="monospace" stroke="#000" stroke-opacity=".6" stroke-width=".5">${esc(name)}</text></g>`;
  function connector(P, text, dir) {
    const dx = dir || 0;
    return `<g pointer-events="none"><path d="M${P.x} ${P.y}L${P.x} ${P.y + 34}" stroke="#d9a441" stroke-width="5" stroke-linecap="round"/><rect x="${P.x - 22}" y="${P.y + 30}" width="44" height="22" rx="3" fill="#f2f2ee" stroke="#9aa0ac"/><g fill="#1b1f26"><rect x="${P.x - 16}" y="${P.y + 36}" width="8" height="10"/><rect x="${P.x - 4}" y="${P.y + 36}" width="8" height="10"/><rect x="${P.x + 8}" y="${P.y + 36}" width="8" height="10"/></g><text x="${P.x}" y="${P.y + 66}" text-anchor="middle" font-size="10" fill="#fff" opacity=".9" font-family="monospace">${esc(text)}</text></g>`;
  }

  root.RepairArt = { exterior, pcbBase, trace, pad, silk, tpad, connector, DEFS, MASKS };
})(typeof window !== 'undefined' ? window : globalThis);
