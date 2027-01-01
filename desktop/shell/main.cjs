const { app, BrowserWindow, Menu, protocol, session, screen, dialog } = require('electron');
const { readFileSync, writeFileSync } = require('node:fs');
const { readFile: load } = require('node:fs/promises');
const { join, extname } = require('node:path');
const home = 'nsoccer://game/';
const root = join(__dirname, 'play');
const fileTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.bin': 'application/octet-stream',
};
const api = require('./online.json').url;
const policy = [
  "default-src 'none'", "script-src 'self' blob:", "worker-src 'self' blob:", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "font-src 'self' data:", "media-src 'self' blob: data:",
  "connect-src 'self' blob: data: " + api + ' ' + api.replace(/^https:/, 'wss:'),
  "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
].join('; ');

// Serve the bundled game without an HTTP listener. A stable, secure origin keeps
// local settings, IndexedDB, WebCodecs and AudioWorklet available offline.
protocol.registerSchemesAsPrivileged([{ scheme: 'nsoccer', privileges: {
  standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true,
} }]);
async function serve(request) {
  const url = new URL(request.url);
  const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const mime = fileTypes[extname(name)];
  if (request.method !== 'GET' || !url.href.startsWith(home) || !mime ||
      !/^[a-zA-Z0-9._/-]+$/.test(name) || name.split('/').some(part => !part || part.startsWith('.'))) {
    return new Response(null, { status: 404 });
  }
  try {
    return new Response(await load(join(root, name)), { headers: {
      'Content-Type': mime, 'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff',
    } });
  } catch { return new Response(null, { status: 404 }); }
}

app.setName('Noname Soccer');
const selfTest = app.commandLine.hasSwitch('self-test') && app.commandLine.hasSwitch('user-data-dir');
const testing = selfTest || (!app.isPackaged && app.commandLine.hasSwitch('ns-test'));
if (!testing) app.setPath('userData', join(app.getPath('appData'), 'Noname Soccer'));
if (process.platform === 'win32' && !process.windowsStore) app.setAppUserModelId('com.nonamesoccer.game');
const prefs = join(app.getPath('userData'), 'window.json');
let win;
function windowState() {
  try { return JSON.parse(readFileSync(prefs, 'utf8')) || {}; } catch { return {}; }
}
function saveWindow() {
  const { width, height } = win.getNormalBounds();
  try { writeFileSync(prefs, JSON.stringify({ width, height, fullscreen: win.isFullScreen() })); }
  catch { /* The game is usable even if this account cannot save its preferences. */ }
}
function createWindow() {
  const old = windowState();
  const area = screen.getPrimaryDisplay().workAreaSize;
  const size = (n, fallback, max) => Math.min(max, Number.isInteger(n) && n > 0 ? n : fallback);
  win = new BrowserWindow({
    title: 'Noname Soccer', backgroundColor: '#05070c', show: false,
    width: size(old.width, 1280, area.width), height: size(old.height, 720, area.height),
    minWidth: 800, minHeight: 480, fullscreen: old.fullscreen ?? !testing, minimizable: true,
    autoHideMenuBar: true, icon: join(__dirname, 'icon.png'),
    webPreferences: {
      nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true,
      devTools: !app.isPackaged, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', e => e.preventDefault());
  wc.on('before-input-event', (event, key) => {
    if (key.code === 'F11' || (key.alt && (key.code === 'Enter' || key.code === 'NumpadEnter'))) {
      event.preventDefault();
      if (key.type === 'keyDown' && !key.isAutoRepeat) win.setFullScreen(!win.isFullScreen());
    }
  });
  win.on('page-title-updated', e => e.preventDefault());
  if (!testing) win.once('ready-to-show', () => win.show());
  else wc.setBackgroundThrottling(false);
  win.on('close', saveWindow);
  win.on('closed', () => { win = null; });
  // Run a cold launch check on the actual hardened executable, with a disposable profile.
  if (selfTest) {
    setTimeout(() => app.exit(2), 60000).unref();
    wc.once('render-process-gone', () => app.exit(3));
  }
  win.loadURL(home).then(async () => {
    if (!selfTest) return;
    const ok = await wc.executeJavaScript(`(async () => {
      while (!window.__ready) await new Promise(r => setTimeout(r, 100));
      return isSecureContext && typeof require === 'undefined' &&
        !!document.querySelector('.lb-exit') && Array.from(document.querySelectorAll('canvas'))
          .some(c => c.width > 0 && c.getContext('webgl2'));
    })()`);
    app.exit(ok ? 0 : 4);
  }).catch(error => {
    if (selfTest) return app.exit(5);
    dialog.showErrorBox('Noname Soccer', error.message);
    app.quit();
  });
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('nsoccer', serve);
    const s = session.defaultSession;
    const allowed = (wc, permission) => wc === win?.webContents && wc.getURL().startsWith(home)
      && ['clipboard-read', 'clipboard-sanitized-write', 'fullscreen'].includes(permission);
    s.setPermissionRequestHandler((wc, permission, answer) => answer(allowed(wc, permission)));
    s.setPermissionCheckHandler(allowed);
    s.on('will-download', (event, file, wc) => {
      const name = file.getFilename();
      const video = name.endsWith('.webm');
      if (wc !== win?.webContents || !file.getURL().startsWith('blob:' + home) ||
          /[\\/:*?"<>|]/.test(name) || !(video || name.endsWith('.json'))) {
        event.preventDefault(); return;
      }
      file.setSaveDialogOptions({
        defaultPath: join(app.getPath(video ? 'videos' : 'downloads'), name),
        filters: [{ name: video ? 'WebM' : 'JSON', extensions: [video ? 'webm' : 'json'] }],
      });
    });
    createWindow();
  });
}
