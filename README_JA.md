<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">TransStack</h1>

<p align="center">個人とチームのためのマルチモデル AI 翻訳ワークスペース</p>

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README_EN.md">English</a> · <a href="README_ES.md">Español</a> · <a href="README_PT_BR.md">Português (Brasil)</a> · <a href="README_FR.md">Français</a> · <a href="README_DE.md">Deutsch</a> · <a href="README_JA.md">日本語</a> · <a href="README_KO.md">한국어</a> · <a href="README_ID.md">Bahasa Indonesia</a> · <a href="README_HI.md">हिन्दी</a> · <a href="README_AR.md">العربية الفصحى الحديثة</a> · <a href="README_IT.md">Italiano</a> · <a href="README_NL.md">Nederlands</a> · <a href="README_RU.md">Русский</a> · <a href="README_ZH_TW.md">繁體中文（台灣）</a> · <a href="README_ZH_HK.md">繁體中文（港澳）</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="License: MIT" /></a>
  <a href="https://github.com/Atomic994/TransStack/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Atomic994/TransStack/ci.yml?branch=main&amp;style=flat-square&amp;label=CI&amp;logo=githubactions&amp;logoColor=white" alt="CI status" /></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-24-339933?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 24" /></a>
  <a href="https://github.com/Atomic994/TransStack/stargazers"><img src="https://img.shields.io/github/stars/Atomic994/TransStack?style=flat-square&amp;label=Stars&amp;logo=github&amp;color=0969da" alt="GitHub stars" /></a>
  <a href="https://github.com/Atomic994/TransStack/issues"><img src="https://img.shields.io/github/issues/Atomic994/TransStack?style=flat-square&amp;label=Issues&amp;color=2ea44f" alt="GitHub issues" /></a>
</p>

<p align="center">
  <a href="#editions">エディション</a> ·
  <a href="#features">機能</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#cloudflare">Cloudflare</a> ·
  <a href="#vercel">Vercel</a> ·
  <a href="#github-pages">GitHub Pages</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">リリース</a>
</p>

---

TransStack は、MIT ライセンスの Poixe Translate プロジェクトをベースに Atomic994 が維持するマルチモデル AI 翻訳ワークスペースです。サーバー版では管理者がプロバイダー、キー、クォータを設定します。個人版ではアカウント不要で、データはブラウザに保存されます。

<a id="editions"></a>
## エディション

| 機能 | 個人版 Local | サーバー版 |
| --- | --- | --- |
| サインイン、招待、管理、クォータ | なし。そのまま開けます | ユーザー、ロール、招待、モデル、クォータ、IP 単位のログインロック、送信元 IP の記録 |
| モデル設定 | ブラウザからアクセスできるエンドポイントとユーザーごとのセッションキー | 管理者が管理する暗号化されたプロバイダーキー |
| 履歴、お気に入り、語彙、用語集 | 現在のブラウザの IndexedDB | SQLite または D1。端末間で同期 |
| 使用状況レポートとクラウド履歴 | サーバー側レポートなし | 使用状況統計。クラウド履歴は無効にできます |
| テキスト、OCR、PDF、モデル比較、AI 辞書 | 対応 | 対応 |
| ブラウザ拡張機能 | 利用不可 | ペアリング、選択ツール、記事翻訳、PDF への入口 |
| デプロイ | Docker、Cloudflare、Vercel、GitHub Pages | SQLite 付き Docker、または D1 付き Cloudflare Workers |

両エディションとも **設定 → 個人データ** から個人データ JSON のエクスポート、プレビュー、マージができます。[デプロイガイド](docs/DEPLOYMENT.md) と [移行ガイド](docs/MIGRATION.md) も参照してください。

<a id="features"></a>
## 機能

### 翻訳ワークスペース

OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Google Gemini、および互換ゲートウェイに対応しています。履歴、お気に入り、語彙、プライベート用語集、2〜3 モデルの比較、AI 辞書、語彙の復習、練習ストーリー、Markdown/LaTeX レンダリングを備えています。

