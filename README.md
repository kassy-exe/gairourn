# Subriginal マルチプラットフォーム

Google Drive 上のロスレス音源を再生する Subriginal の、Web / Android /
デスクトップ版を収めるモノレポ。

## 運用方針（重要）

- **IPA版（iOSネイティブ）がマスター。** 新機能はまず IPA版で実装・テストし、
  固まってから他プラットフォームへ移植する。
- ここの Android / デスクトップは **Webコアを包むラッパー** で、機能の正は
  Webコア（`web/`）と IPA版。ラッパー側にだけ機能を足さない。
- バージョンは IPA版と混同しないよう、Releases のタグは
  `v3.5.0-multiplatform` のような接尾辞付きにする。
- Driveフォルダは `Subriginal`、同期ファイルは `.subriginal-sync.json` が正。
  旧 `LosslessPlayer` / `.lossless-sync.json` は読み取りフォールバックのみ。
- アプリIDは全プラットフォーム `com.kassy.subriginal`。
- OAuthクライアントID/シークレットはコード・配布物に埋め込まない。
  プラットフォーム別に発行し、各アプリの設定画面に貼る。
  手順と登録値一覧は [docs/oauth.md](docs/oauth.md)。

## 構成

| ディレクトリ | 中身 |
|---|---|
| `web/` | Webコア（4タブUI、Drive連携、表面休止、触覚Web近似、共通認証 `web/auth/`）。実URL: https://subriginal-web.vercel.app |
| `android/` | Capacitor ラッパー。生成プロジェクトはCIで作る（`cap add android` + `scripts/patch-android.mjs`） |
| `desktop/` | Electron ラッパー（exe NSIS / dmg / AppImage、electron-builder） |
| `assets/` | アイコンPNGのbase64（バイナリをリポジトリに入れないため。ビルド時に復元） |
| `.github/workflows/` | 4成果物のビルド + Releases 配布 |

## 認証

プラットフォームごとに方式が違う。詳細は `web/auth/README.md` と
[docs/oauth.md](docs/oauth.md)。

- Web: Google Identity Services トークンクライアント（トークンはメモリのみ）
- Android: システムブラウザ（Custom Tab）+ PKCE +
  `com.kassy.subriginal:/oauth2redirect`。WebView内ログインはしない。
  セッションは Android Keystore の AES-256-GCM 鍵で暗号化して保存。
  触覚は `navigator.vibrate`（VIBRATE権限付与済み）。
- デスクトップ: システム既定ブラウザ + ループバック
  `127.0.0.1:<空きポート>` + PKCE。トークン/シークレットは Electron
  `safeStorage` で暗号化。リフレッシュトークンはレンダラに渡さない。
  デスクトップ型クライアントは PKCE でも client_secret が必須なので、
  設定画面でIDと一緒に貼る。

## ダウンロードとインストール

GitHub Releases（タグ `v3.5.0-multiplatform`）から取得する。
**全部未署名（Androidはデバッグ署名）で、実機検証前のビルド。**

- **Android** `Subriginal-3.5.0-android-debug.apk`
  そのまま開いてインストール。提供元不明アプリの許可を求められたら許可する。
  デバッグ署名なので、署名が変わるビルド（鍵キャッシュ消失時など）では
  上書きできず一度アンインストールが要る。
- **Windows** `Subriginal-3.5.0-win-x64.exe`（NSIS）
  未署名のため SmartScreen が「WindowsによってPCが保護されました」を出す。
  「詳細情報」→「実行」で進める。
- **macOS** `Subriginal-3.5.0-mac-*.dmg`
  未署名・未公証のため Gatekeeper に止められる。アプリを右クリック→「開く」、
  それでも駄目ならシステム設定→プライバシーとセキュリティから許可する。
  Apple Silicon は arm64 版、Intel は x64 版。
- **Linux** `Subriginal-3.5.0-linux-x86_64.AppImage`
  `chmod +x` して実行。FUSE が無い環境では `--appimage-extract-and-run`。

初回起動後は設定画面で OAuth クライアントID（デスクトップはシークレットも）
を貼って保存してからログインする。発行手順は [docs/oauth.md](docs/oauth.md)。

## ビルド方法

通常は GitHub Actions（`main` への push で4成果物ビルド + Releases 更新）。
ローカルでも同じ手順で作れる（Node 24、Androidは JDK 21 + Android SDK）。

```sh
# Android（デバッグAPK）
cd android
npm install
node scripts/prepare.mjs
npx cap add android        # 初回のみ
npx cap sync android
node scripts/patch-android.mjs
cd android && ./gradlew assembleDebug

# デスクトップ（実行中のOS向け）
cd desktop
npm install
npm run dist               # dist/ に exe / dmg / AppImage
```

デバッグ鍵（`~/.android/debug.keystore`）はリポジトリに置かない。
公開リポジトリに秘密鍵を置くと誰でも同じ署名のAPKを作れてしまうため。
CIでは Actions キャッシュで鍵を固定し、SHA-1 が毎回変わらないようにしている。
キャッシュが消えると新しい鍵になり SHA-1 が変わるので、その場合は
OAuth の Androidクライアントを登録し直す（[docs/oauth.md](docs/oauth.md)）。

## 既知の制約・未検証

- Android実機でのインストール・ログイン（Custom Tab復帰）・触覚は未検証。
- デスクトップ実機でのログイン（ループバック受信）・safeStorage 可否は未検証。
  Linuxで keyring が無い環境では safeStorage が使えず、トークンはメモリ保持
  のみになる（再起動で再ログイン）。平文保存はしない。
- 全成果物が未署名（Androidはデバッグ署名）。ストア配布・公証は未対応。
- Webコアのストリーミング再生（Service Worker経由）は Web版のみ。
  ラッパー内では Blob 再生に落ちる。
