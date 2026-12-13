// Правит сгенерированный Capacitor проект Android: постоянная подпись, versionCode и versionName.
// Вызов: node scripts/android-patch.js <путь к android/app/build.gradle> <номер сборки> <версия>
const fs = require('fs'), path = require('path');
const [gradle, runArg, verArg] = process.argv.slice(2);
if (!gradle) { console.error('нужен путь к build.gradle'); process.exit(1); }
const run = Math.max(1, parseInt(runArg, 10) || 1);
const ver = (verArg || '0.0.0').replace(/^v/, '');
// versionCode растёт с каждой сборкой, иначе Android считает новую сборку «не новее» и отказывается обновлять
const parts = ver.split('.').map((n) => parseInt(n, 10) || 0);
const code = (parts[0] * 10000 + parts[1] * 100 + parts[2]) * 1000 + Math.min(run, 999);
let s = fs.readFileSync(gradle, 'utf8');
s = s.replace(/versionCode\s+\d+/, 'versionCode ' + code).replace(/versionName\s+"[^"]*"/, 'versionName "' + ver + '"');
if (!/versionCode\s+\d+/.test(s) || !s.includes('versionName "' + ver + '"')) { console.error('не нашёл versionCode/versionName в ' + gradle); process.exit(2); }
const store = process.env.EA_KEYSTORE || path.resolve(path.dirname(gradle), '..', '..', 'android-signing', 'ea-release.jks').replace(/\\/g, '/');
const pass = process.env.EA_KEYSTORE_PASSWORD || 'electronics-academy', alias = process.env.EA_KEY_ALIAS || 'electronics';
if (!fs.existsSync(store)) { console.error('нет файла ключа: ' + store); process.exit(3); }
if (!/signingConfigs\s*\{\s*ea/.test(s)) {
  s += `
// --- Электроника Academy: постоянная подпись для обновления поверх старой версии ---
android {
    signingConfigs {
        ea {
            storeFile file('${store.replace(/'/g, "\\'")}')
            storePassword '${pass}'
            keyAlias '${alias}'
            keyPassword '${pass}'
        }
    }
    buildTypes {
        debug { signingConfig signingConfigs.ea }
        release { signingConfig signingConfigs.ea }
    }
}
`;
}
fs.writeFileSync(gradle, s);
console.log('versionCode ' + code + ', versionName ' + ver + ', подпись: ' + store);
