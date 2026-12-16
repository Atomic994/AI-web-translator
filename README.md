<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">译桌 · TransStack</h1>

<p align="center">面向个人与团队的多模型 AI 翻译工作台</p>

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
  <a href="#部署方式">部署方式</a> ·
  <a href="#主要功能">主要功能</a> ·
  <a href="#docker-部署">Docker 部署</a> ·
  <a href="#cloudflare-workers">Cloudflare Workers</a> ·
  <a href="#vercel">Vercel</a> ·
  <a href="#github-pages">GitHub Pages</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">版本发布</a>
</p>

---

译桌是一个多模型 AI 翻译工作台，参考 Poixe Translate 并由 Atomic994 维护。服务器版由管理员统一配置模型、密钥和额度，再通过邀请码给成员使用；个人版无需登录，模型和资料都保存在浏览器中。

README 提供 16 种语言版本，可在页首语言栏切换。

## 部署方式

| 平台 | 个人版 Local（免登录） | 服务器版 Server（账号与邀请码） |
| --- | --- | --- |
| Docker | `docker compose -f docker-compose.local.yml pull` 后启动 | `docker compose pull` 后启动，SQLite 保存到数据卷 |
| Cloudflare | `npm run build:local` + 静态资源 | `npm run build` + Workers + D1 |
| Vercel | 构建 `npm run build:local`，输出 `dist-local` | 需外接 Docker 或 Cloudflare，并通过同源 `/api` 转发 |
| GitHub Pages | 通过 Actions 手动发布个人版演示 | 不支持账号与扩展，可使用 Docker 或 Cloudflare |

两版都支持「设置 → 资料管理」中的 JSON 导出、预览和合并。完整说明见 [部署手册](docs/DEPLOYMENT.md) 和 [迁移指南](docs/MIGRATION.md)。

### 个人版与服务器版

| 功能 | 个人版 Local | 服务器版 Server |
| --- | --- | --- |
| 登录、邀请码、密码重置 | 不提供，打开即用 | 支持；失败登录临时封禁并记录来源 IP |
| 管理员后台、角色、额度 | 不提供 | 支持用户、邀请码、模型、额度和站点设置 |
| 模型配置 | 每位用户填写浏览器可直连的接口和会话 Key | 管理员统一配置供应商与加密 Key |
| 历史、收藏、生词本、术语表 | 保存在当前浏览器 IndexedDB | 保存在 SQLite 或 D1，可跨设备同步 |
| 云端历史与用量统计 | 无服务器统计 | 支持关闭云端历史，保留主动收藏和用量统计 |
| 文本、OCR、PDF、模型对照、AI 词典 | 支持 | 支持 |
| 浏览器扩展 | 不支持配对 | 支持配对、划词、正文双语和 PDF 入口 |
| 部署 | Docker 静态站、Cloudflare、Vercel、GitHub Pages | Docker + SQLite 或 Cloudflare Workers + D1 |

## 主要功能

### 翻译工作台

支持 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages 和 Google Gemini 四种协议，也可接入兼容网关。工作台可保存历史、收藏、生词本和私人术语表，支持 2–3 个模型并排对照、AI 词典、词汇复习、记忆文章和 Markdown/LaTeX 公式。

自定义提示词模板位于「设置 → 翻译偏好」，可从翻译页直接选择；管理员也在同一页维护领域模板。模板模型不是必填项：不固定时跟随翻译页当前模型，只有选中具体模型时才固定。界面提供九套主题，语言列表包含中文（简体）、中文（繁体，台湾用字习惯）、中文（粤语，地道书面粤语语法）、近代/现代白话文等选项；阿拉伯语按现代标准阿拉伯语（MSA）翻译。详细配置见 [API 与模型说明](docs/API.md)。

### 图片、PDF 与统一 OCR

「更多工具 → 图片」支持 JPG、PNG、WebP（单张不超过 8 MiB、1200 万像素和 6000 px 长边），可拍照、粘贴、旋转、裁切、识别、校对后翻译。

「文档 → PDF」在本机判断文字层页、扫描页和空白页。文字层直接提取；扫描页可走当前 OCR API、AI 识别或本机 Tesseract。识别后先逐页校对并采用，再翻译选中的段落，可在原文、双语、译文之间切换，并导出 UTF-8、双语 Markdown 或打印另存为双语 PDF。详见 [PDF 说明](docs/PDF.md)。

