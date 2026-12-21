// Обновление Android-приложения поверх старого: версия, versionCode, подпись, сравнение версий
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), cp = require('child_process');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const root = path.join(__dirname, '..');
const V = require('../src/version.js');
ok(/^\d+\.\d+\.\d+$/.test(V.version), 'версия x.y.z');
ok(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version === V.version, 'версия в package.json совпадает с src/version.js');
// сравнение версий (кусок updater.js выполняем с заглушками окружения)
const win = { EA_APP: V, addEventListener() {}, Capacitor: null };
const ctx = { window: win, document: { readyState: 'complete', addEventListener() {} }, localStorage: { getItem() { return null; }, setItem() {} }, setTimeout() { return 0; }, clearTimeout() {}, console };
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/updater.js'), 'utf8'), ctx);
const N = win.Updater.newer;
ok(N('3.4.0', '3.3.0') && N('v4.0.0', '3.9.9') && N('3.3.1', '3.3.0') && !N('3.3.0', '3.3.0') && !N('3.2.9', '3.3.0'), 'сравнение версий');
// правка build.gradle: versionCode растёт с номером сборки, ключ подставлен
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ea-'));
fs.mkdirSync(path.join(dir, 'android', 'app'), { recursive: true }); fs.mkdirSync(path.join(dir, 'android-signing'));
fs.copyFileSync(path.join(root, 'android-signing', 'ea-release.jks'), path.join(dir, 'android-signing', 'ea-release.jks'));
const g = path.join(dir, 'android', 'app', 'build.gradle');
const codeOf = (run, ver) => { fs.writeFileSync(g, 'android {\n  defaultConfig {\n    versionCode 1\n    versionName "1.0"\n  }\n}\n'); cp.execFileSync('node', [path.join(root, 'scripts', 'android-patch.js'), g, String(run), ver], { stdio: 'pipe' }); const s = fs.readFileSync(g, 'utf8'); return { code: +/versionCode (\d+)/.exec(s)[1], s }; };
const a = codeOf(5, 'v3.3.0'), b = codeOf(6, '3.3.0'), c = codeOf(1, '3.4.0');
ok(b.code > a.code && c.code > b.code, 'versionCode растёт: сборка за сборкой и при новой версии');
ok(a.code < 2100000000, 'versionCode помещается в int');
ok(/signingConfig signingConfigs\.ea/.test(a.s) && /storeFile/.test(a.s), 'подпись подставлена в build.gradle');
// повторный запуск не дублирует блок подписи
cp.execFileSync('node', [path.join(root, 'scripts', 'android-patch.js'), g, '7', '3.3.0'], { stdio: 'pipe' });
ok((fs.readFileSync(g, 'utf8').match(/signingConfigs \{/g) || []).length === 1, 'блок подписи один');
ok(fs.statSync(path.join(root, 'android-signing', 'ea-release.jks')).size > 1000, 'ключ на месте');
const wf = fs.readFileSync(path.join(root, '.github', 'workflows', 'android.yml'), 'utf8');
ok(/android-patch\.js/.test(wf) && /gh release/.test(wf) && /contents: write/.test(wf), 'workflow правит gradle и публикует релиз');
console.log('update: ' + n + ' проверок OK');

// ---- обновление программы на ПК ----
{
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
  const win = fs.readFileSync(path.join(root, '.github/workflows/windows.yml'), 'utf8');
  assert(/contents:\s*write/.test(win), 'windows.yml: нужен доступ на запись для релиза');
  assert(/gh release (create|upload)/.test(win) && /Setup\*\.exe/.test(win), 'windows.yml должен публиковать установщик в релиз');
  const upd = fs.readFileSync(path.join(root, 'src/updater.js'), 'utf8');
  assert(/eaSave/.test(upd) && /\.exe/.test(upd), 'updater.js: проверка и для ПК (.exe)');
  const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  assert(/shell\.openExternal/.test(main), 'main.js: ссылка на релиз открывается в браузере');
  console.log('ok - обновление на ПК: релиз из Actions, проверка в программе, открытие ссылки');
}
