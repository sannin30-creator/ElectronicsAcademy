/*
 * Вид «Лист бумаги»: схема как в учебнике и на чертеже — чёрные линии на бумаге,
 * рамка и основная надпись по образцу ГОСТ, позиционные обозначения (GB1, R1, HL1…) и перечень элементов.
 */
(function (root) {
  'use strict';
  const S = root.Solver;
  const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const PRE = { battery: 'GB', switch: 'SA', resistor: 'R', motor: 'M', buzzer: 'HA', lamp: 'EL', led: 'HL', ground: '', pot: 'RP', ldr: 'RL', ntc: 'RK', voltmeter: 'PV', diode: 'VD', zener: 'VD', npn: 'VT', nmos: 'VT', capacitor: 'C', inductor: 'L', opamp: 'DA', timer555: 'DA', gate: 'DD', bar: 'HL', seg7: 'HG', relay: 'K', dff: 'DD', gen: 'G' };
  const SERIF = 'font-family="\'Times New Roman\',Georgia,serif" font-style="italic"';

  function ref(it) { const pre = PRE[it.type]; if (!pre) return ''; const n = (String(it.ref || '').match(/\d+/) || ['1'])[0]; return pre + n; }
  function val(it) {
    switch (it.type) {
      case 'battery': return it.value + ' В';
      case 'resistor': case 'lamp': return S.fmtR(it.value);
      case 'pot': return S.fmtR(it.value);
      case 'capacitor': return it.value + ' мкФ';
      case 'inductor': return it.value + ' мГн';
      case 'zener': return it.value + ' В';
      case 'motor': case 'relay': return it.value + ' В';
      default: return '';
    }
  }
  function name(it) { const t = S.TYPES[it.type]; return t ? t.name : it.type; }

  // схемный символ приложения (светлый на тёмном) → чёрный на бумаге
  function sym(s) {
    s = s.replace(/<circle[^>]*fill="url\(#gl-[^"]*"[^>]*\/>/g, '');
    return s.replace(/#([0-9a-fA-F]{6})\b/g, (m, h) => {
      const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16), lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (r > 190 && g < 175 && b < 190 && r - g > 50) return '#b3001b';
      return lum > 0.42 ? '#141414' : '#d4d4d0';
    });
  }

  function background(W, H, items) {
    const x1 = 34, y1 = 12, x2 = W - 12, y2 = H - 12, tw = 236, th = 54, tx = x2 - tw, ty = y2 - th;
    let g = `<defs><linearGradient id="ppr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbf9f2"/><stop offset="1" stop-color="#efeadc"/></linearGradient>
      <pattern id="pgrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#b9c4d4" stroke-opacity=".28" stroke-width=".6"/></pattern></defs>
      <rect width="${W}" height="${H}" fill="url(#ppr)"/><rect width="${W}" height="${H}" fill="url(#pgrid)"/>
      <rect x="6" y="6" width="${W - 12}" height="${H - 12}" fill="none" stroke="#8a8578" stroke-width=".8"/>
      <rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" fill="none" stroke="#111111" stroke-width="2"/>`;
    // основная надпись: роли слева, название по центру, лист и организация справа
    const ln = (a, b, c2, d) => `<path d="M${a} ${b}L${c2} ${d}" stroke="#111111" stroke-width="1"/>`;
    const xm = tx + 62, xr = tx + 176;
    g += `<rect x="${tx}" y="${ty}" width="${tw}" height="${th}" fill="#fbf9f2" stroke="#111111" stroke-width="2"/>` +
      ln(tx, ty + 18, xm, ty + 18) + ln(tx, ty + 36, xm, ty + 36) + ln(xm, ty, xm, y2) + ln(xr, ty, xr, y2) + ln(xr, ty + 27, x2, ty + 27) +
      `<text x="${tx + 31}" y="${ty + 12}" text-anchor="middle" font-size="7.5" ${SERIF}>Разраб.</text><text x="${tx + 31}" y="${ty + 30}" text-anchor="middle" font-size="7.5" ${SERIF}>Пров.</text><text x="${tx + 31}" y="${ty + 48}" text-anchor="middle" font-size="7.5" ${SERIF}>Утв.</text>` +
      `<text x="${(xm + xr) / 2}" y="${ty + 18}" text-anchor="middle" font-size="9" font-weight="700" ${SERIF}>Схема электрическая</text>` +
      `<text x="${(xm + xr) / 2}" y="${ty + 31}" text-anchor="middle" font-size="9" font-weight="700" ${SERIF}>принципиальная</text>` +
      `<text x="${(xm + xr) / 2}" y="${ty + 47}" text-anchor="middle" font-size="9.5" font-weight="700" ${SERIF}>Электроника Academy</text>` +
      `<text x="${(xr + x2) / 2}" y="${ty + 17}" text-anchor="middle" font-size="7.5" ${SERIF}>Лист 1</text><text x="${(xr + x2) / 2}" y="${ty + 44}" text-anchor="middle" font-size="7.5" ${SERIF}>Листов 1</text>`;
    // перечень элементов
    const list = items.filter((i) => PRE[i.type]).sort((a, b) => (PRE[a.type] + a.id).localeCompare(PRE[b.type] + b.id, 'ru', { numeric: true })).slice(0, 12);
    const lx = x1 + 6, lw = tx - lx - 6, cols = 4, cw = lw / cols;
    g += `<rect x="${x1}" y="${ty}" width="${tx - x1}" height="${th}" fill="none" stroke="#111111" stroke-width="1"/>` +
      `<text x="${lx}" y="${ty + 11}" font-size="8.5" font-weight="700" ${SERIF}>Перечень элементов</text>` + ln(x1, ty + 15, tx, ty + 15);
    list.forEach((it, k) => {
      const col = Math.floor(k / 3), row = k % 3, vv = val(it);
      g += `<text x="${lx + col * cw}" y="${ty + 27 + row * 11}" font-size="7.6" ${SERIF}><tspan font-weight="700">${esc(ref(it))}</tspan> ${esc(name(it).replace('Источник питания', 'Батарея'))}${vv ? ', ' + esc(vv) : ''}</text>`;
    });
    if (!items.length) g += `<text x="${lx}" y="${ty + 32}" font-size="8" fill="#777777" ${SERIF}>Здесь появится перечень деталей схемы</text>`;
    return g;
  }

  const api = { background, sym, ref, val, name };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Paper = api;
})(typeof window !== 'undefined' ? window : globalThis);