カスタムプロンプトテンプレートは **設定 → 翻訳の設定** で管理し、管理者は同じページでドメインテンプレートを管理します。テンプレートモデルは任意です。固定しない場合は現在の翻訳モデルに従い、モデルを選択すると固定されます。詳しくは [API とモデル設定](docs/API.md) を参照してください。

### 画像、PDF、統合 OCR

**その他のツール → 画像** は JPG、PNG、WebP に対応し、上限は 8 MiB、1200 万画素、各辺 6000 px です。**ドキュメント → PDF** はテキスト層、スキャン、空白ページをローカルで分類し、校正と段落翻訳、原文/バイリンガル/訳文ビュー、UTF-8、バイリンガル Markdown、PDF 印刷エクスポートに対応します。詳しくは [PDF ガイド](docs/PDF.md) を参照してください。

画像と PDF は **設定 → OCR サービス** で唯一有効なプロバイダーを共有します。

| プロバイダー | 接続方法 |
| --- | --- |
| Google Cloud Vision | API キー |
| Baidu OCR | Baidu AI Cloud Qianfan の Bearer キー（オープンソースの PaddleOCR とは別製品） |
| PaddleOCR | PaddleX 互換エンドポイント。Baidu/PaddlePaddle のホスト型またはセルフホスト型 OCR、Bearer キーは任意 |
| Tencent Cloud OCR | SecretId + SecretKey |
| Alibaba Cloud OCR | AccessKey ID + AccessKey Secret |
| TextIn | `x-ti-app-id` + `x-ti-secret-code` |
| Mathpix | `app_id` + `app_key` |
| Azure AI Vision | リソースエンドポイントとサブスクリプションキー（Read API） |
| OCR.Space | API キー、Engine 3 |
| Mistral OCR | API キー、ページ単位の Markdown 形式出力 |
| セルフホストサービス | OpenAI 互換 URL + モデル ID（LM Studio、Ollama など）。API キーは任意 |

利用可能な戦略は、OCR API のみ、AI フォールバック付き OCR API、AI クロスチェック付き OCR API です。OCR API がない場合、TransStack は画像対応の AI モデルを使用し、どちらのクラウド経路も使えない場合はローカルの Tesseract を使用します。サーバーのキーは暗号化され、接続テストが可能です。Local の設定はブラウザの IndexedDB に残ります。

### ブラウザ拡張機能

拡張機能のバージョンはサーバーと同じ `0.6.9` です。手動翻訳、コンテキストメニュー・ショートカット・タブボタンからの選択翻訳、用語検索、語彙への保存、記事のバイリンガル翻訳、サイトごとの設定、ウェブサイトの PDF ワークスペースへの固定入口を提供します。デスクトップ版 Chrome、Edge、Firefox に対応しています。

```sh
npm run build:extension
```

出力先は `dist-extensions/` です。[ストア申請メモ](docs/STORE_SUBMISSION.md) と [拡張機能ガイド](docs/EXTENSION.md) を参照してください。

### ローカルプレビュー

Node.js 24 で実行します。

```sh
npm ci
npm run build
npm run preview:local
```

`http://localhost:8687/login` を開き、`admin` / `password` でログインします。プレビューはメモリ内 SQLite とモックモデルを使用します。LAN テストでは起動前に `TRANSLATOR_PREVIEW_LAN_IP` を PC の LAN IPv4 アドレスに設定してください。テスト用パスワードのプレビューは信頼できるネットワークでのみ使用してください。

<a id="docker"></a>
## Docker

イメージは Linux `amd64` と `arm64`、ポート `8687` に対応しています。リリースでバージョンタグと `latest` が更新されます。

- サーバー版: `ghcr.io/atomic994/transstack:0.6.9`
- 個人版: `ghcr.io/atomic994/transstack-local:0.6.9`

### 個人版

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
```

`http://localhost:8687` を開き、**設定 → 翻訳の設定** でブラウザからアクセスできるエンドポイント、モデル ID、セッションキーを設定します。`LOCAL_WEB_PORT`、`LOCAL_WEB_LISTEN`、`TRANSSTACK_LOCAL_VERSION` で Compose の既定値を上書きできます。

