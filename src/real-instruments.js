/*
 * Реалистичные измерительные приборы (векторные): цифровой мультиметр типа DT-830 и стрелочный вольтметр/амперметр.
 * multimeter({mode, num, unit, ...}) и analog({kind, value, max}) возвращают строку SVG.
 */
(function (root) {
  'use strict';
  const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  let uid = 0;

  // ---------- семисегментные цифры ----------
  const SEG = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', 'O': 'abcdef', 'L': 'def', 'E': 'afged', 'r': 'ge', ' ': '' };
  const SEGP = { a: [2, 0, 12, 3], b: [13, 2, 3, 11], c: [13, 15, 3, 11], d: [2, 25, 12, 3], e: [0, 15, 3, 11], f: [0, 2, 3, 11], g: [2, 12.5, 12, 3] };
  function digit(ch, x, y, k, col, ghost) {
    const on = SEG[ch] !== undefined ? SEG[ch] : '';
    let g = `<g transform="translate(${x} ${y}) scale(${k}) skewX(-7)">`;
    for (const s of 'abcdefg') {
      const [sx, sy, w, h] = SEGP[s], lit = on.includes(s);
      if (!lit && !ghost) continue;
      g += `<rect x="${sx}" y="${sy}" width="${w}" height="${h}" rx="1.3" fill="${lit ? col : '#33432c'}" opacity="${lit ? 1 : 0.1}"/>`;
    }
    return g + '</g>';
  }
  function display(num, x0, y0, k, col) {
    // num вроде "-4.50", "0.0", "OL": до 4 позиций; точка стоит после соответствующей цифры
    let chars = [], dot = -1;
    for (const ch of String(num)) { if (ch === '.' || ch === ',') dot = chars.length - 1; else chars.push(ch); }
    if (chars.length > 4) chars = chars.slice(0, 4);
    const pad = 4 - chars.length; chars = Array(pad).fill(' ').concat(chars); if (dot >= 0) dot += pad;
    const cw = 19 * k; let out = '';
    chars.forEach((ch, i) => {
      out += digit(ch, x0 + i * cw, y0, k, col, true);
      if (i === dot) out += `<circle cx="${(x0 + i * cw + 19.2 * k).toFixed(1)}" cy="${(y0 + 27.3 * k).toFixed(1)}" r="${(1.8 * k).toFixed(1)}" fill="${col}"/>`;
    });
    return out;
  }

  // ---------- цифровой мультиметр ----------
  // углы секторов поворотного переключателя (по часовой от «12 часов»)
  const SECT = { off: 0, V: 52, A: 128, R: -52, diode: -128 };
  function multimeter(o) {
    o = o || {};
    if (root.MMMeter) return root.MMMeter.render(o); // единый прибор DT-830 · EA

    const mode = o.mode || 'V', ang = SECT[mode] !== undefined ? SECT[mode] : 0, A = o.attrs || {}, id = 'mm' + (++uid);
    const num = o.num === undefined || o.num === null ? '' : String(o.num), unit = o.unit || '';
    const lcdOn = mode !== 'off';
    const sec = (key, label, sub, col, tx, ty) => `<g ${A[key] || ''} style="cursor:${A[key] ? 'pointer' : 'default'}"><circle cx="${tx}" cy="${ty}" r="17" fill="#000" fill-opacity="0"/><text x="${tx}" y="${ty}" text-anchor="middle" font-size="11" font-weight="800" fill="${col}" font-family="Arial,sans-serif">${label}</text><text x="${tx}" y="${ty + 10}" text-anchor="middle" font-size="6.2" fill="${col}" opacity=".85" font-family="Arial,sans-serif">${sub}</text></g>`;
    const ticks = Array.from({ length: 36 }, (_, i) => { const a = i * 10; return `<path transform="rotate(${a} 120 238)" d="M120 156V160" stroke="#777d8a" stroke-width="1"/>`; }).join('');
    const grip = Array.from({ length: 20 }, (_, i) => `<rect transform="rotate(${i * 18} 120 238)" x="118.2" y="193" width="3.6" height="8" rx="1.5" fill="#050608"/>`).join('');
    const probes = o.probes ? `<path d="M120 372Q120 392 150 398" stroke="#d6283a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M180 372Q196 388 214 398" stroke="#1b1d22" stroke-width="5" fill="none" stroke-linecap="round"/>` : '';
    return `<svg class="instr mmeter" viewBox="0 0 240 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Мультиметр">
<defs><linearGradient id="${id}y" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd84a"/><stop offset=".55" stop-color="#f1b81c"/><stop offset="1" stop-color="#cf9410"/></linearGradient>
<linearGradient id="${id}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lcdOn ? '#cfe2b8' : '#8c9a82'}"/><stop offset="1" stop-color="${lcdOn ? '#a9c295' : '#79866f'}"/></linearGradient>
<radialGradient id="${id}k" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#4a4f5b"/><stop offset=".6" stop-color="#1d2027"/><stop offset="1" stop-color="#0a0b0f"/></radialGradient>
<filter id="${id}s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-opacity=".45"/></filter></defs>
<g filter="url(#${id}s)"><rect x="4" y="4" width="232" height="392" rx="28" fill="#1b1d22"/><rect x="4" y="4" width="232" height="392" rx="28" fill="none" stroke="#3a3e48" stroke-width="2"/>
<path d="M14 30V370M226 30V370" stroke="#2a2d35" stroke-width="3" stroke-dasharray="3 7"/>
<rect x="16" y="14" width="208" height="372" rx="19" fill="url(#${id}y)" stroke="#7a5a0a" stroke-width="2"/></g>
<text x="120" y="34" text-anchor="middle" font-size="15" font-weight="900" font-style="italic" fill="#1b1d22" font-family="Arial,sans-serif">EA-830B</text>
<text x="120" y="44" text-anchor="middle" font-size="6.5" letter-spacing="1.5" fill="#5b4505" font-family="Arial,sans-serif">DIGITAL MULTIMETER</text>
<rect x="30" y="50" width="180" height="72" rx="9" fill="#14161b" stroke="#000" stroke-width="2"/>
<rect x="36" y="56" width="168" height="60" rx="5" fill="url(#${id}l)" stroke="#3a4a30" stroke-width="1"/>
<g font-family="Arial,sans-serif" font-size="7" font-weight="700" fill="#27331f" opacity="${lcdOn ? 0.9 : 0.15}"><text x="40" y="66">${mode === 'V' ? 'DC' : mode === 'A' ? 'DC' : ''}</text><text x="104" y="66">${o.hold ? 'HOLD' : 'AUTO'}</text>${o.beep ? '<path d="M165 59l-4 3v3l4 3zM168 61q3 3 0 6M171 60q5 5 0 8" fill="#27331f" stroke="#27331f" stroke-width="1"/>' : ''}<rect x="184" y="59" width="14" height="7" rx="1.5" fill="none" stroke="#27331f"/><rect x="198" y="61" width="2" height="3" fill="#27331f"/><rect x="185.5" y="60.5" width="9" height="4" fill="#27331f"/></g>
${lcdOn ? display(num === '' ? '' : num, 44, 70, 1.38, '#1c2716') : display('', 44, 70, 1.38, '#1c2716')}
<text x="196" y="106" text-anchor="end" font-size="13" font-weight="800" fill="#1c2716" opacity="${lcdOn ? 1 : 0}" font-family="Arial,sans-serif">${esc(unit)}</text>
<g ${A.hold || ''} style="cursor:${A.hold ? 'pointer' : 'default'}"><rect x="34" y="128" width="52" height="15" rx="6" fill="#1b1d22" stroke="#000"/><text x="60" y="139" text-anchor="middle" font-size="8" font-weight="700" fill="#ffd84a" font-family="Arial,sans-serif">HOLD</text></g>
<rect x="154" y="128" width="52" height="15" rx="6" fill="#1b1d22" stroke="#000"/><text x="180" y="139" text-anchor="middle" font-size="8" font-weight="700" fill="#ffd84a" font-family="Arial,sans-serif">RANGE</text>
<circle cx="120" cy="238" r="84" fill="#1b1d22" stroke="#000" stroke-width="2"/><circle cx="120" cy="238" r="81" fill="none" stroke="#3a3e48" stroke-width="1"/>${ticks}
${sec('off', 'OFF', '', '#e8eaf0', 120, 168)}${sec('V', 'V⎓', '', '#ffffff', 170, 200)}${sec('A', 'A⎓', '', '#ffd166', 170, 284)}${sec('R', 'Ω', '', '#7ee0a0', 70, 200)}${sec('diode', '▷| ))', '', '#ff9aa5', 70, 284)}
<circle cx="120" cy="238" r="50" fill="url(#${id}k)" stroke="#000" stroke-width="2"/>${grip}
<g transform="rotate(${ang} 120 238)"><path d="M114 194L120 176L126 194Z" fill="#fff" stroke="#999" stroke-width=".6"/><rect x="117.5" y="196" width="5" height="26" rx="2.5" fill="#fff"/></g>
<circle cx="120" cy="238" r="12" fill="url(#${id}k)" stroke="#2a2d35"/>
<g font-family="Arial,sans-serif" font-size="7.5" font-weight="800" text-anchor="middle"><text x="62" y="338" fill="#5b4505">10A</text><text x="120" y="338" fill="#1b1d22">VΩmA</text><text x="178" y="338" fill="#5b4505">COM</text></g>
<g><circle cx="62" cy="352" r="12" fill="#1b1d22" stroke="#d6283a" stroke-width="3"/><circle cx="62" cy="352" r="5" fill="#000"/><circle cx="120" cy="352" r="12" fill="#1b1d22" stroke="#d6283a" stroke-width="3"/><circle cx="120" cy="352" r="5" fill="#000"/><circle cx="178" cy="352" r="12" fill="#1b1d22" stroke="#e8eaf0" stroke-width="3"/><circle cx="178" cy="352" r="5" fill="#000"/></g>
<text x="120" y="378" text-anchor="middle" font-size="6" fill="#5b4505" font-family="Arial,sans-serif">CAT II 600V · MAX 10A · 200mA FUSED</text>${probes}</svg>`;
  }

  // ---------- стрелочный прибор ----------
  const NICE = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  const niceMax = (v) => NICE.find((n) => n >= Math.abs(v) * 1.05) || 1000;
  function dialShape(max, val, kind, cx, cy, R, k) {
    const a0 = -50, a1 = 50, to = (v) => a0 + (a1 - a0) * Math.max(0, Math.min(1.08, v / max)), pt = (a, r) => [cx + r * Math.sin(a * Math.PI / 180), cy - r * Math.cos(a * Math.PI / 180)];
    let t = '';
    for (let i = 0; i <= 50; i++) { const a = a0 + (a1 - a0) * i / 50, big = i % 10 === 0, mid = i % 5 === 0, [x1, y1] = pt(a, R), [x2, y2] = pt(a, R - (big ? 9 : mid ? 6 : 3.5)); t += `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="#15171c" stroke-width="${big ? 1.6 : 0.8}"/>`; }
    let nums = '';
    for (let i = 0; i <= 5; i++) { const [x, y] = pt(a0 + (a1 - a0) * i / 5, R - 17), v = max * i / 5; nums += `<text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="middle" font-size="${8 * k}" font-weight="700" fill="#15171c" font-family="Arial,sans-serif">${+v.toFixed(3)}</text>`; }
    const [rx1, ry1] = pt(a0 + (a1 - a0) * 0.85, R + 1), [rx2, ry2] = pt(a1, R + 1);
    const red = `<path d="M${rx1.toFixed(1)} ${ry1.toFixed(1)}A${R + 1} ${R + 1} 0 0 1 ${rx2.toFixed(1)} ${ry2.toFixed(1)}" stroke="#d6283a" stroke-width="3" fill="none"/>`;
    const arc = (() => { const [ax, ay] = pt(a0, R), [bx, by] = pt(a1, R); return `<path d="M${ax.toFixed(1)} ${ay.toFixed(1)}A${R} ${R} 0 0 1 ${bx.toFixed(1)} ${by.toFixed(1)}" stroke="#15171c" stroke-width="1.2" fill="none"/>`; })();
    const [nx, ny] = pt(to(Math.abs(val)), R - 4), [tx, ty] = pt(to(Math.abs(val)) + 180, 9);
    const needle = `<path d="M${tx.toFixed(1)} ${ty.toFixed(1)}L${nx.toFixed(1)} ${ny.toFixed(1)}" stroke="#b3001b" stroke-width="${1.6 * k}" stroke-linecap="round" class="ndl"/><circle cx="${cx}" cy="${cy}" r="${5 * k}" fill="#2a2d35" stroke="#000"/>`;
    return arc + red + t + nums + needle;
  }
  function analog(o) {
    o = o || {}; const kind = o.kind || 'V', val = Number(o.value) || 0, max = o.max || niceMax(val), unit = kind === 'A' ? 'A' : 'V';
    return `<svg class="instr analog" viewBox="0 0 170 150" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${kind === 'A' ? 'Амперметр' : 'Вольтметр'}">
<defs><linearGradient id="anb${kind}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3e48"/><stop offset="1" stop-color="#0d0e12"/></linearGradient><linearGradient id="and${kind}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf4"/><stop offset="1" stop-color="#e9e4d2"/></linearGradient>
<linearGradient id="ang${kind}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
<rect x="4" y="4" width="162" height="142" rx="12" fill="url(#anb${kind})" stroke="#000" stroke-width="2"/>
<rect x="14" y="14" width="142" height="122" rx="6" fill="url(#and${kind})" stroke="#555" stroke-width="1"/>
${dialShape(max, val, kind, 85, 118, 78, 1)}
<text x="85" y="94" text-anchor="middle" font-size="20" font-weight="900" fill="#15171c" font-family="Arial,sans-serif">${unit}</text>
<text x="85" y="106" text-anchor="middle" font-size="6.5" fill="#444" font-family="Arial,sans-serif">${kind === 'A' ? 'АМПЕРМЕТР · =' : 'ВОЛЬТМЕТР · ='} кл. 1,5</text>
<path d="M14 14H156V70Q85 40 14 80Z" fill="url(#ang${kind})"/>
<g fill="#8b93a1" stroke="#222"><circle cx="20" cy="20" r="2.6"/><circle cx="150" cy="20" r="2.6"/><circle cx="20" cy="130" r="2.6"/><circle cx="150" cy="130" r="2.6"/></g>
<circle cx="85" cy="140" r="3.2" fill="#b7bdc9" stroke="#333"/><path d="M83.5 139h3" stroke="#222"/></svg>`;
  }

  // мини-версия для детали на плате: в локальных координатах ±26×±22
  function analogMini(val) {
    const max = niceMax(val), cx = 0, cy = 16, R = 28, a0 = -50, a1 = 50, ang = a0 + (a1 - a0) * Math.min(1.08, Math.abs(val) / max);
    const pt = (a, r) => [(cx + r * Math.sin(a * Math.PI / 180)).toFixed(1), (cy - r * Math.cos(a * Math.PI / 180)).toFixed(1)];
    const ticks = Array.from({ length: 11 }, (_, i) => { const a = a0 + (a1 - a0) * i / 10, [x1, y1] = pt(a, R), [x2, y2] = pt(a, R - (i % 5 === 0 ? 5 : 3)); return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#15171c" stroke-width="${i % 5 === 0 ? 1.1 : .6}"/>`; }).join('');
    const [nx, ny] = pt(ang, R - 2);
    return `<g filter="url(#shd)"><rect x="-27" y="-23" width="54" height="46" rx="6" fill="#16181d" stroke="#000"/><rect x="-23" y="-19" width="46" height="38" rx="3" fill="#f4f0e0" stroke="#666" stroke-width=".6"/></g>${ticks}` +
      `<path d="M${pt(a0, R)[0]} ${pt(a0, R)[1]}A${R} ${R} 0 0 1 ${pt(a1, R)[0]} ${pt(a1, R)[1]}" stroke="#15171c" stroke-width=".8" fill="none"/>` +
      `<text x="0" y="-5" text-anchor="middle" font-size="12" font-weight="900" fill="#15171c" font-family="Arial,sans-serif">V</text>` +
      `<path d="M0 ${cy}L${nx} ${ny}" stroke="#b3001b" stroke-width="1.3" stroke-linecap="round" class="ndl"/><circle cx="0" cy="${cy}" r="2.6" fill="#2a2d35"/>` +
      `<path d="M-23-19H23V-4Q0-14-23-2Z" fill="#fff" opacity=".22"/>`;
  }

  // «4.50 В», «12.3 мА», «330 Ω», «∞», «—» → число для ЖК-экрана и единица
  const UNIT = { 'В': 'V', 'мВ': 'mV', 'кВ': 'kV', 'А': 'A', 'мА': 'mA', 'мкА': 'µA', 'нА': 'nA', 'Ω': 'Ω', 'Ом': 'Ω', 'кΩ': 'kΩ', 'кОм': 'kΩ', 'МΩ': 'MΩ', 'МОм': 'MΩ', 'мΩ': 'mΩ' };
  function fromText(t) {
    t = String(t === undefined || t === null ? '' : t).trim();
    if (/∞|обрыв|OL/i.test(t)) return { num: 'OL', unit: '' };
    const m = t.replace('−', '-').match(/^([-+]?\d+(?:[.,]\d+)?)\s*([^\d\s]*)/);
    if (!m) return { num: '', unit: '' };
    let n = parseFloat(m[1].replace(',', '.')); if (!isFinite(n)) return { num: '', unit: '' };
    const txt = Math.abs(n) >= 1000 ? String(Math.round(n)) : String(+n.toPrecision(4));
    return { num: txt, unit: UNIT[m[2]] !== undefined ? UNIT[m[2]] : m[2] };
  }
  const api = { fromText, multimeter, analog, analogMini, niceMax, display, SECT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Instruments = api;
})(typeof window !== 'undefined' ? window : globalThis);
