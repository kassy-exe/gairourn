# Subriginal 共通認証レイヤー

Web / Android(Capacitor) / デスクトップ(Electron) で同じ呼び出し口を使い、
実装だけを差し替える。`app.js` は `SubAuth.signIn / refresh / restore /
signOut / getClientId / setClientId` だけを呼ぶ。プラットフォーム判定は
Capacitor 有無 → Electron ブリッジ有無 → Web。

| ファイル | 役割 | 状態 |
|---|---|---|
| `auth.js` | 共通API（`window.SubAuth`）、セッション管理、PKCE共通部品、プラットフォーム判定 | 実装済み |
| `web.js` | Web: Google Identity Services トークンクライアント | 実装済み |
| `capacitor.js` | Android: Custom Tab + PKCE + カスタムスキーム、Keystore保存 | 実装済み（実機未検証） |
| `electron.js` | デスクトップ: ループバック + PKCE、IPC契約 | 実装済み（実機未検証） |

## プラットフォーム別方針

- **Web**: GISトークンクライアント。リフレッシュトークンは取れないので
  `prompt:'none'` のサイレント再認証で自動更新を試み、失敗したら再ログイン。
  アクセストークンはメモリのみ（平文永続化なし）。
- **Android**: WebView内ログイン禁止。Custom Tab + PKCE +
  `com.kassy.subriginal:/oauth2redirect`。セッションは自前プラグイン
  SubSecureStorage（Android Keystore の AES-256-GCM 鍵で暗号化、暗号文のみ
  SharedPreferences）。Preferences 平文単体は使わない。
- **デスクトップ**: ループバック `http://127.0.0.1:<空きポート>/oauth2callback`
  + PKCE、認可はシステム既定ブラウザ。交換・保存はメインプロセス、
  保存は `safeStorage` 暗号化。リフレッシュトークンはレンダラに渡さない。

## クライアントID / シークレット

- クライアントIDはプラットフォーム別（Web/Android/デスクトップ）に
  設定画面で貼る。コードに埋め込まない。
- シークレットは Web/Android では不要。**デスクトップ型だけは PKCE でも
  トークン交換に client_secret が必須**（Google公式ドキュメント上は任意
  表記だが、実挙動では `client_secret is missing` で弾かれることが知られて
  いる）。埋め込まず、設定画面貼り付け + safeStorage 保存にしている。
- 登録手順と登録値一覧はリポジトリの `docs/oauth.md`。

## アプリID

`com.kassy.subriginal` に統一（Android applicationId / Electron appId /
カスタムスキーム）。
