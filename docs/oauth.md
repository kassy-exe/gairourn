# Subriginal OAuth 登録手順

リポジトリでは `docs/oauth.md` として公開。公式サイト転記用原稿と同内容。

Google Cloud Console 側で必要なクライアント作成と、生成元・リダイレクトURI
登録の手順＋登録値一覧。公式サイト段階でこのまま転記する前提の原稿。
Android SHA-1 とデスクトップのシークレット要否は確定済み（下記）。公式サイトのオリジンのみ未確定。

## 前提

- アプリ名: Subriginal / アプリID: `com.kassy.subriginal`
- スコープ（全プラットフォーム共通）:
  - `https://www.googleapis.com/auth/drive.readonly`
  - `https://www.googleapis.com/auth/drive.file`
- クライアントIDはプラットフォーム別に発行し、各アプリの設定画面に貼る。
  コード・配布物に埋め込まない。クライアントシークレットも埋め込まない（PKCE前提）。
- Driveフォルダは `Subriginal`、同期ファイルは `.subriginal-sync.json` が正。
  旧 `LosslessPlayer` / `.lossless-sync.json` は移行期間中、読み取りのみ。

## 登録値一覧表

| 項目 | Web | Android (Capacitor) | デスクトップ (Electron) |
|---|---|---|---|
| OAuthクライアント種別 | ウェブアプリケーション | Android | デスクトップアプリ |
| 認証方式 | Google Identity Services トークンクライアント | システムブラウザ(Custom Tab) + PKCE | システム既定ブラウザ + ループバック + PKCE |
| 承認済みのJavaScript生成元 | `https://subriginal-web.vercel.app` | 不要 | 不要 |
| 承認済みのリダイレクトURI | 不要（空でよい） | 不要（Android型はパッケージ名+SHA-1で検証） | 不要（ループバックは登録不要） |
| アプリ側リダイレクト先 | なし | `com.kassy.subriginal:/oauth2redirect` | `http://127.0.0.1:<空きポート>/oauth2callback` |
| パッケージ名 / アプリID | — | `com.kassy.subriginal` | `com.kassy.subriginal`（Electron appId） |
| 署名証明書 SHA-1 | — | デバッグ鍵のSHA-1（下記「SHA-1の確定方法」。値は初回CI実行で確定し、Actions要約とReleasesノートに出る） | — |
| リフレッシュトークン | 取れない（サイレント再認証で代替） | 取れる（`access_type=offline`） | 取れる（`access_type=offline`） |
| トークン保存先 | メモリのみ（平文保存なし） | Android Keystore AES-256-GCM暗号化（自前プラグイン） | Electron safeStorage暗号化 |
| クライアントシークレット | 不要 | 不要 | **必須**（PKCEでも要求される）。埋め込まず設定画面貼り付け + safeStorage保存 |

公式サイト公開時に生成元へ追加する候補（ドメイン確定後に登録）:

- 公式サイトのオリジン（要確定。例: 独自ドメイン取得後に `https://<ドメイン>` を追加）
- ローカル開発用に必要な場合のみ `http://localhost:<ポート>`（本番登録とは分ける）

## 手順

### 0. 共通（プロジェクトと同意画面）

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作成
   （既存プロジェクト流用でも可。名前は Subriginal 系で統一）。
2. 「APIとサービス」→「ライブラリ」で **Google Drive API** を有効化。
3. 「APIとサービス」→「OAuth同意画面」を設定:
   - User Type: 外部
   - アプリ名: Subriginal、サポートメール、開発者連絡先を記入
   - スコープに上記2つを追加
   - 公開ステータスが「テスト中」の間は、テストユーザーに使うGmailを全員追加
     （テストユーザー以外はログインできない）
4. 注意: `drive.readonly` は機密性の高いスコープ扱いのため、一般公開
   （テストユーザー以外への開放）には Google の OAuth 検証（審査）が要る。
   審査では公式サイト・プライバシーポリシーURL等が必要になる。
   個人＋テストユーザー運用の間は審査不要。

### 1. Web クライアント

1. 「APIとサービス」→「認証情報」→「認証情報を作成」→「OAuthクライアントID」。
2. 種類: **ウェブアプリケーション**、名前: `Subriginal Web`。
3. 「承認済みのJavaScript生成元」に `https://subriginal-web.vercel.app` を追加。
   公式サイト等、別オリジンで動かす場合はその分も追加。
4. 「承認済みのリダイレクトURI」は空でよい（GISトークンクライアント方式のため）。
5. 発行されたクライアントIDを Web版の設定画面「OAuthクライアントID」に貼って保存。
   （生成元登録と貼り付け、両方必要。片方だけではログインできない）

