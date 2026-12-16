<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">TransStack</h1>

<p align="center">為個人與團隊打造的多模型 AI 翻譯工作台</p>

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
  <a href="#editions">版本</a> ·
  <a href="#features">功能</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#cloudflare">Cloudflare</a> ·
  <a href="#vercel">Vercel</a> ·
  <a href="#github-pages">GitHub Pages</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">版本發佈</a>
</p>

---

TransStack 是一套為個人與團隊打造的多模型 AI 翻譯工作台，以 MIT 授權的 Poixe Translate 專案為基礎，並由 Atomic994 維護。伺服器版由管理員統一設定供應商、金鑰與額度；個人版免登入，資料保存在瀏覽器中。

<a id="editions"></a>
## 版本

| 功能 | 個人版 Local | 伺服器版 Server |
| --- | --- | --- |
| 登入、邀請碼、管理後台與用量額度 | 不提供，開啟即可使用 | 支援使用者、角色、邀請碼、模型、額度、依 IP 的登入鎖定與來源 IP 記錄 |
| 模型設定 | 每位使用者填寫瀏覽器可連線的端點與工作階段金鑰 | 由管理員管理加密的供應商金鑰 |
| 歷史紀錄、收藏、生詞本、術語表 | 儲存在目前瀏覽器的 IndexedDB | 儲存在 SQLite 或 D1，可跨裝置同步 |
| 使用量統計與雲端歷史紀錄 | 無伺服器端統計 | 提供使用量統計；可關閉雲端歷史紀錄 |
| 文字、OCR、PDF、模型對照與 AI 字典 | 支援 | 支援 |
| 瀏覽器擴充功能 | 不提供 | 支援配對、劃詞工具、文章翻譯與 PDF 入口 |
| 部署方式 | Docker、Cloudflare、Vercel 或 GitHub Pages | Docker 搭配 SQLite，或 Cloudflare Workers 搭配 D1 |

兩種版本都可在 **設定 → 個人資料** 匯出、預覽與合併個人資料 JSON。詳見 [部署指南](docs/DEPLOYMENT.md) 與 [遷移指南](docs/MIGRATION.md)。

<a id="features"></a>
## 功能

### 翻譯工作台

支援 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Google Gemini 與相容的閘道。工作台包含歷史紀錄、收藏、生詞本、私人術語表、2–3 個模型並排對照、AI 字典、生詞複習、記憶文章，以及 Markdown/LaTeX 排版顯示。

自訂提示詞範本位於 **設定 → 翻譯偏好**；管理員也在同一頁維護領域範本。範本模型為選填：不固定時會跟隨翻譯頁目前的模型，選取特定模型後才會固定。詳見 [API 與模型設定](docs/API.md)。

### 圖片、PDF 與統一 OCR

**更多工具 → 圖片** 支援 JPG、PNG 與 WebP，單張上限 8 MiB、1200 萬像素，長邊不超過 6000 px。**文件 → PDF** 會在本機判斷文字層頁、掃描頁與空白頁，支援校對與段落翻譯、原文／雙語／譯文檢視，並可匯出 UTF-8、雙語 Markdown 或列印另存為 PDF。詳見 [PDF 指南](docs/PDF.md)。

圖片與 PDF 共用 **設定 → OCR 服務** 中唯一啟用的供應商：

| 供應商 | 連線方式 |
| --- | --- |
| Google Cloud Vision | API 金鑰 |
| 百度 OCR | 百度智能雲千帆 Bearer 金鑰（與開源的 PaddleOCR 為不同產品） |
| PaddleOCR | PaddleX 相容端點，可連接百度雲／飛槳託管或自架服務，Bearer 金鑰為選填 |
| 騰訊雲 OCR | SecretId + SecretKey |
| 阿里雲 OCR | AccessKey ID + AccessKey Secret |
| TextIn | `x-ti-app-id` + `x-ti-secret-code` |
| Mathpix | `app_id` + `app_key` |
| Azure AI Vision | 資源端點與訂用帳戶金鑰（Read API） |
| OCR.Space | API 金鑰，Engine 3 |
| Mistral OCR | API 金鑰，逐頁輸出 Markdown 風格原文 |
| 自架服務 | OpenAI 相容網址 + 模型 ID，適用於 LM Studio、Ollama 等服務；API 金鑰為選填 |

可選策略包括僅使用 OCR API、以 AI 作為 OCR API 備援，以及 OCR API 搭配 AI 交叉驗證。未設定 OCR API 時，TransStack 會改用具影像辨識能力的 AI 模型；若兩種雲端路徑都不可用，則改用本機 Tesseract。伺服器版金鑰會加密保存並可測試連線；Local 設定則保存在瀏覽器的 IndexedDB。

### 瀏覽器擴充功能

