// デスクトップ認証コア（Electron非依存・単体テスト可能）
// ループバック(127.0.0.1空きポート) + PKCE。Googleデスクトップ型は
// PKCEでもトークン交換/リフレッシュに client_secret が必須なので送る
// （埋め込みはしない。呼び出し側が設定画面貼り付け値を渡す）。
'use strict';
const crypto = require('crypto');
const http = require('http');

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = process.env.SUBRIGINAL_TOKEN_ENDPOINT || 'https://oauth2.googleapis.com/token';
const REVOKE_ENDPOINT = process.env.SUBRIGINAL_REVOKE_ENDPOINT || 'https://oauth2.googleapis.com/revoke';

function base64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function randomString(bytes) { return base64url(crypto.randomBytes(bytes || 32)); }
function pkcePair() {
  const verifier = randomString(48);
  const challenge = base64url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge, method: 'S256' };
}
function buildAuthUrl({ clientId, redirectUri, challenge, state, scopes }) {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: scopes,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    access_type: 'offline',
    prompt: 'consent'
  });
  return AUTH_ENDPOINT + '?' + q.toString();
}

async function tokenRequest(params, fetchFn) {
  const doFetch = fetchFn || fetch;
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== '' && !k.startsWith('_')) body.set(k, v);
  }
  const r = await doFetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('token ' + r.status + ' ' + (j.error || ''));
  return {
    accessToken: j.access_token,
    expiresAt: Date.now() + (j.expires_in || 3600) * 1000,
    refreshToken: j.refresh_token || params._keepRefreshToken || null
  };
}
function exchangeCode({ clientId, clientSecret, code, verifier, redirectUri }, fetchFn) {
  return tokenRequest({
    client_id: clientId, client_secret: clientSecret, code,
    code_verifier: verifier, grant_type: 'authorization_code',
    redirect_uri: redirectUri
  }, fetchFn);
}
function refreshWithToken({ clientId, clientSecret, refreshToken }, fetchFn) {
  return tokenRequest({
    client_id: clientId, client_secret: clientSecret,
    refresh_token: refreshToken, grant_type: 'refresh_token',
    _keepRefreshToken: refreshToken
  }, fetchFn);
}
async function revoke(token, fetchFn) {
  if (!token) return;
  try {
    await (fetchFn || fetch)(REVOKE_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString()
    });
  } catch (e) { /* 失効失敗は無視して保存削除を優先 */ }
}

// ループバック受信を1回だけ待つ。openExternal(url) で認可URLを開く。
// 戻り値: 認可コード。state不一致・error・タイムアウトで reject。
function waitForAuthCode({ clientId, scopes, openExternal, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const pkce = pkcePair();
    const state = randomString(24);
    let settled = false;
    const server = http.createServer((req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (u.pathname !== '/oauth2callback') { res.writeHead(404); res.end(); return; }
        const code = u.searchParams.get('code');
        const err = u.searchParams.get('error');
        const st = u.searchParams.get('state');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><meta charset="utf-8"><title>Subriginal</title>' +
          '<p>ログイン処理が終わった。このタブを閉じて Subriginal に戻って。</p>');
        if (err) return done(new Error(err));
        if (!code || st !== state) return done(new Error('state mismatch'));
        done(null, { code, verifier: pkce.verifier, redirectUri });
      } catch (e) { done(e); }
    });
    const timer = setTimeout(() => done(new Error('auth timeout')), timeoutMs || 5 * 60 * 1000);
    function done(err, val) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      server.close();
      if (err) reject(err); else resolve(val);
    }
    let redirectUri = null;
    server.on('error', done);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      redirectUri = 'http://127.0.0.1:' + port + '/oauth2callback';
      const url = buildAuthUrl({ clientId, redirectUri, challenge: pkce.challenge, state, scopes });
      Promise.resolve(openExternal(url)).catch(done);
    });
  });
}

module.exports = {
  AUTH_ENDPOINT, TOKEN_ENDPOINT, REVOKE_ENDPOINT,
  base64url, randomString, pkcePair, buildAuthUrl,
  tokenRequest, exchangeCode, refreshWithToken, revoke, waitForAuthCode
};
