/*
 * Единый мультиметр DT-830 · EA. Один и тот же рисунок и та же ручка на 20 положений везде:
 * в «Школе мультиметра», в Мастерской, в Лаборатории и на поле схем.
 *   MMMeter.svg({dial, text, unit, beep, redJack, blackJack, fuseOk, probes, attrs}) — строка SVG
 *   MMMeter.render({mode, dial, num, unit, beep, probes, attrs}) — для вызывающих, у которых режим V/A/R/diode/off
 *   MMMeter.parse(текст) → {value, kind}   MMMeter.modeOf(dialId) → 'V'|'A'|'R'|'diode'|'off'|null
 * Диапазоны настоящие: если ручка стоит на слишком малом пределе, на экране «1» (перегруз).
 */
(function (root) {
  'use strict';
  const M = (typeof module === 'object' && module.exports) ? require('./mm-model.js') : root.MMModel;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let uid = 0;
  const SEC = { off: '#6b7280', dcv: '#f5b301', acv: '#fb923c', ohm: '#a78bfa', diode: '#34d399', dca: '#38bdf8', a10: '#ef4444', hfe: '#94a3b8' };
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  const SP = { a: 'M3 0H17L15 3H5Z', b: 'M18 1L20 3V16L18 18L16 16V4Z', c: 'M18 20L20 22V35L18 37L16 35V23Z', d: 'M3 38H17L15 35H5Z', e: 'M2 20L4 22V35L2 37L0 35V22Z', f: 'M2 1L4 3V16L2 18L0 16V4Z', g: 'M3 19H17L15 17H5L3 19L5 21H15Z' };
  function lcd(text, on) {
    // 4 цифры; перебор «1» прижат влево
    const t = String(text || ''); let o = '';
    const toks = []; for (let i = 0; i < t.length; i++) { const c = t[i]; if (c === ',' || c === '.') { if (toks.length) toks[toks.length - 1].dp = true; } else toks.push({ c }); }
    const neg = toks.length && (toks[0].c === '−' || toks[0].c === '-'); if (neg) toks.shift();
    const over = t === '1', n = 4, start = over ? 0 : Math.max(0, n - toks.length);
    for (let i = 0; i < n; i++) {
      const tk = toks[i - start], x = 20 + i * 36; let segs = '';
      if (tk && /\d/.test(tk.c)) segs = SEG[+tk.c];
      o += `<g transform="translate(${x} 22) scale(1.05)">` + Object.keys(SP).map((k) => `<path d="${SP[k]}" fill="${segs.includes(k) ? '#1b2418' : 'rgba(27,36,24,.07)'}"/>`).join('') + (tk && tk.dp ? '<circle cx="23" cy="36" r="2.2" fill="#1b2418"/>' : '') + '</g>';
    }
    if (on && neg) o += '<rect x="6" y="38" width="12" height="4" fill="#1b2418"/>';
    return o;
  }
  const lbl = (d) => (d.kind === 'off' ? 'OFF' : d.kind === 'diode' ? '▶|' : d.kind === 'hfe' ? 'hFE' : d.label);

  // Выключенный прибор «смотрит» на игрока: глаза на экране, настроение зависит от хода урока.
  function face(mood) {
    const m = mood === 'happy' ? '<path d="M112 100Q130 114 148 100" stroke="#1b2418" stroke-width="4" fill="none" stroke-linecap="round"/>'
      : mood === 'oops' ? '<path d="M114 106Q130 96 146 106" stroke="#1b2418" stroke-width="4" fill="none" stroke-linecap="round"/>'
      : '<path d="M118 102H142" stroke="#1b2418" stroke-width="4" stroke-linecap="round"/>';
    const eye = (x) => mood === 'happy' ? `<path d="M${x - 9} 82Q${x} 68 ${x + 9} 82" stroke="#1b2418" stroke-width="5" fill="none" stroke-linecap="round"/>` : `<g class="mm-eye"><rect x="${x - 7}" y="66" width="14" height="22" rx="7" fill="#1b2418"/><circle cx="${x + 2}" cy="73" r="3" fill="#cdd8bf"/></g>`;
    return `<g opacity=".85">${eye(98)}${eye(162)}${m}</g>`;
  }
  const MODE = { off: 'off', dcv: 'V', acv: 'V', ohm: 'R', diode: 'diode', dca: 'A', a10: 'A', hfe: null };
  const modeOf = (id) => { const d = M.DIAL[id]; return d ? MODE[d.kind] : null; };
  const DEF = { V: 'DCV20', A: 'DCA200m', R: 'OHM2000', diode: 'DIODE', off: 'OFF' };
  const RANGES = { V: ['DCV200m', 'DCV20', 'DCV200', 'DCV600'], A: ['DCA200u', 'DCA2000u', 'DCA20m', 'DCA200m', 'DCA10A'], R: ['OHM200', 'OHM2000', 'OHM20k', 'OHM200k', 'OHM2000k'] };
  const baseMax = (id) => { const d = M.DIAL[id]; const k = d.unit === 'mV' ? 1e-3 : d.unit === 'µA' ? 1e-6 : d.unit === 'mA' ? 1e-3 : d.unit === 'kΩ' ? 1e3 : 1; return d.max * k; };
  // самый малый предел, на который помещается значение (как делает автодиапазон в дорогих приборах)
  function dialFor(mode, value) {
    const r = RANGES[mode]; if (!r) return DEF[mode] || 'OFF';
    if (!isFinite(value)) return DEF[mode];
    const v = Math.abs(value); for (const id of r) if (v < baseMax(id) * 0.9995) return id;
    return r[r.length - 1];
  }
  // «4,50 В» / «12,3 мА» / «1,2 кОм» → значение в базовых единицах
  function parse(text) {
    const t = String(text == null ? '' : text).trim(); const m = /^([−-]?\d+(?:[.,]\d+)?)\s*([a-zA-Zа-яА-ЯµμΩ]*)$/.exec(t); if (!m) return { value: NaN, kind: null };
    const u = m[2], n = parseFloat(m[1].replace('−', '-').replace(',', '.'));
    const pre = /^(мк|m|м|µ|μ|u|k|к|M|М)/.exec(u); let mult = 1;
    const base = u.replace(/^(мк|m|м|µ|μ|u|k|к|M|М)/, '');
    if (pre) { const p = pre[1]; mult = (p === 'm' || p === 'м') ? 1e-3 : (p === 'мк' || p === 'µ' || p === 'μ' || p === 'u') ? 1e-6 : (p === 'k' || p === 'к') ? 1e3 : 1e6; }
    // «м» как приставка только если дальше единица измерения; «Ом» без приставки
    if (/^(Ом|Ω|Ohm|ohm)$/.test(u) || /^(В|V|А|A)$/.test(u)) mult = 1;
    const kind = /(В|V)$/.test(u) ? 'V' : /(А|A)$/.test(u) ? 'A' : /(Ом|Ω)$/.test(u) ? 'R' : null;
    void base; return { value: n * mult, kind };
  }
  const cnt = (s) => (typeof s === 'string' ? s : '');

  function svg(o) {
    o = o || {}; const id = 'mmx' + (++uid);
    const dialId = M.DIAL[o.dial] ? o.dial : 'OFF', d = M.DIAL[dialId], on = d.kind !== 'off', cx = 130, cy = 262, R = 90, txt = on ? cnt(o.text) : '';
    const A = o.attrs || {};
    let dial = '', hot = '';
    M.DIALS.forEach((x) => {
      const a = (x.angle - 90) * Math.PI / 180, px = cx + R * Math.cos(a), py = cy + R * Math.sin(a), sel = x.id === dialId;
      const hostAttr = cnt(A[modeOf(x.id)]);
      dial += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="12.5" fill="${SEC[x.kind]}" opacity="${sel ? 0.95 : 0.28}"/><text x="${px.toFixed(1)}" y="${(py + 3).toFixed(1)}" text-anchor="middle" font-size="${lbl(x).length > 4 ? 6.4 : 8}" font-weight="800" fill="${sel ? '#101010' : '#f4f4f4'}" pointer-events="none">${esc(lbl(x))}</text>`;
      if (o.pulseDial === x.id) hot += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="17" fill="none" stroke="#38e8ff" stroke-width="3" class="mm-ring" pointer-events="none"/>`;
      hot += `<circle data-dial="${x.id}" ${hostAttr} cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="15" fill="transparent" style="cursor:pointer"><title>${esc(M.dialName(x.id))}</title></circle>`;
    });
    const jk = (jid, x, name, col) => {
      const cur = o.redJack === jid ? 'red' : o.blackJack === jid ? 'black' : '';
      return `<g data-jack="${jid}" style="cursor:pointer">${o.pulseJack === jid ? `<circle cx="${x}" cy="468" r="22" fill="none" stroke="#38e8ff" stroke-width="3" class="mm-ring"/>` : ''}<circle cx="${x}" cy="468" r="18" fill="#0d0f12" stroke="${col}" stroke-width="3"/><circle cx="${x}" cy="468" r="9" fill="#050607"/>${cur ? `<circle cx="${x}" cy="468" r="14" fill="${cur === 'red' ? '#e0353f' : '#2a2a30'}" stroke="#fff" stroke-width="1.5"/><circle cx="${x}" cy="468" r="5" fill="#d9d9d9"/>` : ''}<text x="${x}" y="498" text-anchor="middle" font-size="11" font-weight="800" fill="#f4f4f4">${name}</text></g>`;
    };
    const warn = o.fuseOk === false ? '<text x="130" y="95" text-anchor="middle" font-size="9" font-weight="800" fill="#b91c1c">ПРЕДОХРАНИТЕЛЬ СГОРЕЛ</text>' : '';
    const H = o.probes ? 560 : 520;
    const leads = o.probes ? '<path d="M208 486Q216 530 190 552" stroke="#d6283a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M130 486Q120 530 96 552" stroke="#1b1d22" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="190" cy="553" r="4" fill="#d6283a"/><circle cx="96" cy="553" r="4" fill="#1b1d22" stroke="#555"/>' : '';
    return `<svg viewBox="0 0 260 ${H}" class="mm-meter-svg instr mmeter" role="img" aria-label="Мультиметр DT-830"><defs><linearGradient id="${id}Y" x1="0" x2="1"><stop offset="0" stop-color="#f6c32a"/><stop offset=".5" stop-color="#ffd84d"/><stop offset="1" stop-color="#e0a900"/></linearGradient><linearGradient id="${id}L" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdd8bf"/><stop offset="1" stop-color="#a6b698"/></linearGradient><radialGradient id="${id}K" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#4b5058"/><stop offset="1" stop-color="#14171b"/></radialGradient></defs>
      <rect x="4" y="4" width="252" height="512" rx="28" fill="#15181c"/><rect x="12" y="12" width="236" height="496" rx="22" fill="url(#${id}Y)"/>
      <rect x="26" y="26" width="208" height="108" rx="10" fill="#1a1d21"/><rect x="34" y="34" width="192" height="92" rx="6" fill="url(#${id}L)"/>
      ${on ? '' : face(o.mood)}
      <g transform="translate(34 44)" opacity="${on ? 1 : 0.35}">${on ? lcd(txt, on) : ''}</g>
      <text x="40" y="52" font-size="8.5" font-weight="800" fill="#1b2418" opacity="${on ? 0.8 : 0.2}">${on ? (d.kind === 'acv' ? 'AC' : d.kind === 'dcv' || d.kind === 'dca' || d.kind === 'a10' ? 'DC' : '') : ''}</text>
      <text x="220" y="116" text-anchor="end" font-size="11" font-weight="800" fill="#1b2418" opacity="${on ? 0.85 : 0}">${esc(o.unit == null ? d.unit || '' : o.unit)}</text>
      ${o.beep && on ? '<text x="46" y="116" font-size="13" fill="#1b2418">)))</text>' : ''}${o.hold && on ? '<text x="40" y="116" font-size="9" font-weight="800" fill="#1b2418">HOLD</text>' : ''}${warn}
      <text x="130" y="148" text-anchor="middle" font-size="11" font-weight="900" fill="#1a1a1a" letter-spacing="2">DT-830 · EA</text>
      <circle cx="${cx}" cy="${cy}" r="116" fill="#15181c" opacity=".92"/>${dial}
      <g style="transition:transform .35s cubic-bezier(.3,1.4,.5,1);transform-origin:${cx}px ${cy}px;transform:rotate(${d.angle}deg)"><circle cx="${cx}" cy="${cy}" r="52" fill="url(#${id}K)" stroke="#05070a" stroke-width="3"/><path d="M${cx - 6} ${cy - 52}L${cx} ${cy - 84}L${cx + 6} ${cy - 52}Z" fill="#ffd84d" stroke="#6b5200" stroke-width="1.5"/><circle cx="${cx}" cy="${cy}" r="30" fill="none" stroke="#2c3138" stroke-width="2"/></g>${hot}
      ${jk('A10', 52, '10A', '#ef4444')}${jk('COM', 130, 'COM', '#9ca3af')}${jk('VOM', 208, 'VΩmA', '#ef4444')}
      <text x="130" y="436" text-anchor="middle" font-size="8.5" fill="#1a1a1a" font-weight="800">200mA · FUSED · MAX 600V</text>${leads}</svg>`;
  }

  // Адаптер для мест, где измерение считает своя логика: нужен режим (V/A/R/diode/off), текст показания и, по желанию, ручной предел.
  function render(o) {
    o = o || {}; const mode = o.mode || 'V', has = o.num !== undefined && o.num !== null && String(o.num) !== '';
    const p = has ? parse(String(o.num) + (o.unit ? ' ' + o.unit : '')) : { value: NaN };
    let dial = M.DIAL[o.dial] ? o.dial : null, text = '', unit;
    if (!dial) dial = mode === 'off' ? 'OFF' : (mode === 'diode' ? 'DIODE' : dialFor(mode, p.value));
    if (has && isFinite(p.value) && M.DIAL[dial].kind === 'acv' && !o.ac) p.value = 0; // в цепях постоянного тока переменное напряжение равно нулю
    if (has) {
      if (isFinite(p.value) && M.DIAL[dial].kind !== 'off') { const sh = M.show(dial, p.value); text = sh.text; unit = M.DIAL[dial].unit; }
      else { text = String(o.num); unit = o.unit; }
    }
    return svg({ dial, text, unit, beep: o.beep, hold: o.hold, probes: o.probes, attrs: o.attrs, redJack: 'VOM', blackJack: 'COM' });
  }

  const api = { svg, render, parse, modeOf, dialFor, DEF };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MMMeter = api;
})(typeof self !== 'undefined' ? self : this);
