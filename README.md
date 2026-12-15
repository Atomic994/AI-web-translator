<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">译桌 · TransStack</h1>

<hr />

<p align="center">面向个人与团队的多模型 AI 翻译工作台</p>

<p align="center">简体中文 · <a href="README_EN.md">English</a></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="License: MIT" /></a>
  <a href="https://github.com/Atomic994/TransStack/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Atomic994/TransStack/ci.yml?branch=main&amp;style=flat-square&amp;label=CI&amp;logo=githubactions&amp;logoColor=white" alt="CI status" /></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-24-339933?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 24" /></a>
  <a href="https://github.com/Atomic994/TransStack/stargazers"><img src="https://img.shields.io/github/stars/Atomic994/TransStack?style=flat-square&amp;label=Stars&amp;logo=github&amp;color=0969da" alt="GitHub stars" /></a>
  <a href="https://github.com/Atomic994/TransStack/issues"><img src="https://img.shields.io/github/issues/Atomic994/TransStack?style=flat-square&amp;label=Issues&amp;color=2ea44f" alt="GitHub issues" /></a>
</p>

<p align="center">
  <a href="#翻译工作台">翻译工作台</a> ·
  <a href="#api-配置">API 配置</a> ·
  <a href="#docker-快速启动">Docker 快速启动</a> ·
  <a href="#cloudflare-workers">Cloudflare Workers</a> ·
  <a href="#vercel-部署">Vercel</a> ·
  <a href="#github-pages-部署">GitHub Pages</a> ·
  <a href="#参考项目">参考项目</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">版本发布</a>
</p>

---

多模型 AI 翻译工作台。管理员统一配置模型、密钥和额度，并发放邀请码。成员注册登录后即可使用已开放的公共模型。

项目基于 Poixe Translate 扩展，由 Atomic994 维护。

## 选一种部署方式

