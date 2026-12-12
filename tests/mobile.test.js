// Проверки мобильной оболочки: файлы подключены, выставлены нужные функции ядра, нет «забытых» идентификаторов
const assert = require('assert'), fs = require('fs'), path = require('path');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const html = src('index.html'), js = src('mobile.js'), css = src('mobile.css'), app = src('app.js');
ok(/<link[^>]+mobile\.css/.test(html) && /<script src="mobile\.js">/.test(html), 'mobile.* подключены в index.html');
new Function(js); ok(true, 'mobile.js: синтаксис');
['undo', 'deleteSelected', 'fitView', 'flipSelected', 'zoomBy', 'relayout', 'selKind', 'canUndo', 'deleteMode'].forEach((f) => ok(new RegExp('\\b' + f + '\\b').test(app.slice(app.indexOf('window.EA = {'))), 'EA.' + f));
// все id, которыми пользуется оболочка, существуют в index.html
(js.match(/\$\('([A-Za-z0-9_]+)'\)/g) || []).map((s) => s.slice(3, -2)).filter((id) => !/^m[A-Z]|^n[A-Z]/.test(id)).forEach((id) => ok(html.includes('id="' + id + '"') || ['checklist'].includes(id) || html.includes("id='" + id + "'"), 'id в index.html: ' + id));
ok(/body\.mob/.test(css) && /\.m-nav/.test(css) && /\.m-sheet/.test(css) && /\.m-selbar/.test(css), 'стили оболочки');
const pk = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
ok(pk.build.files.some((f) => /src\/\*\*/.test(f)), 'сборка включает src/**');
console.log('mobile: ' + n + ' проверок OK');
