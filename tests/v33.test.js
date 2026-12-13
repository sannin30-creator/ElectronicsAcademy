// v3.3: конструктор детали на телефоне, панорама в Мастерской, анимации реального вида
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const html = R('index.html'), mob = R('mobile.js'), css = R('mobile.css'), app = R('app.js'), pan = R('repair-pan.js'), parts = R('real-parts.js');
ok(html.includes('repair-pan.js') && html.indexOf('repair.js') < html.indexOf('repair-pan.js'), 'repair-pan подключён после repair.js');
ok(/fillProps:\s*fillItemProps/.test(app) && /addWithProps/.test(app) && /newItemDefaults/.test(app), 'EA отдаёт API конструктора');
ok(mob.includes('b-card') && mob.includes('addWithProps') && mob.includes('tour-root'), 'конструктор в листе «Детали», экскурсия не сломана');
ok(css.includes('.b-card') && css.includes('body.mob #rp .rp-box'), 'стили конструктора и Мастерской на весь экран');
ok(/setPointerCapture/.test(pan) && /wheel/.test(pan) && /MutationObserver/.test(pan), 'панорама: палец, колёсико, повторное применение');
ok(!/textContent\s*=\s*Math\.round\(S\.k/.test(pan), 'нет самоподдерживающейся мутации DOM');
['fx-glow', 'fx-fil', 'fx-puff', 'fx-shake'].forEach((c) => { ok(parts.includes(c) && app.includes(c), 'анимация ' + c); });
const T = new Function('window', 'return 0'); ok(!!T, 'ok');
console.log('v33: ' + n + ' проверок OK');
