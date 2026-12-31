// Web実装: Google Identity Services トークンクライアント方式。
// - リフレッシュトークンは取れない構成。期限切れは prompt:'none' の
//   サイレント再認証で自動更新を試み、失敗したら再ログイン導線（ボタン）へ。
// - アクセストークンはメモリのみ。localStorage 等へ平文保存しない。
//   （旧Web版の lpToken 平文保存は読み込み時に削除する）
// - クライアントIDは設定画面貼り付け（秘密ではないので localStorage 可）。
(function () {
  'use strict';
  var util = window.SubAuth.util;
  var KEY = util.clientIdKey('web');

  try { localStorage.removeItem('lpToken'); } catch (e) {} // 旧平文トークン掃除

  function getClientId() {
    try { return localStorage.getItem(KEY) || localStorage.getItem('lpClientId') || ''; }
    catch (e) { return ''; }
  }
  function setClientId(id) {
    try {
      if (id) { localStorage.setItem(KEY, id); localStorage.setItem('lpClientId', id); }
      else { localStorage.removeItem(KEY); localStorage.removeItem('lpClientId'); }
    } catch (e) {}
  }
  function gisReady() { return !!(window.google && google.accounts && google.accounts.oauth2); }
  function waitGis(timeoutMs) {
    return new Promise(function (res) {
      if (gisReady()) return res(true);
      var n = 0, iv = setInterval(function () {
        if (gisReady()) { clearInterval(iv); res(true); }
        else if (++n * 250 > (timeoutMs || 10000)) { clearInterval(iv); res(false); }
      }, 250);
    });
  }
  function requestToken(silent) {
    return new Promise(function (resolve, reject) {
      var cid = getClientId();
      if (!cid) return reject(new Error('no-client-id'));
      if (!gisReady()) return reject(new Error('gis-not-loaded'));
      var done = false;
      var tc = google.accounts.oauth2.initTokenClient({
        client_id: cid,
        scope: window.SubAuth.SCOPES,
        callback: function (r) {
          if (done) return; done = true;
          if (r.error) return reject(new Error(r.error));
          resolve({
            accessToken: r.access_token,
            expiresAt: Date.now() + (r.expires_in || 3600) * 1000,
            refreshToken: null
          });
        },
        error_callback: function (e) {
          if (done) return; done = true;
          reject(new Error((e && e.type) || 'gis-error'));
        }
      });
      tc.requestAccessToken(silent ? { prompt: 'none' } : {});
      if (silent) setTimeout(function () {
        if (!done) { done = true; reject(new Error('silent-timeout')); }
      }, 8000);
    });
  }

  window.SubAuth.register({
    platform: 'web',
    label: 'Web（Google Identity Services）',
    capabilities: { refreshToken: false, secureStorage: false, silentSignIn: true },
    getClientId: getClientId,
    setClientId: setClientId,
    // メモリのみ保存なので、復元 = サイレント再認証の試行
    restore: async function () {
      if (!getClientId()) return null;
      if (!(await waitGis(10000))) return null;
      try { return await requestToken(true); } catch (e) { return null; }
    },
    signIn: function (opts) { return requestToken(!!opts.silent); },
    refresh: async function () {
      try { return await requestToken(true); } catch (e) { return null; }
    },
    signOut: async function (session) {
      if (session && session.accessToken && gisReady()) {
        try { google.accounts.oauth2.revoke(session.accessToken, function () {}); } catch (e) {}
      }
    }
  });
})();
