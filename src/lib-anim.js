/*
 * Интерактивные анимации для справочника. Каждая: (host) → { tick(dt, now), stop() }.
 * Ползунки и кнопки создаёт widget(); формулы — те же, что в симуляторе.
 */
(function (root) {
  'use strict';
  const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };
  const f1 = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',');
  const fmtI = (a) => (a >= 1 ? f1(a) + ' А' : a >= 1e-3 ? f1(a * 1e3) + ' мА' : f1(a * 1e6) + ' мкА');
  const fmtR = (r) => (r >= 1e6 ? f1(r / 1e6) + ' МΩ' : r >= 1e3 ? f1(r / 1e3) + ' кΩ' : f1(r) + ' Ω');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function widget(host, o) {
    host.innerHTML = '';
    const box = el('<div class="an"></div>'), sv = el(`<svg viewBox="0 0 360 150" class="an-svg" xmlns="http://www.w3.org/2000/svg">${o.svg}</svg>`);
    box.appendChild(sv);
    const ctr = el('<div class="an-ctr"></div>'), vals = {};
    (o.controls || []).forEach((c) => {
      if (c.type === 'button') {
        const b = el(`<button class="btn inline" type="button">${c.label}</button>`);
        b.onclick = () => c.on(vals, b);
        ctr.appendChild(b);
      } else {
        const row = el(`<label class="an-row"><span>${c.label}</span><input type="range" min="${c.min}" max="${c.max}" step="${c.step || 1}" value="${c.val}"><b></b></label>`);
        const inp = row.querySelector('input'), out = row.querySelector('b');
        const upd = () => { vals[c.id] = +inp.value; out.textContent = c.fmt ? c.fmt(vals[c.id]) : vals[c.id]; };
        inp.oninput = upd; upd(); ctr.appendChild(row);
      }
    });
    const info = el('<div class="an-info"></div>');
    box.appendChild(ctr); box.appendChild(info); host.appendChild(box);
    return { sv, vals, info, q: (s) => sv.querySelector(s), qa: (s) => [...sv.querySelectorAll(s)] };
  }

  // замкнутый контур для точек-«электронов»
  const LOOP = { x0: 40, x1: 320, y0: 28, y1: 122 };
  const per = (LOOP.x1 - LOOP.x0 + LOOP.y1 - LOOP.y0) * 2;
  function loopPt(t) {
    let d = ((t % 1) + 1) % 1 * per; const w = LOOP.x1 - LOOP.x0, h = LOOP.y1 - LOOP.y0;
    if (d < w) return [LOOP.x0 + d, LOOP.y0]; d -= w;
    if (d < h) return [LOOP.x1, LOOP.y0 + d]; d -= h;
    if (d < w) return [LOOP.x1 - d, LOOP.y1]; d -= w;
    return [LOOP.x0, LOOP.y1 - d];
  }
  const wireRect = `<rect x="${LOOP.x0}" y="${LOOP.y0}" width="${LOOP.x1 - LOOP.x0}" height="${LOOP.y1 - LOOP.y0}" rx="6" fill="none" stroke="#5d7391" stroke-width="3"/>`;
  const dotsG = (n) => `<g class="dots">${Array.from({ length: n }, () => '<circle r="3.2" fill="#52c5ff"/>').join('')}</g>`;
  const battery = `<rect x="22" y="58" width="36" height="34" fill="#0b1220"/><path d="M30 62V88" stroke="#cfe3f7" stroke-width="3"/><path d="M42 68V82" stroke="#cfe3f7" stroke-width="6"/><text x="22" y="60" fill="#ff9aa5" font-size="11">+</text><text x="45" y="104" fill="#a5b6cd" font-size="10">9 В</text>`;
  const resistorSym = (x, y, id) => `<g transform="translate(${x} ${y})"><rect x="-26" y="-26" width="52" height="52" fill="#0b1220"/><path class="${id}" d="M0-24V-18L8-12L-8 0L8 12L-8 24L0 18V24" stroke="#cfe3f7" stroke-width="3" fill="none"/><rect class="${id}-glow" x="-14" y="-24" width="28" height="48" rx="6" fill="#ff7a3d" opacity="0"/></g>`;

  function moveDots(sv, phase, n) {
    const ds = sv.querySelectorAll('.dots circle');
    ds.forEach((c, k) => { const p = loopPt(phase + k / n); c.setAttribute('cx', p[0].toFixed(1)); c.setAttribute('cy', p[1].toFixed(1)); });
  }

  const A = {};

  A.flow = (host) => {
    const w = widget(host, {
      svg: wireRect + battery + resistorSym(320, 75, 'rz').replace('translate(320 75)', 'translate(320 75) rotate(0)') + dotsG(16),
      controls: [{ id: 'R', label: 'Сопротивление нагрузки', min: 10, max: 1000, step: 10, val: 300, fmt: fmtR }],
    });
    let ph = 0;
    return { tick(dt) { const I = 9 / w.vals.R; ph += I * 6 * dt; moveDots(w.sv, ph, 16); w.q('.rz-glow').setAttribute('opacity', clamp(I * 9 / 0.25 * 0.25, 0, 0.7)); w.info.textContent = `I = U / R = 9 В / ${fmtR(w.vals.R)} = ${fmtI(I)}. Точки — электроны (условно, показано направление тока): чем меньше сопротивление, тем быстрее поток.`; } };
  };

  A.ohm = (host, comp) => {
    const lamp = comp && comp.type === 'lamp';
    const w = widget(host, {
      svg: wireRect + `<rect x="22" y="58" width="36" height="34" fill="#0b1220"/><path d="M30 62V88" stroke="#cfe3f7" stroke-width="3"/><path d="M42 68V82" stroke="#cfe3f7" stroke-width="6"/>` +
        (lamp ? `<g transform="translate(320 75)"><rect x="-24" y="-26" width="48" height="52" fill="#0b1220"/><circle class="bulb" r="17" fill="#ffd166" opacity="0.1" /><circle r="17" fill="none" stroke="#cfe3f7" stroke-width="3"/><path d="M-9 9L9-9M-9-9L9 9" stroke="#cfe3f7" stroke-width="2"/></g>` : resistorSym(320, 75, 'rz')) + dotsG(16) + `<text id="uu" x="48" y="112" fill="#a5b6cd" font-size="11"></text>`,
      controls: [{ id: 'U', label: 'Напряжение', min: 0, max: 12, step: 0.5, val: 9, fmt: (v) => f1(v) + ' В' }, { id: 'R', label: 'Сопротивление', min: 10, max: 1000, step: 10, val: 300, fmt: fmtR }],
    });
    let ph = 0;
    return { tick(dt) {
      const U = w.vals.U, R = w.vals.R, I = U / R, P = U * I;
      ph += I * 6 * dt; moveDots(w.sv, ph, 16);
      const g = w.q(lamp ? '.bulb' : '.rz-glow'); if (g) g.setAttribute('opacity', clamp(P / (lamp ? 1.5 : 0.5), 0.05, 0.95));
      const warn = !lamp && P > 0.25 ? ' Резистор на 0.25 Вт перегрет!' : '';
      w.info.textContent = `I = ${f1(U)} / ${f1(R)} = ${fmtI(I)};  P = U · I = ${f1(P * 1000)} мВт.${warn} Измени U или R и посмотри, как меняется ток.`;
    } };
  };

  A.switch = (host) => {
    let on = false;
    const w = widget(host, {
      svg: wireRect + battery + `<rect x="150" y="14" width="60" height="28" fill="#0b1220"/><circle cx="156" cy="28" r="3.5" fill="#cfe3f7"/><circle cx="204" cy="28" r="3.5" fill="#cfe3f7"/><path class="lever" d="M156 28L202 12" stroke="#cfe3f7" stroke-width="4" stroke-linecap="round"/><g transform="translate(320 75)"><rect x="-24" y="-26" width="48" height="52" fill="#0b1220"/><circle class="bulb" r="17" fill="#ffd166" opacity="0.1"/><circle r="17" fill="none" stroke="#cfe3f7" stroke-width="3"/><path d="M-9 9L9-9M-9-9L9 9" stroke="#cfe3f7" stroke-width="2"/></g>` + dotsG(16),
      controls: [{ type: 'button', label: 'Нажать выключатель', on: () => { on = !on; } }],
    });
    let ph = 0;
    return { tick(dt) {
      w.q('.lever').setAttribute('d', on ? 'M156 28L204 28' : 'M156 28L202 12');
      if (on) ph += 0.25 * dt; moveDots(w.sv, ph, 16);
      w.qa('.dots circle').forEach((c) => c.setAttribute('opacity', on ? 1 : 0));
      w.q('.bulb').setAttribute('opacity', on ? 0.9 : 0.08);
      w.info.textContent = on ? 'Контакты замкнуты: цепь замкнута в кольцо, ток течёт, лампа горит.' : 'Контакты разомкнуты: цепь разорвана, тока нет, лампа не горит.';
    } };
  };

  A.diode = (host, comp) => {
    let rev = false; const led = comp && (comp.type === 'led');
    const w = widget(host, {
      svg: wireRect + battery + `<g transform="translate(180 28)"><rect x="-30" y="-16" width="60" height="32" fill="#0b1220"/><path class="tri" d="M-14-12L14 0L-14 12Z" fill="none" stroke="#cfe3f7" stroke-width="3" stroke-linejoin="round"/><path d="M14-13V13" stroke="#cfe3f7" stroke-width="3"/><circle class="gl" cx="0" cy="0" r="22" fill="#ff4d5e" opacity="0"/></g><text x="150" y="60" fill="#a5b6cd" font-size="10">анод</text><text x="190" y="60" fill="#a5b6cd" font-size="10">катод</text>` + resistorSym(320, 75, 'rz') + dotsG(16),
      controls: [{ type: 'button', label: 'Перевернуть диод', on: () => { rev = !rev; } }],
    });
    let ph = 0;
    return { tick(dt) {
      const g = w.q('g[transform="translate(180 28)"]'); g.setAttribute('transform', `translate(180 28) scale(${rev ? -1 : 1} 1)`);
      const flow = !rev; if (flow) ph += 0.2 * dt; moveDots(w.sv, ph, 16);
      w.qa('.dots circle').forEach((c) => c.setAttribute('opacity', flow ? 1 : 0));
      w.q('.gl').setAttribute('opacity', flow && led ? 0.7 : 0);
      w.info.textContent = flow ? 'Ток идёт по стрелке: от анода к катоду. Диод открыт' + (led ? ', светодиод светится.' : '.') : 'Диод включён наоборот: он заперт, тока нет. Диод — «клапан» для тока.';
    } };
  };

  A.zener = (host) => {
    const w = widget(host, {
      svg: `<rect x="60" y="20" width="60" height="110" fill="#0e1c30" stroke="#30445f"/><rect class="bi" x="60" y="130" width="60" height="0" fill="#52c5ff"/><rect x="220" y="20" width="60" height="110" fill="#0e1c30" stroke="#30445f"/><rect class="bo" x="220" y="130" width="60" height="0" fill="#4bd49a"/><path d="M200 55H300" stroke="#ffd166" stroke-dasharray="4 3"/><text x="62" y="14" fill="#a5b6cd" font-size="11">вход (обратный)</text><text x="222" y="14" fill="#a5b6cd" font-size="11">выход</text><text x="285" y="52" fill="#ffd166" font-size="10">5,1 В</text>`,
      controls: [{ id: 'V', label: 'Входное напряжение', min: 0, max: 12, step: 0.1, val: 9, fmt: (v) => f1(v) + ' В' }],
    });
    return { tick() { const V = w.vals.V, o = Math.min(V, 5.1); w.q('.bi').setAttribute('height', (V / 12 * 110).toFixed(1)); w.q('.bi').setAttribute('y', (130 - V / 12 * 110).toFixed(1)); w.q('.bo').setAttribute('height', (o / 12 * 110).toFixed(1)); w.q('.bo').setAttribute('y', (130 - o / 12 * 110).toFixed(1)); w.info.textContent = V < 5.1 ? `Вход ниже 5,1 В: стабилитрон закрыт, выход = вход = ${f1(V)} В.` : `Вход ${f1(V)} В выше напряжения стабилизации: стабилитрон открылся и «срезает» выход до 5,1 В. Излишек гасит токоограничивающий резистор.`; } };
  };

  A.divider = (host) => {
    const w = widget(host, {
      svg: `<path d="M120 10V28M120 124V140" stroke="#5d7391" stroke-width="3"/><rect x="100" y="28" width="40" height="44" fill="none" stroke="#cfe3f7" stroke-width="3"/><rect x="100" y="84" width="40" height="40" fill="none" stroke="#cfe3f7" stroke-width="3"/><path d="M120 72V84" stroke="#5d7391" stroke-width="3"/><path d="M140 78H200" stroke="#ffd166" stroke-width="3"/><text x="60" y="54" fill="#a5b6cd" font-size="11">R1</text><text x="60" y="108" fill="#a5b6cd" font-size="11">R2</text><text x="104" y="8" fill="#ff9aa5" font-size="11">+9 В</text><rect x="220" y="20" width="40" height="110" fill="#0e1c30" stroke="#30445f"/><rect class="bo" x="220" y="130" width="40" height="0" fill="#ffd166"/><text x="214" y="14" fill="#a5b6cd" font-size="11">Uвых</text><circle class="mv" cx="200" cy="78" r="5" fill="#ffd166"/>`,
      controls: [{ id: 'p', label: 'Положение движка / R2', min: 0, max: 100, step: 1, val: 50, fmt: (v) => v + '%' }],
    });
    return { tick() { const p = w.vals.p / 100, U = 9 * p; w.q('.bo').setAttribute('height', (U / 9 * 110).toFixed(1)); w.q('.bo').setAttribute('y', (130 - U / 9 * 110).toFixed(1)); w.q('.mv').setAttribute('cy', (28 + (1 - p) * 96).toFixed(1)); w.info.textContent = `Uвых = U · R2 / (R1 + R2) = 9 В · ${w.vals.p}% = ${f1(U)} В. Так потенциометр превращает положение ручки в напряжение.`; } };
  };

  A.sensor = (host, comp) => {
    const ldr = !comp || comp.type === 'ldr';
    const w = widget(host, {
      svg: `<path d="M110 10V30M110 120V140" stroke="#5d7391" stroke-width="3"/><rect x="92" y="30" width="36" height="40" fill="none" stroke="#cfe3f7" stroke-width="3"/><text x="60" y="54" fill="#a5b6cd" font-size="11">${ldr ? 'фото' : 'NTC'}</text><rect x="92" y="82" width="36" height="38" fill="none" stroke="#cfe3f7" stroke-width="3"/><text x="52" y="106" fill="#a5b6cd" font-size="11">10 кΩ</text><path d="M110 70V82M128 76H190" stroke="#5d7391" stroke-width="3"/><g class="ico"></g><rect x="260" y="20" width="40" height="110" fill="#0e1c30" stroke="#30445f"/><rect class="bo" x="260" y="130" width="40" height="0" fill="#ffd166"/><text x="252" y="14" fill="#a5b6cd" font-size="11">Uвых</text>`,
      controls: ldr ? [{ id: 'x', label: 'Освещённость', min: 0, max: 100, step: 1, val: 50, fmt: (v) => v + '%' }] : [{ id: 'x', label: 'Температура', min: -20, max: 100, step: 1, val: 25, fmt: (v) => v + ' °C' }],
    });
    return { tick(dt, now) {
      const x = w.vals.x; let R;
      if (ldr) R = 1e5 * Math.pow(0.005, x / 100); else R = 10000 * Math.exp(3950 * (1 / (x + 273.15) - 1 / 298.15));
      const U = 9 * 10000 / (R + 10000);
      w.q('.bo').setAttribute('height', (U / 9 * 110).toFixed(1)); w.q('.bo').setAttribute('y', (130 - U / 9 * 110).toFixed(1));
      const ico = w.q('.ico');
      if (ldr) { const l = x / 100, r = 6 + 12 * l; ico.innerHTML = `<circle cx="190" cy="40" r="${r}" fill="#ffd166" opacity="${0.3 + 0.7 * l}"/>` + Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 4 + now / 2000; return `<line x1="${190 + (r + 3) * Math.cos(a)}" y1="${40 + (r + 3) * Math.sin(a)}" x2="${190 + (r + 7 + 8 * l) * Math.cos(a)}" y2="${40 + (r + 7 + 8 * l) * Math.sin(a)}" stroke="#ffd166" stroke-width="2.5" opacity="${0.3 + 0.7 * l}"/>`; }).join(''); }
      else { const hue = Math.round(210 - 210 * clamp((x + 20) / 120, 0, 1)); ico.innerHTML = `<rect x="182" y="${60 - (x + 20) / 120 * 44}" width="12" height="${(x + 20) / 120 * 44 + 4}" fill="hsl(${hue},75%,50%)"/><rect x="180" y="14" width="16" height="54" rx="8" fill="none" stroke="#cfe3f7" stroke-width="2"/>`; }
      w.info.textContent = `${ldr ? 'Свет ' + x + '%' : x + ' °C'}: сопротивление датчика ${fmtR(R)}, напряжение на нижнем резисторе ${f1(U)} В. ${ldr ? 'Чем светлее, тем сопротивление меньше.' : 'Чем теплее, тем сопротивление меньше.'}`;
    } };
  };

  A.cap = (host) => {
    let target = 9, v = 0; const hist = [];
    const w = widget(host, {
      svg: `<rect x="20" y="20" width="80" height="110" fill="none" stroke="#30445f"/><rect x="40" y="28" width="6" height="94" fill="#cfe3f7"/><rect x="74" y="28" width="6" height="94" fill="#cfe3f7"/><rect class="plus" x="46" y="28" width="6" height="0" fill="#ff9aa5"/><rect class="fill" x="46" y="122" width="28" height="0" fill="#52c5ff" opacity=".55"/><text x="22" y="14" fill="#a5b6cd" font-size="11">конденсатор</text><rect x="130" y="20" width="220" height="110" fill="#0e1c30" stroke="#30445f"/><path class="grid" d="M130 75H350" stroke="#30445f" stroke-dasharray="3 3"/><path class="curve" fill="none" stroke="#4bd49a" stroke-width="2.5"/><circle class="pt" r="4" fill="#ffd166"/><text x="134" y="34" fill="#a5b6cd" font-size="10">U, В</text><text x="320" y="144" fill="#a5b6cd" font-size="10">время</text><path class="tau" stroke="#ffd166" stroke-dasharray="3 3"/>`,
      controls: [{ id: 'tau', label: 'Постоянная времени τ = R·C', min: 0.3, max: 3, step: 0.1, val: 1, fmt: (x) => f1(x) + ' с' }, { type: 'button', label: 'Зарядить', on: () => { target = 9; } }, { type: 'button', label: 'Разрядить', on: () => { target = 0; } }],
    });
    let t = 0;
    return { tick(dt) {
      const tau = w.vals.tau; v += (target - v) * (1 - Math.exp(-dt / tau)); t += dt;
      hist.push(v); if (hist.length > 220) hist.shift();
      const pts = hist.map((h, k) => `${130 + k},${(128 - h / 9 * 104).toFixed(1)}`);
      w.q('.curve').setAttribute('d', 'M' + pts.join('L'));
      const last = hist.length - 1; w.q('.pt').setAttribute('cx', 130 + last); w.q('.pt').setAttribute('cy', (128 - v / 9 * 104).toFixed(1));
      w.q('.fill').setAttribute('height', (v / 9 * 94).toFixed(1)); w.q('.fill').setAttribute('y', (122 - v / 9 * 94).toFixed(1));
      w.q('.plus').setAttribute('height', 0);
      w.info.textContent = `Напряжение на конденсаторе: ${f1(v)} В из 9 В. За время τ (${f1(tau)} с) заряд достигает 63%, за 5τ — практически 100%. Меняй τ и нажимай «Зарядить» / «Разрядить».`;
    } };
  };

  A.coil = (host) => {
    let on = false, i = 0; const hist = [];
    const w = widget(host, {
      svg: `<g transform="translate(70 75)"><g class="field"></g><path d="M-40 0C-40-26-24-26-20 0C-16-26 0-26 4 0C8-26 24-26 28 0C32-26 48-26 50 0" transform="translate(-5 0)" fill="none" stroke="#cfe3f7" stroke-width="3"/></g><rect x="150" y="20" width="200" height="110" fill="#0e1c30" stroke="#30445f"/><path class="curve" fill="none" stroke="#ff9aa5" stroke-width="2.5"/><text x="154" y="34" fill="#a5b6cd" font-size="10">ток катушки</text><text class="spike" x="260" y="60" fill="#ffd166" font-size="11"></text>`,
      controls: [{ id: 'tau', label: 'Постоянная времени τ = L/R', min: 0.2, max: 2, step: 0.1, val: 0.8, fmt: (x) => f1(x) + ' с' }, { type: 'button', label: 'Включить / выключить', on: () => { on = !on; } }],
    });
    return { tick(dt) {
      const tau = w.vals.tau; i += ((on ? 1 : 0) - i) * (1 - Math.exp(-dt / tau));
      hist.push(i); if (hist.length > 200) hist.shift();
      w.q('.curve').setAttribute('d', 'M' + hist.map((h, k) => `${152 + k},${(126 - h * 90).toFixed(1)}`).join('L'));
      w.q('.field').innerHTML = [1, 2, 3].map((k) => `<ellipse rx="${10 + 12 * k * i}" ry="${6 + 10 * k * i}" fill="none" stroke="#52c5ff" stroke-width="1.5" opacity="${0.25 + 0.5 * i}"/>`).join('');
      w.info.textContent = on ? `Ток нарастает не мгновенно: катушка сопротивляется изменению. Сейчас ${Math.round(i * 100)}% от максимума, магнитное поле растёт.` : (i > 0.05 ? 'Ток падает плавно, катушка поддерживает его энергией поля. Резкое размыкание вызывает выброс напряжения, поэтому ставят защитный диод.' : 'Тока нет. Нажми «Включить / выключить».');
    } };
  };

  A.valve = (host, comp) => {
    const mos = comp && comp.type === 'nmos';
    const w = widget(host, {
      svg: `<rect x="30" y="60" width="300" height="30" rx="4" fill="#0e1c30" stroke="#30445f"/><rect x="170" y="20" width="14" height="${mos ? 34 : 34}" fill="#8a97ab"/><rect class="gate" x="158" y="52" width="38" height="8" fill="#cfe3f7"/><rect x="164" y="90" width="26" height="0" fill="none"/><text x="30" y="52" fill="#a5b6cd" font-size="11">${mos ? 'сток → исток' : 'коллектор → эмиттер'} (большой ток)</text><text x="196" y="30" fill="#a5b6cd" font-size="11">${mos ? 'затвор' : 'база'} (малый сигнал)</text>${dotsG(0)}<g class="fl"></g>`,
      controls: [{ id: 'b', label: mos ? 'Напряжение на затворе' : 'Ток базы', min: 0, max: mos ? 5 : 6, step: 0.1, val: 0, fmt: (x) => (mos ? f1(x) + ' В' : f1(x) + ' мА') }],
    });
    let ph = 0; const N = 14;
    return { tick(dt) {
      const b = w.vals.b; let k;
      if (mos) k = clamp((b - 2) / 2, 0, 1); else k = clamp(b * 100 / 330, 0, 1);
      w.q('.gate').setAttribute('y', (52 - k * 22).toFixed(1));
      ph += k * 0.6 * dt;
      w.q('.fl').innerHTML = Array.from({ length: N }, (_, j) => { const x = 30 + ((((j / N + ph) % 1) + 1) % 1) * 300; return `<circle cx="${x.toFixed(1)}" cy="75" r="3.4" fill="#52c5ff" opacity="${k > 0.02 ? 1 : 0}"/>`; }).join('');
      w.info.textContent = mos ? `Uзи = ${f1(b)} В. Порог около 2 В: ниже — «кран» закрыт, выше — канал открывается (${Math.round(k * 100)}%). Управляет не ток, а напряжение на затворе.` : `Iб = ${f1(b)} мА → Iк = β·Iб = 100 · ${f1(b)} = ${f1(b * 100)} мА (максимум для нашей схемы 330 мА, дальше — насыщение). Малый ток открывает «кран» для большого потока.`;
    } };
  };

  A.opamp = (host) => {
    const w = widget(host, {
      svg: `<path d="M110 35L240 75L110 115Z" fill="#0e1c30" stroke="#cfe3f7" stroke-width="3"/><text x="118" y="60" fill="#cfe3f7" font-size="16">+</text><text x="118" y="100" fill="#cfe3f7" font-size="18">−</text><path d="M60 55H110M60 95H110M240 75H300" stroke="#5d7391" stroke-width="3"/><text x="30" y="58" fill="#a5b6cd" font-size="11">V+</text><text x="30" y="98" fill="#a5b6cd" font-size="11">V−</text><circle class="led" cx="320" cy="75" r="14" fill="#4bd49a" opacity="0.15"/><text class="o" x="262" y="66" fill="#ffd166" font-size="12"></text>`,
      controls: [{ id: 'p', label: 'Напряжение на «+»', min: 0, max: 9, step: 0.1, val: 5, fmt: (x) => f1(x) + ' В' }, { id: 'm', label: 'Напряжение на «−»', min: 0, max: 9, step: 0.1, val: 4.5, fmt: (x) => f1(x) + ' В' }],
    });
    return { tick() { const d = w.vals.p - w.vals.m, out = clamp(d * 1e5, -8, 8); w.q('.led').setAttribute('opacity', out > 0 ? 0.95 : 0.1); w.q('.o').textContent = f1(out) + ' В'; w.info.textContent = d > 0 ? '«+» выше «−»: без обратной связи выход упирается в плюс питания (компаратор говорит «да»).' : d < 0 ? '«−» выше «+»: выход уходит в минус питания, светодиод гаснет («нет»).' : 'Входы равны: выход неустойчив. Двигай ползунки.'; } };
  };

  A.pulse = (host) => {
    const w = widget(host, {
      svg: `<rect x="20" y="20" width="320" height="100" fill="#0e1c30" stroke="#30445f"/><path class="wave" fill="none" stroke="#4bd49a" stroke-width="2.5"/><circle class="led" cx="330" cy="135" r="9" fill="#ff4d5e" opacity="0.15"/><text x="24" y="134" fill="#a5b6cd" font-size="11">выход OUT (светодиод)</text>`,
      controls: [{ id: 'r1', label: 'R1', min: 1, max: 100, step: 1, val: 1, fmt: (x) => x + ' кΩ' }, { id: 'r2', label: 'R2', min: 1, max: 100, step: 1, val: 10, fmt: (x) => x + ' кΩ' }, { id: 'c', label: 'C', min: 0.1, max: 100, step: 0.1, val: 10, fmt: (x) => f1(x) + ' мкФ' }],
    });
    let ph = 0;
    return { tick(dt) {
      const R1 = w.vals.r1 * 1000, R2 = w.vals.r2 * 1000, C = w.vals.c * 1e-6, f = 1.44 / ((R1 + 2 * R2) * C), duty = (R1 + R2) / (R1 + 2 * R2);
      const vis = Math.min(f, 2); ph += vis * dt; // видимая скорость: не быстрее 2 вспышек в секунду
      let d = 'M', cyc = 4, wdt = 300;
      for (let k = 0; k <= 4 * 60; k++) { const t = k / 60 + ph % 1 * 1, cph = ((t % 1) + 1) % 1; const y = cph < duty ? 30 : 108; d += `${20 + k * wdt / (cyc * 60)},${y}L`; }
      w.q('.wave').setAttribute('d', d.slice(0, -1));
      const on = (((ph % 1) + 1) % 1) < duty; w.q('.led').setAttribute('opacity', on ? 0.95 : 0.12);
      w.info.textContent = `f ≈ 1,44 / ((R1 + 2·R2)·C) = ${f >= 100 ? Math.round(f) : f1(f)} Гц, скважность ≈ ${Math.round(duty * 100)}%.${f > 2 ? ' Рисунок замедлен: реальные вспышки слишком частые для глаза.' : ''} ${f > 20 ? 'Это уже слышимый тон, а не мигание.' : ''}`;
    } };
  };


  A.sp = (host) => {
    let par = false;
    const lamp = (x, y, k) => `<g transform="translate(${x} ${y})"><circle class="b${k}" r="15" fill="#ffd166" opacity=".1"/><circle r="15" fill="none" stroke="#cfe3f7" stroke-width="3"/><path d="M-7 7L7-7M-7-7L7 7" stroke="#cfe3f7" stroke-width="2"/></g>`;
    const w = widget(host, {
      svg: `<g class="gs"><path d="M40 28H110M146 28H214M250 28H320V122H40V28" fill="none" stroke="#5d7391" stroke-width="3"/>${lamp(128, 28, 1)}${lamp(232, 28, 2)}</g><g class="gp"><path d="M40 28H190M190 28V60M190 60H150M190 60H230M150 60V80M230 60V80M150 108V122M230 108V122M40 122H320V28H190" fill="none" stroke="#5d7391" stroke-width="3"/>${lamp(150, 94, 3)}${lamp(230, 94, 4)}</g><text x="46" y="148" fill="#a5b6cd" font-size="11">батарея 9 В — слева</text>`,
      controls: [{ type: 'button', label: 'Переключить: последовательно / параллельно', on: () => { par = !par; } }],
    });
    return { tick() {
      w.q('.gs').setAttribute('opacity', par ? 0 : 1); w.q('.gp').setAttribute('opacity', par ? 1 : 0);
      const R = 100, I = par ? 9 / R * 2 : 9 / (2 * R), br = par ? 0.95 : 0.35;
      [1, 2].forEach((k) => w.q('.b' + k).setAttribute('opacity', par ? 0 : br)); [3, 4].forEach((k) => w.q('.b' + k).setAttribute('opacity', par ? br : 0));
      w.info.textContent = par ? `Параллельно: на каждой лампе полные 9 В, общий ток ${f1(I * 1000)} мА, лампы ярче; общее сопротивление ${R / 2} Ω.` : `Последовательно: 9 В делится поровну, на каждой лампе 4,5 В, ток ${f1(I * 1000)} мА, лампы тусклее; общее сопротивление ${R * 2} Ω.`;
    } };
  };

  A.logic = (host) => {
    let kind = 'and', a = 0, b = 0;
    const F = { and: (x, y) => x & y, or: (x, y) => x | y, nand: (x, y) => 1 - (x & y), nor: (x, y) => 1 - (x | y), xor: (x, y) => x ^ y, not: (x) => 1 - x };
    const names = { and: 'И', or: 'ИЛИ', nand: 'И-НЕ', nor: 'ИЛИ-НЕ', xor: 'XOR', not: 'НЕ' };
    const w = widget(host, {
      svg: `<rect x="130" y="35" width="100" height="80" rx="10" fill="#0e1c30" stroke="#cfe3f7" stroke-width="3"/><text class="nm" x="180" y="82" text-anchor="middle" fill="#cfe3f7" font-size="20" font-weight="700"></text><path d="M80 55H130M80 95H130M230 75H280" stroke="#5d7391" stroke-width="3"/><circle class="ia" cx="70" cy="55" r="10" fill="#4bd49a"/><circle class="ib" cx="70" cy="95" r="10" fill="#4bd49a"/><circle class="oq" cx="295" cy="75" r="12" fill="#ffd166"/><text x="64" y="40" fill="#a5b6cd" font-size="11">A</text><text x="64" y="125" fill="#a5b6cd" font-size="11">B</text><text x="288" y="55" fill="#a5b6cd" font-size="11">Y</text>`,
      controls: [{ type: 'button', label: 'A: вкл/выкл', on: () => { a = 1 - a; } }, { type: 'button', label: 'B: вкл/выкл', on: () => { b = 1 - b; } }, ...Object.keys(names).map((k) => ({ type: 'button', label: names[k], on: () => { kind = k; } }))],
    });
    return { tick() {
      const y = F[kind](a, b);
      w.q('.nm').textContent = names[kind]; w.q('.ia').setAttribute('opacity', a ? 1 : 0.15); w.q('.ib').setAttribute('opacity', kind === 'not' ? 0 : b ? 1 : 0.15); w.q('.oq').setAttribute('opacity', y ? 1 : 0.15);
      w.info.textContent = `${names[kind]}: A = ${a}${kind === 'not' ? '' : ', B = ' + b} → Y = ${y}. Выбери вентиль кнопкой и переключай входы.`;
    } };
  };

  A.dff = (host) => {
    let d = 0, q = 0, clkT = 0;
    const w = widget(host, {
      svg: `<rect x="120" y="25" width="120" height="100" rx="8" fill="#0e1c30" stroke="#cfe3f7" stroke-width="3"/><text x="128" y="55" fill="#cfe3f7" font-size="14">D</text><text x="128" y="105" fill="#cfe3f7" font-size="14">CLK</text><text x="212" y="55" fill="#cfe3f7" font-size="14">Q</text><path d="M120 95L134 103L120 111" fill="none" stroke="#cfe3f7" stroke-width="2"/><circle class="id" cx="90" cy="50" r="10" fill="#4bd49a"/><circle class="ic" cx="90" cy="100" r="10" fill="#52c5ff"/><circle class="oq" cx="275" cy="50" r="12" fill="#ffd166"/>`,
      controls: [{ type: 'button', label: 'D: вкл/выкл', on: () => { d = 1 - d; } }, { type: 'button', label: 'Такт CLK ↑', on: () => { q = d; clkT = 0.3; } }],
    });
    return { tick(dt) { clkT = Math.max(0, clkT - dt); w.q('.id').setAttribute('opacity', d ? 1 : 0.15); w.q('.ic').setAttribute('opacity', clkT > 0 ? 1 : 0.2); w.q('.oq').setAttribute('opacity', q ? 1 : 0.15); w.info.textContent = `D = ${d}, Q = ${q}. Измени D: Q не изменится, пока не придёт такт. Нажми «Такт»: значение D запомнится на Q.`; } };
  };

  A.wave = (host, comp) => {
    const buz = comp && comp.type === 'buzzer'; let ph = 0, ac = null, osc = null, gain = null, playing = false;
    const stopSnd = () => { try { if (osc) osc.stop(); } catch (e) { /* уже остановлен */ } osc = null; playing = false; };
    const w = widget(host, {
      svg: `<rect x="20" y="20" width="320" height="110" fill="#0e1c30" stroke="#30445f"/><path d="M20 75H340" stroke="#30445f" stroke-dasharray="3 3"/><path class="wave" fill="none" stroke="#52c5ff" stroke-width="2.5"/>`,
      controls: buz ? [{ id: 'f', label: 'Частота', min: 200, max: 4000, step: 50, val: 2000, fmt: (x) => x + ' Гц' }, { type: 'button', label: '🔊 Слушать / стоп', on: () => {
        try {
          if (playing) { stopSnd(); return; }
          ac = ac || new (window.AudioContext || window.webkitAudioContext)();
          osc = ac.createOscillator(); gain = ac.createGain(); osc.type = 'square'; osc.frequency.value = w.vals.f; gain.gain.value = 0.08; osc.connect(gain); gain.connect(ac.destination); osc.start(); playing = true;
        } catch (e) { /* звук недоступен */ }
      } }] : [{ id: 'f', label: 'Частота', min: 1, max: 10, step: 0.5, val: 3, fmt: (x) => x + ' Гц' }, { id: 'a', label: 'Амплитуда', min: 1, max: 12, step: 1, val: 6, fmt: (x) => x + ' В' }],
    });
    return { tick(dt) {
      const f = w.vals.f, amp = buz ? 1 : w.vals.a / 12; ph += (buz ? 3 : f) * dt;
      let d = 'M'; for (let k = 0; k <= 300; k++) { const t = k / 300 * 3 + ph; const s = buz ? (Math.sin(2 * Math.PI * t * 1) > 0 ? 1 : -1) : Math.sin(2 * Math.PI * t / 3 * 3); d += `${20 + k * 320 / 300},${(75 - s * amp * 48).toFixed(1)}L`; }
      w.q('.wave').setAttribute('d', d.slice(0, -1));
      if (osc) osc.frequency.value = f;
      w.info.textContent = buz ? `Частота ${f} Гц, период ${f1(1000 / f)} мс. Активный зуммер звучит от постоянного напряжения, пассивному нужен такой переменный сигнал. Кнопка «Слушать» включит тон (если звук включён в браузере).` : `Частота ${f} Гц: ${f} колебаний в секунду, период T = 1/f = ${f1(1000 / f)} мс. Амплитуда ${w.vals.a} В: размах от −${w.vals.a} до +${w.vals.a} В.`;
    }, stop() { stopSnd(); } };
  };

  A.motor = (host) => {
    const w = widget(host, {
      svg: `<rect x="110" y="15" width="140" height="120" rx="12" fill="#1a1f2b" stroke="#475068" stroke-width="3"/><g class="rot" transform="translate(180 75)">${Array.from({ length: 7 }, (_, i) => `<path transform="rotate(${i * 360 / 7})" d="M0 0C6-8 22-34 12-38C0-41-12-22 0 0Z" fill="#7c8da8" stroke="#3f4a5e"/>`).join('')}</g><circle cx="180" cy="75" r="9" fill="#d0d6e2"/><text class="dir" x="270" y="75" fill="#ffd166" font-size="20"></text>`,
      controls: [{ id: 'v', label: 'Напряжение на моторе', min: -9, max: 9, step: 0.5, val: 5, fmt: (x) => f1(x) + ' В' }],
    });
    let ang = 0;
    return { tick(dt) {
      const v = w.vals.v, sp = Math.abs(v) < 0.8 ? 0 : clamp(Math.abs(v) / 9, 0, 1) * Math.sign(v);
      ang = (ang + sp * 900 * dt) % 360; w.q('.rot').setAttribute('transform', `translate(180 75) rotate(${ang.toFixed(1)})`);
      w.q('.dir').textContent = sp > 0 ? '↻' : sp < 0 ? '↺' : '';
      w.info.textContent = sp === 0 ? 'Меньше 0,8 В мотор не трогается с места.' : `Скорость ${Math.round(Math.abs(sp) * 100)}% ${sp > 0 ? 'по часовой' : 'против часовой'}: скорость растёт с напряжением, а смена полярности меняет направление.`;
    } };
  };

  A.relay = (host) => {
    let on = false, arm = 0;
    const w = widget(host, {
      svg: `<rect x="20" y="40" width="70" height="70" rx="6" fill="#0e1c30" stroke="#cfe3f7" stroke-width="3"/><path class="coil" d="M30 75C30 55 45 55 48 75C51 55 66 55 69 75C72 55 87 55 90 75" fill="none" stroke="#cfe3f7" stroke-width="3"/><circle class="cg" cx="55" cy="75" r="30" fill="#ffd166" opacity="0"/><text x="22" y="34" fill="#a5b6cd" font-size="11">катушка</text><circle cx="180" cy="125" r="4" fill="#cfe3f7"/><text x="165" y="146" fill="#a5b6cd" font-size="10">COM</text><circle cx="270" cy="40" r="4" fill="#cfe3f7"/><text x="238" y="34" fill="#a5b6cd" font-size="10">NO</text><circle cx="270" cy="110" r="4" fill="#cfe3f7"/><text x="238" y="132" fill="#a5b6cd" font-size="10">NC</text><path class="arm" stroke="#ffd166" stroke-width="4" stroke-linecap="round"/><circle class="l1" cx="320" cy="40" r="14" fill="#ffd166" opacity="0.1"/><circle class="l2" cx="320" cy="110" r="14" fill="#4bd49a" opacity="0.9"/>`,
      controls: [{ type: 'button', label: 'Подать ток на катушку', on: () => { on = !on; } }],
    });
    return { tick(dt) {
      arm += ((on ? 1 : 0) - arm) * Math.min(1, dt * 14);
      const ty = 110 + (40 - 110) * arm; w.q('.arm').setAttribute('d', `M180 125L270 ${ty.toFixed(1)}`);
      w.q('.cg').setAttribute('opacity', on ? 0.5 : 0); w.q('.l1').setAttribute('opacity', arm > 0.9 ? 0.95 : 0.1); w.q('.l2').setAttribute('opacity', arm < 0.1 ? 0.95 : 0.1);
      w.info.textContent = on ? 'Катушка притянула якорь: COM замкнут с NO, зажглась верхняя лампа, нижняя погасла.' : 'Катушка обесточена: COM соединён с NC, горит нижняя лампа. Слабый ток катушки переключает отдельную силовую цепь.';
    } };
  };

  A.seg = (host, comp) => {
    const bar = comp && comp.type === 'bar'; const on = bar ? new Array(8).fill(0) : new Array(7).fill(0);
    const DIG = { '1111110': 0, '0110000': 1, '1101101': 2, '1111001': 3, '0110011': 4, '1011011': 5, '1011111': 6, '1110000': 7, '1111111': 8, '1111011': 9 };
    const P = ['M-24-52H24', 'M30-46V-4', 'M30 4V46', 'M-24 52H24', 'M-30 4V46', 'M-30-46V-4', 'M-24 0H24'];
    const svg = bar ? Array.from({ length: 8 }, (_, k) => `<rect class="s" data-k="${k}" x="${110 + 0}" y="${126 - k * 15}" width="140" height="11" rx="3" fill="#26364b" style="cursor:pointer"/>`).join('') : `<g transform="translate(180 76) scale(.9)">${P.map((d, k) => `<path class="s" data-k="${k}" d="${d}" stroke="#26364b" stroke-width="12" stroke-linecap="round" fill="none" style="cursor:pointer"/>`).join('')}</g><text x="160" y="146" fill="#a5b6cd" font-size="11">a  b  c  d  e  f  g</text>`;
    const w = widget(host, { svg, controls: bar ? [{ type: 'button', label: 'Погасить всё', on: () => on.fill(0) }, { type: 'button', label: 'Уровень 5', on: () => on.forEach((_, k) => { on[k] = k < 5 ? 1 : 0; }) }] : [{ type: 'button', label: 'Погасить', on: () => on.fill(0) }, ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ type: 'button', label: String(n), on: () => { const code = Object.keys(DIG).find((c) => DIG[c] === n); [...code].forEach((ch, k) => { on[k] = +ch; }); } }))] });
    w.qa('.s').forEach((s) => { s.onclick = () => { const k = +s.dataset.k; on[k] = 1 - on[k]; }; });
    return { tick() {
      w.qa('.s').forEach((s) => { const k = +s.dataset.k; const col = bar ? (k >= 7 ? '#ff4d5e' : k >= 5 ? '#ffd166' : '#4bd49a') : '#ff4d5e'; s.setAttribute(bar ? 'fill' : 'stroke', on[k] ? col : '#26364b'); });
      const code = on.join(''), d = DIG[code];
      w.info.textContent = bar ? `Горит ${on.reduce((a, b) => a + b, 0)} из 8 сегментов. Нажимай на сегменты, чтобы включать их.` : `Нажимай на сегменты или на цифры. ${d !== undefined ? 'Сейчас на индикаторе цифра ' + d + '.' : 'Эта комбинация не похожа на цифру.'}`;
    } };
  };

  root.LibAnim = { A, widget };
})(typeof self !== 'undefined' ? self : this);
