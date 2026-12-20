/*
 * Школа мультиметра: экран с реалистичным мультиметром (ручка на 20 положений, три гнезда, ЖК),
 * предметами для замеров и уроками из учебной игры «Измерь и почини».
 * Модель измерений — mm-model.js, тексты уроков — mm-data.js. Прогресс: localStorage 'ea_mm_v1'.
 */
(function () {
  'use strict';
  const M = window.MMModel, D = window.MMData; if (!M || !D) return;
  const KEY = 'ea_mm_v1', $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sfx = (n) => { try { if (window.Sound && window.Sound.sfx) window.Sound.sfx(n); } catch (e) { /* звук не критичен */ } };
  let st = { done: {}, quiz: {}, cur: 'c2l1' };
  try { const r = JSON.parse(localStorage.getItem(KEY)); if (r && r.done) st = { done: r.done, quiz: r.quiz || {}, cur: r.cur || 'c2l1' }; } catch (e) { /* нет сохранения */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* не критично */ } };
  const LESS = D.lessons, byId = (id) => LESS.find((l) => l.id === id);
  const isDone = (id) => !!st.done[id];
  const nextOf = (id) => { const i = LESS.findIndex((l) => l.id === id); return LESS[i + 1] || null; };
  const unlocked = (id) => { const i = LESS.findIndex((l) => l.id === id); return i <= 0 || isDone(LESS[i - 1].id) || isDone(id) || i <= firstOpen(); };
  const firstOpen = () => { const i = LESS.findIndex((l) => !isDone(l.id)); return i < 0 ? LESS.length - 1 : i; };

  let ov = null, L = null, si = 0, S = null, scene = null, reading = null, stepDone = false, answered = false, hint = '', onDone = null, blown = '';

  // ---------- рисунок мультиметра ----------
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
  function meterSvg() {
    const d = M.DIAL[S.dial], on = d.kind !== 'off', cx = 130, cy = 262, R = 90, txt = reading && on ? reading.text : '';
    let dial = '', hot = '';
    M.DIALS.forEach((x) => {
      const a = (x.angle - 90) * Math.PI / 180, px = cx + R * Math.cos(a), py = cy + R * Math.sin(a), sel = x.id === S.dial;
      dial += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="12.5" fill="${SEC[x.kind]}" opacity="${sel ? 0.95 : 0.28}"/><text x="${px.toFixed(1)}" y="${(py + 3).toFixed(1)}" text-anchor="middle" font-size="${lbl(x).length > 4 ? 6.4 : 8}" font-weight="800" fill="${sel ? '#101010' : '#f4f4f4'}" pointer-events="none">${esc(lbl(x))}</text>`;
      hot += `<circle data-dial="${x.id}" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="15" fill="transparent" style="cursor:pointer"><title>${esc(M.dialName(x.id))}</title></circle>`;
    });
    const rot = d.angle, jk = (id, x, name, col) => {
      const cur = S.redJack === id ? 'red' : S.blackJack === id ? 'black' : '';
      return `<g data-jack="${id}" style="cursor:pointer"><circle cx="${x}" cy="468" r="18" fill="#0d0f12" stroke="${col}" stroke-width="3"/><circle cx="${x}" cy="468" r="9" fill="#050607"/>${cur ? `<circle cx="${x}" cy="468" r="14" fill="${cur === 'red' ? '#e0353f' : '#2a2a30'}" stroke="#fff" stroke-width="1.5"/><circle cx="${x}" cy="468" r="5" fill="#d9d9d9"/>` : ''}<text x="${x}" y="498" text-anchor="middle" font-size="11" font-weight="800" fill="#f4f4f4">${name}</text></g>`;
    };
    const warn = S.fuseOk ? '' : '<text x="130" y="95" text-anchor="middle" font-size="9" font-weight="800" fill="#b91c1c">ПРЕДОХРАНИТЕЛЬ СГОРЕЛ</text>';
    return `<svg viewBox="0 0 260 520" class="mm-meter-svg"><defs><linearGradient id="mmY" x1="0" x2="1"><stop offset="0" stop-color="#f6c32a"/><stop offset=".5" stop-color="#ffd84d"/><stop offset="1" stop-color="#e0a900"/></linearGradient><linearGradient id="mmL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdd8bf"/><stop offset="1" stop-color="#a6b698"/></linearGradient><radialGradient id="mmK" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#4b5058"/><stop offset="1" stop-color="#14171b"/></radialGradient></defs>
      <rect x="4" y="4" width="252" height="512" rx="28" fill="#15181c"/><rect x="12" y="12" width="236" height="496" rx="22" fill="url(#mmY)"/>
      <rect x="26" y="26" width="208" height="108" rx="10" fill="#1a1d21"/><rect x="34" y="34" width="192" height="92" rx="6" fill="url(#mmL)"/>
      <g transform="translate(34 44)" opacity="${on ? 1 : 0.35}">${lcd(txt, on)}</g>
      <text x="40" y="52" font-size="8.5" font-weight="800" fill="#1b2418" opacity="${on ? 0.8 : 0.2}">${on ? (d.kind === 'acv' ? 'AC' : d.kind === 'dcv' || d.kind === 'dca' || d.kind === 'a10' ? 'DC' : '') : ''}</text>
      <text x="220" y="116" text-anchor="end" font-size="11" font-weight="800" fill="#1b2418" opacity="${on ? 0.85 : 0}">${esc(reading ? reading.unit : '')}</text>
      ${reading && reading.beep && on ? '<text x="46" y="116" font-size="13" fill="#1b2418">)))</text>' : ''}${warn}
      <text x="130" y="148" text-anchor="middle" font-size="11" font-weight="900" fill="#1a1a1a" letter-spacing="2">DT-830 · EA</text>
      <circle cx="${cx}" cy="${cy}" r="116" fill="#15181c" opacity=".92"/>${dial}
      <g style="transition:transform .35s cubic-bezier(.3,1.4,.5,1);transform-origin:${cx}px ${cy}px;transform:rotate(${rot}deg)"><circle cx="${cx}" cy="${cy}" r="52" fill="url(#mmK)" stroke="#05070a" stroke-width="3"/><path d="M${cx - 6} ${cy - 52}L${cx} ${cy - 84}L${cx + 6} ${cy - 52}Z" fill="#ffd84d" stroke="#6b5200" stroke-width="1.5"/><circle cx="${cx}" cy="${cy}" r="30" fill="none" stroke="#2c3138" stroke-width="2"/></g>${hot}
      <circle data-dial-step="1" cx="${cx - 70}" cy="${cy + 112}" r="0" fill="none"/>
      ${jk('A10', 52, '10A', '#ef4444')}${jk('COM', 130, 'COM', '#9ca3af')}${jk('VOM', 208, 'VΩmA', '#ef4444')}
      <text x="130" y="436" text-anchor="middle" font-size="8.5" fill="#1a1a1a" font-weight="800">200mA · FUSED · MAX 600V</text></svg>`;
  }

  // ---------- рисунки предметов ----------
  const GR = { silver: 'url(#mmS)', gold: 'url(#mmG)' };
  const bands = (r) => { const c = ['#111', '#7a4a1f', '#d62828', '#f77f00', '#fcbf49', '#2a9d3f', '#2563eb', '#7c3aed', '#6b7280', '#f4f4f4']; let e = 0, m = r; while (m >= 100) { m /= 10; e++; } while (m < 10 && m > 0) { m *= 10; e--; } const v = Math.round(m); return [c[Math.floor(v / 10) % 10], c[v % 10], c[Math.max(0, Math.min(9, e))], '#d4af37']; };
  const LEDC = { red: '#ff3b3b', green: '#27d86a', blue: '#3b82ff', yellow: '#ffd23b', white: '#f1f5f9' };
  function art(o, ctx) {
    const P = (name, x, y, lab, dx, dy) => ({ name, x, y, lab, dx: dx || 0, dy: dy || 24 });
    switch (o.type) {
      case 'cell': return { svg: `<rect x="-70" y="-24" width="124" height="48" rx="11" fill="url(#mmS)" stroke="#6b7280"/><rect x="-70" y="-24" width="60" height="48" rx="11" fill="#1b2a4a"/><rect x="50" y="-9" width="14" height="18" rx="3" fill="url(#mmG)"/><text x="-40" y="6" text-anchor="middle" font-size="16" font-weight="900" fill="#ffd84d">AA</text><text x="26" y="6" text-anchor="middle" font-size="12" font-weight="800" fill="#1b2a4a">1,5 V</text>`, pts: [P('p', 68, 0, '+', 0, -20), P('n', -72, 0, '−', 0, -20)] };
      case 'k9': return { svg: `<rect x="-42" y="-32" width="84" height="66" rx="7" fill="#1f2937" stroke="#6b7280"/><rect x="-42" y="-32" width="84" height="20" rx="7" fill="#374151"/><text x="0" y="18" text-anchor="middle" font-size="22" font-weight="900" fill="#fbbf24">9V</text><circle cx="-18" cy="-40" r="9" fill="url(#mmG)" stroke="#6b5200"/><path d="M12-46h12l6 6-6 6H12l-6-6z" fill="url(#mmS)" stroke="#6b7280"/>`, pts: [P('p', -18, -40, '«+» круглый', -18, -22), P('n', 18, -40, '«−» шестигранный', 22, -22)] };
      case 'bat': return { svg: `<rect x="-52" y="-22" width="104" height="44" rx="9" fill="#1b2a4a" stroke="#6b7280"/><rect x="52" y="-8" width="12" height="16" rx="3" fill="url(#mmG)"/><text x="0" y="6" text-anchor="middle" font-size="14" font-weight="900" fill="#ffd84d">2 × 1,5 V</text>`, pts: [P('p', 66, 0, '+', 0, -20), P('n', -56, 0, '−', 0, -20)] };
      case 'charger': return { svg: `<rect x="-50" y="-44" width="100" height="88" rx="14" fill="#f3f4f6" stroke="#9ca3af"/><rect x="-30" y="-12" width="60" height="28" rx="3" fill="#1f2937"/><rect x="-26" y="4" width="52" height="8" fill="#4b5563"/><text x="0" y="-24" text-anchor="middle" font-size="10" font-weight="800" fill="#4b5563">5V · USB</text>`, pts: [P('vbus', -21, 8, '1 (+)', 0, 36), P('gnd', 21, 8, '4 (−)', 0, 36)] };
      case 'car': return { svg: `<rect x="-78" y="-30" width="156" height="66" rx="8" fill="#111827" stroke="#374151"/><rect x="-78" y="-30" width="156" height="16" rx="6" fill="#1f2937"/><text x="0" y="20" text-anchor="middle" font-size="18" font-weight="900" fill="#e5e7eb">12 V · 60 Ah</text><rect x="-62" y="-44" width="28" height="18" rx="4" fill="#dc2626"/><rect x="34" y="-44" width="28" height="18" rx="4" fill="#374151"/>`, pts: [P('p', -48, -44, 'клемма «+»', -48, -22), P('n', 48, -44, 'клемма «−»', 48, -22)] };
      case 'outlet': return { svg: `<circle r="52" fill="#f3f4f6" stroke="#9ca3af" stroke-width="2"/><circle r="38" fill="#e5e7eb"/><circle cx="-17" cy="0" r="9" fill="#111827"/><circle cx="17" cy="0" r="9" fill="#111827"/><rect x="-3" y="-48" width="6" height="12" fill="#9ca3af"/><rect x="-3" y="36" width="6" height="12" fill="#9ca3af"/><text y="30" text-anchor="middle" font-size="9" font-weight="800" fill="#6b7280">230 V ~</text>`, pts: [P('L', -17, 0, 'отверстие', -17, 28), P('N', 17, 0, 'другое', 17, 28)] };
      case 'wire': return { svg: `<path d="M-100 0C-50 -26 50 26 100 0" stroke="#0b0f14" stroke-width="12" fill="none"/><path d="M-100 0C-50 -26 50 26 100 0" stroke="${o.color}" stroke-width="8" fill="none"/><rect x="-112" y="-5" width="14" height="10" fill="url(#mmG)"/><rect x="98" y="-5" width="14" height="10" fill="url(#mmG)"/>`, pts: [P('a', -114, 0, 'конец A', 0, -18), P('b', 114, 0, 'конец B', 0, -18)] };
      case 'sw': { const on = ctx.sw(o); return { svg: `<rect x="-56" y="-28" width="112" height="56" rx="8" fill="#1f2937" stroke="#4b5563"/><circle cx="-38" cy="0" r="8" fill="url(#mmG)"/><circle cx="38" cy="0" r="8" fill="url(#mmG)"/><path d="M-38 0L${on ? '38 0' : '26 -22'}" stroke="#e5e7eb" stroke-width="6" stroke-linecap="round"/><text y="22" text-anchor="middle" font-size="10" font-weight="800" fill="${on ? '#34d399' : '#9ca3af'}">${on ? 'ВКЛ' : 'ВЫКЛ'}</text><rect data-toggle="${o.id}" x="-56" y="-28" width="112" height="56" fill="transparent" style="cursor:pointer"/>`, pts: [P('a', -38, 0, 'винтик', -38, -20), P('b', 38, 0, 'другой винтик', 38, -20)] }; }
      case 'btn': { const h = ctx.held(o); return { svg: `<circle r="42" fill="#1f2937" stroke="#4b5563"/><circle r="${h ? 22 : 26}" fill="${h ? '#b91c1c' : '#ef4444'}" stroke="#7f1d1d" stroke-width="3"/><circle cx="-34" cy="34" r="7" fill="url(#mmG)"/><circle cx="34" cy="34" r="7" fill="url(#mmG)"/><circle data-hold="${o.id}" r="30" fill="transparent" style="cursor:pointer"/>`, pts: [P('a', -34, 34, 'контакт', -34, 50), P('b', 34, 34, 'другой', 34, 50)] }; }
      case 'fuse': return { svg: `<rect x="-62" y="-14" width="124" height="28" rx="6" fill="rgba(200,230,255,.25)" stroke="#9ca3af" stroke-width="2"/><rect x="-74" y="-16" width="22" height="32" rx="4" fill="url(#mmS)"/><rect x="52" y="-16" width="22" height="32" rx="4" fill="url(#mmS)"/>${o.open ? '<path d="M-52 0L-14 0M14 0L52 0" stroke="#9ca3af" stroke-width="1.6"/><path d="M-10 -8L-2 4M4 -2L10 8" stroke="#52525b"/><rect x="-26" y="-10" width="52" height="20" fill="rgba(60,40,20,.45)"/>' : '<path d="M-52 0H52" stroke="#d1d5db" stroke-width="1.8"/>'}<text y="32" text-anchor="middle" font-size="10" fill="#9ca3af">${esc(o.name || 'Предохранитель')}</text>`, pts: [P('a', -74, 0, 'колпачок', 0, -24), P('b', 74, 0, 'другой', 0, -24)] };
      case 'res': { const b = bands(o.r); return { svg: `<path d="M-84 0H-36M36 0H84" stroke="#9ca3af" stroke-width="4"/><rect x="-36" y="-13" width="72" height="26" rx="12" fill="#d9b382" stroke="#8a6b3a"/>${b.map((c, i) => `<rect x="${-24 + i * 14}" y="-13" width="6" height="26" fill="${c}"/>`).join('')}<text y="34" text-anchor="middle" font-size="10" fill="#9ca3af">${esc(o.name || 'Резистор')}</text>`, pts: [P('a', -84, 0, 'вывод', 0, -20), P('b', 84, 0, 'другой вывод', 0, -20)] }; }
      case 'lamp': { const lit = ctx.lit(o); return { svg: `${lit ? '<circle cy="-14" r="46" fill="url(#mmGlow)"/>' : ''}<circle cy="-14" r="22" fill="${lit ? '#fff1b0' : 'rgba(210,230,255,.22)'}" stroke="#9ca3af" stroke-width="2"/>${o.open ? '<path d="M-8 -6L-3 -16L-6 -22M3 -22L6 -16L10 -6" stroke="#52525b" stroke-width="2" fill="none"/>' : `<path d="M-8 -6L-4 -20L0 -10L4 -20L8 -6" stroke="${lit ? '#f59e0b' : '#6b7280'}" stroke-width="2" fill="none"/>`}<rect x="-18" y="8" width="36" height="20" rx="3" fill="url(#mmG)"/><circle cx="-18" cy="36" r="6" fill="url(#mmG)"/><circle cx="18" cy="36" r="6" fill="url(#mmG)"/><text y="56" text-anchor="middle" font-size="10" fill="#9ca3af">${esc(o.name || 'Лампочка')}</text>`, pts: [P('a', -18, 36, 'винтик', -34, 14), P('b', 18, 36, 'другой', 34, 14)] }; }
      case 'heater': return { svg: `<circle r="38" fill="url(#mmS)" stroke="#6b7280" stroke-width="2"/><path d="M0 0m-6 0a6 6 0 1 1 12 0a12 12 0 1 1 -24 0a18 18 0 1 1 36 0a24 24 0 1 1 -48 0a30 30 0 1 1 60 0" stroke="#7c2d12" stroke-width="4" fill="none"/><text y="-48" text-anchor="middle" font-size="10" fill="#9ca3af">Нагреватель (ТЭН)</text>`, pts: [P('a', -28, 44, 'контакт 1', -28, 60), P('b', 28, 44, 'контакт 2', 28, 60)] };
      case 'diode': return { svg: `<path d="M-86 0H-26M26 0H86" stroke="#9ca3af" stroke-width="4"/><rect x="-26" y="-11" width="52" height="22" rx="8" fill="#171717" stroke="#404040"/><rect x="8" y="-11" width="7" height="22" fill="#e5e7eb"/><text y="34" text-anchor="middle" font-size="10" fill="#9ca3af">${esc(o.name || 'Диод')}</text>`, pts: [P('a', -86, 0, 'анод (без полоски)', 0, -20), P('k', 86, 0, 'катод (у полоски)', 0, -20)] };
      case 'led': { const c = LEDC[o.color] || '#ff3b3b', lit = ctx.lit(o); return { svg: `${lit ? `<circle cy="-22" r="52" fill="${c}" opacity=".35"/>` : ''}<path d="M-9 4V54M9 4V46" stroke="#9ca3af" stroke-width="4"/><path d="M-22 4V-18a22 22 0 0 1 44 0V4Z" fill="${c}" opacity="${lit ? 0.95 : 0.5}" stroke="#fff" stroke-opacity=".5"/><rect x="-26" y="2" width="52" height="7" fill="${c}" opacity=".8"/><text y="76" text-anchor="middle" font-size="10" fill="#9ca3af">${esc(o.name || 'Светодиод')}</text>`, pts: [P('a', -9, 54, 'длинная ножка (+)', -26, 62), P('k', 9, 46, 'короткая (−)', 34, 56)] }; }
      case 'gap': return { svg: `<rect x="-40" y="-22" width="80" height="44" rx="8" fill="#111827" stroke="#6b7280"/><text y="4" text-anchor="middle" font-size="10" font-weight="800" fill="#e5e7eb">РАЗРЫВ</text><circle cx="-52" cy="0" r="8" fill="url(#mmG)"/><circle cx="52" cy="0" r="8" fill="url(#mmG)"/>`, pts: [P('a', -52, 0, 'A', 0, -22), P('b', 52, 0, 'B', 0, -22)] };
      case 'cable': { let pts = [], s = '<rect x="-90" y="-72" width="180" height="144" rx="14" fill="#111827" stroke="#374151"/><text y="4" text-anchor="middle" font-size="11" fill="#6b7280">кабель из трёх жил</text>'; for (let i = 0; i < 3; i++) { pts.push(P('L' + i, -108, -48 + i * 48, String(i + 1), -26, 4), P('R' + i, 108, -48 + i * 48, 'АБВ'[i], 26, 4)); } return { svg: s, pts }; }
      default: return { svg: '', pts: [] };
    }
  }
  const DEFS = '<defs><linearGradient id="mmS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3f4f6"/><stop offset=".5" stop-color="#9ca3af"/><stop offset="1" stop-color="#d1d5db"/></linearGradient><linearGradient id="mmG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".55" stop-color="#d4a017"/><stop offset="1" stop-color="#92650a"/></linearGradient><radialGradient id="mmGlow"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".9"/><stop offset="1" stop-color="#ffd166" stop-opacity="0"/></radialGradient></defs>';
  const swOn = (o) => (S.sw[o.id] !== undefined ? S.sw[o.id] : !!o.on);
  function sceneSvg() {
    const pos = {}; let body = '', lines = '', marks = '', lbls = '';
    scene.objs.forEach((o) => { const a = art(o, { sw: swOn, held: (x) => !!S.held[x.id], lit: (x) => !!(reading && reading.lit && reading.lit.includes(x.id)) }); a.pts.forEach((p) => { pos[o.id + '.' + p.name] = [o.x + p.x, o.y + p.y]; }); body += `<g transform="translate(${o.x} ${o.y})">${a.svg}</g>`; o._pts = a.pts; });
    (scene.links || []).forEach(([p, q]) => { const A = pos[p], B = pos[q]; if (!A || !B) return; const my = Math.max(A[1], B[1]) + 34; lines += `<path d="M${A[0]} ${A[1]}C${A[0]} ${my} ${B[0]} ${my} ${B[0]} ${B[1]}" stroke="#0b0f14" stroke-width="7" fill="none"/><path d="M${A[0]} ${A[1]}C${A[0]} ${my} ${B[0]} ${my} ${B[0]} ${B[1]}" stroke="${/\.n$|\.k$|\.b$/.test(p) && /n$/.test(p) ? '#374151' : '#c2410c'}" stroke-width="4" fill="none"/>`; });
    scene.objs.forEach((o) => o._pts.forEach((p) => {
      const id = o.id + '.' + p.name, X = o.x + p.x, Y = o.y + p.y, r = S.red === id, b = S.black === id;
      marks += `<g data-pt="${id}" style="cursor:pointer"><circle cx="${X}" cy="${Y}" r="20" fill="transparent"/><circle cx="${X}" cy="${Y}" r="9" fill="${r ? '#e0353f' : b ? '#111' : 'rgba(255,214,90,.25)'}" stroke="${r || b ? '#fff' : '#ffd65a'}" stroke-width="2.2" class="${r || b ? '' : 'mm-pulse'}"/>${r || b ? `<text x="${X}" y="${Y + 3.5}" text-anchor="middle" font-size="9" font-weight="900" fill="#fff" pointer-events="none">${r ? '+' : '−'}</text>` : ''}</g>`;
      if (p.lab && labelsOn) lbls += `<text x="${X + p.dx}" y="${Y + p.dy}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#fff" stroke="#0b0f14" stroke-width="3" paint-order="stroke" pointer-events="none">${esc(p.lab)}</text>`;
    }));
    const note = scene.objs.length ? '' : '<text x="220" y="150" text-anchor="middle" font-size="15" fill="#9fb4d0">В этом уроке предметов нет — работаем с самим прибором</text>';
    return `<svg viewBox="0 0 440 290" class="mm-scene-svg">${DEFS}<rect width="440" height="290" rx="14" fill="#1b2533"/><path d="M0 40H440M0 100H440M0 160H440M0 220H440M60 0V290M140 0V290M220 0V290M300 0V290M380 0V290" stroke="rgba(255,255,255,.035)"/>${lines}${body}${lbls}${marks}${note}</svg>`;
  }
  let labelsOn = true;

  // ---------- шаги ----------
  function resetState() { S = M.initial(L.id); scene = JSON.parse(JSON.stringify(M.sceneOf(L.id))); reading = null; hint = ''; stepDone = false; blown = ''; recompute(); }
  function recompute() {
    const r = M.measure(S, scene); reading = r;
    if (r.beep) sfx('beep');
    if (r.flash === 'spark' || r.flash === 'fuse') { if (blown !== r.flash + r.text) { blown = r.flash + r.text; sfx('pop'); if (window.FX) { const e = $('mmMeter'); if (e) { const b = e.getBoundingClientRect(); window.FX.smoke(b.left + b.width / 2, b.top + 80); } } } }
    return r;
  }
  const fmtOk = (t) => (t || '').replace(/\{r\}/g, (reading ? (reading.over ? '1' : reading.text) + ' ' + (reading.unit || '') : '')).trim();
  function stepCheck() {
    const s = L.steps[si]; if (!s || stepDone) return;
    if (s.t === 'dial') { if (M.dialMatch(s.d, S.dial)) return pass(s); const dd = M.DIAL[S.dial], want = M.DIAL[Array.isArray(s.d) ? s.d[0] : s.d]; hint = String(s.d).startsWith('kind:') ? '' : (want && dd && dd.kind === want.kind && s.rm ? s.rm : ''); }
    else if (s.t === 'task') {
      if (M.checkTask(s.sp, S)) { if (s.sp.any === undefined && false) return; return pass(s); }
      const dd = M.DIAL[S.dial], want = M.DIAL[Array.isArray(s.sp.dial) ? s.sp.dial[0] : s.sp.dial];
      if (want && dd && dd.kind === want.kind && dd.id !== want.id && s.rm) hint = s.rm; else hint = M.hintTask(s.sp, S);
    } else if (s.t === 'act') actCheck(s);
  }
  function actCheck(s) {
    const id = s.id, r = reading || {}, nothing = !S.red && !S.black;
    const on = (a, b) => (S.red === a && S.black === b) || (S.red === b && S.black === a);
    let ok = false;
    switch (id) {
      case 'jackB': ok = S.blackJack === 'COM'; break;
      case 'jackR': ok = S.redJack === 'VOM' && S.blackJack === 'COM'; break;
      case 'touch': ok = S.touching && r.beep; break;
      case 'lift': ok = !S.touching && nothing; break;
      case 'off': ok = nothing && S.dial === 'OFF'; break;
      case 'jack10': ok = S.redJack === 'A10' && S.blackJack === 'COM'; break;
      case 'reset': ok = nothing && S.redJack === 'VOM' && (M.DIAL[S.dial].kind === 'dcv' || S.dial === 'OFF'); break;
      case 'swOn': ok = swOn(scene.objs.find((o) => o.id === 'sw')) && on('sw.a', 'sw.b') && r.beep; break;
      case 'swOff': ok = !swOn(scene.objs.find((o) => o.id === 'sw')) && on('lamp.a', 'lamp.b') && M.DIAL[S.dial].kind === 'ohm' && !r.over; break;
      case 'btnHold': ok = !!S.held.btn && r.beep; break;
      case 'engine': ok = S.engine && r.num > 13.5; break;
      case 'finger': ok = S.finger; break;
      case 'fingerOff': ok = !S.finger; break;
      case 'err1': ok = !!s.__ran; break;
      case 'err2': ok = !!s.__ran; break;
      case 'pair1': ok = on('cab.L0', 'cab.R2') && r.beep; break;
      case 'pair2': ok = on('cab.L1', 'cab.R0') && r.beep; break;
      default: ok = false;
    }
    if (ok) pass(s); else hint = actHint(s);
  }
  function actHint(s) {
    switch (s.id) {
      case 'jackB': return S.blackJack && S.blackJack !== 'COM' ? 'Не туда! Чёрный щуп — всегда в COM.' : 'Выбери чёрный щуп и нажми на гнездо COM.';
      case 'jackR': return S.blackJack !== 'COM' ? 'Чёрный должен остаться в COM!' : S.redJack === 'A10' ? '10A — для большого тока. Сейчас нужно гнездо VΩmA (правое).' : 'Выбери красный щуп и нажми на гнездо VΩmA.';
      case 'jack10': return 'Выбери красный щуп и нажми на гнездо 10A (левое).';
      case 'touch': return 'Нажми «🤝 Соединить щупы».';
      case 'swOn': return 'Щупы — на винтики выключателя (любой порядок), потом нажми на выключатель: он должен включиться и запищать.';
      case 'swOff': return 'Выключи выключатель (нажми на него) и поставь щупы на винтики лампочки.';
      case 'btnHold': return 'Щупы на контакты кнопки, потом нажми и держи красную кнопку.';
      case 'engine': return 'Щупы — на клеммы, потом нажми «🔑 Завести мотор».';
      case 'pair1': return 'Красный щуп — на конец 1 (слева). Чёрным касайся концов А, Б, В — где запищит.';
      case 'pair2': return 'Теперь конец 2 слева. Чёрным — А, Б, В.';
      default: return '';
    }
  }
  function pass(s) { stepDone = true; hint = ''; sfx('ok'); const msg = s.ok ? fmtOk(s.ok) : (s.t === 'act' ? 'Готово!' : 'Верно!'); renderCard(msg); }

  // ---------- карточка ----------
  const para = (x) => String(x || '').split(/\n{2,}/).map((p) => '<p>' + p.replace(/\n/g, '<br>') + '</p>').join('');
  const MOOD = { happy: '😄', wow: '😮' };
  function renderCard(okMsg) {
    const s = L.steps[si], card = $('mmCard'); if (!card) return;
    const dots = L.steps.map((_, i) => `<i class="mm-dot${i === si ? ' cur' : ''}${i < si || (i === si && stepDone) ? ' ok' : ''}"></i>`).join('');
    let h = `<div class="mm-ch"><small>${esc(chOf(L).title)} · урок ${LESS.indexOf(L) + 1} из ${LESS.length}</small><h2>${esc(L.title)}</h2><div class="mm-dots">${dots}</div></div>`;
    if (!s) return;
    if (s.t === 'say') h += `<div class="mm-say"><span class="mm-mascot">${MOOD[s.mood] || '🧑‍🔧'}</span><div class="mm-txt">${para(s.x)}</div></div>` + (L.anim && si === 0 ? '<div class="mm-anim" id="mmAnim"></div>' : '') + `<div class="mm-foot"><button class="btn primary" data-mm="next">Дальше ▶</button></div>`;
    else if (s.t === 'quiz') { h += `<div class="mm-quiz"><h3>${s.q}</h3><div class="mm-opts">${s.a.map((o, i) => `<button class="mm-opt${answered ? (i === s.c ? ' right' : ' dim') : ''}" data-mm="ans" data-i="${i}"${answered ? ' disabled' : ''}>${esc(o)}</button>`).join('')}</div><div class="mm-why">${okMsg || ''}</div></div><div class="mm-foot">${answered ? '<button class="btn primary" data-mm="next">Дальше ▶</button>' : ''}</div>`; }
    else {
      const label = s.k || (s.t === 'dial' ? 'Поверни ручку мультиметра' : s.t === 'task' ? 'Поставь режим и щупы' : 'Сделай, как сказано');
      h += `<div class="mm-say"><span class="mm-mascot">🧑‍🔧</span><div class="mm-txt">${para(s.x)}</div></div><div class="mm-task${stepDone ? ' ok' : ''}"><b>${stepDone ? '✅' : '🎯'} Задание:</b> ${stepDone ? '' : label}${stepDone ? `<div class="mm-okmsg">${okMsg || ''}</div>` : (hint ? `<div class="mm-hint">💡 ${hint}</div>` : '')}</div><div class="mm-foot">${stepDone ? '<button class="btn primary" data-mm="next">Дальше ▶</button>' : '<button class="btn inline" data-mm="skip">Пропустить задание</button>'}</div>`;
    }
    card.innerHTML = h;
    const an = $('mmAnim'); if (an && window.GuideAnim && window.GuideAnim[L.anim]) { killAnim(); stopAnim = window.GuideAnim[L.anim](an); }
  }
  let stopAnim = null; const killAnim = () => { if (stopAnim) { try { stopAnim(); } catch (e) { /* не критично */ } stopAnim = null; } };
  const chOf = (l) => D.chapters.find((c) => c.id === l.ch);

  function actionsHtml() {
    const o = scene.objs, a = [];
    a.push('<button class="btn inline" data-mm="touch">🤝 Соединить щупы</button>', '<button class="btn inline" data-mm="lift">↺ Убрать щупы</button>');
    if (o.some((x) => x.type === 'car')) a.push('<button class="btn inline" data-mm="engine">🔑 Завести мотор</button>');
    if (L.id === 'c5l4') a.push(`<button class="btn inline" data-mm="finger">${S.finger ? '✋ Убрать пальцы' : '👆 Взять пальцами'}</button>`);
    if (L.id === 'c7l5') a.push('<button class="btn inline" data-mm="err1">▶ Ошибка №1</button>', '<button class="btn inline" data-mm="err2">▶ Ошибка №2</button>');
    a.push(`<button class="btn inline" data-mm="labels">${labelsOn ? '🏷 Подписи: вкл' : '🏷 Подписи: выкл'}</button>`);
    return a.join('');
  }
  function status() {
    const j = (x) => (x === 'VOM' ? 'VΩmA' : x || '—'), p = (x) => (x ? x.replace('.', ' → ') : '—');
    return `<div class="mm-stat"><span class="rd">● Красный: гнездо <b>${j(S.redJack)}</b>, точка <b>${p(S.red)}</b></span><span class="bk">● Чёрный: гнездо <b>${j(S.blackJack)}</b>, точка <b>${p(S.black)}</b></span></div>`;
  }
  function renderStage() {
    const st2 = $('mmStage'), mt = $('mmMeter'); if (!st2 || !mt) return;
    st2.innerHTML = sceneSvg() + `<div class="mm-acts">${actionsHtml()}</div>`;
    mt.innerHTML = meterSvg() + `<div class="mm-probes"><button class="mm-pr red${S.sel === 'red' ? ' on' : ''}" data-mm="sel" data-p="red">Красный щуп</button><button class="mm-pr blk${S.sel === 'black' ? ' on' : ''}" data-mm="sel" data-p="black">Чёрный щуп</button></div><div class="mm-step"><button class="btn inline" data-mm="dm">◀</button><span>${esc(M.dialName(S.dial))}</span><button class="btn inline" data-mm="dp">▶</button></div>` + status() + `<div class="mm-warn">${reading && reading.notes.length ? '⚠ ' + esc(reading.notes[0]) : ''}</div>`;
  }
  function renderNav() {
    const n = $('mmNav'); if (!n) return;
    n.innerHTML = D.chapters.map((c) => `<div class="mm-nc" style="--c:${c.color}"><div class="mm-nh"><span>${c.icon}</span> ${esc(c.title)}</div>${LESS.filter((l) => l.ch === c.id).map((l) => { const lock = !unlocked(l.id); return `<button class="mm-nl${l.id === L.id ? ' on' : ''}${isDone(l.id) ? ' ok' : ''}${lock ? ' lock' : ''}" data-mm="lesson" data-id="${l.id}">${isDone(l.id) ? '✅' : lock ? '🔒' : '▫'} ${esc(l.title)}</button>`; }).join('')}</div>`).join('');
    const total = LESS.length, dn = LESS.filter((l) => isDone(l.id)).length; const pr = $('mmProg'); if (pr) pr.textContent = dn + ' / ' + total;
  }
  function renderAll() { renderNav(); renderCard(); renderStage(); }

  function load(id, step) {
    L = byId(id) || LESS[0]; si = step || 0; answered = false; st.cur = L.id; save(); resetState(); renderAll(); stepCheck(); renderStage(); if (L.steps[si] && ['dial', 'task', 'act'].includes(L.steps[si].t)) renderCard();
  }
  function advance() {
    killAnim(); const s = L.steps[si];
    if (si < L.steps.length - 1) { si++; answered = false; stepDone = false; hint = ''; renderCard(); stepCheck(); if (L.steps[si].t !== 'say' && L.steps[si].t !== 'quiz') renderCard(); renderNav(); sfx('tick'); return; }
    finish();
  }
  function finish() {
    st.done[L.id] = true; save(); sfx('win'); if (window.FX) window.FX.confetti();
    const nx = nextOf(L.id), card = $('mmCard'); renderNav();
    const quizN = L.steps.filter((s) => s.t === 'quiz').length;
    card.innerHTML = `<div class="mm-win"><div class="mm-big">🎉</div><h2>Урок пройден!</h2><p><b>${esc(L.title)}</b></p>${L.summary ? `<div class="mm-sum"><b>Запомни:</b> ${L.summary}</div>` : ''}<div class="mm-foot">${nx ? `<button class="btn primary" data-mm="lesson" data-id="${nx.id}">Следующий урок ▶</button>` : '<button class="btn primary" data-mm="x">Завершить 🎓</button>'}<button class="btn inline" data-mm="again">↺ Повторить</button></div></div>`;
    if (onDone) { try { onDone(L.id); } catch (e) { /* не критично */ } }
    if (window.Guide && window.Guide.markMM) { try { window.Guide.markMM(L.id); } catch (e) { /* не критично */ } }
    if (window.Game && window.Game.refresh) { try { window.Game.refresh(true); } catch (e) { /* не критично */ } }
  }

  // ---------- действия ----------
  function touchProbes(on) { S.touching = on; if (on) { S.red = null; S.black = null; } recompute(); stepCheck(); renderStage(); if (on) sfx('probe'); if (!stepDone) renderCard(); }
  function placeAt(pt) {
    S.touching = false; const w = S.sel;
    if (w === 'red') { if (S.red === pt) S.red = null; else { S.red = pt; if (S.black === pt) S.black = null; S.sel = 'black'; } }
    else { if (S.black === pt) S.black = null; else { S.black = pt; if (S.red === pt) S.red = null; } }
    sfx('probe'); after();
  }
  function after() { recompute(); const was = stepDone; stepCheck(); renderStage(); if (!was && !stepDone) renderCard(); }
  function setJack(j) {
    const w = S.sel, key = w === 'red' ? 'redJack' : 'blackJack';
    if (S[key] === j) S[key] = null; else { S[key] = j; if (w === 'red' && S.blackJack === j) S.blackJack = null; if (w === 'black' && S.redJack === j) S.redJack = null; }
    sfx('click'); if (w === 'red' && S.redJack && !S.blackJack) S.sel = 'black'; after();
  }
  function setDial(id) { if (S.dial === id) return; S.dial = id; sfx('click'); after(); }
  function stepDial(dir) { const i = (M.DIAL[S.dial].index + dir + M.DIALS.length) % M.DIALS.length; setDial(M.DIALS[i].id); }
  function runErr(n) {
    const ss = L.steps.find((x) => x.id === 'err' + n); const sc = scene.objs.find((o) => o.id === 'bat'); const S2 = M.empty();
    if (n === 1) { S2.dial = 'DCV20'; S2.redJack = 'A10'; S2.blackJack = 'COM'; } else { S2.dial = 'DCA200m'; S2.redJack = 'VOM'; S2.blackJack = 'COM'; }
    S2.red = 'bat.p'; S2.black = 'bat.n'; S = S2; scene.objs = scene.objs.length ? scene.objs : []; recompute(); renderStage();
    if (ss) { ss.__ran = true; }
    stepCheck(); renderStage();
  }

  function onClick(e) {
    const t = e.target.closest('[data-mm],[data-dial],[data-jack],[data-pt],[data-toggle]'); if (!t) return;
    if (t.dataset.dial) return setDial(t.dataset.dial);
    if (t.dataset.jack) return setJack(t.dataset.jack);
    if (t.dataset.toggle) { const o = scene.objs.find((x) => x.id === t.dataset.toggle); S.sw[o.id] = !swOn(o); sfx('click'); return after(); }
    if (t.dataset.pt) return placeAt(t.dataset.pt);
    const a = t.dataset.mm;
    if (a === 'x') return close();
    if (a === 'menu') return ov.classList.toggle('nav-open');
    if (a === 'lesson') { const id = t.dataset.id; if (!unlocked(id)) { sfx('bad'); return; } ov.classList.remove('nav-open'); return load(id); }
    if (a === 'again') return load(L.id);
    if (a === 'next') return advance();
    if (a === 'skip') { stepDone = true; sfx('tick'); return advance(); }
    if (a === 'ans') { if (answered) return; const s = L.steps[si], i = +t.dataset.i; answered = true; const ok = i === s.c; sfx(ok ? 'ok' : 'bad'); renderCard((ok ? '<b class="ok">Верно!</b> ' : '<b class="bad">Не совсем.</b> ') + (s.y || '')); document.querySelectorAll('.mm-opt').forEach((b, k) => { b.classList.add(k === s.c ? 'right' : k === i ? 'wrong' : 'dim'); }); return; }
    if (a === 'sel') { S.sel = t.dataset.p; return renderStage(); }
    if (a === 'touch') return touchProbes(!S.touching);
    if (a === 'lift') { S.red = null; S.black = null; S.touching = false; S.sel = 'red'; sfx('tick'); return after(); }
    if (a === 'dm') return stepDial(-1);
    if (a === 'dp') return stepDial(1);
    if (a === 'labels') { labelsOn = !labelsOn; return renderStage(); }
    if (a === 'engine') { S.engine = !S.engine; sfx(S.engine ? 'power' : 'off'); return after(); }
    if (a === 'finger') { S.finger = !S.finger; sfx('tick'); return after(); }
    if (a === 'err1') return runErr(1);
    if (a === 'err2') return runErr(2);
  }
  function onDown(e) { const h = e.target.closest('[data-hold]'); if (!h) return; e.preventDefault(); S.held[h.dataset.hold] = true; sfx('click'); after(); }
  function onUp() { let any = false; Object.keys(S.held).forEach((k) => { if (S.held[k]) { S.held[k] = false; any = true; } }); if (any && ov && !ov.hidden) after(); }

  // ---------- окно ----------
  function build() {
    ov = document.createElement('div'); ov.id = 'mm'; ov.hidden = true;
    ov.innerHTML = '<div class="mm-box"><div class="mm-top"><b class="mm-logo">🎛️ Школа мультиметра</b><span class="mm-prog" id="mmProg"></span><button class="btn inline" data-mm="menu">☰ Уроки</button><button class="btn inline" data-mm="x">✕</button></div><div class="mm-main"><aside class="mm-nav" id="mmNav"></aside><div class="mm-work"><section class="mm-card" id="mmCard"></section><section class="mm-stage" id="mmStage"></section><section class="mm-meterbox" id="mmMeter"></section></div></div></div>';
    document.body.appendChild(ov); ov.addEventListener('click', onClick); ov.addEventListener('pointerdown', onDown); window.addEventListener('pointerup', onUp);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ov && !ov.hidden) close(); });
  }
  function open(id, opt) {
    if (!ov) build(); onDone = opt && opt.onDone || null;
    ov.hidden = false; document.body.classList.add('mm-open'); ov.classList.remove('nav-open');
    const want = id && byId(id) ? id : (isDone(st.cur) && nextOf(st.cur) ? nextOf(st.cur).id : st.cur);
    load(unlocked(want) ? want : LESS[firstOpen()].id); sfx('tick');
  }
  function close() { if (!ov) return; killAnim(); ov.hidden = true; document.body.classList.remove('mm-open'); }
  { const b = $('mmBtn'); if (b) b.onclick = () => open(); }
  window.MMSchool = { open, close, isDone, state: () => st, lessons: () => LESS.length, doneCount: () => LESS.filter((l) => isDone(l.id)).length };
})();
