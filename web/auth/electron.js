// デスクトップ(Electron)実装 — 段階2で実働化（実機検証は未実施）。
// - ループバックリダイレクト（127.0.0.1 の空きポート）+ PKCE。認可は
//   システム既定ブラウザで開く（Electron内蔵ウィンドウでログインしない）。
// - ループバック受信・トークン交換・保存はメインプロセス
//   （desktop/main.js + desktop/auth-core.js）。保存は safeStorage 暗号化。
// - レンダラとは preload の window.subriginalDesktop ブリッジ経由のみ:
//     authStart({clientId, scopes}): Promise<Session>  // refreshToken は返さない
//     authRestore(): Promise<Session|null>
//     authRefresh(): Promise<Session|null>
//     authSignOut(): Promise<void>
//     getClientId()/setClientId(id)          // main側設定に保存
//     getClientSecret()/setClientSecret(s)   // safeStorage 保存
// - クライアントID/シークレットはデスクトップ型を設定画面で貼る。
//   Google のデスクトップ型は PKCE でもトークン交換・リフレッシュに
//   client_secret を要求する（公式ドキュメント上は任意表記だが実挙動は必須。
//   docs/oauth.md 参照）。埋め込みはせず貼り付け + safeStorage に寄せる。
(function () {
  'use strict';
  var util = window.SubAuth.util;
  var KEY = util.clientIdKey('desktop');

  function bridge() { return window.subriginalDesktop || null; }
  function getClientId() {
    var b = bridge();
    if (b && b.getClientId) return b.getClientId() || '';
    try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; }
  }
  function setClientId(id) {
    var b = bridge();
    if (b && b.setClientId) return b.setClientId(id);
    try { id ? localStorage.setItem(KEY, id) : localStorage.removeItem(KEY); } catch (e) {}
  }
  function getClientSecret() {
    var b = bridge();
    return b && b.getClientSecret ? (b.getClientSecret() || '') : '';
  }
  function setClientSecret(s) {
    var b = bridge();
    if (b && b.setClientSecret) return b.setClientSecret(s);
  }
  function needBridge() {
    var b = bridge();
    if (!b) throw new Error('Electron bridge not available');
    return b;
  }

  window.SubAuth.register({
    platform: 'desktop',
    label: 'デスクトップ（ループバック + PKCE）',
    capabilities: { refreshToken: true, secureStorage: true, silentSignIn: false },
    getClientId: getClientId,
    setClientId: setClientId,
    getClientSecret: getClientSecret,
    setClientSecret: setClientSecret,
    restore: async function () {
      var b = bridge();
      return b && b.authRestore ? b.authRestore() : null;
    },
    signIn: async function (opts) {
      if (opts && opts.silent) throw new Error('silent sign-in not supported on desktop');
      var cid = getClientId();
      if (!cid) throw new Error('no-client-id');
      if (!getClientSecret()) throw new Error('no-client-secret');
      return needBridge().authStart({ clientId: cid, scopes: window.SubAuth.SCOPES });
    },
    refresh: async function () {
      var b = bridge();
      return b && b.authRefresh ? b.authRefresh() : null;
    },
    signOut: async function () {
      var b = bridge();
      if (b && b.authSignOut) await b.authSignOut();
    }
  });
})();
