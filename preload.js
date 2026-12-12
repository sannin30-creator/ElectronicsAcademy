// Мост для автосохранения: прогресс дублируется в файл в папке данных программы и восстанавливается после обновления/переустановки.
const { contextBridge, ipcRenderer } = require('electron');
try {
  const raw = ipcRenderer.sendSync('ea-save-read');
  if (raw) {
    const snap = JSON.parse(raw);
    const have = Object.keys(localStorage).some((k) => k.startsWith('ea_'));
    if (!have && snap && snap.data) Object.keys(snap.data).forEach((k) => { if (k.startsWith('ea_')) localStorage.setItem(k, snap.data[k]); });
  }
} catch (e) { /* без файла просто начинаем с чистого листа */ }
contextBridge.exposeInMainWorld('eaSave', {
  write: (s) => ipcRenderer.send('ea-save-write', String(s)),
  where: () => ipcRenderer.sendSync('ea-save-where')
});