图片和 PDF 共用「设置 → OCR 服务」中唯一启用的当前服务：

| 服务商 | 接入方式 |
| --- | --- |
| Google Cloud Vision | API Key |
| 百度 OCR | 百度智能云千帆 Bearer API Key（与开源的 PaddleOCR 不是同一产品） |
| PaddleOCR | PaddleX 兼容接口，可接百度云/飞桨托管或自建服务，可选 Bearer Key |
| 腾讯云通用 OCR | SecretId + SecretKey |
| 阿里云 OCR | AccessKey ID + AccessKey Secret |
| TextIn | `x-ti-app-id` + `x-ti-secret-code` |
| Mathpix | `app_id` + `app_key` |
| Azure AI Vision | 资源终结点 + 订阅密钥，使用 Read API |
| OCR.Space | API Key，Engine 3 |
| Mistral OCR | API Key，按页返回 Markdown 风格文本 |
| 自建服务 | OpenAI 兼容地址 + 模型 ID，可接 LM Studio、Ollama，Key 可选 |

识别策略有三种：仅 OCR API、OCR API 优先并由 AI 兜底、OCR API 与 AI 双识别复核。未配置 OCR API 时先用视觉 AI，两者都不可用时才退回本机 Tesseract。Server 管理员可保存加密密钥、限制开放范围和额度，并可测试连接；Local 的配置与 Key 只保存在当前浏览器 IndexedDB。

### 浏览器扩展

浏览器扩展当前版本为 `0.6.7`，与服务器版本一致。支持手动输入翻译、划词/右键/快捷键、按标签页开启的划词按钮、查词和保存生词本、正文逐段双语、站点偏好，以及打开网站 PDF 工作台的固定入口。扩展翻译不写入云端历史，仅支持 Server 版配对。

支持桌面 Chrome、Edge 和 Firefox：

```sh
npm run build:extension
```

产物位于 `dist-extensions/`，其中包含 Chromium、Firefox 和三商店候选目录。商店上架材料与仍缺项见 [商店提交材料](docs/STORE_SUBMISSION.md)，安装、权限和隐私说明见 [扩展文档](docs/EXTENSION.md)。

### 本地预览

使用 Node.js 24：

```sh
npm ci
npm run build
npm run preview:local
```

打开 `http://localhost:8687/login`，测试账号为 `admin` / `password`。预览使用内存 SQLite 和模拟模型，重启后清空数据。

局域网手机调试时，先设置电脑当前局域网 IPv4 地址，再启动预览：

```powershell
$env:TRANSLATOR_PREVIEW_LAN_IP = "192.168.x.x"
npm run preview:local
```

手机打开 `http://192.168.x.x:8687/login`。该模式使用测试密码，只应在可信网络中临时开启；若无法连接，还需放行系统防火墙的 TCP 8687。

## Docker 部署

镜像支持 Linux `amd64` 和 `arm64`，默认端口为 `8687`。每次发布同步更新 `latest` 和对应版本号：

- 服务器版：`ghcr.io/atomic994/transstack:0.6.7`
- 个人版：`ghcr.io/atomic994/transstack-local:0.6.7`

### 个人版

Compose：

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
```

或直接运行：

```sh
docker pull ghcr.io/atomic994/transstack-local:latest
docker run -d --name transstack-local --restart unless-stopped \
  -p 127.0.0.1:8687:8687 ghcr.io/atomic994/transstack-local:latest
```

打开 `http://localhost:8687`，在「设置 → 翻译偏好」填写模型接口、模型 ID 和会话 Key。`LOCAL_WEB_PORT`、`LOCAL_WEB_LISTEN` 和 `TRANSSTACK_LOCAL_VERSION` 可调整个人版 Compose。

### 服务器版

在空目录准备配置和主密钥：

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

常用 `.env` 配置：

| 变量 | 默认值与用途 |
| --- | --- |
| `TRANSSTACK_VERSION` | `latest`，可改为 `0.6.7` 固定版本 |
| `PUBLIC_ORIGIN` | `http://localhost:8687`，填写浏览器实际访问的完整地址 |
| `WEB_LISTEN` / `WEB_PORT` | `127.0.0.1` / `8687` |
| `PROVIDER_MASTER_KEY_PATH` | `./secrets/provider_master_key`，用于加密模型和 OCR 密钥 |
| `ADMIN_USERNAME` | `admin`，仅在空数据库首次启动时使用 |
| `ALLOWED_PRIVATE_UPSTREAMS` | 留空；使用内网模型网关时填写获准 origin |