擴充功能版本為 `0.6.8`，與伺服器一致。提供手動翻譯、透過右鍵選單／快捷鍵／分頁按鈕進行選取翻譯、詞彙查詢、加入生詞本、雙語文章翻譯、網站偏好設定，以及網站 PDF 工作台的固定入口。支援桌面版 Chrome、Edge 與 Firefox：

```sh
npm run build:extension
```

輸出位於 `dist-extensions/`。詳見 [商店送審說明](docs/STORE_SUBMISSION.md) 與 [擴充功能指南](docs/EXTENSION.md)。

### 本機預覽

使用 Node.js 24：

```sh
npm ci
npm run build
npm run preview:local
```

開啟 `http://localhost:8687/login`，使用 `admin` / `password` 登入。預覽使用記憶體內的 SQLite 與模擬模型。若要在區域網路測試，啟動前先將 `TRANSLATOR_PREVIEW_LAN_IP` 設為電腦的區域網路 IPv4 位址；使用測試密碼的預覽僅適合在可信任網路中使用。

<a id="docker"></a>
## Docker

映像檔支援 Linux `amd64` 與 `arm64`，連接埠為 `8687`。發行版本會更新版本標籤與 `latest`：

- 伺服器版：`ghcr.io/atomic994/transstack:0.6.8`
- 個人版：`ghcr.io/atomic994/transstack-local:0.6.8`

### 個人版

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
```

開啟 `http://localhost:8687`，並在 **設定 → 翻譯偏好** 設定瀏覽器可連線的端點、模型 ID 與工作階段金鑰。`LOCAL_WEB_PORT`、`LOCAL_WEB_LISTEN` 與 `TRANSSTACK_LOCAL_VERSION` 可覆寫 Compose 預設值。

### 伺服器版

在空目錄中準備 `.env` 與主金鑰：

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

主要 `.env` 設定值：`TRANSSTACK_VERSION=latest`（固定版本時填 `0.6.8`）、`PUBLIC_ORIGIN`、`WEB_LISTEN` / `WEB_PORT`、`PROVIDER_MASTER_KEY_PATH`、`ADMIN_USERNAME`，以及選填的 `ALLOWED_PRIVATE_UPSTREAMS`。

啟動服務並讀取產生的暫時管理員密碼：

```sh
docker compose pull
docker compose up -d --wait
docker compose exec transstack npm --silent run admin:initial-password
```

開啟 `http://localhost:8687`，以 `ADMIN_USERNAME` 登入後變更密碼。若要指定初始密碼，請使用 `compose.admin-password.yml`；[部署指南](docs/DEPLOYMENT.md#docker-compose-与-sqlite) 也說明 Docker CLI 與反向代理的設定。

公開或區域網路存取請使用 HTTPS，並讓 `PUBLIC_ORIGIN` 與瀏覽器網址一致。升級前請備份 SQLite 與主金鑰，保留原本的專案名稱、資料磁碟區與主金鑰，更新版本後執行 `docker compose pull && docker compose up -d --wait`。SQLite 遷移 `0010`–`0014` 會在啟動時執行。

<a id="cloudflare"></a>
## Cloudflare Workers 與 D1

單一 Worker 同時提供靜態資源與 API，資料儲存在 D1：

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

在 `.dev.vars` 設定隨機的 32 位元組 Base64URL `PROVIDER_MASTER_KEY`、測試用 `ADMIN_PASSWORD` 與選填的 `ADMIN_USERNAME`。本機網址：`http://localhost:8787`。正式環境請將兩組機密設為 Worker 密鑰，並先套用 D1 遷移。詳見 [Cloudflare 部署](docs/DEPLOYMENT.md#workersd1-与-static-assets)。

<a id="vercel"></a>
## Vercel

Vercel 用於託管個人版 Local；`vercel.json` 已設定 `npm ci`、`npm run build:local` 與 `dist-local`。

1. 匯入 `Atomic994/TransStack`，保留儲存庫根目錄並選擇 Vite。
2. 部署後開啟 HTTPS 網址。
3. 在 **設定 → 翻譯偏好** 設定模型端點與工作階段金鑰。

每個來源網域的瀏覽器儲存空間各自獨立；帳號、額度與擴充功能需要伺服器版。詳見 [Vercel 部署](docs/DEPLOYMENT.md#vercel)。

<a id="github-pages"></a>
## GitHub Pages

1. 將 **Settings → Pages → Source** 設為 **GitHub Actions**。
2. 在 `main` 分支執行 **Actions → Deploy TransStack personal demo → Run workflow**。
3. `build` 與 `deploy` 完成後，開啟 `https://<owner>.github.io/TransStack/`。

公開示範請只使用合成資料。詳見 [GitHub Pages 部署](docs/DEPLOYMENT.md#github-pages)。

## 參考專案與授權

功能參考 [poixeai/translate](https://github.com/poixeai/translate) 與 [NextAI Translator](https://github.com/nextai-translator/nextai-translator)。TransStack 以 [MIT 授權條款](LICENSE) 發佈。
