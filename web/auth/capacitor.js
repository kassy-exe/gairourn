// Android(Capacitor)実装 — 段階2で実働化（実機検証は未実施）。
// - WebView内ログインは使わない。システムブラウザ（Custom Tab,
//   @capacitor/browser）+ PKCE + カスタムスキーム
//   com.kassy.subriginal:/oauth2redirect で戻す（@capacitor/app の
//   appUrlOpen / getLaunchUrl で受ける。AndroidManifest の intent-filter は
//   android/scripts/patch-android.mjs が注入する）。
// - セッション（リフレッシュトークン含む）は自前プラグイン
//   SubSecureStorage に置く: Android Keystore の AES-256-GCM 鍵で暗号化し、
//   暗号文だけを SharedPreferences に保存する（平文保存なし）。
//   既製プラグイン（@aparajita/capacitor-secure-storage 等）は JS ラッパ経由が
//   前提で、バンドラ無しの Web コアからは内部API直叩きになるため不採用。
//   自前実装なら依存が増えず、暗号方式も固定できる。
// - クライアントIDは Android型（パッケージ名 com.kassy.subriginal + 署名
//   SHA-1）を設定画面で貼る。シークレットは使わない。
// 未検証: 実機での Custom Tab 復帰、Google 側がこの構成
//   （Android型クライアント + カスタムスキーム）を受け付けるか。
//   弾かれた場合の代替は docs/oauth.md 参照。
(function () {
  'use strict';
  var util = window.SubAuth.util;
  var KEY = util.clientIdKey('android');
  var REDIRECT_URI = 'com.kassy.subriginal:/oauth2redirect';
  var SESSION_KEY = 'subriginal.session.v1';
  var pending = null; // {verifier, state, resolve, reject, timer}
  var listenerWired = false;

  function plugins() {
    return (window.Capacitor && window.Capacitor.Plugins) || {};
  }
  // 保存アダプタ: SubSecureStorage（Keystore AES-GCM）。テスト用に差し替え可。
  var storage = {
    get: async function (key) {
      var p = plugins().SubSecureStorage;
      if (!p) throw new Error('SubSecureStorage plugin not available');
      var r = await p.get({ key: key });
      return r && r.value != null ? r.value : null;
    },
    set: async function (key, value) {
      var p = plugins().SubSecureStorage;
      if (!p) throw new Error('SubSecureStorage plugin not available');
      await p.set({ key: key, value: value });
    },
    remove: async function (key) {
      var p = plugins().SubSecureStorage;
      if (p) await p.remove({ key: key });
    }
  };
  function setStorageAdapter(a) { storage = a; }

  function getClientId() {
    try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; }
  }
  function setClientId(id) {
    try { id ? localStorage.setItem(KEY, id) : localStorage.removeItem(KEY); } catch (e) {}
  }

  function settlePending(err, session) {
    if (!pending) return;
    var p = pending; pending = null;
    if (p.timer) clearTimeout(p.timer);
    var Browser = plugins().Browser;
    if (Browser && Browser.close) Browser.close().catch(function () {});
    if (err) p.reject(err); else p.resolve(session);
  }

  // ディープリンク復帰（appUrlOpen / getLaunchUrl から呼ぶ）
  async function handleRedirect(url) {
    if (!url || url.indexOf(REDIRECT_URI) !== 0) return false;
    if (!pending) return true; // 対応する認可待ちなし（再起動直後等）。握りつぶす
    var u;
    try { u = new URL(url); } catch (e) { settlePending(new Error('bad redirect url')); return true; }
    var code = u.searchParams.get('code');
    var state = u.searchParams.get('state');
    var err = u.searchParams.get('error');
    if (err) { settlePending(new Error(err)); return true; }
    if (!code || state !== pending.state) { settlePending(new Error('state mismatch')); return true; }
    var verifier = pending.verifier;
    try {
      var s = await util.exchangeCode({
        clientId: getClientId(), code: code,
        verifier: verifier, redirectUri: REDIRECT_URI
      });
      await storage.set(SESSION_KEY, JSON.stringify(s));
      settlePending(null, s);
    } catch (e) { settlePending(e); }
    return true;
  }

  function wireDeepLink() {
    if (listenerWired) return;
    var App = plugins().App;
    if (!App) return;
    listenerWired = true;
    if (App.addListener) {
      App.addListener('appUrlOpen', function (ev) { handleRedirect(ev && ev.url); });
    }
    if (App.getLaunchUrl) {
      App.getLaunchUrl().then(function (r) {
        if (r && r.url) handleRedirect(r.url);
      }).catch(function () {});
    }
  }

  async function loadStored() {
    try {
      var raw = await storage.get(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  var provider = {
    platform: 'android',
    label: 'Android（システムブラウザ + PKCE）',
    capabilities: { refreshToken: true, secureStorage: true, silentSignIn: false },
    getClientId: getClientId,
    setClientId: setClientId,
    _setStorageAdapter: setStorageAdapter,
    _handleRedirect: handleRedirect,
    _redirectUri: REDIRECT_URI,
    restore: async function () {
      wireDeepLink();
      var s = await loadStored();
      if (!s) return null;
      if (s.expiresAt > Date.now() + 30000) return s;
      return provider.refresh(s);
    },
    signIn: async function (opts) {
      if (opts && opts.silent) throw new Error('silent sign-in not supported on android');
      var cid = getClientId();
      if (!cid) throw new Error('no-client-id');
      var Browser = plugins().Browser;
      if (!Browser) throw new Error('Capacitor Browser plugin not available');
      wireDeepLink();
      var pkce = await util.pkcePair();
      var state = util.randomString(24);
      var url = util.buildAuthUrl({
        clientId: cid, redirectUri: REDIRECT_URI,
        challenge: pkce.challenge, state: state
      });
      return new Promise(function (resolve, reject) {
        // Custom Tab を閉じて戻ってきただけ等で永遠に待たないよう上限を付ける
        var timer = setTimeout(function () {
          settlePending(new Error('auth timeout'));
        }, 5 * 60 * 1000);
        pending = { verifier: pkce.verifier, state: state, resolve: resolve, reject: reject, timer: timer };
        Browser.open({ url: url }).catch(function (e) { settlePending(e); });
      });
    },
    refresh: async function (session) {
      var s = session && session.refreshToken ? session : await loadStored();
      if (!s || !s.refreshToken) return null; // 再ログイン導線へ
      try {
        var next = await util.refreshWithToken(getClientId(), s.refreshToken);
        await storage.set(SESSION_KEY, JSON.stringify(next));
        return next;
      } catch (e) { return null; }
    },
    signOut: async function (session) {
      var s = session && (session.refreshToken || session.accessToken) ? session : await loadStored();
      if (s) await util.revoke(s.refreshToken || s.accessToken);
      try { await storage.remove(SESSION_KEY); } catch (e) {}
    }
  };
  window.SubAuth.register(provider);
})();
