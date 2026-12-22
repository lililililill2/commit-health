const {
  app,
  BrowserWindow,
  ipcMain,
  net,
  screen,
  Tray,
  Menu,
  shell,
  safeStorage,
} = require('electron');
const { autoUpdater } = require('electron-updater');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// 연결할 Commit Health 웹 주소. 웹이 /api 요청을 서버로 넘겨주므로 API도 같은 주소를 쓴다.
// 서버마다 DB와 계정이 따로라서 연결 토큰도 서버별로 따로 저장한다.
const SERVERS = {
  production: { label: '운영 서버', url: 'https://commit-health.vercel.app' },
  test: { label: '테스트 서버', url: 'https://commit-health.https.gsmsv.site' },
  local: { label: '로컬 서버', url: 'https://localhost' },
};
let serverKey = 'production';
const siteUrl = () => SERVERS[serverKey].url;
const CHECK_FOR_UPDATES_INTERVAL_MS = 4 * 60 * 60 * 1000; // 4시간마다
const BROWSER_LOGIN_TIMEOUT_MS = 10 * 60 * 1000; // 서버의 연결 코드 유효 시간과 같다
const REQUEST_TIMEOUT_MS = 10_000;

let mainWindow;
let tray;

const userFile = (name) => path.join(app.getPath('userData'), name);

// ---- 위젯 토큰: Windows 사용자 계정으로 암호화해서 서버별로 저장한다 ----
let token = null;
const tokenFile = () => userFile(`commit-health-token-${serverKey}`);