启动并读取首次生成的临时管理员密码：

```sh
docker compose pull
docker compose up -d --wait
docker compose exec transstack npm --silent run admin:initial-password
```

打开 `http://localhost:8687`，用 `ADMIN_USERNAME` 和临时密码登录，按提示修改密码。若要在首次启动前预设密码，可挂载 `compose.admin-password.yml`，具体步骤见 [部署手册](docs/DEPLOYMENT.md#docker-compose-与-sqlite)。

也可直接使用 Docker CLI：

```sh
docker pull ghcr.io/atomic994/transstack:latest
docker volume create transstack-sqlite
docker run -d --name transstack --restart unless-stopped \
  --env-file .env -p 127.0.0.1:8687:8687 \
  -e PROVIDER_MASTER_KEY_FILE=/run/secrets/provider_master_key \
  --mount "type=bind,source=$(pwd)/secrets/provider_master_key,target=/run/secrets/provider_master_key,readonly" \
  --mount type=volume,source=transstack-sqlite,target=/data \
  ghcr.io/atomic994/transstack:latest
docker exec transstack npm --silent run admin:initial-password
```

公网或局域网访问应配置 HTTPS，并把 `PUBLIC_ORIGIN` 改成实际访问地址。升级前备份 SQLite 和主密钥，沿用原 Compose 项目名、数据卷和主密钥，更新版本后执行 `docker compose pull && docker compose up -d --wait`。本版包含 `0010`–`0014` 数据库迁移，启动时自动应用。

## Cloudflare Workers

一个 Worker 同时提供静态资源和 API，账号数据存入 D1：

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

在 `.dev.vars` 中填写随机的 32 字节 Base64URL `PROVIDER_MASTER_KEY`、测试用 `ADMIN_PASSWORD`，可选 `ADMIN_USERNAME`。本地地址为 `http://localhost:8787`。线上部署时把 `PROVIDER_MASTER_KEY`、`ADMIN_PASSWORD` 配为 Worker Secrets，执行 D1 迁移后再启动。详见 [Cloudflare 部署说明](docs/DEPLOYMENT.md#workersd1-与-static-assets)。

## Vercel

Vercel 用于部署个人版，仓库中的 `vercel.json` 已包含构建配置：

1. 在 Vercel 导入 `Atomic994/TransStack`，Root Directory 保持仓库根目录，Framework Preset 选择 Vite。
2. Install Command 为 `npm ci`，Build Command 为 `npm run build:local`，Output Directory 为 `dist-local`。
3. 点击 Deploy，打开生成的 HTTPS 地址。
4. 在站内「设置 → 翻译偏好」填写浏览器可直连的模型接口和会话 Key。

不同域名和预览环境使用各自独立的浏览器存储。账号、邀请码、云端历史、额度和浏览器扩展需要服务器版。详见 [Vercel 部署说明](docs/DEPLOYMENT.md#vercel)。

## GitHub Pages

仓库中的 `.github/workflows/deploy-pages.yml` 可将个人版发布为公开演示：

1. 打开仓库 **Settings → Pages**，把 **Build and deployment → Source** 设为 **GitHub Actions**。
2. 进入 **Actions → Deploy TransStack personal demo → Run workflow**，选择 `main` 运行。
3. 等待 `build` 和 `deploy` 完成，访问 `https://<用户名>.github.io/TransStack/`。

公开演示请只使用合成资料。需要账号、额度或扩展时使用 Docker 或 Cloudflare 服务器版。详见 [GitHub Pages 部署说明](docs/DEPLOYMENT.md#github-pages)。

## 参考项目

功能设计参考了 [poixeai/translate](https://github.com/poixeai/translate) 和 [NextAI Translator](https://github.com/nextai-translator/nextai-translator)。

## 许可证

本项目采用 [MIT License](LICENSE)。分发本软件或其重要部分时，请保留原始版权声明和许可声明；完整条款以 [LICENSE](LICENSE) 为准。
