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
  <radialGradient id="ra-disc3" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff7ad9"/><stop offset=".4" stop-color="#6ad7ff"/><stop offset=".7" stop-color="#ffe36a"/><stop offset="1" stop-color="#9a7bff"/></radialGradient>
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
    // Карманный радиоприёмник «Эфир-М»: деревянный корпус, динамик, шкала с подсветкой, антенна
    radio(s) {
      const lit = ((s.leds || {})[8] || 0) > 0.3, snd = !!s.buzz;
      let o = `<defs><linearGradient id="ra-wd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8692b"/><stop offset=".5" stop-color="#8a4b1e"/><stop offset="1" stop-color="#5a2f12"/></linearGradient></defs><ellipse cx="190" cy="246" rx="150" ry="9" fill="#000" opacity=".35"/>`;
      o += `<path d="M300 76L352 12" stroke="#cfd6e2" stroke-width="4" stroke-linecap="round"/><circle cx="352" cy="12" r="5" fill="#e8eef8" stroke="#6a7180"/><path d="M300 76L330 40" stroke="#9aa3b2" stroke-width="6" stroke-linecap="round"/>`;
      o += `<g filter="url(#ra-ds)"><rect x="46" y="70" width="288" height="164" rx="24" fill="url(#ra-wd)" stroke="#2a1608" stroke-width="3"/><rect x="54" y="78" width="272" height="148" rx="18" fill="none" stroke="#e0a468" stroke-opacity=".5" stroke-width="2"/></g>`;
      o += `<g transform="translate(112 152)"><circle r="54" fill="#1a1612" stroke="#0a0806" stroke-width="3"/><circle r="48" fill="url(#ra-grille)"/>${snd ? '<circle r="58" class="rp-wave" fill="none" stroke="#ffe39a" stroke-width="3"/><circle r="58" class="rp-wave w2" fill="none" stroke="#ffe39a" stroke-width="3"/>' : ''}</g>`;
      o += `<rect x="184" y="88" width="132" height="44" rx="8" fill="${lit ? '#f4d27a' : '#a79a74'}" stroke="#2a1608" stroke-width="3"/>${lit ? '<rect x="184" y="88" width="132" height="44" rx="8" fill="#ffd166" opacity=".45" filter="url(#ra-blur)" class="rp-glow" data-b="1"/>' : ''}`;
      for (let i = 0; i < 17; i++) o += `<path d="M${194 + i * 7} 124V${i % 4 ? 116 : 108}" stroke="#2a1608" stroke-width="1.4"/>`;
      o += `<text x="196" y="106" font-size="9" fill="#2a1608" font-family="monospace">FM 88 · 98 · 108</text><path d="M${s.pw ? 252 : 200} 90V130" stroke="#d6313d" stroke-width="3"/>`;
      o += `<circle cx="224" cy="180" r="19" fill="url(#ra-bk)" stroke="#050607" stroke-width="3"/><path d="M224 164V176" stroke="#fff" stroke-width="3"/><circle cx="282" cy="180" r="19" fill="url(#ra-bk)" stroke="#050607" stroke-width="3"/><path d="M282 164L288 174" stroke="#fff" stroke-width="3"/>`;
      o += label(224, 214, 'ГРОМКОСТЬ', '#f1d7b0', 8) + label(282, 214, 'НАСТРОЙКА', '#f1d7b0', 8) + label(254, 150, 'ЭФИР-М', '#f1d7b0', 11);
      return o + rocker(160, 78, s.pw, 30) + screw(64, 88, s.open) + screw(316, 216, s.open) + screw(64, 216, s.open) + label(190, 268, 'Радиоприёмник «Эфир-М»', '#aeb8cc', 11);
    },
    // Телевизор «Горизонт»: плоский экран на подставке, динамики, дежурный индикатор
    tv(s) {
      const bl = ((s.leds || {})[5] || 0), on = !!s.pw && bl > 0.3, stby = ((s.leds || {})[12] || 0) > 0.3, snd = !!s.buzz;
      let o = `<ellipse cx="190" cy="262" rx="120" ry="8" fill="#000" opacity=".35"/><path d="M150 236H230L244 254H136Z" fill="url(#ra-mt)" stroke="#2c3340"/><rect x="176" y="222" width="28" height="18" fill="url(#ra-mt)"/>`;
      o += `<g filter="url(#ra-ds)"><rect x="22" y="22" width="336" height="206" rx="14" fill="#14161c" stroke="#050607" stroke-width="3"/><rect x="36" y="34" width="308" height="162" rx="6" fill="${on ? '#101420' : '#07090d'}" stroke="#000" stroke-width="2"/></g>`;
      if (on) {
        const cols = ['#e8e8e8', '#e8d800', '#00c8d8', '#00c000', '#d800d8', '#d80000', '#0000d8'];
        o += cols.map((c, i) => `<rect x="${38 + i * 43.7}" y="36" width="43.7" height="104" fill="${c}"/>`).join('') + [['#0000d8', 0], ['#111', 1], ['#d800d8', 2], ['#111', 3], ['#00c8d8', 4], ['#111', 5], ['#e8e8e8', 6]].map(([c, i]) => `<rect x="${38 + i * 43.7}" y="140" width="43.7" height="16" fill="${c}"/>`).join('') + `<rect x="38" y="156" width="304" height="38" fill="#101420"/><text x="190" y="182" text-anchor="middle" font-size="22" font-weight="700" fill="#fff" font-family="Arial">ГОРИЗОНТ · CH 05</text><rect x="36" y="34" width="308" height="162" rx="6" fill="#fff" opacity="${(0.07 * bl).toFixed(2)}" class="rp-glow" data-b="${bl.toFixed(2)}"/>`;
      } else if (s.pw) o += `<g opacity=".07">${['#e8e8e8', '#e8d800', '#00c8d8', '#00c000', '#d800d8', '#d80000', '#0000d8'].map((c, i) => `<rect x="${38 + i * 43.7}" y="36" width="43.7" height="120" fill="${c}"/>`).join('')}</g><text x="190" y="120" text-anchor="middle" font-size="13" fill="#7d8696" opacity=".5" font-family="Arial">нет подсветки</text>`;
      o += `<path d="M36 34L150 34L70 196L36 196Z" fill="#fff" opacity=".05"/>`;
      o += `<circle cx="190" cy="212" r="5" fill="${stby ? '#4bd49a' : '#1d3a2c'}" ${stby ? 'class="rp-glow" data-b="1"' : ''}/>`;
      [[52, 0], [338, 0]].forEach(([x]) => { o += `<g transform="translate(${x} 212)">${Array.from({ length: 5 }, (_, i) => `<rect x="${i * 5 - 12}" y="-5" width="3" height="10" rx="1" fill="#2a2e38"/>`).join('')}${snd ? '<circle r="22" class="rp-wave" fill="none" stroke="#9fd0ff" stroke-width="2.5"/><circle r="22" class="rp-wave w2" fill="none" stroke="#9fd0ff" stroke-width="2.5"/>' : ''}</g>`; });
      return o + rocker(300, 212, s.pw, 26) + screw(34, 38, s.open) + screw(346, 38, s.open) + screw(34, 214, s.open) + screw(346, 214, s.open) + label(190, 276, 'Телевизор «Горизонт»', '#aeb8cc', 11);
    },
    // Кассетный плеер «Волна-М»: окошко кассеты с вращающимися бобинами, кнопки, провод наушников
    cassette(s) {
      const sp = s.speed || 0;
      let o = `<ellipse cx="190" cy="250" rx="110" ry="8" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><rect x="90" y="30" width="200" height="206" rx="22" fill="#2f6fc0" stroke="#10305a" stroke-width="3"/><rect x="104" y="44" width="172" height="104" rx="10" fill="#0d1018" stroke="#050607" stroke-width="3"/></g>`;
      o += `<rect x="114" y="54" width="152" height="84" rx="6" fill="#d8d2b8" stroke="#6a6450"/><rect x="132" y="108" width="116" height="22" rx="4" fill="#3a3626"/>`;
      [[150, 82], [230, 82]].forEach(([x, y]) => { o += `<g transform="translate(${x} ${y})"><circle r="19" fill="#2a2418"/><g class="rp-fan" data-s="${(sp * 0.9).toFixed(3)}" data-k="${s.k}"><circle r="12" fill="#e8e8e8"/>${[0, 60, 120, 180, 240, 300].map((a) => `<path transform="rotate(${a})" d="M0 0L0 -11" stroke="#444" stroke-width="3"/>`).join('')}</g><circle r="4" fill="#222"/></g>`; });
      o += label(190, 156, 'ВОЛНА-М', '#cfe3ff', 12);
      [['▶', 126], ['■', 160], ['⏩', 194], ['⏏', 228]].forEach(([t, x]) => { o += `<rect x="${x - 14}" y="168" width="28" height="22" rx="4" fill="#cfd6e2" stroke="#6a7180"/><text x="${x}" y="184" text-anchor="middle" font-size="12" fill="#222">${t}</text>`; });
      o += `<path d="M290 150Q340 150 350 210Q350 240 320 250" stroke="#16181d" stroke-width="4" fill="none"/><circle cx="318" cy="252" r="8" fill="#2a2d36" stroke="#000"/>` + (s.buzz ? '<circle cx="318" cy="252" r="14" class="rp-wave" fill="none" stroke="#9fd0ff" stroke-width="2.5"/><circle cx="318" cy="252" r="14" class="rp-wave w2" fill="none" stroke="#9fd0ff" stroke-width="2.5"/>' : '');
      return o + rocker(190, 212, s.pw, 34) + screw(106, 224, s.open) + screw(274, 224, s.open) + label(190, 274, 'Кассетный плеер «Волна-М»', '#aeb8cc', 11);
    },
    // Магнитофон «Весна-306»: два динамика, кассетная дека, шкала уровня
    tape(s) {
      const sp = s.speed || 0, lit = ((s.leds || {})[8] || 0) > 0.3;
      let o = `<ellipse cx="190" cy="252" rx="160" ry="9" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><rect x="30" y="60" width="320" height="180" rx="16" fill="#3a2a1c" stroke="#150d06" stroke-width="3"/><rect x="40" y="70" width="300" height="160" rx="10" fill="none" stroke="#a07040" stroke-opacity=".5" stroke-width="2"/></g><path d="M120 60V36Q190 20 260 36V60" stroke="#222" stroke-width="8" fill="none" stroke-linecap="round"/>`;
      [[80, 140], [300, 140]].forEach(([x, y]) => { o += `<g transform="translate(${x} ${y})"><circle r="38" fill="#14110d" stroke="#050403" stroke-width="3"/><circle r="32" fill="url(#ra-grille)"/><circle r="9" fill="#2a2418"/>${s.buzz ? '<circle r="44" class="rp-wave" fill="none" stroke="#ffe39a" stroke-width="3"/><circle r="44" class="rp-wave w2" fill="none" stroke="#ffe39a" stroke-width="3"/>' : ''}</g>`; });
      o += `<rect x="130" y="86" width="120" height="78" rx="6" fill="#0d1018" stroke="#050607" stroke-width="3"/><rect x="138" y="94" width="104" height="52" rx="4" fill="#d8d2b8"/>`;
      [[160, 118], [220, 118]].forEach(([x, y]) => { o += `<g transform="translate(${x} ${y})"><circle r="14" fill="#2a2418"/><g class="rp-fan" data-s="${(sp * 0.9).toFixed(3)}" data-k="${s.k}"><circle r="9" fill="#e8e8e8"/>${[0, 120, 240].map((a) => `<path transform="rotate(${a})" d="M0 0L0 -8" stroke="#444" stroke-width="3"/>`).join('')}</g></g>`; });
      o += `<circle cx="150" cy="156" r="5" fill="${lit ? '#ff4a4a' : '#4a1a1a'}" ${lit ? 'class="rp-glow" data-b="1"' : ''}/>` + label(190, 156, 'УРОВЕНЬ', '#bba480', 8) + label(190, 184, 'ВЕСНА-306', '#f1d7b0', 12);
      [['●', 120], ['▶', 150], ['■', 190], ['⏩', 230], ['⏏', 262]].forEach(([t, x]) => { o += `<rect x="${x - 13}" y="196" width="26" height="22" rx="4" fill="#cfd6e2" stroke="#6a7180"/><text x="${x}" y="212" text-anchor="middle" font-size="12" fill="${t === '●' ? '#c00' : '#222'}">${t}</text>`; });
      return o + rocker(316, 200, s.pw, 30) + screw(46, 76, s.open) + screw(334, 76, s.open) + screw(46, 224, s.open) + screw(334, 224, s.open) + label(190, 274, 'Магнитофон «Весна-306»', '#aeb8cc', 11);
    },
    // CD-плеер «Диск-1»: радужный диск в отсеке, ЖК-дисплей, кнопки
    cd(s) {
      const sp = s.speed || 0, laser = ((s.leds || {})[5] || 0) > 0.3;
      let o = `<ellipse cx="190" cy="252" rx="130" ry="9" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><rect x="60" y="30" width="260" height="210" rx="22" fill="#cfd4de" stroke="#6a7180" stroke-width="3"/><rect x="74" y="44" width="232" height="132" rx="14" fill="#10131a" stroke="#050607" stroke-width="3"/></g>`;
      o += `<defs><linearGradient id="ra-disc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ad0"/><stop offset=".3" stop-color="#7affd6"/><stop offset=".6" stop-color="#ffe27a"/><stop offset="1" stop-color="#7aa8ff"/></linearGradient></defs>`;
      o += `<g transform="translate(190 110)"><g class="rp-fan" data-s="${(sp * 0.8).toFixed(3)}" data-k="${s.k}"><circle r="56" fill="url(#ra-disc)" stroke="#8a90a0" stroke-width="2"/><circle r="22" fill="#d8dce6" opacity=".7"/>${[0, 90, 180, 270].map((a) => `<path transform="rotate(${a})" d="M0 0L0 -56" stroke="#fff" stroke-opacity=".35" stroke-width="6"/>`).join('')}<circle r="8" fill="#10131a"/></g>${laser ? '<circle cy="0" r="62" fill="none" stroke="#ff4a4a" stroke-width="2" opacity=".6" class="rp-glow" data-b="1"/><circle cx="0" cy="-30" r="5" fill="#ff4a4a" class="rp-glow" data-b="1"/>' : ''}</g>`;
      o += `<rect x="86" y="184" width="130" height="30" rx="5" fill="#1c2b1f" stroke="#0e0f13" stroke-width="3"/><text x="150" y="206" text-anchor="middle" font-size="18" font-family="monospace" fill="${s.pw ? '#8cf59a' : '#2c4630'}">${s.pw ? (sp > 0.2 ? '▶ 01  02:41' : 'NO DISC') : ''}</text>`;
      [[236], [262], [288]].forEach(([x], i) => { o += `<circle cx="${x}" cy="199" r="10" fill="#ecf0f6" stroke="#6a7180"/><text x="${x}" y="203" text-anchor="middle" font-size="10" fill="#222">${['▶', '■', '⏏'][i]}</text>`; });
      return o + (s.buzz ? '<circle cx="320" cy="140" r="14" class="rp-wave" fill="none" stroke="#9fd0ff" stroke-width="2.5"/>' : '') + rocker(100, 230, s.pw, 30) + screw(72, 50, s.open) + screw(308, 50, s.open) + screw(72, 226, s.open) + screw(308, 226, s.open) + label(190, 274, 'CD-плеер «Диск-1»', '#aeb8cc', 11);
    },
    // Игра «Тетрис»: серо-жёлтый корпус, ЖК-экран с падающими фигурами, крестовина и кнопки
    tetris(s) {
      const on = s.pw && ((s.leds || {})[5] || 0) > 0.3;
      let o = `<ellipse cx="190" cy="258" rx="110" ry="8" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><rect x="90" y="16" width="200" height="236" rx="22" fill="#d7d2b0" stroke="#7a7656" stroke-width="3"/><rect x="104" y="30" width="172" height="112" rx="10" fill="#3a3a3a" stroke="#1a1a1a" stroke-width="3"/></g>`;
      o += `<rect x="114" y="40" width="152" height="92" rx="4" fill="${on ? '#b8c99a' : '#7a8268'}"/>`;
      if (on) { [[130, 52, 1, 0], [130, 66, 1, 1], [144, 66, 1, 0], [158, 94, 1, 0], [172, 94, 1, 0], [172, 108, 1, 0], [186, 108, 1, 0]].forEach(([x, y]) => { o += `<rect x="${x}" y="${y}" width="12" height="12" fill="#2a3322"/>`; }); o += `<rect x="114" y="40" width="152" height="92" rx="4" fill="#fff" opacity=".06" class="rp-glow" data-b="1"/><text x="256" y="56" text-anchor="end" font-size="9" font-family="monospace" fill="#2a3322">SCORE 0420</text>`; }
      o += `<g transform="translate(142 190)"><rect x="-8" y="-24" width="16" height="48" rx="3" fill="#2a2a2a"/><rect x="-24" y="-8" width="48" height="16" rx="3" fill="#2a2a2a"/></g><circle cx="236" cy="200" r="14" fill="#c4232e" stroke="#5a0c12" stroke-width="2"/><circle cx="262" cy="180" r="14" fill="#c4232e" stroke="#5a0c12" stroke-width="2"/>`;
      o += `<g transform="translate(190 226)">${Array.from({ length: 5 }, (_, i) => `<rect x="${i * 6 - 12}" y="0" width="3" height="14" rx="1" fill="#7a7656"/>`).join('')}${s.buzz ? '<circle cy="8" r="22" class="rp-wave" fill="none" stroke="#7a7656" stroke-width="2.5"/>' : ''}</g>`;
      return o + rocker(130, 150, s.pw, 24) + screw(104, 36, s.open) + screw(276, 36, s.open) + screw(104, 238, s.open) + screw(276, 238, s.open) + label(190, 274, 'Тетрис «Электроника»', '#aeb8cc', 11);
    },
    // Игровой джойстик: чёрный корпус, стик, красная кнопка, индикатор, кабель
    joystick(s) {
      const lit = ((s.leds || {})[3] || 0) > 0.3;
      let o = `<ellipse cx="190" cy="248" rx="120" ry="9" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><path d="M60 196L90 96H290L320 196Q320 232 280 232H100Q60 232 60 196Z" fill="url(#ra-bk)" stroke="#050607" stroke-width="3"/><path d="M90 100H290" stroke="#fff" stroke-opacity=".2" stroke-width="2"/></g>`;
      o += `<g transform="translate(150 150)"><circle r="40" fill="#14161b" stroke="#000" stroke-width="3"/><circle r="30" fill="#1c1f26"/><g transform="rotate(${s.pw ? 8 : 0})"><rect x="-8" y="-82" width="16" height="84" rx="8" fill="#0e0f12" stroke="#000"/><circle cy="-84" r="16" fill="#2a2d36" stroke="#000" stroke-width="2"/><ellipse cy="-86" rx="8" ry="4" fill="#fff" opacity=".18"/></g></g>`;
      o += `<circle cx="258" cy="156" r="22" fill="#d6313d" stroke="#5a0c12" stroke-width="3"/><circle cx="252" cy="150" r="8" fill="#fff" opacity=".25"/>`;
      o += `<circle cx="258" cy="204" r="7" fill="${lit ? '#ff4a4a' : '#4a1a1a'}" ${lit ? 'class="rp-glow" data-b="1"' : ''}/>` + (s.buzz ? '<circle cx="258" cy="156" r="30" class="rp-wave" fill="none" stroke="#ffb3b3" stroke-width="3"/>' : '');
      o += `<path d="M190 232Q190 262 130 262" stroke="#16181d" stroke-width="5" fill="none"/>`;
      return o + rocker(98, 212, s.pw, 26) + screw(86, 118, s.open) + screw(294, 118, s.open) + screw(110, 224, s.open) + screw(270, 224, s.open) + label(190, 278, 'Игровой джойстик', '#aeb8cc', 11);
    },
    // Блендер «Вихрь»: основание с кнопкой, стеклянная ёмкость с вращающимся ножом и смузи
    blender(s) {
      const sp = s.speed || 0, lit = ((s.leds || {})[5] || 0) > 0.3;
      let o = `<ellipse cx="190" cy="262" rx="100" ry="8" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><path d="M120 16H260L280 168H100Z" fill="#cfe9ff" fill-opacity=".35" stroke="#9fc0e0" stroke-width="3"/><rect x="110" y="8" width="160" height="14" rx="6" fill="#2a2d36"/></g>`;
      o += `<path d="M106 ${sp > 0.2 ? 90 : 84}Q190 ${sp > 0.2 ? 104 : 84} 274 ${sp > 0.2 ? 90 : 84}L280 168H100Z" fill="#e0508a" opacity=".85"/>`;
      o += `<g transform="translate(190 160)"><g class="rp-fan" data-s="${(sp * 1.2).toFixed(3)}" data-k="${s.k}"><path d="M-40 -8L0 -2L40 -10L0 6Z" fill="#cfd6e2" stroke="#6a7180"/><path d="M-8 -32L-2 0L8 -30L2 0Z" fill="#cfd6e2" stroke="#6a7180"/></g></g>`;
      o += `<g filter="url(#ra-ds)"><path d="M92 168H288L308 250H72Z" fill="url(#ra-bk)" stroke="#050607" stroke-width="3"/></g>`;
      o += `<circle cx="190" cy="212" r="18" fill="#cfd6e2" stroke="#6a7180" stroke-width="3"/><path d="M190 198V212" stroke="#222" stroke-width="3"/><circle cx="130" cy="212" r="6" fill="${lit ? '#4bd49a' : '#1d3a2c'}" ${lit ? 'class="rp-glow" data-b="1"' : ''}/>`;
      return o + rocker(250, 212, s.pw, 30) + screw(100, 232, s.open) + screw(280, 232, s.open) + label(190, 276, 'Блендер «Вихрь»', '#aeb8cc', 11);
    },
    // Принтер «Струя»: корпус с лотком, лист бумаги выходит при печати, индикаторы
    printer(s) {
      const sp = s.speed || 0, rd = ((s.leds || {})[5] || 0) > 0.3, pp = ((s.leds || {})[7] || 0) > 0.3;
      let o = `<ellipse cx="190" cy="256" rx="150" ry="9" fill="#000" opacity=".35"/><rect x="100" y="14" width="180" height="60" fill="#f4f4f4" stroke="#aab" stroke-width="2"/>`;
      o += `<g filter="url(#ra-ds)"><rect x="40" y="70" width="300" height="140" rx="16" fill="#d4d8e0" stroke="#6a7180" stroke-width="3"/><rect x="60" y="86" width="260" height="38" rx="6" fill="#161a22" stroke="#050607" stroke-width="3"/></g>`;
      o += `<rect x="${s.pw && sp > 0.2 ? 110 : 120}" y="${s.pw && sp > 0.2 ? 112 : 124}" width="${s.pw && sp > 0.2 ? 160 : 140}" height="${s.pw && sp > 0.2 ? 100 : 12}" fill="#fff" stroke="#aab"/>${s.pw && sp > 0.2 ? [0, 1, 2, 3, 4].map((i) => `<path d="M122 ${126 + i * 14}H${240 - (i % 2) * 40}" stroke="#334" stroke-width="3"/>`).join('') : ''}`;
      o += `<g class="rp-fan" data-s="${(sp * 0.7).toFixed(3)}" data-k="${s.k}" transform="translate(96 150)"><circle r="12" fill="#2a2d36" stroke="#000"/><path d="M0 0L0 -10" stroke="#aaa" stroke-width="3"/></g>`;
      o += `<circle cx="70" cy="190" r="6" fill="${rd ? '#4bd49a' : '#1d3a2c'}" ${rd ? 'class="rp-glow" data-b="1"' : ''}/><circle cx="112" cy="190" r="6" fill="${pp ? '#ffc24a' : '#4a3a14'}" ${pp ? 'class="rp-glow" data-b="1"' : ''}/><text x="64" y="206" text-anchor="middle" font-size="8" fill="#3a4050">ГОТОВ</text><text x="112" y="206" text-anchor="middle" font-size="8" fill="#3a4050">БУМАГА</text>`;
      o += `<path d="M60 212L80 250H300L320 212Z" fill="#aab2c2" stroke="#6a7180" stroke-width="2"/>`;
      return o + rocker(298, 190, s.pw, 26) + screw(52, 82, s.open) + screw(328, 82, s.open) + screw(52, 200, s.open) + screw(328, 200, s.open) + label(190, 274, 'Принтер «Струя»', '#aeb8cc', 11);
    },
    // Монитор «Пиксель-24»: тонкая рамка, рабочий стол с окнами, индикаторы питания и сигнала
    monitor(s) {
      const bl = ((s.leds || {})[5] || 0), on = !!s.pw && bl > 0.3, pw = ((s.leds || {})[8] || 0) > 0.3, sg = ((s.leds || {})[12] || 0) > 0.3;
      let o = `<ellipse cx="190" cy="262" rx="110" ry="8" fill="#000" opacity=".35"/><path d="M160 226H220L236 250H144Z" fill="url(#ra-mt)" stroke="#2c3340"/><rect x="174" y="218" width="32" height="12" fill="url(#ra-mt)"/>`;
      o += `<g filter="url(#ra-ds)"><rect x="18" y="26" width="344" height="198" rx="10" fill="#0d0f14" stroke="#050607" stroke-width="3"/><rect x="28" y="34" width="324" height="170" rx="4" fill="${on ? '#1c3a6a' : '#06080c'}"/></g>`;
      if (on) o += `<rect x="28" y="34" width="324" height="170" rx="4" fill="url(#ra-disc2)"/><defs><linearGradient id="ra-disc2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a6ad8"/><stop offset="1" stop-color="#7a3ad8"/></linearGradient></defs><rect x="50" y="56" width="150" height="90" rx="5" fill="#eef2fa"/><rect x="50" y="56" width="150" height="14" rx="5" fill="#3a5a9a"/><rect x="214" y="80" width="110" height="70" rx="5" fill="#fff8e0"/><rect x="214" y="80" width="110" height="12" rx="5" fill="#d9a020"/><rect x="28" y="188" width="324" height="16" fill="#12151c"/><rect x="34" y="191" width="20" height="10" rx="2" fill="#4bd49a"/><rect x="28" y="34" width="324" height="170" rx="4" fill="#fff" opacity="${(0.06 * bl).toFixed(2)}" class="rp-glow" data-b="${bl.toFixed(2)}"/>`;
      else if (s.pw) o += `<text x="190" y="124" text-anchor="middle" font-size="14" fill="#7d8696" opacity=".55" font-family="Arial">${sg ? 'нет подсветки' : 'Нет сигнала'}</text><rect x="50" y="56" width="150" height="90" rx="5" fill="#eef2fa" opacity=".05"/>`;
      o += `<circle cx="150" cy="214" r="4" fill="${pw ? '#4bd49a' : '#1d3a2c'}" ${pw ? 'class="rp-glow" data-b="1"' : ''}/><circle cx="168" cy="214" r="4" fill="${sg ? '#4aa3ff' : '#14283a'}" ${sg ? 'class="rp-glow" data-b="1"' : ''}/>`;
      return o + rocker(322, 214, s.pw, 24) + screw(30, 38, s.open) + screw(350, 38, s.open) + screw(30, 212, s.open) + screw(350, 212, s.open) + label(190, 276, 'Монитор «Пиксель-24»', '#aeb8cc', 11);
    },
    // Наушники «Звук-2»: оголовье, два амбушюра, шнур с пультом
    headphones(s) {
      const bz = s.bz || {}, lit = ((s.leds || {})[6] || 0) > 0.3;
      const cup = (x, on) => `<g transform="translate(${x} 150)"><g filter="url(#ra-ds)"><rect x="-30" y="-46" width="60" height="92" rx="26" fill="url(#ra-bk)" stroke="#050607" stroke-width="3"/></g><ellipse cx="${x < 190 ? 14 : -14}" cy="0" rx="14" ry="34" fill="#3a3f4b" stroke="#000"/><circle cx="${x < 190 ? 14 : -14}" cy="0" r="8" fill="#0e1014"/>${on ? `<circle cx="${x < 190 ? 14 : -14}" cy="0" r="22" class="rp-wave" fill="none" stroke="#9fd0ff" stroke-width="3"/><circle cx="${x < 190 ? 14 : -14}" cy="0" r="22" class="rp-wave w2" fill="none" stroke="#9fd0ff" stroke-width="3"/>` : ''}</g>`;
      let o = `<ellipse cx="190" cy="262" rx="130" ry="8" fill="#000" opacity=".35"/><path d="M82 136Q82 34 190 34Q298 34 298 136" fill="none" stroke="#1b1e25" stroke-width="16" stroke-linecap="round"/><path d="M82 136Q82 42 190 42Q298 42 298 136" fill="none" stroke="#6a7180" stroke-width="3" opacity=".5"/>`;
      o += cup(78, !!bz[3]) + cup(302, !!bz[5]);
      o += `<circle cx="318" cy="112" r="5" fill="${lit ? '#4bd49a' : '#1d3a2c'}" ${lit ? 'class="rp-glow" data-b="1"' : ''}/>`;
      o += `<path d="M78 196Q78 244 150 240M302 196Q302 244 230 240" stroke="#16181d" stroke-width="4" fill="none"/><g filter="url(#ra-ds)"><rect x="150" y="226" width="80" height="32" rx="8" fill="url(#ra-bk)" stroke="#050607" stroke-width="2"/></g>`;
      return o + rocker(190, 242, s.pw, 40) + screw(66, 116, s.open) + screw(314, 116, s.open) + screw(66, 184, s.open) + screw(314, 184, s.open) + label(190, 278, 'Наушники «Звук-2»', '#aeb8cc', 11);
    },
    // Миксер «Взбивалка»: ручка с кнопкой, два венчика, миска
    mixer(s) {
      const sp = s.sp || {}, lit = ((s.leds || {})[6] || 0) > 0.3;
      const wh = (x, k) => `<g transform="translate(${x} 188)"><g class="rp-fan" data-s="${((sp[k] || 0) * 1.1).toFixed(3)}" data-k="${k}"><ellipse rx="16" ry="30" fill="none" stroke="#cfd6e2" stroke-width="3"/><ellipse rx="7" ry="30" fill="none" stroke="#cfd6e2" stroke-width="3"/><path d="M0 -30V30" stroke="#cfd6e2" stroke-width="3"/></g></g>`;
      let o = `<ellipse cx="190" cy="266" rx="120" ry="8" fill="#000" opacity=".35"/><path d="M70 214Q190 270 310 214L296 150H84Z" fill="#e8d6b0" stroke="#8a7440" stroke-width="3"/><path d="M84 156H296" stroke="#fff" stroke-opacity=".5" stroke-width="3"/>`;
      o += `<g filter="url(#ra-ds)"><path d="M110 40Q110 20 140 20H250Q270 20 270 44V112Q270 134 250 134H130Q110 134 110 112Z" fill="#e0508a" stroke="#7a1f48" stroke-width="3"/><rect x="236" y="-2" width="40" height="30" rx="14" fill="#c43f78" stroke="#7a1f48" stroke-width="3"/></g>`;
      o += `<rect x="150" y="134" width="12" height="20" fill="#9aa2b0"/><rect x="214" y="134" width="12" height="20" fill="#9aa2b0"/>` + wh(156, 3) + wh(220, 4);
      o += `<circle cx="136" cy="64" r="6" fill="${lit ? '#4bd49a' : '#1d3a2c'}" ${lit ? 'class="rp-glow" data-b="1"' : ''}/>`;
      return o + rocker(190, 78, s.pw, 38) + screw(122, 40, s.open) + screw(258, 40, s.open) + screw(122, 112, s.open) + screw(258, 112, s.open) + label(190, 282, 'Миксер «Взбивалка»', '#aeb8cc', 11);
    },
    // Электрочайник «Бульк»: колба с водой, носик, ручка, подставка; спираль нагревателя светится, идёт пар
    kettle(s) {
      const hot = ((s.leds || {})[4] || 0) > 0.3, lit = ((s.leds || {})[3] || 0) > 0.3;
      let o = `<ellipse cx="190" cy="262" rx="120" ry="8" fill="#000" opacity=".35"/><rect x="92" y="236" width="196" height="20" rx="8" fill="url(#ra-bk)" stroke="#050607" stroke-width="2"/>`;
      o += `<g filter="url(#ra-ds)"><path d="M108 232L124 70Q126 50 150 50H250Q274 50 276 70L292 232Z" fill="#dbe8f4" fill-opacity=".55" stroke="#8fa5bb" stroke-width="3"/><path d="M276 76L322 54L326 66L282 104Z" fill="#dbe8f4" fill-opacity=".55" stroke="#8fa5bb" stroke-width="3"/><path d="M110 78Q58 90 62 170Q64 210 110 214" fill="none" stroke="#1b1e25" stroke-width="12" stroke-linecap="round"/></g>`;
      o += `<path d="M118 150Q190 ${hot ? 138 : 150} 284 150L290 230H110Z" fill="#52a8ff" opacity=".55"/><path d="M122 214Q150 204 178 214T234 214T278 214" stroke="${hot ? '#ff8a3d' : '#7a8296'}" stroke-width="6" fill="none" ${hot ? 'class="rp-glow" data-b="1"' : ''} stroke-linecap="round"/>`;
      if (hot) o += [0, 1, 2].map((i) => `<path d="M${150 + i * 40} 40Q${142 + i * 40} 24 ${150 + i * 40} 8" stroke="#fff" stroke-width="4" fill="none" opacity=".5" class="rp-wave${i === 1 ? ' w2' : ''}"/>`).join('');
      o += `<circle cx="190" cy="246" r="4" fill="${lit ? '#ff4a4a' : '#4a1a1a'}" ${lit ? 'class="rp-glow" data-b="1"' : ''}/>`;
      return o + rocker(240, 246, s.pw, 34) + screw(130, 66, s.open) + screw(250, 66, s.open) + screw(112, 224, s.open) + screw(268, 224, s.open) + label(190, 278, 'Чайник «Бульк»', '#aeb8cc', 11);
    },
    // Кухонные весы «Грамм»: платформа, ЖК-дисплей с показанием, сигнал перегруза
    scales(s) {
      const lit = ((s.leds || {})[7] || 0) > 0.3, load = ((s.env || {})[3] || {}).pos, g = load === undefined ? 100 : Math.round(load * 500);
      let o = `<ellipse cx="190" cy="258" rx="140" ry="9" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><path d="M54 236L78 140H302L326 236Q326 250 308 250H72Q54 250 54 236Z" fill="url(#ra-pl)" stroke="#8a93a4" stroke-width="3"/><rect x="40" y="108" width="300" height="34" rx="10" fill="url(#ra-mt)" stroke="#5b6575" stroke-width="3"/></g>`;
      o += `<rect x="130" y="160" width="120" height="48" rx="6" fill="${lit ? '#b8c99a' : '#7a8268'}" stroke="#3a4030" stroke-width="2"/>` + (lit ? `<text x="190" y="196" text-anchor="middle" font-size="26" font-weight="700" fill="#2a3322" font-family="monospace">${g} г</text>` : '');
      o += `<circle cx="92" cy="186" r="9" fill="#c4232e" stroke="#5a0c12" stroke-width="2"/>${s.buzz ? '<circle cx="92" cy="186" r="20" class="rp-wave" fill="none" stroke="#ff8a8a" stroke-width="3"/>' : ''}<circle cx="288" cy="186" r="9" fill="#d9dde6" stroke="#6a7180"/>`;
      o += `<path d="M96 106Q96 70 190 66Q284 70 284 106Z" fill="#cfd6e2" stroke="#6a7180" stroke-width="3" opacity=".9"/>`;
      return o + rocker(190, 230, s.pw, 36) + screw(66, 226, s.open) + screw(314, 226, s.open) + screw(88, 148, s.open) + screw(292, 148, s.open) + label(190, 278, 'Весы «Грамм»', '#aeb8cc', 11);
    },
    // Будильник «Тик-Так»: круглый корпус, цифры дисплея, два звонка, подсветка
    clock(s) {
      const lit = ((s.leds || {})[4] || 0) > 0.3, bl = ((s.leds || {})[9] || 0) > 0.3, ring = !!(s.bz || {})[7];
      let o = `<ellipse cx="190" cy="266" rx="110" ry="8" fill="#000" opacity=".35"/><g transform="translate(0 ${ring ? 0 : 0})"><circle cx="124" cy="40" r="22" fill="#cfd6e2" stroke="#6a7180" stroke-width="3"/><circle cx="256" cy="40" r="22" fill="#cfd6e2" stroke="#6a7180" stroke-width="3"/>${ring ? '<circle cx="124" cy="40" r="34" class="rp-wave" fill="none" stroke="#ffd166" stroke-width="3"/><circle cx="256" cy="40" r="34" class="rp-wave" fill="none" stroke="#ffd166" stroke-width="3"/>' : ''}</g>`;
      o += `<g filter="url(#ra-ds)"><circle cx="190" cy="150" r="104" fill="#d4372f" stroke="#7a1410" stroke-width="4"/><circle cx="190" cy="150" r="86" fill="${bl ? '#26406a' : '#0d0f14'}" stroke="#050607" stroke-width="3"/></g>`;
      o += lit ? `<text x="190" y="166" text-anchor="middle" font-size="46" font-weight="700" fill="#ff5a4a" font-family="monospace" class="rp-glow" data-b="1" opacity=".9">12:34</text>` : '';
      o += `<circle cx="190" cy="196" r="5" fill="${ring ? '#ffd166' : '#4a3a14'}"/><rect x="154" y="248" width="14" height="14" fill="#7a1410"/><rect x="212" y="248" width="14" height="14" fill="#7a1410"/>`;
      return o + rocker(190, 124, s.pw, 36) + screw(120, 104, s.open) + screw(260, 104, s.open) + screw(120, 214, s.open) + screw(260, 214, s.open) + label(190, 280, 'Будильник «Тик-Так»', '#aeb8cc', 11);
    },
    // Аудиоколонка «Бум»: корпус с большим динамиком и пищалкой, индикатор питания
    speaker(s) {
      const lit = ((s.leds || {})[5] || 0) > 0.3, wf = !!(s.bz || {})[8], tw = !!(s.bz || {})[11];
      let o = `<ellipse cx="190" cy="266" rx="100" ry="8" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><rect x="104" y="12" width="172" height="248" rx="14" fill="url(#ra-bk)" stroke="#050607" stroke-width="3"/></g>`;
      o += `<circle cx="190" cy="68" r="28" fill="#0e1014" stroke="#3a3f4b" stroke-width="4"/><circle cx="190" cy="68" r="10" fill="#555c6b"/>${tw ? '<circle cx="190" cy="68" r="34" class="rp-wave" fill="none" stroke="#9fd0ff" stroke-width="3"/>' : ''}`;
      o += `<circle cx="190" cy="162" r="62" fill="#0e1014" stroke="#3a3f4b" stroke-width="5"/><circle cx="190" cy="162" r="44" fill="#1a1d24" stroke="#2c3340" stroke-width="3"/><circle cx="190" cy="162" r="14" fill="#555c6b"/>${wf ? '<circle cx="190" cy="162" r="66" class="rp-wave" fill="none" stroke="#9fd0ff" stroke-width="4"/><circle cx="190" cy="162" r="66" class="rp-wave w2" fill="none" stroke="#9fd0ff" stroke-width="4"/>' : ''}`;
      o += `<circle cx="256" cy="26" r="4" fill="${lit ? '#4aa3ff' : '#14283a'}" ${lit ? 'class="rp-glow" data-b="1"' : ''}/>`;
      return o + rocker(190, 240, s.pw, 36) + screw(118, 26, s.open) + screw(262, 26, s.open) + screw(118, 246, s.open) + screw(262, 246, s.open) + label(190, 278, 'Колонка «Бум»', '#aeb8cc', 11);
    },
    // Игровая приставка «Космо»: низкий корпус с лотком диска, решёткой вентилятора и индикаторами
    console(s) {
      const sp = s.sp || {}, on = ((s.leds || {})[5] || 0) > 0.3, pad = ((s.leds || {})[10] || 0) > 0.3;
      let o = `<ellipse cx="190" cy="250" rx="150" ry="9" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><path d="M36 96Q36 64 70 64H310Q344 64 344 96V190Q344 224 310 224H70Q36 224 36 190Z" fill="#e9edf5" stroke="#8a93a4" stroke-width="3"/><path d="M44 96Q44 70 70 70H310Q336 70 336 96" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/></g>`;
      o += `<g transform="translate(120 134)"><circle r="46" fill="#14161b" stroke="#000" stroke-width="3"/><g class="rp-fan" data-s="${((sp[13] || 0) * 0.8).toFixed(3)}" data-k="13"><circle r="38" fill="url(#ra-disc3)"/><circle r="9" fill="#14161b"/></g></g>`;
      o += `<g transform="translate(264 134)"><circle r="38" fill="#14161b" stroke="#000" stroke-width="3"/><g class="rp-fan" data-s="${((sp[15] || 0) * 1.2).toFixed(3)}" data-k="15">${[0, 1, 2, 3, 4].map((i) => `<path transform="rotate(${i * 72})" d="M0 0C10 -6 22 -22 6 -32C-4 -26 -4 -10 0 0Z" fill="#5b6575"/>`).join('')}</g></g>`;
      o += `<circle cx="70" cy="204" r="5" fill="${on ? '#52c5ff' : '#14283a'}" ${on ? 'class="rp-glow" data-b="1"' : ''}/><circle cx="90" cy="204" r="5" fill="${pad ? '#4bd49a' : '#1d3a2c'}" ${pad ? 'class="rp-glow" data-b="1"' : ''}/>${(s.bz || {})[8] ? '<circle cx="190" cy="204" r="16" class="rp-wave" fill="none" stroke="#9fd0ff" stroke-width="3"/>' : ''}`;
      return o + rocker(310, 204, s.pw, 28) + screw(52, 80, s.open) + screw(328, 80, s.open) + screw(52, 210, s.open) + screw(328, 210, s.open) + label(190, 270, 'Приставка «Космо»', '#aeb8cc', 11);
    },
    // 3D-принтер «Кубик»: рама, портал с соплом (светится при нагреве), стол, растущая деталь, вентилятор обдува
    printer3d(s) {
      const sp = s.sp || {}, hot = ((s.leds || {})[6] || 0) > 0.3, rd = ((s.leds || {})[8] || 0) > 0.3, run = !!s.pw && (sp[11] || 0) > 0.2;
      let o = `<ellipse cx="190" cy="262" rx="130" ry="8" fill="#000" opacity=".35"/><g filter="url(#ra-ds)"><rect x="70" y="30" width="240" height="214" rx="8" fill="none" stroke="#2b2f38" stroke-width="10"/><rect x="70" y="228" width="240" height="22" rx="4" fill="url(#ra-bk)" stroke="#050607" stroke-width="2"/></g>`;
      o += `<rect x="76" y="${run ? 70 : 78}" width="228" height="10" fill="#8f9ab3" stroke="#5b6575"/><g transform="translate(${run ? 220 : 160} ${run ? 92 : 96})"><rect x="-18" y="-12" width="36" height="26" rx="4" fill="#d6313d" stroke="#5a0c12" stroke-width="2"/><path d="M-5 14L0 26L5 14Z" fill="${hot ? '#ff8a3d' : '#8f9ab3'}" ${hot ? 'class="rp-glow" data-b="1"' : ''}/><g transform="translate(-26 2)"><g class="rp-fan" data-s="${((sp[16] || 0) * 1.4).toFixed(3)}" data-k="16"><circle r="9" fill="#14161b"/><path d="M0 0L0 -8M0 0L7 4M0 0L-7 4" stroke="#7a8296" stroke-width="3"/></g></g></g>`;
      o += `<rect x="130" y="${run ? 160 : 190}" width="120" height="${run ? 40 : 10}" rx="3" fill="#ffc24a" stroke="#a97800" stroke-width="2"/><path d="M130 200H250" stroke="#a97800" stroke-width="3"/><rect x="120" y="212" width="140" height="14" rx="3" fill="#2a3a5c" stroke="#111"/>`;
      o += `<circle cx="96" cy="48" r="5" fill="${rd ? '#ff4a4a' : '#4a1a1a'}" ${rd ? 'class="rp-glow" data-b="1"' : ''}/>`;
      return o + rocker(290, 214, s.pw, 26) + screw(62, 24, s.open) + screw(318, 24, s.open) + screw(62, 240, s.open) + screw(318, 240, s.open) + label(190, 280, '3D-принтер «Кубик»', '#aeb8cc', 11);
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
  // площадка без припоя: медное кольцо, пустое отверстие (вывод отпаян)
  const padBare = (P, hint) => `<g pointer-events="none"><circle cx="${P.x}" cy="${P.y}" r="11" fill="url(#ra-pad)" stroke="#6b5a22" stroke-width="1"/><circle cx="${P.x}" cy="${P.y}" r="4.6" fill="#05070a"/>${hint ? `<circle cx="${P.x}" cy="${P.y}" r="15" fill="none" stroke="#ffb84a" stroke-width="1.6" stroke-dasharray="3 3" opacity=".8"/>` : ''}</g>`;
  const pad = (P, big) => `<g pointer-events="none"><circle cx="${P.x}" cy="${P.y}" r="${big ? 13 : 11}" fill="url(#ra-pad)" stroke="#6b5a22" stroke-width="1"/><circle cx="${P.x}" cy="${P.y}" r="4.6" fill="#05070a"/><ellipse cx="${P.x}" cy="${P.y - 3}" rx="8" ry="6" fill="url(#ra-solder)" opacity=".85"/><circle cx="${P.x}" cy="${P.y}" r="2.4" fill="#2b2f38"/></g>`;
  const silk = (p, ref, extra) => `<g pointer-events="none" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.6"><rect x="${p.x - 46}" y="${p.y - 30}" width="92" height="60" rx="6" stroke-dasharray="${extra || '0'}"/></g><text x="${p.x - 44}" y="${p.y - 34}" font-size="12" font-weight="700" fill="#fff" opacity=".9" font-family="monospace" pointer-events="none">${esc(ref)}</text>`;
  const tpad = (P, name) => `<g pointer-events="none"><circle cx="${P.x}" cy="${P.y}" r="14" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.6"/><circle cx="${P.x}" cy="${P.y}" r="9" fill="url(#ra-pad)" stroke="#6b5a22"/><text x="${P.x + 16}" y="${P.y - 12}" font-size="12" font-weight="700" fill="#ffe36a" font-family="monospace" stroke="#000" stroke-opacity=".6" stroke-width=".5">${esc(name)}</text></g>`;
  function connector(P, text, dir) {
    const dx = dir || 0;
    return `<g pointer-events="none"><path d="M${P.x} ${P.y}L${P.x} ${P.y + 34}" stroke="#d9a441" stroke-width="5" stroke-linecap="round"/><rect x="${P.x - 22}" y="${P.y + 30}" width="44" height="22" rx="3" fill="#f2f2ee" stroke="#9aa0ac"/><g fill="#1b1f26"><rect x="${P.x - 16}" y="${P.y + 36}" width="8" height="10"/><rect x="${P.x - 4}" y="${P.y + 36}" width="8" height="10"/><rect x="${P.x + 8}" y="${P.y + 36}" width="8" height="10"/></g><text x="${P.x}" y="${P.y + 66}" text-anchor="middle" font-size="10" fill="#fff" opacity=".9" font-family="monospace">${esc(text)}</text></g>`;
  }

  root.RepairArt = { exterior, pcbBase, trace, pad, padBare, silk, tpad, connector, DEFS, MASKS };
})(typeof window !== 'undefined' ? window : globalThis);
