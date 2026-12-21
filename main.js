const { app, BrowserWindow, Menu, session, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

// автосохранение прогресса в файл (переживает обновление и переустановку программы)
const saveFile = () => path.join(app.getPath('userData'), 'save.json');
ipcMain.on('ea-save-read', (e) => { try { e.returnValue = fs.readFileSync(saveFile(), 'utf8'); } catch (err) { try { e.returnValue = fs.readFileSync(saveFile() + '.bak', 'utf8'); } catch (err2) { e.returnValue = null; } } });
ipcMain.on('ea-save-where', (e) => { e.returnValue = saveFile(); });
ipcMain.on('ea-save-write', (e, s) => {
  try {
    if (typeof s !== 'string' || s.length > 8e6) return;
    JSON.parse(s);
    const f = saveFile(), t = f + '.tmp';
    if (fs.existsSync(f)) fs.copyFileSync(f, f + '.bak');
    fs.writeFileSync(t, s); fs.renameSync(t, f);
  } catch (err) { /* не критично */ }
});

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 900, minHeight: 650,
    show: false,
    backgroundColor: '#0b1220',
    title: 'Электроника Academy',
    icon: path.join(__dirname, 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.js') }
  });
  win.once('ready-to-show', () => win.show());
  // ссылки на релизы GitHub (обновление) открываются в обычном браузере, остальное блокируется
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\/(github\.com|objects\.githubusercontent\.com)\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === 'F12' && !app.isPackaged) win.webContents.toggleDevTools();
  });
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