function loadToken() {
  try {
    if (!safeStorage.isEncryptionAvailable()) return null;
    const value = safeStorage.decryptString(fs.readFileSync(tokenFile()));
    return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

function saveToken(value) {
  token = value;
  // 암호화를 못 쓰는 환경에서는 디스크에 남기지 않고 이번 실행 동안만 쓴다.
  if (!safeStorage.isEncryptionAvailable()) return;
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(tokenFile(), safeStorage.encryptString(value));
}

function clearToken() {
  token = null;
  try {
    fs.unlinkSync(tokenFile());
  } catch {
    /* 이미 없음 */
  }
}

function sendToWindow(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}

function authState() {
  return { loggedIn: Boolean(token), server: serverKey, serverLabel: SERVERS[serverKey].label };
}

function authChanged() {
  sendToWindow('auth:changed', authState());
}

// ---- Commit Health API ----
async function api(pathname, { method = 'GET', body } = {}) {
  let response;
  try {
    // Chromium 네트워크(net.fetch)는 Windows 인증서 저장소를 따른다. 로컬 서버의 Caddy 인증서도
    // Windows에서 신뢰하도록 등록하면 TLS 검사를 끄지 않고 연결된다.
    response = await net.fetch(`${siteUrl()}/api/${pathname}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.');
  }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (response.status === 401 && token) {
    // 웹에서 연결을 해제했거나 다른 위젯이 연결되면 이 위젯의 토큰은 더 이상 쓸 수 없다.
    clearToken();
    authChanged();
    throw new Error('연결이 해제됐어요. 다시 로그인해 주세요.');
  }
  if (!response.ok) {
    const message = data && typeof data.message === 'string' ? data.message : null;
    throw new Error(message || '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  return data;
}

// ipcMain.handle은 오류 메시지를 바꿔버리므로 결과 객체로 돌려준다.
const result = (work) =>
  work.then(
    (data) => ({ ok: true, data }),
    (error) => ({ ok: false, error: error.message }),
  );

const deviceName = () => os.hostname().slice(0, 100) || 'Windows PC';

async function pair(code, verifier) {
  const { token: value } = await api('desktop/auth/pair', {
    method: 'POST',
    body: { code, deviceName: deviceName(), ...(verifier ? { verifier } : {}) },
  });
  saveToken(value);
  authChanged();
}

// ---- 브라우저 로그인 ----
// 위젯이 127.0.0.1에서 잠깐 기다리고, 브라우저의 Commit Health 연결 페이지가 연결 코드를
// 돌려준다. 코드는 PKCE로 이 위젯에 묶여 있어서 다른 곳에서는 쓸 수 없다.
let browserLogin = null;

function stopBrowserLogin() {
  if (!browserLogin) return;
  clearTimeout(browserLogin.timer);
  browserLogin.server.close();
  browserLogin = null;
}

const page = (message) =>
  `<!doctype html><meta charset="utf-8"><title>Commit Health</title>` +
  `<body style="font-family:'Malgun Gothic',sans-serif;display:grid;place-items:center;height:90vh;color:#1b2a31">` +
  `<p>${message}</p></body>`;

function startBrowserLogin() {
  stopBrowserLogin();
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const code = url.searchParams.get('code');
    if (request.method !== 'GET' || url.pathname !== '/callback' || !code || code.length > 32) {
      response.writeHead(404).end();
      return;
    }
    const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' };
    const login = browserLogin && browserLogin.server === server ? browserLogin : null;
    // Any local page can reach this port, so a wrong code must not end the real login: keep
    // waiting until a code bound to this widget's verifier pairs, or the timeout fires.
    if (!login || login.pairing) {
      response.writeHead(409, headers).end(page('연결하지 못했어요. 위젯에서 다시 시도해 주세요.'));
      return;
    }
    login.pairing = true;
    try {
      await pair(code, verifier);
      stopBrowserLogin();
      response.writeHead(200, headers).end(page('위젯이 연결됐어요. 이 창은 닫아도 돼요.'));
      showWindow();
    } catch {
      login.pairing = false;
      response.writeHead(400, headers).end(page('연결하지 못했어요. 위젯에서 다시 시도해 주세요.'));
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      const url = `${siteUrl()}/desktop/connect?port=${port}&challenge=${challenge}`;
      const timer = setTimeout(() => {
        stopBrowserLogin();
        sendToWindow('auth:error', '로그인 시간이 지났어요. 다시 시도해 주세요.');
      }, BROWSER_LOGIN_TIMEOUT_MS);
      browserLogin = { server, url, timer };
      shell.openExternal(url);
      resolve();
    });
  });
}

// ---- 위젯 설정 ----
function readSettings() {
  try {
    const value = JSON.parse(fs.readFileSync(userFile('settings.json'), 'utf-8'));
    const opacity = Number(value.opacity);
    return {
      opacity: opacity >= 0.3 && opacity <= 1 ? opacity : 1,
      server: Object.hasOwn(SERVERS, value.server) ? value.server : 'production',
    };
  } catch {
    return { opacity: 1, server: 'production' };
  }
}

function writeSettings(settings) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(userFile('settings.json'), JSON.stringify(settings));
}

// ---- 창과 트레이 ----
function initAutoLaunchOnce() {
  const markerFile = userFile('autolaunch-initialized');
  if (fs.existsSync(markerFile)) return;

  app.setLoginItemSettings({ openAtLogin: true });
  fs.mkdirSync(path.dirname(markerFile), { recursive: true });
  fs.writeFileSync(markerFile, '1');
}

function showWindow() {
  if (!mainWindow) return;
  mainWindow.show();
  mainWindow.focus();
}

function createTray() {
  tray = new Tray(path.join(__dirname, 'tray-icon.png'));
  tray.setToolTip('컨디션 위젯');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '열기', click: showWindow },
      { label: '종료', click: () => app.quit() },
    ]),
  );
  tray.on('click', showWindow);
}

function createWindow() {
  const { width: screenWidth } = screen.getPrimaryDisplay().workAreaSize;
  const winWidth = 300;
  const winHeight = 340;

  mainWindow = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: screenWidth - winWidth - 20,
    y: 40,
    icon: path.join(__dirname, 'build', 'icon.ico'),
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    transparent: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // 위젯 안에서 다른 페이지로 이동하거나 새 창을 열지 않는다.
  mainWindow.webContents.on('will-navigate', (event) => event.preventDefault());
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.on('focus', () => sendToWindow('window:focus'));
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  serverKey = readSettings().server;
  token = loadToken();
  initAutoLaunchOnce();
  createWindow();
  createTray();

  if (app.isPackaged) {
    autoUpdater.checkForUpdatesAndNotify().catch(() => {
      /* 오프라인이거나 서버 응답 없으면 조용히 무시 */
    });
    setInterval(() => {
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    }, CHECK_FOR_UPDATES_INTERVAL_MS);
  }
});

// ---- IPC ----
ipcMain.on('widget:close', () => app.quit());
ipcMain.on('widget:minimize', () => mainWindow && mainWindow.hide());
ipcMain.on('widget:open-site', () => shell.openExternal(siteUrl()));
ipcMain.on('widget:set-lock-mode', (event, locked) => {
  if (!mainWindow) return;
  const [width] = mainWindow.getSize();
  mainWindow.setSize(width, locked ? 300 : 340);
});

ipcMain.handle('auth:state', () => authState());
ipcMain.handle('auth:browser', () => result(startBrowserLogin()));
ipcMain.handle('auth:browser-reopen', () => {
  if (browserLogin) shell.openExternal(browserLogin.url);
});
ipcMain.handle('auth:browser-cancel', () => stopBrowserLogin());
ipcMain.handle('auth:code', (event, code) =>
  typeof code === 'string' && code.trim() && code.length <= 32
    ? result(pair(code))
    : { ok: false, error: '연결 코드를 확인해 주세요.' },
);
ipcMain.handle('auth:logout', async () => {
  if (token) await api('desktop/auth/session', { method: 'DELETE' }).catch(() => {});
  clearToken();
  authChanged();
});

ipcMain.handle('condition:get', () => result(api('desktop/condition')));
ipcMain.handle('condition:save', (event, input) => {
  const score = Number(input && input.score);
  const note = input && typeof input.note === 'string' ? input.note.slice(0, 60) : '';
  if (!Number.isInteger(score) || score < 0 || score > 100)
    return { ok: false, error: '점수는 0에서 100 사이예요.' };
  return result(api('desktop/condition', { method: 'PUT', body: { score, note } }));
});

ipcMain.handle('settings:get', () => ({
  ...readSettings(),
  servers: Object.entries(SERVERS).map(([key, { label, url }]) => ({ key, label, url })),
}));
ipcMain.handle('settings:set-server', (event, key) => {
  if (!Object.hasOwn(SERVERS, key) || key === serverKey) return;
  stopBrowserLogin();
  serverKey = key;
  writeSettings({ ...readSettings(), server: key });
  token = loadToken();
  authChanged();
});
ipcMain.handle('settings:set-opacity', (event, opacity) => {
  const value = Number(opacity);
  if (value >= 0.3 && value <= 1) writeSettings({ ...readSettings(), opacity: value });
});
ipcMain.handle('settings:get-auto-launch', () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle('settings:set-auto-launch', (event, enabled) => {
  app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
});

app.on('window-all-closed', () => {
  app.quit();
});