### 2. Android クライアント

#### SHA-1の確定方法（デバッグ鍵）

配布APKはデバッグ署名。デバッグ鍵は公開リポジトリに置かない
（置くと誰でも同じ署名のAPKを作れ、OAuthのAndroidクライアント検証も
なりすまし可能になる）。代わりに GitHub Actions のキャッシュで
`~/.android/debug.keystore` を固定し、SHA-1 が毎回変わらないようにしている。

- 確定値の出どころ: Actions 実行の要約（「Android debug signing SHA-1」）と
  Releases ノート。初回実行で生成された鍵のSHA-1がそのまま確定値になる。
- 手元で確認する場合: `keytool -list -v -keystore ~/.android/debug.keystore -storepass android -alias androiddebugkey`
  の `SHA1:` 行。
- キャッシュが消えると新しい鍵が生成されSHA-1が変わる。その場合は
  新しいSHA-1でAndroidクライアントを作り直し、設定画面のIDを貼り替える。
  （鍵を固定し続けたい場合は、鍵を GitHub Secrets に入れてCIで復元する方式に
  切り替える。現状は未実施。）
- リリース署名に移行する場合はリリース用キーストアのSHA-1で別クライアントを登録する。

1. 上記の方法でデバッグ鍵のSHA-1を取得する。
2. 「OAuthクライアントID」→ 種類: **Android**、名前: `Subriginal Android`。
3. パッケージ名: `com.kassy.subriginal`、SHA-1: 上記（リリース用とデバッグ用で
   クライアントを分けて登録するのが確実）。
4. リダイレクトURI登録は不要。アプリ側はカスタムスキーム
   `com.kassy.subriginal:/oauth2redirect` で復帰する
   （AndroidManifest の intent-filter に同スキームを登録。アプリリンク化する場合は
   公式サイトに `assetlinks.json` 配置が別途必要）。
5. 発行されたクライアントIDを Android版の設定画面に貼る。
6. WebView内ログインは使わない（Google側でもブロックされる）。

### 3. デスクトップ クライアント

1. 「OAuthクライアントID」→ 種類: **デスクトップアプリ**、名前: `Subriginal Desktop`。
2. 生成元・リダイレクトURIの登録は不要（ループバック `127.0.0.1` の空きポートへ戻す）。
3. 発行されたクライアントID**とクライアントシークレット**を、デスクトップ版の
   設定画面の各欄に貼って保存する。
4. **確定事項**: Googleのデスクトップ型は、公式ドキュメント
   （OAuth 2.0 for Desktop Apps）では client_secret が任意表記だが、
   実挙動では PKCE 併用でもトークン交換・リフレッシュに client_secret が
   必須で、無いと `client_secret is missing` で弾かれることが広く報告されて
   いる。デスクトップアプリは秘密を保持できない公開クライアントとして
   扱われ、このシークレット自体は機密ではない、というのがGoogle側の前提。
   それでも配布物・リポジトリには埋め込まず、設定画面貼り付け +
   Electron safeStorage 保存にしている。

## トラブルシュート

- `origin_mismatch` / ログイン画面が開かない: 生成元登録漏れか、貼ったIDが
  別プラットフォーム用。Webは生成元とIDの両方を確認。
- テストユーザー以外で「アクセスをブロック」: 同意画面がテスト中のため。
  テストユーザー追加か、検証（審査）を通して公開する。
- Androidで認可後にアプリへ戻らない: カスタムスキームの intent-filter と
  `com.kassy.subriginal:/oauth2redirect` の一致、SHA-1登録（デバッグ/リリース取り違え）を確認。
- デスクトップで `client_secret is missing`: 設定画面のシークレット欄が空か、
  別クライアントのシークレット。IDとシークレットは同じデスクトップ型
  クライアントの組で貼る。
- Androidでログイン後に `redirect_uri_mismatch` 等で弾かれる場合（未検証）:
  Android型クライアント + カスタムスキームの組み合わせをGoogle側が
  受け付けていない可能性がある。その場合の代替は、(a) リダイレクトを
  クライアントID逆順ドメイン形式 `com.googleusercontent.apps.<id>:/oauth2redirect`
  に変える、(b) デスクトップ型クライアント + ループバックに寄せる、のどちらか。
  実機確認後にここを確定させる。
- 期限切れで止まる: Webはサイレント再認証失敗時に再ログインが必要。
  Android/デスクトップはリフレッシュトークン失効時（パスワード変更・長期未使用等）に再ログイン。
