// Subriginal デスクトップ (Electron) メインプロセス
// - Webコア（app-web/、ビルド時に ../web からコピー）を file:// で表示
// - 認証はループバック + PKCE（auth-core.js）。認可はシステム既定ブラウザ
// - トークン/クライアントシークレットは safeStorage 暗号化して userData へ。
//   safeStorage が使えない環境（Linuxでkeyring無し等）では平文保存せず、
//   メモリ保持のみに落とす（再起動で再ログイン）。
// - リフレッシュトークンはレンダラに渡さない
'use strict';
const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const auth = require('./auth-core');

const SCOPES = 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file';

// ---- 永続化（clientId は平文可、secret/session は safeStorage 必須） ----
function storePath() { return path.join(app.getPath('userData'), 'subriginal-store.json'); }
let store = { clientId: '', secretEnc: null, sessionEnc: null };
let memorySecret = '';
let memorySession = null;

function loadStore() {
  try { store = Object.assign(store, JSON.parse(fs.readFileSync(storePath(), 'utf8'))); } catch (e) {}
}
function saveStore() {
  try {
    fs.mkdirSync(path.dirname(storePath()), { recursive: true });
    fs.writeFileSync(storePath(), JSON.stringify(store));
  } catch (e) {}
}
function encryptToB64(plain) {
  if (!safeStorage.isEncryptionAvailable()) return null;
  return safeStorage.encryptString(plain).toString('base64');
}
function decryptFromB64(b64) {
  if (!b64 || !safeStorage.isEncryptionAvailable()) return null;
  try { return safeStorage.decryptString(Buffer.from(b64, 'base64')); } catch (e) { return null; }
}
function getSecret() { return memorySecret || decryptFromB64(store.secretEnc) || ''; }
function setSecret(s) {
  memorySecret = s || '';
  store.secretEnc = s ? encryptToB64(s) : null; // 暗号化不可なら保存しない（メモリのみ）
  saveStore();
}
function getSession() {
  if (memorySession) return memorySession;
  const raw = decryptFromB64(store.sessionEnc);
  if (!raw) return null;
  try { memorySession = JSON.parse(raw); } catch (e) { return null; }
  return memorySession;
}
function setSession(s) {
  memorySession = s || null;
  store.sessionEnc = s ? encryptToB64(JSON.stringify(s)) : null;
  saveStore();
}
function publicSession(s) {
  return s ? { accessToken: s.accessToken, expiresAt: s.expiresAt } : null;
}

// ---- IPC（preload の window.subriginalDesktop 契約） ----
function registerIpc() {
  ipcMain.on('sub:getClientId', (e) => { e.returnValue = store.clientId || ''; });
  ipcMain.on('sub:setClientId', (e, id) => { store.clientId = id || ''; saveStore(); e.returnValue = true; });
  ipcMain.on('sub:getClientSecret', (e) => { e.returnValue = getSecret(); });
  ipcMain.on('sub:setClientSecret', (e, s) => { setSecret(s || ''); e.returnValue = true; });

  ipcMain.handle('sub:authStart', async (_e, opts) => {
    const clientId = (opts && opts.clientId) || store.clientId;
    const clientSecret = getSecret();
    if (!clientId) throw new Error('no-client-id');
    if (!clientSecret) throw new Error('no-client-secret');
    const { code, verifier, redirectUri } = await auth.waitForAuthCode({
      clientId,
      scopes: (opts && opts.scopes) || SCOPES,
      openExternal: (url) => shell.openExternal(url)
    });
    const s = await auth.exchangeCode({ clientId, clientSecret, code, verifier, redirectUri });
    setSession(s);
    return publicSession(s);
  });
  ipcMain.handle('sub:authRestore', async () => {
    const s = getSession();
    if (!s) return null;
    if (s.expiresAt > Date.now() + 30000) return publicSession(s);
    return refreshSession();
  });
  ipcMain.handle('sub:authRefresh', async () => refreshSession());
  ipcMain.handle('sub:authSignOut', async () => {
    const s = getSession();
    if (s) await auth.revoke(s.refreshToken || s.accessToken);
    setSession(null);
  });
}
async function refreshSession() {
  const s = getSession();
  if (!s || !s.refreshToken) return null;
  try {
    const next = await auth.refreshWithToken({
      clientId: store.clientId, clientSecret: getSecret(), refreshToken: s.refreshToken
    });
    setSession(next);
    return publicSession(next);
  } catch (e) { return null; }
}

// ---- ウィンドウ ----
function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    backgroundColor: '#0b0918',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadFile(path.join(__dirname, 'app-web', 'index.html'));
  // 外部リンクはシステムブラウザへ（アプリ内で開かない）
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  return win;
}

app.whenReady().then(() => {
  loadStore();
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
