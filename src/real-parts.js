/*
 * Реальный вид: собственные векторные изображения деталей (градиенты, блики, маркировка).
 * Координаты локальные: выводы упираются в точки ±50 по X, как у схемных символов (см. LAYOUT в app.js).
 */
(function (root) {
  'use strict';
  const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const BAND = ['#151515', '#7a3b12', '#d62828', '#f77f00', '#f4d03f', '#2a9d4a', '#2f6fe4', '#8a4fd0', '#8c8c8c', '#fafafa'];
  const GOLD = '#d4af37', SILVER = '#c0c0c0';
  const LEDC = { red: '#e8333f', green: '#2fc46e', yellow: '#f2c230', blue: '#3d7cff', white: '#f3f3ea', orange: '#ff8a2b' };

  function bands(v) {
    v = Math.max(0.01, Number(v) || 0.01);
    let e = Math.floor(Math.log10(v)) - 1, m = Math.round(v / Math.pow(10, e));
    if (m >= 100) { m = Math.round(m / 10); e++; }
    e = Math.max(-2, Math.min(9, e));
    return [BAND[Math.min(9, Math.floor(m / 10))], BAND[m % 10], e === -1 ? GOLD : e === -2 ? SILVER : BAND[e], GOLD];
  }

  const defs = () => `
    <linearGradient id="rpLead" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f6fa"/><stop offset=".5" stop-color="#aeb5c2"/><stop offset="1" stop-color="#6e7686"/></linearGradient>
    <linearGradient id="rpBeige" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe7b9"/><stop offset=".45" stop-color="#e3c48c"/><stop offset="1" stop-color="#b48c58"/></linearGradient>
    <linearGradient id="rpBlack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4f5a"/><stop offset=".4" stop-color="#1b1e25"/><stop offset="1" stop-color="#090a0d"/></linearGradient>
    <linearGradient id="rpBlue" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6aa2ee"/><stop offset=".45" stop-color="#2b63c0"/><stop offset="1" stop-color="#143a7e"/></linearGradient>
    <linearGradient id="rpGlass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d79a" stop-opacity=".95"/><stop offset=".5" stop-color="#d89b4a" stop-opacity=".9"/><stop offset="1" stop-color="#8a5a24" stop-opacity=".95"/></linearGradient>
    <linearGradient id="rpBrass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a6a22"/><stop offset=".35" stop-color="#f4dc86"/><stop offset=".7" stop-color="#c89b2e"/><stop offset="1" stop-color="#6e5014"/></linearGradient>
    <linearGradient id="rpSteel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef1f6"/><stop offset=".45" stop-color="#aab2c0"/><stop offset="1" stop-color="#5f6776"/></linearGradient>
    <linearGradient id="rpRedB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a86"/><stop offset=".5" stop-color="#d12a3c"/><stop offset="1" stop-color="#7a1220"/></linearGradient>
    <linearGradient id="rpCu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd08a"/><stop offset=".5" stop-color="#d7842f"/><stop offset="1" stop-color="#7c4412"/></linearGradient>
    <linearGradient id="rpGreenB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ed38a"/><stop offset="1" stop-color="#1e7a46"/></linearGradient>`;

  const lead = (d) => `<path d="${d}" stroke="#4d5462" stroke-width="4.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" stroke="#cfd5e0" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" transform="translate(0 -.9)" stroke="#fff" stroke-opacity=".75" stroke-width="1" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const sh = (g) => `<g filter="url(#shd)">${g}</g>`;
  const PUFF = [0, 1, 2, 3].map((k) => `<circle class="fx-puff" data-k="${k}" cx="${(k % 2 ? 5 : -5)}" cy="-10" r="6" fill="#8b8f99" opacity="0"/>`).join('');
  const CHAR = PUFF + '<ellipse rx="19" ry="13" fill="#17110d" opacity=".85"/><path d="M-11-4l6 5-3 6M7-8l-4 8 6 4" stroke="#6b4426" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="-3" cy="2" r="2" fill="#ff6a2b" opacity=".85"/><g class="smoke" pointer-events="none"><circle cx="-5" cy="-14" r="3.2" fill="#c9c2bb"><animate attributeName="cy" from="-14" to="-48" dur="2.4s" begin="0s" repeatCount="indefinite"/><animate attributeName="r" from="2.5" to="8" dur="2.4s" begin="0s" repeatCount="indefinite"/><animate attributeName="opacity" from=".55" to="0" dur="2.4s" begin="0s" repeatCount="indefinite"/></circle><circle cx="3" cy="-14" r="3.2" fill="#c9c2bb"><animate attributeName="cy" from="-14" to="-48" dur="2.4s" begin="0.8s" repeatCount="indefinite"/><animate attributeName="r" from="2.5" to="8" dur="2.4s" begin="0.8s" repeatCount="indefinite"/><animate attributeName="opacity" from=".55" to="0" dur="2.4s" begin="0.8s" repeatCount="indefinite"/></circle><circle cx="-1" cy="-14" r="3.2" fill="#c9c2bb"><animate attributeName="cy" from="-14" to="-48" dur="2.4s" begin="1.6s" repeatCount="indefinite"/><animate attributeName="r" from="2.5" to="8" dur="2.4s" begin="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" from=".55" to="0" dur="2.4s" begin="1.6s" repeatCount="indefinite"/></circle></g>';


  // микросхема в корпусе DIP: чёрный корпус с ключом-выемкой, маркировка, серебристые ножки до выводов
  function chip(box, legs, title, sub, subCol, edge, burnt, flip) {
    const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2;
    const lg = legs.map(([px, py]) => {
      const horiz = px <= x0 || px >= x1; const bx = px <= x0 ? x0 : px >= x1 ? x1 : px, by = py <= y0 ? y0 : py >= y1 ? y1 : py;
      return lead(`M${px} ${py}L${horiz ? bx : px} ${horiz ? py : by}`);
    }).join('');
    return lg + `<g filter="url(#shd)"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="3" fill="url(#rpBlack)" stroke="${edge || '#06070a'}" stroke-width="${edge ? 2.5 : 1.2}"/>` +
      `<path d="M${cx - 6} ${y0}A6 6 0 0 0 ${cx + 6} ${y0}" fill="#0b0d12" stroke="#2a2f3a" stroke-width=".8"/><circle cx="${x0 + 6}" cy="${y0 + 7}" r="2.3" fill="#3a3f4b"/>` +
      `<path d="M${x0 + 3} ${y0 + 2}H${x1 - 3}" stroke="#fff" stroke-opacity=".18" stroke-width="1.4"/></g>` +
      `<g transform="translate(${cx} ${cy0(y0, y1)})${flip ? ' scale(-1,1)' : ''}"><text y="-2" fill="#dfe4ee" font-size="9.5" font-weight="700" text-anchor="middle" font-family="Arial,sans-serif">${title}</text>` +
      `<text y="11" fill="${subCol}" font-size="7.5" font-weight="700" text-anchor="middle" font-family="Arial,sans-serif">${sub}</text></g>` + (burnt || '');
  }
  const cy0 = (a, b) => (a + b) / 2;
  function symbol(it, c) {
    const flip = !!it.flip, burnt = c && c.burnt ? CHAR : '';
    const T = (x, y, str, size, fill, anchor, rot) => `<g transform="translate(${x} ${y})${flip ? ' scale(-1,1)' : ''}${rot ? ' rotate(' + rot + ')' : ''}"><text fill="${fill || '#fff'}" font-size="${size || 9}" font-weight="700" text-anchor="${anchor || 'middle'}" font-family="Arial,sans-serif">${str}</text></g>`;
    switch (it.type) {
      case 'opamp': {
        const sat = c && c.sat;
        return chip([-26, -24, 26, 24], [[-50, -14], [-50, 14], [50, 0]], 'LM358', esc('±' + it.value + ' В'), '#8fa1bd', sat ? '#ffb454' : null, burnt, flip) + T(-19, -8, '+', 11, '#7dffb0') + T(-19, 19, '−', 11, '#ff9aa5');
      }
      case 'timer555': {
        const on = c && c.on, dead = c && !c.active;
        return chip([-26, -22, 26, 22], [[0, -30], [0, 30], [-50, -14], [-50, 14], [50, 14], [50, -14]], 'NE555', dead ? 'нет питания' : on ? 'выход: 1' : 'выход: 0', dead ? '#8fa1bd' : on ? '#7dffb0' : '#ff9aa5', on ? '#4bd49a' : null, burnt, flip);
      }
      case 'gate': {
        const k = it.kind || 'nand', code = { and: '74HC08', or: '74HC32', nand: '74HC00', nor: '74HC02', xor: '74HC86', not: '74HC04' }[k], hi = c && c.q;
        const legs = k === 'not' ? [[-50, 0], [50, 0]] : [[-50, -14], [-50, 14], [50, 0]];
        return chip([-24, -20, 24, 20], legs, code, (root.Solver && root.Solver.GATE_KINDS ? root.Solver.GATE_KINDS[k] : k) + ' → ' + (hi ? '1' : '0'), hi ? '#7dffb0' : '#8fa1bd', hi ? '#4bd49a' : null, burnt, flip);
      }
      case 'dff': {
        const q = c && c.q;
        return chip([-24, -22, 24, 22], [[-50, -14], [-50, 14], [50, -14], [50, 14]], '74HC74', 'Q = ' + (q ? '1' : '0'), q ? '#7dffb0' : '#8fa1bd', q ? '#4bd49a' : null, burnt, flip);
      }
      case 'voltmeter': {
        const val = c ? Math.abs(c.v) : 0, I = root.Instruments;
        return lead('M-50 0H-26').replace(/#4d5462/, '#7a1020').replace(/#cfd5e0/, '#e0353f') + lead('M26 0H50').replace(/#4d5462/, '#000').replace(/#cfd5e0/, '#3a404c') +
          (I ? I.analogMini(val) : '') + T(0, 36, root.Solver ? esc(root.Solver.fmtV(val)) : '', 9, '#fff') + T(-20, 18, '+', 8, '#e0353f') + T(20, 18, '−', 9, '#cfd5e0');
      }
      case 'resistor': {
        const bd = bands(it.value), heat = c && c.power ? Math.max(0, Math.min(1, (c.power - 0.08) / 0.15)) : 0;
        const body = 'M-17-6.5C-22-6.5-26-5-26-3.2V3.2C-26 5-22 6.5-17 6.5H17C22 6.5 26 5 26 3.2V-3.2C26-5 22-6.5 17-6.5Z';
        return lead('M-50 0H-24M24 0H50') + sh(`<path d="${body}" fill="url(#rpBeige)" stroke="#7d5c36" stroke-width="1"/>` +
          [-14, -8, -2].map((x, i) => `<rect x="${x}" y="-6.3" width="3.6" height="12.6" fill="${bd[i]}"/>`).join('') + `<rect x="11" y="-6.3" width="3.6" height="12.6" fill="${bd[3]}"/>` +
          `<path d="M-22-4.6Q0-6.6 22-4.6" stroke="#fff" stroke-opacity=".55" stroke-width="1.6" fill="none" stroke-linecap="round"/>`) +
          (c && c.burnt ? CHAR : (heat > 0.05 ? `<ellipse rx="29" ry="11" fill="#ff5a2b" opacity="${(0.15 + 0.5 * heat).toFixed(2)}"/>` : ''));
      }
      case 'battery': {
        const v = Number(it.value) || 9, big = v >= 6;
        if (big) { // батарейка «Крона» 9 В
          return lead('M-50 0H-34M34 0H50') + sh(`<rect x="-34" y="-17" width="68" height="34" rx="5" fill="url(#rpBlack)" stroke="#06070a"/><rect x="-34" y="-17" width="46" height="34" rx="5" fill="url(#rpGreenB)" opacity="0"/>` +
            `<rect x="-30" y="-13" width="50" height="26" rx="3" fill="#f4f5f7"/><rect x="-30" y="-13" width="50" height="7" rx="3" fill="#d12a3c"/>` +
            `<circle cx="-40" cy="-6" r="4" fill="url(#rpSteel)" stroke="#59606e"/><circle cx="-40" cy="6" r="3" fill="url(#rpSteel)" stroke="#59606e" opacity="0"/>` +
            `<rect x="20" y="-9" width="14" height="18" rx="2" fill="url(#rpSteel)" stroke="#59606e"/><circle cx="27" cy="-3.5" r="3.2" fill="#777f8e"/><circle cx="27" cy="4.5" r="3.2" fill="#777f8e"/>`) +
            T(-6, 6, esc(v + ' В'), 11, '#1b1e25') + T(-6, -7.5, 'ALKALINE', 5.5, '#fff') + T(-23, 9, '+', 9, '#d12a3c') + T(40, 14, '−', 10, '#9fb3d3');
        }
        return lead('M-50 0H-34M34 0H50') + sh(`<rect x="-34" y="-12" width="68" height="24" rx="6" fill="url(#rpBlack)"/><rect x="-30" y="-12" width="60" height="24" rx="6" fill="url(#rpBrass)"/><rect x="-6" y="-12" width="36" height="24" rx="6" fill="#1b1e25"/>` +
          `<rect x="-38" y="-5" width="6" height="10" rx="2" fill="url(#rpSteel)"/><rect x="30" y="-4" width="5" height="8" fill="#59606e"/>`) + T(12, 4, esc(v + ' В'), 11, '#f4dc86') + T(-18, 4, '+', 12, '#3a2a06');
      }
      case 'switch': {
        const on = !!it.on;
        return lead('M-50 0H-26M26 0H50') + sh(`<rect x="-28" y="-14" width="56" height="28" rx="5" fill="url(#rpBlack)" stroke="#06070a"/><rect x="-22" y="-8" width="44" height="16" rx="3" fill="#0b0d12"/>` +
          `<rect x="${on ? 2 : -20}" y="-10" width="20" height="20" rx="3" fill="url(#rpRedB)" stroke="#5a0f1a"/><path d="M${on ? 8 : -14} -6V6M${on ? 12 : -10} -6V6M${on ? 16 : -6} -6V6" stroke="#ffb0b8" stroke-opacity=".6"/>` +
          `<circle cx="-24" cy="0" r="3" fill="url(#rpBrass)"/><circle cx="24" cy="0" r="3" fill="url(#rpBrass)"/>`) + T(-11, 24, 'OFF', 7, on ? '#7f8aa0' : '#ffd166') + T(11, 24, 'ON', 7, on ? '#7ed99a' : '#7f8aa0');
      }
      case 'lamp': {
        const b = c ? c.brightness : 0, on = b > 0.02, k = Math.min(1, Math.sqrt(b));
        return lead('M-50 0H-22Q-12 0 -9 18M50 0H22Q12 0 9 18') + (on ? `<circle class="fx-glow" data-flick="1" data-o="${Math.min(1, 0.4 + k).toFixed(2)}" cy="-6" r="${28 + 16 * k}" fill="url(#gl-lamp)" opacity="${Math.min(1, 0.4 + k)}"/><circle class="fx-glow" data-o="${(0.18 * k).toFixed(2)}" cy="-6" r="${64 + 30 * k}" fill="url(#gl-lamp)" opacity="${(0.18 * k).toFixed(2)}"/>` : '') +
          sh(`<rect x="-10" y="12" width="20" height="14" rx="3" fill="url(#rpBrass)" stroke="#6e5014"/><path d="M-10 16H10M-10 20H10M-10 24H10" stroke="#6e5014" stroke-width="1"/><path d="M-8 26H8L5 30H-5Z" fill="#555c6a"/>` +
            `<path d="M-6 12Q-9 8 -11 2A17 17 0 1 1 11 2Q9 8 6 12Z" fill="${on ? '#fff6cf' : '#e6f0f7'}" fill-opacity="${on ? 0.96 : 0.5}" stroke="#a9bccd" stroke-width="1.4"/>`) +
          `<path d="M-4 12V2M4 12V2" stroke="#6f7787" stroke-width="1.3"/><path class="${on ? 'fx-fil' : ''}" d="M-4 2Q-5-6-2.5-2T0-2T2.5-2T4 2" stroke="${on ? '#ff9f1c' : '#7b8191'}" stroke-width="${on ? 2.2 : 1.4}" fill="none" stroke-linecap="round"/>` +
          `<path d="M-11-12Q-8-19 0-20" stroke="#fff" stroke-width="2" fill="none" opacity=".75" stroke-linecap="round"/>` + (c && c.burnt ? CHAR : '');
      }
      case 'led': {
        const col = it.color || 'red', h = LEDC[col] || LEDC.red, on = c && c.on, br = c && c.brightness !== undefined ? c.brightness : 1;
        const dome = on ? h : '#7d8493', op = on ? 0.97 : 0.62;
        return (on ? `<circle class="fx-glow" data-b="${br.toFixed(2)}" data-o="${(0.45 + 0.55 * br).toFixed(2)}" cy="-8" r="${30 + 16 * br}" fill="url(#gl-${col})" opacity="${0.45 + 0.55 * br}"/><circle class="fx-glow" data-o="${(0.2 * br).toFixed(2)}" cy="-8" r="${62 + 24 * br}" fill="url(#gl-${col})" opacity="${(0.2 * br).toFixed(2)}"/>` : '') +
          lead('M-50 0H-8Q-7 0-7 4V12M50 0H8Q7 0 7 4V12') +
          sh(`<path d="M-13 10V-6A13 15 0 0 1 13-6V10Z" fill="${dome}" fill-opacity="${op}" stroke="${on ? '#fff' : '#555c6a'}" stroke-opacity=".5"/><rect x="-15" y="10" width="30" height="4.5" rx="1.5" fill="${on ? h : '#69707f'}" fill-opacity=".9" stroke="#444b58" stroke-opacity=".6"/>` +
            `<path d="M-6-14Q-9-8-8 4" stroke="#fff" stroke-opacity="${on ? 0.8 : 0.45}" stroke-width="2.6" fill="none" stroke-linecap="round"/>` +
            `<path d="M-6 4V-4M6 4V-4M-6-4H6" stroke="#ffffff" stroke-opacity=".2" fill="none"/>`) + (c && c.burnt ? CHAR : '');
      }
      case 'buzzer': {
        const snd = c ? c.sound || 0 : 0;
        return (snd > 0.02 ? [0, 1, 2].map((k) => `<path class="fx-wave" data-k="${k}" d="M${24 + k * 8} -${8 + k * 5}Q${30 + k * 8} 0 ${24 + k * 8} ${8 + k * 5}" stroke="#ffd166" stroke-width="2.5" fill="none" stroke-linecap="round"/>`).join('') : '') +
          lead('M-50 0H-18M50 0H18') + (snd > 0.02 ? '<g class="fx-shake">' : '<g>') + sh(`<ellipse cy="0" rx="19" ry="19" fill="url(#rpBlack)" stroke="#06070a"/><ellipse rx="14" ry="14" fill="#101216" stroke="#33384a"/><circle r="3.4" fill="#000" stroke="#555c6a"/>` +
            `<path d="M-12-8Q-8-13 0-13" stroke="#fff" stroke-opacity=".35" stroke-width="2" fill="none" stroke-linecap="round"/>`) + '</g>' + T(-12, -9, '+', 10, '#ffd166') + burnt;
      }
      case 'diode':
      case 'zener': {
        const z = it.type === 'zener';
        return lead('M-50 0H-22M22 0H50') + sh(`<rect x="-22" y="-7" width="44" height="14" rx="6" fill="${z ? 'url(#rpGlass)' : 'url(#rpBlack)'}" stroke="#06070a" stroke-opacity=".7"/>` +
          `<rect x="9" y="-7" width="6" height="14" fill="${z ? '#1b1e25' : '#d9dde5'}"/><path d="M-17-4.4Q0-6.4 17-4.4" stroke="#fff" stroke-opacity=".5" stroke-width="1.6" fill="none" stroke-linecap="round"/>`) +
          (z ? T(-5, 3, esc(it.value + 'V'), 7, '#3a2606') : T(-5, 3, '1N4007', 6, '#c9ced8')) + burnt;
      }
      case 'capacitor': {
        const v = Number(it.value) || 100;
        return lead('M-50 0H-26M26 0H50') + sh(`<rect x="-26" y="-14" width="52" height="28" rx="5" fill="url(#rpBlue)" stroke="#0d2b60"/><rect x="-26" y="-14" width="9" height="28" rx="4" fill="#e9edf3" opacity=".92"/>` +
          `<path d="M-23-8h3M-23-2h3M-23 4h3" stroke="#3b4660" stroke-width="1.4"/><rect x="24" y="-12" width="3" height="24" fill="url(#rpSteel)"/>` +
          `<path d="M-14-11Q0-13 22-11" stroke="#fff" stroke-opacity=".45" stroke-width="1.6" fill="none" stroke-linecap="round"/>`) + T(3, -1, esc(v + ' µF'), 8.5, '#e7f0ff') + T(3, 9, '16V', 6.5, '#b9cdf1') + burnt;
      }
      case 'inductor': {
        const turns = Array.from({ length: 7 }, (_, i) => { const x = -21 + i * 7; return `<path d="M${x} 9C${x + 1} -12 ${x + 7} -12 ${x + 8} 9" stroke="#6e3a10" stroke-width="5.2" fill="none" stroke-linecap="round"/><path d="M${x} 9C${x + 1} -12 ${x + 7} -12 ${x + 8} 9" stroke="url(#rpCu)" stroke-width="3.4" fill="none" stroke-linecap="round"/>`; }).join('');
        return lead('M-50 0H-26Q-24 0-22 9M50 0H26Q24 0 22 9') + sh(`<rect x="-26" y="5" width="52" height="9" rx="3" fill="#3a3d46"/>`) + turns + T(0, 24, esc(it.value + ' мГн'), 8, '#cfe0ff') + burnt;
      }
      case 'ldr': {
        const l = it.light === undefined ? 0.5 : it.light;
        return lead('M-50 0H-16M50 0H16') + sh(`<circle r="17" fill="url(#rpBeige)" stroke="#6e4f2c"/><circle r="13.5" fill="#c9884a" stroke="#7a4a1c" stroke-width=".8"/>` +
          `<path d="M-10-6H10M10-6V-2H-10V2H10V6H-10" stroke="#3a2210" stroke-width="2" fill="none" stroke-linejoin="round"/><path d="M-11-9Q-6-14 0-14" stroke="#fff" stroke-opacity=".4" stroke-width="2" fill="none" stroke-linecap="round"/>`) + root.Real.sunSvg(l, -30, -30);
      }
      case 'ntc': {
        return lead('M-50 0H-8M50 0H8') + sh(`<ellipse rx="14" ry="15" fill="#2a2f3a" stroke="#06070a"/><ellipse rx="14" ry="15" fill="#e7872d" opacity=".9"/><ellipse cy="-2" rx="11" ry="11" fill="#ff9d3c"/><path d="M-8-8Q-4-12 2-12" stroke="#fff" stroke-opacity=".6" stroke-width="2" fill="none" stroke-linecap="round"/>`) + T(0, 4, 'NTC', 7, '#5a2a05') + (root.Real.tempMark ? root.Real.tempMark(it.temp === undefined ? 25 : it.temp, 0, -24) : '');
      }
      case 'motor': {
        const sp = c ? c.speed || 0 : 0, blades = Array.from({ length: 5 }, (_, i) => `<path transform="rotate(${i * 72})" d="M0 0C4-4 13-20 7-22C0-24-8-12 0 0Z" fill="#9fb4d6" stroke="#3f4a5e" stroke-width="1"/>`).join('');
        return lead('M-50 0H-34M50 0H30') + sh(`<rect x="-40" y="-18" width="44" height="36" rx="9" fill="url(#rpSteel)" stroke="#4b5260"/><rect x="-40" y="-18" width="10" height="36" rx="4" fill="#2b3140"/><path d="M-30-12H0M-30-6H0" stroke="#6a7384" stroke-opacity=".5"/>` +
          `<circle cx="-34" cy="-9" r="2.6" fill="url(#rpBrass)"/><circle cx="-34" cy="9" r="2.6" fill="url(#rpBrass)"/><rect x="4" y="-3" width="12" height="6" rx="2" fill="url(#rpSteel)"/>`) +
          `<g transform="translate(24 0)"><g class="fan-rot" data-id="${it.id}" data-speed="${sp.toFixed(3)}">${blades}</g>${Math.abs(sp) > 0.25 ? `<circle r="23" fill="#cfe0ff" opacity="${Math.min(0.5, Math.abs(sp) * 0.55).toFixed(2)}"/>` : ''}<circle r="4.5" fill="#dfe5f0" stroke="#3f4a5e"/></g>` + (c && c.burnt ? CHAR : '');
      }
      case 'relay': {
        const on = !!(c && c.on), cu = 'url(#rpCu)';
        const coil = Array.from({ length: 6 }, (_, k) => `<ellipse cx="${-15 + k * 4.4}" cy="-12" rx="2.6" ry="9" fill="${cu}" stroke="#7c4412" stroke-width=".6"/>`).join('');
        return lead('M-50-14H-26M-50 14H-26') + lead('M50 0H26M50-28H26M50 28H26') +
          sh(`<rect x="-28" y="-36" width="56" height="72" rx="5" fill="#2f6fc4" stroke="${on ? '#ffd166' : '#173a72'}" stroke-width="${on ? 3 : 1.6}"/><rect x="-28" y="-36" width="56" height="72" rx="5" fill="url(#rpBlue)" opacity=".55"/>`) +
          `<rect x="-21" y="-27" width="42" height="26" rx="3" fill="#1b2b4a" opacity=".55"/>` + coil + `<rect x="-17" y="-10" width="34" height="3" rx="1.5" fill="#cfd6e4"/>` +
          `<g><rect x="-18" y="${on ? 6 : 1}" width="36" height="4" rx="1.5" fill="url(#rpSteel)" stroke="#4b5260" stroke-width=".8"/><circle cx="16" cy="${on ? 8 : 3}" r="2.4" fill="${GOLD}"/></g>` +
          `<circle cx="16" cy="${on ? 12 : 16}" r="2.4" fill="${GOLD}" opacity=".9"/>` +
          (on ? `<circle cx="16" cy="10" r="7" fill="#ffd166" opacity=".35"/>` : '') +
          `<path d="M-24-32H22" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>` +
          T(0, 26, 'SRD-05VDC', 6.5, '#e8f0ff') + T(0, 33, on ? 'ВКЛ' : 'ВЫКЛ', 6.5, on ? '#ffd166' : '#a9c1e6') + burnt;
      }
      case 'seg7': {
        const hex = (root.Solver && root.Solver.LED_COLORS && (root.Solver.LED_COLORS[it.color] || root.Solver.LED_COLORS.red).hex) || '#ff3b3b', sg = (c && c.segs) || [];
        const P = ['M-9-24H9', 'M13-21V-3', 'M13 3V21', 'M-9 24H9', 'M-13 3V21', 'M-13-21V-3', 'M-9 0H9'];
        const legs = [-36, -12, 12, 36].map((y) => lead(`M-50 ${y}H-30`) + lead(`M50 ${y}H30`)).join('');
        return legs + sh(`<rect x="-30" y="-46" width="60" height="92" rx="4" fill="url(#rpBlack)" stroke="#06070a" stroke-width="1.4"/>`) +
          `<rect x="-24" y="-40" width="48" height="80" rx="2" fill="#241012" stroke="#000" stroke-width=".8"/>` +
          P.map((d, k) => sg[k] ? `<path d="${d}" stroke="${hex}" stroke-width="9" stroke-linecap="round" opacity=".28"/><path d="${d}" stroke="${hex}" stroke-width="5" stroke-linecap="round"/>` : `<path d="${d}" stroke="#4a2428" stroke-width="5" stroke-linecap="round"/>`).join('') +
          `<circle cx="17" cy="27" r="2.6" fill="#4a2428"/>` + `<path d="M-26-42H26" stroke="#fff" stroke-opacity=".18" stroke-width="1.4"/>` + T(0, 42, '5161AS', 5.5, '#8a8f99') + (c && c.burnt ? CHAR : '');
      }
      case 'bar': {
        const sg = (c && c.segs) || [];
        const legs = [-36, -12, 12, 36].map((y) => lead(`M-50 ${y}H-30`) + lead(`M50 ${y}H30`)).join('') + lead('M0 62V46');
        return legs + sh(`<rect x="-30" y="-46" width="60" height="92" rx="4" fill="url(#rpBlack)" stroke="#06070a" stroke-width="1.4"/>`) +
          Array.from({ length: 8 }, (_, k) => { const y = 41 - k * 11, hx = k >= 7 ? '#ff4d5e' : k >= 5 ? '#ffd166' : '#4bd49a'; return sg[k] ? `<rect x="-24" y="${y - 6}" width="48" height="12" rx="3" fill="${hx}" opacity=".3"/><rect x="-22" y="${y - 4}" width="44" height="8" rx="2" fill="${hx}"/>` : `<rect x="-22" y="${y - 4}" width="44" height="8" rx="2" fill="#26302b" stroke="#12171a" stroke-width=".6"/>`; }).join('') +
          `<path d="M-26-42H26" stroke="#fff" stroke-opacity=".18" stroke-width="1.4"/>` + (c && c.burnt ? CHAR : '');
      }
      case 'ground': {
        return lead('M0-30V-12') + sh(`<rect x="-22" y="-12" width="44" height="22" rx="4" fill="url(#rpBrass)" stroke="#6e5014" stroke-width="1.4"/>`) +
          `<circle cx="0" cy="-1" r="6.5" fill="#6e5014"/><circle cx="0" cy="-1" r="4.4" fill="url(#rpSteel)" stroke="#4b5260"/><path d="M-3-4l6 6M3-4l-6 6" stroke="#4b5260" stroke-width="1"/>` +
          `<path d="M-14 16H14M-9 22H9M-4 28H4" stroke="#cfd6e4" stroke-width="3" stroke-linecap="round"/>`;
      }
      case 'gen': {
        const wave = it.wave === 'sine' ? '<path d="M-17-3q4-11 8.5 0t8.5 0t8.5 0t8.5 0" stroke="#7dffb0" stroke-width="2" fill="none"/>' : '<path d="M-18 1V-7H-9V1H0V-7H9V1H18V-7" stroke="#7dffb0" stroke-width="2" fill="none" stroke-linejoin="round"/>';
        return lead('M-50 0H-30').replace(/#4d5462/, '#7a1020').replace(/#cfd5e0/, '#e0353f') + lead('M30 0H50') +
          sh(`<rect x="-32" y="-26" width="64" height="52" rx="6" fill="url(#rpBlack)" stroke="#06070a" stroke-width="1.5"/>`) +
          `<rect x="-26" y="-21" width="52" height="24" rx="3" fill="#0b2418" stroke="#10382a"/>` + wave + `<path d="M-26-9H26M0-21V3" stroke="#17402e" stroke-width=".6"/>` +
          `<circle cx="-14" cy="14" r="6" fill="url(#rpSteel)" stroke="#4b5260"/><path d="M-14 9.5V14" stroke="#2b3140" stroke-width="1.6" stroke-linecap="round"/>` +
          `<circle cx="2" cy="14" r="3" fill="${GOLD}"/><circle cx="12" cy="14" r="3" fill="${GOLD}"/><rect x="19" y="11" width="9" height="6" rx="1.5" fill="#2a2d36"/>` +
          T(0, 36, esc((it.wave === 'sine' ? '~ ' : '⎍ ') + (it.freq || it.value || '')), 7, '#e8eef9') + (c && c.burnt ? CHAR : '');
      }
      case 'npn': {
        const sat = c && c.mode === 'sat', act = c && c.mode === 'act', ring = sat ? '#4bd49a' : act ? '#ffd166' : 'transparent';
        return `<circle cx="8" r="30" fill="none" stroke="${ring}" stroke-width="2.5" opacity=".9"/>` + lead('M-50 0H-10M20 -30V-14M20 30V14') + sh(`<path d="M-10-20H12A18 20 0 0 1 12 20H-10Z" fill="url(#rpBlack)" stroke="#06070a"/><path d="M-10-20V20" stroke="#7c8494" stroke-width="2.4"/>` +
          `<path d="M-4-14Q8-18 18-8" stroke="#fff" stroke-opacity=".3" stroke-width="2" fill="none" stroke-linecap="round"/>`) + T(4, -3, '2N3904', 6.5, '#d4d9e2') + T(-28, -5, 'B', 8, '#cfe0ff') + T(31, -24, 'C', 8, '#cfe0ff') + T(31, 38, 'E', 8, '#cfe0ff') + burnt;
      }
      case 'nmos': {
        const on = c && (c.mode === 'sat' || c.mode === 'act' || c.on);
        return `<circle cx="10" r="31" fill="none" stroke="${on ? '#4bd49a' : 'transparent'}" stroke-width="2.5" opacity=".9"/>` + lead('M-50 0H-8M20 -30V-18M20 30V18') + sh(`<rect x="34" y="-17" width="10" height="34" rx="2" fill="url(#rpSteel)" stroke="#59606e"/><circle cx="40" cy="0" r="3.2" fill="#0b0d12"/><rect x="-8" y="-20" width="44" height="40" rx="3" fill="url(#rpBlack)" stroke="#06070a"/>` +
          `<path d="M-4-16H30" stroke="#fff" stroke-opacity=".25" stroke-width="2"/>`) + T(14, 3, 'IRLZ44', 7, '#d4d9e2') + T(-28, -5, 'G', 8, '#cfe0ff') + T(31, -24, 'D', 8, '#cfe0ff') + T(31, 38, 'S', 8, '#cfe0ff') + burnt;
      }
      case 'pot': {
        const pos = it.pos === undefined ? 0.5 : it.pos, ang = -135 + pos * 270;
        return lead('M-50 0H-22M50 0H22M0 -30V-16') + sh(`<rect x="-22" y="-16" width="44" height="34" rx="4" fill="url(#rpBlue)" stroke="#0d2b60"/><circle r="12" fill="#e8ecf2" stroke="#8a93a4"/><circle r="9" fill="url(#rpBrass)" stroke="#6e5014"/>` +
          `<g transform="translate(0 0) rotate(${ang.toFixed(0)})"><rect x="-1.8" y="-9" width="3.6" height="14" rx="1.4" fill="#2a2f3a"/></g>` +
          `<rect x="-19" y="13" width="10" height="3" rx="1" fill="#e9edf3" opacity=".7"/>`) + T(0, 30, esc(S10(it.value)), 8, '#cfe0ff');
      }
    }
    return null;
  }
  function S10(v) { v = Number(v) || 0; return v >= 1e6 ? (v / 1e6) + ' МΩ' : v >= 1e3 ? (v / 1e3) + ' кΩ' : v + ' Ω'; }

  const api = { symbol, defs, bands };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RealParts = api;
})(typeof window !== 'undefined' ? window : globalThis);