| 平台 | 个人版 Local · 免登录 | 服务器版 Server · 账号及邀请码 |
| --- | --- | --- |
| Docker | `docker compose -f docker-compose.local.yml pull` + `docker compose -f docker-compose.local.yml up -d --wait` | `docker compose pull` + `docker compose up -d --wait` |
| Cloudflare | `npm run build:local` + `wrangler.local.jsonc` 静态资产 | `npm run build` + `wrangler.jsonc` + D1 |
| Vercel | [个人版静态部署](#vercel-部署)：构建 `npm run build:local`，输出 `dist-local` | 外接 Docker 或 Cloudflare 并通过同源 `/api` 转发，托管环境待验证 |
| GitHub Pages | [公开仓库个人版演示](#github-pages-部署)：通过 Actions 手动发布 | 静态托管，账号等功能使用 Docker 或 Cloudflare |

个人版直接进入工作台，资料留在浏览器，用户自己配置可从浏览器直连的模型。翻译时提交的文字发给所选供应商。服务器版继续由管理员配置公共模型、发放邀请码以及管理浏览器扩展。两版可在「设置 → 资料管理」导出、预览及合并个人 JSON。两版均可从 GHCR 拉取镜像。 [四平台部署手册](docs/DEPLOYMENT.md) · [V6 验收记录](docs/V6_ACCEPTANCE.md)

### 个人版与服务器版功能对照

| 功能 | 个人版 Local | 服务器版 Server |
| --- | --- | --- |
| 登录、邀请码注册、密码重置 | **不提供**，打开页面直接进入工作台 | 提供账号登录、邀请码注册和密码重置 |
| 管理员后台、用户与角色权限 | **不提供** | 提供用户、角色、邀请码和站点管理 |
| AI 模型来源 | 用户自行填写浏览器可直连的接口、模型 ID 和会话 Key | 管理员统一配置供应商与加密 Key，用户直接选择已开放的公共模型 |
| 普通用户填写 API Key | 需要填写自己使用的模型连接信息 | 不需要填写管理员模型的 API Key |
| 默认模型、模型开放范围和额度 | **不提供站点级管理**，由每位用户自行选择 | 提供默认模型、公共模型、账号额度与用量统计 |
| 历史、收藏、生词本和术语表 | 保存在当前浏览器的 IndexedDB | 保存在 SQLite 或 D1，可在登录设备间同步 |
| 云端历史开关与主动收藏 | 无云端历史，收藏保存在本机 | 支持关闭云端历史，主动收藏仍会保存 |
| 用量统计与配额 | **不提供服务器统计** | 提供请求、字符和模型用量统计 |
| 浏览器翻译扩展 | **不提供**，扩展需要服务器后端配对 | 提供扩展配对、划词和网页正文翻译 |
| Unsplash 登录背景与站点设置 | **不提供** | 提供本地封面、Unsplash、主题和其他站点设置 |
| 文本、图片 OCR、文档、模型对照和 AI 词典 | 支持，由本机浏览器直连所选模型 | 支持，使用管理员开放的公共模型 |
| 个人资料导入、导出与合并 | 支持版本化 JSON | 支持版本化 JSON |
| 跨设备共享与集中备份 | **不提供**，需手动导出和导入 | 提供 SQLite/D1 数据及备份恢复 |
| 部署方式 | Docker 静态站、Cloudflare Static Assets、Vercel、GitHub Pages | Docker + SQLite、Cloudflare Workers + D1 |

## 翻译工作台

![译桌的经典浅色工作台，左侧输入德语，右侧显示中文示例译文](docs/screenshots/v5/transstack-1440-translated.png)

[查看移动端界面](docs/screenshots/v5/transstack-390-translated.png)。截图使用本地测试模型。

1. **注册与登录**。使用管理员发放的邀请码注册，登录后选用站点默认模型或其他已启用的公共模型。
2. **翻译**。桌面可直接点击常用语言，或展开完整列表。手机点击当前语言打开列表。列表保留最近使用记录，支持按界面名称、语言原名、别名和代码搜索。源语言支持自动检测，文本翻译支持交换语言、`Ctrl/Cmd + Enter`、停止生成、复制和浏览器朗读。提示词模板、模型和领域可在「翻译选项」中调整。五个内置模板带独立角色设定，也可新建自定义模板并从列表直接进入编辑。
3. **保存与学习**。从「记录与学习」进入历史、收藏或学习。点击右上角用户名可进入设置或退出，在个人设置中可开启云端历史。学习区提供生词复习和私人术语表。
4. **图片、文档、网页与模型对照**。从工作台左上角打开「更多工具」侧栏。进入「图片」后点「拍照」或「相册」，可旋转或裁切照片，在本机识别文字后校对，再点翻译并复制译文。桌面可以选图或粘贴图片。文档支持 UTF-8 TXT/MD、DOCX 及 PDF 文本层，按段翻译并导出。「网页」用于管理浏览器扩展的设备配对。选择 2 到 3 个已开放的模型可以并排比较结果。
5. **记忆文章与公式**。在生词本选择词条后手动生成 AI 记忆文章。译文切到 Markdown 时可渲染 LaTeX 公式，建议用独立的 `$$` 行包住块级公式。

图片支持静态 JPG、PNG、WebP，限 8 MiB、1200 万像素和 6000 px 长边。HEIC/HEIF 无法打开时可换兼容格式或使用截图。识别支持英语、简中、繁中、日语、德语、法语，后五项搭配英语识别。照片只在浏览器内处理，文字识别资源从本站按需加载。手动翻译会联网发送校对后的文字并按正常请求计量，图片翻译无需视觉模型。[v4 验收与已知限制](docs/V4_ACCEPTANCE.md)

### 本地调试站

使用 Node.js 24 运行 `npm ci`、`npm run build` 和 `npm run preview:local`，打开 [http://localhost:8687/login](http://localhost:8687/login)。本地预览账号是 `admin`，密码是 `password`。站点默认绑定本机，使用内存 SQLite 和两个模拟公共模型，重启会清空调试数据。OCR 和文档提取会在浏览器中实际运行。

用同一局域网的手机调试时，在启动前设置 `TRANSLATOR_PREVIEW_LAN_IP` 为电脑当前的局域网 IPv4 地址。手机打开 `http://电脑的局域网IPv4:8687/login`，与电脑的预览共用测试数据。只在可信局域网启用这个使用测试密码的预览。

## 网页翻译扩展

在浏览器中划词可直接查看译文。通过扩展弹窗开启正文翻译后，滚动时按段加载译文，可暂停、重试或恢复原文。扩展经网页账号授权后使用本站公共模型，扩展请求不写入云端历史。支持 Chrome、Edge 和 Firefox，可用 `npm run build:extension` 构建 Chromium 和 Firefox 测试包。[安装、配置、隐私和回滚说明](docs/EXTENSION.md)

## API 配置

| 接口协议 | 常见配置 |
| --- | --- |
| OpenAI Chat Completions | OpenAI 和提供 Chat Completions 的 New API 等兼容网关 |
| OpenAI Responses | OpenAI 和支持 Responses 接口的网关 |
| Anthropic Messages | Anthropic 和兼容 Messages 的上游 |
| Google Gemini Generate Content | Gemini 和兼容 Generate Content 的上游 |

管理员从右上角用户名进入「设置 → 站点管理」。在「供应商」填写接口协议、API 基址和密钥，也可从这里拉取模型列表。在「模型」中填写上游模型 ID，启用模型并向登录用户开放。在「站点设置」选择默认模型，再到「邀请码」创建注册码。[API 与模型配置说明](docs/API.md)

可同时开放多个模型。未指定个人首选或提示词模板专用模型时，工作台优先使用站点默认模型。站点默认未设置或已停用时，工作台使用列表第一项，排序值越小越靠前。一次翻译超时、报错或返回了不理想的译文时，可在「翻译选项」手动换模型再试。

## 登录背景与 Unsplash

桌面登录、邀请码注册和重置密码页内置 10 张原创封面。宽屏使用 60% 图片和 40% 表单，靠近手机断点时优先为表单保留 340 px。进入或刷新认证页时按浏览器标签页轮换。手机认证页保留表单、主题和语言入口，跳过背景图加载。管理员可以预览本地图和桌面裁切效果，也可以发布一张优先显示的 Unsplash 照片。

1. 从「用户名 → 设置 → 站点管理 → 站点设置 → 登录背景」进入，勾选 **可用时优先显示 Unsplash**，填写自己申请的 **Access Key** 和图集 ID。图集 ID 是图集地址 `/collections/` 后的第一段。可从开发者后台申请 Access Key。[Unsplash 开发者应用](https://unsplash.com/oauth/applications)
2. 点击「测试连接」，从候选列表选一张图查看裁切和摄影署名。候选为图集前 12 张中宽至少 1200 px、高至少 1440 px 且适合封面裁切的图片。测试和预览阶段使用当前草稿。
3. 点击「保存并应用」。服务端重新核查照片和所属图集，发送下载统计，再发布封面。浏览器直接加载 Unsplash CDN，登录页和后台均提供摄影师及 Unsplash 链接。
4. 已保存的 Key 只显示「已配置」，留空沿用，填写新值可换 Key。取消勾选并保存会停用远程封面并保留配置。「移除 Key」会同时停用远程封面并清除密钥。远程图片报错或 3.5 秒内未加载时，桌面自动使用下一张本地封面。Unsplash API 返回错误时，连接测试和发布都会保留上次成功发布的配置。访客直接加载已发布的图片地址。

密钥使用各部署的 `PROVIDER_MASTER_KEY` 在服务端加密。部署须允许服务端访问 `api.unsplash.com`，浏览器只需要访问照片所在的 `images.unsplash.com`。连接测试和应用会消耗 Unsplash JSON API 额度。官方文档列出的 Demo 和获批 Production 额度分别为每小时 50 和 1000 次，以实际应用配额为准。[Unsplash API 文档](https://unsplash.com/documentation#rate-limiting) · [API 使用规则](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines)

本地验收可用模拟的 `fixture-unsplash-access-key` 与 `fixture-collection` 测试配置接口。自动化测试拦截照片请求并使用项目封面作为模拟 CDN 响应。来源、截图和回滚步骤见 [v3 验收报告](docs/V3_ACCEPTANCE.md)。

## Docker 快速启动

安装 Docker。用 Docker Compose 部署时还需要 Docker Compose v2。以下步骤使用项目发布在 GHCR 的 `latest` 预构建镜像，适用于 Linux `amd64` 和 `arm64`，无需在本地构建。每次版本发布会同时更新 `latest`。镜像内部和宿主机默认端口均为 `8687`，默认从本机访问 `http://localhost:8687`。

个人版是纯前端静态站，打开即用；服务器版在同一个容器内提供网站和 API，并用 SQLite 数据卷保存账号、历史与设置。先选择版本，再选择 **Docker Compose** 或 **Docker 命令行** 其中一种部署方式。

- **Docker Compose（推荐）**：下载对应的 Compose 文件，先 `pull` 再 `up -d --wait`，适合长期运行和后续升级。
- **Docker 命令行**：使用 `docker pull` 和 `docker run` 直接启动，适合快速试用或接入已有容器管理。

### 个人版 · Docker Compose

在空目录下载该版本的 Compose 文件并启动：

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml config --quiet
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
docker compose -f docker-compose.local.yml ps
```

### 个人版 · Docker 命令行

直接拉取镜像并启动：

```sh
docker pull ghcr.io/atomic994/transstack-local:latest
docker run -d --name transstack-local --restart unless-stopped \
  -p 127.0.0.1:8687:8687 ghcr.io/atomic994/transstack-local:latest
```

打开 `http://localhost:8687` 即可进入工作台。个人版无需 `.env`、数据库卷或管理员账号。在「设置 → 翻译偏好」添加允许浏览器跨域访问的模型地址、上游模型 ID 和会话 Key。Compose 使用 `LOCAL_WEB_PORT` 和 `LOCAL_WEB_LISTEN` 调整入口，使用 `TRANSSTACK_LOCAL_VERSION` 选择镜像版本。 [个人版使用与模式切换](docs/DEPLOYMENT.md#docker-compose)

### 服务器版 · 准备配置

服务器镜像在同一个容器提供网站与 API，SQLite 保存在独立数据卷中。以下命令适用于 Linux。新装时先进入一个空目录。已有实例继续使用原目录、`.env` 和主密钥。

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/.env.example
test -e .env || cp .env.example .env
mkdir -p secrets
if [ ! -e secrets/provider_master_key ]; then
  (set -eC
   master_key=$(docker run --rm --entrypoint node ghcr.io/atomic994/transstack:latest \
     -p 'require("node:crypto").randomBytes(32).toString("base64url")')
   umask 077
   printf '%s\n' "$master_key" > secrets/provider_master_key)
fi
```

确认密钥文件已生成，并让容器内的 UID 1000 可以读取。Linux 默认映射下，新装可以执行 `sudo chown 1000 secrets/provider_master_key`，保留 `0600` 权限。

| `.env` 配置 | 默认值与用途 |
| --- | --- |
| `TRANSSTACK_VERSION` | `latest`，Compose 用它选择镜像标签 |
| `TRANSSTACK_IMAGE` | `ghcr.io/atomic994/transstack`，可换成自己的镜像地址 |
| `PUBLIC_ORIGIN` | `http://localhost:8687`，填浏览器实际访问的完整地址。公网和局域网地址需要 HTTPS |
| `WEB_LISTEN` / `WEB_PORT` | `127.0.0.1` / `8687`，控制 Compose 的宿主机监听地址和端口 |
| `PROVIDER_MASTER_KEY_PATH` | `./secrets/provider_master_key`，用于加密模型供应商和 Unsplash 密钥。Linux 上确保容器 UID 1000 可读 |
| `ALLOWED_PRIVATE_UPSTREAMS` | 留空。使用私有模型网关时填获准的完整 origin |
| `ADMIN_USERNAME` | `admin`，只在空数据库首次启动时使用，可改为自选用户名 |
| `ADMIN_PASSWORD_PATH` | 可选，配合 `compose.admin-password.yml` 挂载初始密码文件。默认路径为 `./secrets/admin_password` |

空库首次启动会自动创建管理员。默认生成一次性临时密码。若要预设初始密码，请在首次启动前准备单独的 Secret 文件，写入一行 12–128 字符的密码。Linux 上可将该文件的所有者设为 UID 1000、权限设为 `0600`。

### 服务器版 · Docker Compose（推荐）

在准备好 `.env` 和主密钥的目录中下载 Compose 文件。已有 Compose 部署先备份，再按升级指南更新文件。

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.yml
```

**使用自动生成的临时密码**。启动后，在部署者自己的终端运行最后一条命令读取密码。

```sh
docker compose config --quiet
docker compose pull
docker compose up -d --wait
docker compose ps
docker compose exec transstack npm --silent run admin:initial-password
```

**使用预设初始密码**。如果已准备密码文件，首次启动时执行下列命令。完成首次设置后，可在下次重建时移除附加配置和初始密码文件。

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/compose.admin-password.yml
docker compose -f docker-compose.yml -f compose.admin-password.yml pull
docker compose -f docker-compose.yml -f compose.admin-password.yml up -d --wait
```

打开 `http://localhost:8687`，使用 `.env` 中的 `ADMIN_USERNAME` 登录。临时密码须在首次登录后更换，也可以同时修改用户名。使用预设密码时，可以保留凭据或修改。已有实例继续使用数据库中的账号，读取临时密码的命令仅用于新装。

**从 `0.5.0` 或 `0.5.1` 的双容器部署升级**时，先备份并停止旧容器，保留原 Compose 项目名、`sqlite` 卷和主密钥。再更新 Compose 文件和 `.env` 中的 `TRANSSTACK_VERSION`，执行 `pull` 和 `up`。 [升级与回滚步骤](docs/MIGRATION.md#从双容器升级到单镜像)

### 服务器版 · Docker 命令行

在准备好 `.env` 和主密钥的目录中执行。若调整 `-p`，同步修改 `.env` 的 `PUBLIC_ORIGIN`。若自定义密钥路径，同步调整 `--mount` 的 `source`。从旧部署迁移时，把 `transstack-sqlite` 换为已有的 SQLite 卷名。如果已准备预设密码，请在首次运行前把 `-e ADMIN_PASSWORD_FILE=/run/secrets/admin_password` 和 `--mount "type=bind,source=$(pwd)/secrets/admin_password,target=/run/secrets/admin_password,readonly"` 加到镜像名之前。

```sh
docker pull ghcr.io/atomic994/transstack:latest
docker volume create transstack-sqlite

docker run -d --name transstack --restart unless-stopped \
  --env-file .env -p 127.0.0.1:8687:8687 \
  -e PROVIDER_MASTER_KEY_FILE=/run/secrets/provider_master_key \
  --mount "type=bind,source=$(pwd)/secrets/provider_master_key,target=/run/secrets/provider_master_key,readonly" \
  --mount type=volume,source=transstack-sqlite,target=/data \
  ghcr.io/atomic994/transstack:latest

curl --retry 10 --retry-connrefused --retry-delay 1 -fsS http://localhost:8687/api/health/ready
```

新装并使用自动生成的临时密码时，执行 `docker exec transstack npm --silent run admin:initial-password` 后打开 `http://localhost:8687` 登录，按提示设置新密码。

[部署、反代和初始化](docs/DEPLOYMENT.md#docker-compose-与-sqlite) · [备份与迁移](docs/MIGRATION.md)

## Cloudflare Workers

一个 Worker 提供 Static Assets 和同源 API，D1 保存账号、公共模型、历史和额度。使用 Node.js 24 和项目锁定的 Wrangler 版本。

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
```

在 `.dev.vars` 中设置独立的 32 字节 Base64URL 随机 `PROVIDER_MASTER_KEY` 和测试用的 `ADMIN_PASSWORD`，也可通过 `ADMIN_USERNAME` 自选用户名。应用迁移后，首次登录会在空 D1 创建管理员。

```sh
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

本地入口为 `http://localhost:8787`。Cloudflare 线上使用 **Worker Secret `ADMIN_PASSWORD`**，可通过 `vars.ADMIN_USERNAME` 修改默认的 `admin`。应用 D1 迁移后用预设凭据首次登录，可在设置页改用户名和密码。完成初次设置后即可移除 `ADMIN_PASSWORD`，保留 `PROVIDER_MASTER_KEY`。也可用原有 `admin:create:cf` 命令初始化。[Cloudflare 部署说明](docs/DEPLOYMENT.md#workersd1-与-static-assets)

## Vercel 部署

Vercel 当前用于部署 **个人版 Local** 静态工作台。仓库根目录的 `vercel.json` 已配置 Vite、Clean URLs、安全响应头和以下构建参数：

| 配置项 | 值 |
| --- | --- |
| Install Command | `npm ci` |
| Build Command | `npm run build:local` |
| Output Directory | `dist-local` |

操作步骤：

1. 登录 Vercel，进入 **Add New → Project**，导入 `Atomic994/TransStack`。
2. **Root Directory** 保持仓库根目录，Framework Preset 选择 **Vite**。保留仓库中的 `vercel.json`。
3. 如果控制台没有自动读取配置，手动填写上表的 Install Command、Build Command 和 Output Directory。
4. 点击 **Deploy**。完成后打开项目固定的 Production HTTPS 地址，个人版会直接进入工作台。
5. 在「设置 → 翻译偏好」添加浏览器可直连的模型地址、上游模型 ID 和当前会话 Key。

也可以先在本地验证静态构建：

```sh
npm ci
npm run build:local
```

`dist-local/` 是完整的纯前端产物。Vercel 的 Production、Preview 和不同自定义域名属于不同浏览器来源，IndexedDB 中的历史、收藏、生词和术语不会自动共享。正式使用时建议绑定固定域名。账号、邀请码、管理员后台、云端历史、额度管理和浏览器扩展需要部署 Docker 或 Cloudflare 服务器版。[Vercel 配置说明](docs/DEPLOYMENT.md#vercel)

## GitHub Pages 部署

GitHub Pages 使用公开仓库提供 **个人版 Local** 开源演示。仓库中的 `.github/workflows/deploy-pages.yml` 会读取 Pages 实际 base path，自动执行个人版构建并发布 `dist-local/`。

1. 打开 GitHub 仓库的 **Settings → Pages**。
2. 在 **Build and deployment → Source** 中选择 **GitHub Actions**。
3. 打开 **Actions → Deploy TransStack personal demo → Run workflow**，选择 `main` 分支并运行。
4. 等待 `build` 和 `deploy` 两个作业完成，在部署结果中打开 `https://<用户名>.github.io/TransStack/`。当前仓库对应 `https://atomic994.github.io/TransStack/`。
5. 项目路径使用哈希路由，例如历史页面为 `/TransStack/#/history`。如果配置了自定义域名，请重新运行工作流，工作流会自动将根路径调整为 `/`。

工作流等价的核心构建命令为：

```sh
TRANSSTACK_PAGES_BASE=/TransStack/ npm run build:local
```

Pages 上的历史、收藏、生词和术语保存在当前浏览器来源的 IndexedDB。公开演示适合使用合成资料，敏感内容应放在自己控制的独立站点。账号、邀请码、管理员后台、云端历史、额度管理和浏览器扩展使用 Docker 或 Cloudflare 服务器版。[GitHub Pages 配置说明](docs/DEPLOYMENT.md#github-pages)

## 参考项目

本项目参考了 [poixeai/translate](https://github.com/poixeai/translate) 和 [NextAI Translator](https://github.com/nextai-translator/nextai-translator) 的功能。

## 许可证

本项目采用 [MIT License](LICENSE) 开源。你可以在遵守许可证条款的前提下使用、复制、修改、合并、发布、分发、再许可或销售本软件。分发本软件或其重要部分时，需要保留原始版权声明和许可声明。软件按“原样”提供，不附带任何明示或暗示的担保。完整条款以 [LICENSE](LICENSE) 为准。
