// Subriginal 共通認証レイヤー（プラットフォーム非依存）
//
// 目的: Web / Android(Capacitor) / デスクトップ(Electron) で同じ呼び出し口を使い、
//       実装だけを差し替える。段階2では capacitor.js / electron.js の中身を
//       実機で詰めるだけで、app.js 側は変えない前提。
//
// AuthProvider インターフェース（各プラットフォーム実装が満たす形）:
//   platform: 'web' | 'android' | 'desktop'
//   label: 表示名
//   capabilities: {
//     refreshToken: boolean,   // リフレッシュトークンが取れる構成か
//     secureStorage: boolean,  // OSの安全な保存先を使えるか
//     silentSignIn: boolean,   // UIなし再認証を試せるか
//   }
//   getClientId(): string            // 設定画面で貼ったID（コード埋め込み禁止）
//   setClientId(id): void|Promise
//   restore(): Promise<Session|null> // 保存済みセッションの復元（期限切れなら null）
//   signIn({silent}): Promise<Session>   // silent=true はUIなし試行、失敗で throw
//   refresh(): Promise<Session|null>     // 自動更新。不可なら null（再ログイン導線へ）
//   signOut(): Promise<void>             // 失効 + 保存削除
//
// Session: { accessToken, expiresAt(ms), refreshToken? }
// トークンの保存先はプラットフォーム実装の責務:
//   Web     … メモリのみ（平文永続化しない。復元はGISのサイレント再認証）
//   Android … Keystore系の安全な保存（段階2。Preferences単体は平文なので不可）
//   Desktop … Electron safeStorage（段階2、メインプロセス側）
// クライアントIDは秘密ではないが、プラットフォーム別に設定画面で貼る。
// クライアントシークレットはどのプラットフォームでもコードに埋め込まない（PKCE前提）。
(function (global) {
  'use strict';

  var SCOPES = [
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/drive.file'
  ].join(' ');
  var AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
  var TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
  var REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';

  var providers = {};
  var listeners = [];
  var session = null;

  function emit() {
    listeners.forEach(function (fn) { try { fn(session); } catch (e) {} });
  }
  function setSession(s) { session = s || null; emit(); return session; }

  // ---- PKCE 共通ユーティリティ（Android / Desktop 実装が使う） ----
  function base64url(buf) {
    var bytes = new Uint8Array(buf), bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function randomString(bytes) {
    var arr = new Uint8Array(bytes || 32);
    crypto.getRandomValues(arr);
    return base64url(arr.buffer);
  }
  async function pkcePair() {
    var verifier = randomString(48);
    var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return { verifier: verifier, challenge: base64url(digest), method: 'S256' };
  }
  function buildAuthUrl(opts) {
    var q = new URLSearchParams({
      client_id: opts.clientId,
      redirect_uri: opts.redirectUri,
      response_type: 'code',
      scope: SCOPES,
      code_challenge: opts.challenge,
      code_challenge_method: 'S256',
      state: opts.state,
      access_type: 'offline',   // リフレッシュトークンを狙う
      prompt: opts.prompt || 'consent'
    });
    return AUTH_ENDPOINT + '?' + q.toString();
  }
  // 認可コード交換 / リフレッシュ。シークレットは送らない（PKCE前提）。
  // 注意: Googleの「デスクトップアプリ」型クライアントは構成により
  // シークレット要求の可能性がある。段階2の実機確認項目（oauth-verification参照）。
  // その場合も埋め込みはせず、設定画面貼り付け + safeStorage 保存に寄せる。
  async function tokenRequest(params) {
    var r = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString()
    });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error('token ' + r.status + ' ' + (j.error || ''));
    return {
      accessToken: j.access_token,
      expiresAt: Date.now() + (j.expires_in || 3600) * 1000,
      refreshToken: j.refresh_token || params._keepRefreshToken || null
    };
  }
  function exchangeCode(opts) {
    return tokenRequest({
      client_id: opts.clientId, code: opts.code, code_verifier: opts.verifier,
      grant_type: 'authorization_code', redirect_uri: opts.redirectUri
    });
  }
  function refreshWithToken(clientId, refreshToken) {
    return tokenRequest({
      client_id: clientId, refresh_token: refreshToken,
      grant_type: 'refresh_token', _keepRefreshToken: refreshToken
    });
  }
  async function revoke(token) {
    if (!token) return;
    try {
      await fetch(REVOKE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: token }).toString()
      });
    } catch (e) {}
  }

  // クライアントID保存キー（プラットフォーム別。Webは旧キー互換）
  function clientIdKey(platform) { return 'subClientId.' + platform; }

  function detectPlatform() {
    if (global.Capacitor && global.Capacitor.isNativePlatform && global.Capacitor.isNativePlatform()) return 'android';
    if (global.subriginalDesktop) return 'desktop';
    return 'web';
  }

  var SubAuth = {
    SCOPES: SCOPES,
    AUTH_ENDPOINT: AUTH_ENDPOINT,
    TOKEN_ENDPOINT: TOKEN_ENDPOINT,
    register: function (provider) { providers[provider.platform] = provider; },
    provider: function () {
      var p = providers[detectPlatform()] || providers.web;
      if (!p) throw new Error('auth provider not registered');
      return p;
    },
    platform: function () { return SubAuth.provider().platform; },
    capabilities: function () { return SubAuth.provider().capabilities; },
    getClientId: function () { return SubAuth.provider().getClientId(); },
    setClientId: function (id) { return SubAuth.provider().setClientId(id); },
    session: function () { return session; },
    accessToken: function () {
      return session && session.expiresAt > Date.now() + 30000 ? session.accessToken : null;
    },
    onChange: function (fn) { listeners.push(fn); },
    _setSession: setSession,
    async restore() {
      var s = await SubAuth.provider().restore();
      return setSession(s && s.expiresAt > Date.now() + 30000 ? s : null);
    },
    async signIn(opts) {
      var s = await SubAuth.provider().signIn(opts || {});
      return setSession(s);
    },
    async refresh() {
      var s = await SubAuth.provider().refresh(session);
      if (s) setSession(s);
      return s;
    },
    async signOut() {
      await SubAuth.provider().signOut(session);
      setSession(null);
    },
    // 実装側向け共通部品
    util: {
      pkcePair: pkcePair, randomString: randomString, buildAuthUrl: buildAuthUrl,
      exchangeCode: exchangeCode, refreshWithToken: refreshWithToken,
      revoke: revoke, clientIdKey: clientIdKey
    }
  };

  global.SubAuth = SubAuth;
})(window);