### サーバー版

空のディレクトリで `.env` とマスターキーを準備します。

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/.env.example
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.yml
test -e .env || cp .env.example .env
mkdir -p secrets
if [ ! -e secrets/provider_master_key ]; then
  (set -eC
   master_key=$(docker run --rm --entrypoint node ghcr.io/atomic994/transstack:latest \
     -p 'require("node:crypto").randomBytes(32).toString("base64url")')
   umask 077
   printf '%s\n' "$master_key" > secrets/provider_master_key)
fi
sudo chown 1000 secrets/provider_master_key
```

主な `.env` の値は `TRANSSTACK_VERSION=latest`（固定する場合は `0.6.9`）、`PUBLIC_ORIGIN`、`WEB_LISTEN` / `WEB_PORT`、`PROVIDER_MASTER_KEY_PATH`、`ADMIN_USERNAME`、任意の `ALLOWED_PRIVATE_UPSTREAMS` です。

サービスを起動し、生成された一時管理者パスワードを確認します。

```sh
docker compose pull
docker compose up -d --wait
docker compose exec transstack npm --silent run admin:initial-password
```

`http://localhost:8687` を開き、`ADMIN_USERNAME` でサインインしてパスワードを変更します。初期パスワードを設定する場合は `compose.admin-password.yml` を使用してください。[デプロイガイド](docs/DEPLOYMENT.md#docker-compose-与-sqlite) では Docker CLI とリバースプロキシも説明しています。

公開アクセスや LAN アクセスには HTTPS を使用し、`PUBLIC_ORIGIN` をブラウザの URL に合わせてください。アップグレード時は SQLite とマスターキーをバックアップし、プロジェクト名、ボリューム、マスターキーを維持したままバージョンを更新して `docker compose pull && docker compose up -d --wait` を実行します。SQLite マイグレーション `0010`〜`0014` は起動時に実行されます。

<a id="cloudflare"></a>
## Cloudflare Workers と D1

1 つの Worker が静的アセットと API を提供し、データは D1 に保存されます。

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

`.dev.vars` にランダムな 32 バイトの Base64URL 形式の `PROVIDER_MASTER_KEY`、テスト用の `ADMIN_PASSWORD`、任意の `ADMIN_USERNAME` を設定します。ローカル URL は `http://localhost:8787` です。本番環境では 2 つのシークレットを Worker シークレットとして設定し、先に D1 マイグレーションを適用してください。詳しくは [Cloudflare デプロイ](docs/DEPLOYMENT.md#workersd1-与-static-assets) を参照してください。

<a id="vercel"></a>
## Vercel

Vercel は個人版 Local をホストします。`vercel.json` にはすでに `npm ci`、`npm run build:local`、`dist-local` が設定されています。

1. `Atomic994/TransStack` をインポートし、リポジトリのルートを指定して Vite を選択します。
2. デプロイし、HTTPS URL を開きます。
3. **設定 → 翻訳の設定** でモデルのエンドポイントとセッションキーを設定します。

オリジンごとにブラウザストレージは別になります。アカウント、クォータ、拡張機能にはサーバー版が必要です。詳しくは [Vercel デプロイ](docs/DEPLOYMENT.md#vercel) を参照してください。

<a id="github-pages"></a>
## GitHub Pages

1. **Settings → Pages → Source** を **GitHub Actions** に設定します。
2. `main` で **Actions → Deploy TransStack personal demo → Run workflow** を実行します。
3. `build` と `deploy` の完了後、`https://<owner>.github.io/TransStack/` を開きます。

公開デモでは合成データのみを使用してください。詳しくは [GitHub Pages デプロイ](docs/DEPLOYMENT.md#github-pages) を参照してください。

## 参考プロジェクトとライセンス

機能は [poixeai/translate](https://github.com/poixeai/translate) と [NextAI Translator](https://github.com/nextai-translator/nextai-translator) を参考にしています。TransStack は [MIT ライセンス](LICENSE) で公開されています。
