// Копирует src/ в www/ — оттуда Capacitor берёт веб-часть для Android-приложения.
const fs = require('fs'), path = require('path');
const out = path.join(__dirname, '..', 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(__dirname, '..', 'src'), out, { recursive: true });
console.log('www/ готов');
