# 译桌 · TransStack

多模型 AI 翻译工作台。管理员统一配置模型、密钥和额度，并发放邀请码。成员注册登录后即可使用已开放的公共模型。

项目基于 Poixe Translate 扩展，由 Atomic994 维护。

简体中文 · [English](README_EN.md)

## 选一种部署方式

| 平台 | 个人版 Local · 免登录 | 服务器版 Server · 账号及邀请码 |
| --- | --- | --- |
| Docker | `docker compose -f docker-compose.local.yml up -d --build --wait` | `docker compose up -d --wait`，新功能从当前源码构建 |
| Cloudflare | `npm run build:local` + `wrangler.local.jsonc` 静态资产 | `npm run build` + `wrangler.jsonc` + D1 |
| Vercel | Vite 静态项目，构建 `npm run build:local`，输出 `dist-local` | 外接 Docker 或 Cloudflare 并通过同源 `/api` 转发，托管环境待验证 |
| GitHub Pages | 公开仓库的纯前端开源演示，通过 Actions 手动发布 | 静态托管，账号等功能使用 Docker 或 Cloudflare |

个人版直接进入工作台，资料留在浏览器，用户自己配置可从浏览器直连的模型。翻译时提交的文字发给所选供应商。服务器版继续由管理员配置公共模型、发放邀请码以及管理浏览器扩展。两版可在「设置 → 资料管理」导出、预览及合并个人 JSON。当前 V6 交付使用源码及本地构建，已经发布的 `0.5.2` 镜像仍是 V5 的单容器版本。 [四平台部署手册](docs/DEPLOYMENT.md) · [V6 验收记录](docs/V6_ACCEPTANCE.md)

[工作台](#翻译工作台) · [API 配置](#api-配置) · [登录背景](#登录背景与-unsplash) · [Docker 快速启动](#docker-快速启动) · [Cloudflare Workers](#cloudflare-workers) · [最近更新](#更新日志)

## 翻译工作台

![译桌的经典浅色工作台，左侧输入德语，右侧显示中文示例译文](docs/screenshots/v5/transstack-1440-translated.png)

[查看移动端界面](docs/screenshots/v5/transstack-390-translated.png)。截图使用本地测试模型。

1. **注册与登录**。使用管理员发放的邀请码注册，登录后选用站点默认模型或其他已启用的公共模型。
2. **翻译**。点击源语言或目标语言展开列表，可浏览最近使用的语言，也可按名称或代码搜索。源语言支持自动检测，文本翻译支持交换语言、`Ctrl/Cmd + Enter`、停止生成、复制和浏览器朗读。操作、模型和领域可在「翻译选项」中调整。
3. **保存与学习**。从「记录与学习」进入历史、收藏或学习。点击右上角用户名可进入设置或退出，在个人设置中可开启云端历史。学习区提供生词复习和私人术语表。
4. **图片、文档、网页与模型对照**。从工作台左上角打开「更多工具」侧栏。进入「图片」后点「拍照」或「相册」，可旋转或裁切照片，在本机识别文字后校对，再点翻译并复制译文。桌面可以选图或粘贴图片。文档支持 UTF-8 TXT/MD、DOCX 及 PDF 文本层，按段翻译并导出。「网页」用于管理浏览器扩展的设备配对。选择 2 到 3 个已开放的模型可以并排比较结果。
5. **记忆文章与公式**。在生词本选择词条后手动生成 AI 记忆文章。译文切到 Markdown 时可渲染 LaTeX 公式，建议用独立的 `$$` 行包住块级公式。

图片支持静态 JPG、PNG、WebP，限 8 MiB、1200 万像素和 6000 px 长边。HEIC/HEIF 无法打开时可换兼容格式或使用截图。识别支持英语、简中、繁中、日语、德语、法语，后五项搭配英语识别。照片只在浏览器内处理，文字识别资源从本站按需加载。手动翻译会联网发送校对后的文字并按正常请求计量，图片翻译无需视觉模型。[v4 验收与已知限制](docs/V4_ACCEPTANCE.md)

### 本地调试站

使用 Node.js 24 运行 `npm ci`、`npm run build` 和 `npm run preview:local`，打开 [http://localhost:5271/login](http://localhost:5271/login)。本地预览账号是 `admin`，密码是 `password`。站点默认绑定本机，使用内存 SQLite 和两个模拟公共模型，重启会清空调试数据。OCR 和文档提取会在浏览器中实际运行。

用同一局域网的手机调试时，在启动前设置 `TRANSLATOR_PREVIEW_LAN_IP` 为电脑当前的局域网 IPv4 地址。手机打开 `http://电脑的局域网IPv4:5271/login`，与电脑的预览共用测试数据。只在可信局域网启用这个使用测试密码的预览。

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

可同时开放多个模型。未指定个人首选或 Action 专用模型时，工作台优先使用站点默认模型。站点默认未设置或已停用时，工作台使用列表第一项，排序值越小越靠前。一次翻译超时、报错或返回了不理想的译文时，可在「翻译选项」手动换模型再试。

## 登录背景与 Unsplash

桌面登录、邀请码注册和重置密码页内置 10 张原创封面。宽屏使用 60% 图片和 40% 表单，靠近手机断点时优先为表单保留 340 px。进入或刷新认证页时按浏览器标签页轮换。手机认证页保留表单、主题和语言入口，跳过背景图加载。管理员可以预览本地图和桌面裁切效果，也可以发布一张优先显示的 Unsplash 照片。

1. 从「用户名 → 设置 → 站点管理 → 站点设置 → 登录背景」进入，勾选 **可用时优先显示 Unsplash**，填写自己申请的 **Access Key** 和图集 ID。图集 ID 是图集地址 `/collections/` 后的第一段。可从开发者后台申请 Access Key。[Unsplash 开发者应用](https://unsplash.com/oauth/applications)
2. 点击「测试连接」，从候选列表选一张图查看裁切和摄影署名。候选为图集前 12 张中宽至少 1200 px、高至少 1440 px 且适合封面裁切的图片。测试和预览阶段使用当前草稿。
3. 点击「保存并应用」。服务端重新核查照片和所属图集，发送下载统计，再发布封面。浏览器直接加载 Unsplash CDN，登录页和后台均提供摄影师及 Unsplash 链接。
4. 已保存的 Key 只显示「已配置」，留空沿用，填写新值可换 Key。取消勾选并保存会停用远程封面并保留配置。「移除 Key」会同时停用远程封面并清除密钥。远程图片报错或 3.5 秒内未加载时，桌面自动使用下一张本地封面。Unsplash API 返回错误时，连接测试和发布都会保留上次成功发布的配置。访客直接加载已发布的图片地址。

密钥使用各部署的 `PROVIDER_MASTER_KEY` 在服务端加密。部署须允许服务端访问 `api.unsplash.com`，浏览器只需要访问照片所在的 `images.unsplash.com`。连接测试和应用会消耗 Unsplash JSON API 额度。官方文档列出的 Demo 和获批 Production 额度分别为每小时 50 和 1000 次，以实际应用配额为准。[Unsplash API 文档](https://unsplash.com/documentation#rate-limiting) · [API 使用规则](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines)

本地验收可用模拟的 `fixture-unsplash-access-key` 与 `fixture-collection` 测试配置接口。自动化测试拦截照片请求并使用项目封面作为模拟 CDN 响应。来源、截图和回滚步骤见 [v3 验收报告](docs/V3_ACCEPTANCE.md)。

## Docker 快速启动

从 **`v0.5.2`** 起，`ghcr.io/atomic994/transstack` 一个镜像就能启动网站和 API。浏览器只需访问一个端口，SQLite 保存在独立数据卷中。

### 个人版 · 纯前端

当前源码目录中运行以下命令。个人版自带静态容器健康检查，打开 `http://localhost:8080` 就能进入工作台。

```sh
docker compose -f docker-compose.local.yml config --quiet
docker compose -f docker-compose.local.yml up -d --build --wait
docker compose -f docker-compose.local.yml ps
```

在「设置 → 翻译偏好」添加浏览器可跨域访问的模型地址、上游模型 ID 和自己的会话 Key。个人版使用 `LOCAL_WEB_PORT` 和 `LOCAL_WEB_LISTEN` 调整对外访问；从干净目录部署只需这份 Compose 和构建上下文。 [首次使用和模式切换](docs/DEPLOYMENT.md#docker-compose)

### 准备配置

以下是服务器版配置。在 Linux 主机上安装 Docker 和 Docker Compose v2。下载对应版本的仓库源码，在仓库目录中执行以下命令。已有 `.env` 或主密钥时保留原文件。

```bash
test -e .env || cp .env.example .env
mkdir -p secrets
if [ ! -e secrets/provider_master_key ]; then
  (umask 077
   set -o noclobber
   docker run --rm node:24.15.0-bookworm-slim node -p 'require("node:crypto").randomBytes(32).toString("base64url")' > secrets/provider_master_key)
fi
```

| `.env` 配置 | 默认值与用途 |
| --- | --- |
| `TRANSSTACK_VERSION` | `0.5.2`，Compose 用它选择镜像版本 |
| `TRANSSTACK_IMAGE` | `ghcr.io/atomic994/transstack`，可换成自建的镜像名 |
| `PUBLIC_ORIGIN` | `http://localhost:8080`，填浏览器实际访问的完整地址。公网和局域网地址需要 HTTPS |
| `WEB_LISTEN` / `WEB_PORT` | `127.0.0.1` / `8080`，控制 Compose 的宿主机监听地址和端口 |
| `PROVIDER_MASTER_KEY_PATH` | `./secrets/provider_master_key`，用于加密模型供应商和 Unsplash 密钥。Linux 上确保容器 UID 1000 可读 |
| `ALLOWED_PRIVATE_UPSTREAMS` | 留空。使用私有模型网关时填获准的完整 origin |
| `ADMIN_USERNAME` | `admin`，只在空数据库首次启动时使用，可改为自选用户名 |
| `ADMIN_PASSWORD_PATH` | 可选，配合 `compose.admin-password.yml` 挂载初始密码文件。默认路径为 `./secrets/admin_password` |

Linux 主机上请让容器 UID 1000 可读取两个 Secret 文件，例如将文件所有者设为 UID 1000、权限设为 `0600`。初始密码采用单独的 Secret 文件，内容为一行 12–128 字符的密码。空库首次启动会自动创建管理员。未挂载初始密码时，容器自动生成独立临时密码。

### 方式一 · Docker Compose（推荐）

GitHub Actions 为 Linux `amd64` 和 `arm64` 构建统一服务器镜像，并在推送后测试网页和管理员登录。以下是已发布镜像的启动方式。要使用当前 V6 源码，在 `pull` 和 `up` 的位置执行 `TRANSSTACK_IMAGE=transstack-server-local TRANSSTACK_VERSION=v6-dev docker compose up -d --build --wait`，并沿用后续读取管理员密码的命令。

```bash
docker compose pull
docker compose up -d --no-build --wait
docker compose exec transstack npm --silent run admin:initial-password
```

末行只在使用临时密码时执行，请在部署者自己的终端读取。打开 `http://localhost:8080` 登录，设置新密码，可同时更改用户名。修改完成后用新凭据重新登录，临时密码随即失效。

如已准备初始密码文件，启动时加上可选配置。首次登录后可改名、改密码，或保留预设凭据。完成设置后，可以在下次重建时移除附加配置和初始密码文件。

```bash
docker compose -f docker-compose.yml -f compose.admin-password.yml up -d --no-build --wait
```

**从 `0.5.0` 或 `0.5.1` 的双容器部署升级**时，先备份并停止旧容器，保留原 Compose 项目名、`sqlite` 卷和主密钥。再更新 Compose 文件和 `.env` 中的 `TRANSSTACK_VERSION`，执行 `pull` 和 `up`。 [升级与回滚步骤](docs/MIGRATION.md#从双容器升级到单镜像)

### 方式二 · Docker 命令行

下例将网站和 API 一起绑定到本机的 8080 端口。若调整 `-p`，同步修改 `.env` 的 `PUBLIC_ORIGIN`。从旧部署迁移时，把 `transstack-sqlite` 换为已有的 SQLite 卷名。

```bash
docker volume create transstack-sqlite

docker run -d --name transstack --restart unless-stopped \
  --env-file .env -p 127.0.0.1:8080:8080 \
  -e PROVIDER_MASTER_KEY_FILE=/run/secrets/provider_master_key \
  --mount "type=bind,source=$(pwd)/secrets/provider_master_key,target=/run/secrets/provider_master_key,readonly" \
  --mount type=volume,source=transstack-sqlite,target=/data \
  ghcr.io/atomic994/transstack:0.5.2

curl -fsS http://localhost:8080/api/health/ready
docker exec -it transstack npm --silent run admin:initial-password
```

使用预设密码时，在 `docker run` 的镜像名之前加入 `-e ADMIN_PASSWORD_FILE=/run/secrets/admin_password` 和 `--mount "type=bind,source=$(pwd)/secrets/admin_password,target=/run/secrets/admin_password,readonly"`，然后以预设密码登录。公网反代、从源码构建、备份和发版步骤见 [部署指南](docs/DEPLOYMENT.md#docker-compose-与-sqlite)。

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

## 更新日志

### V6 · 个人版与资料搬迁

- 新增独立的纯前端 Compose、Cloudflare 静态资源配置、Vercel 静态配置与 GitHub Pages 手动发布模板。
- 个人版保存浏览器资料，支持用户自选 CORS 模型。两版在资料管理中互通版本化 JSON，先预览再合并。 [V6 验收记录](docs/V6_ACCEPTANCE.md)

### `v0.5.2` · 单镜像部署

- Docker 将网页、静态资源和 API 放进一个 `transstack` 镜像，同一个端口提供登录、工作台和流式翻译。
- Compose 只启动一个服务，沿用现有的 SQLite 卷、主密钥和管理员账号。GitHub Actions 为 Linux `amd64` 和 `arm64` 发布同一个镜像标签。 [Docker 部署](#docker-快速启动)

### 2026-12-13 · `v0.5.1` 首次管理员设置

- Docker 空库自动创建管理员。支持自选用户名和初始密码文件。没有密码文件时，部署者从终端读取随机临时密码，首次登录必须换密码。
- Cloudflare 用 Worker Secret 引导空 D1 创建管理员。预设密码和临时密码均支持首次改名，改动凭据后需要重新登录。已有部署保留原账号。
- Docker 镜像发布后，Actions 拉取镜像验证 Compose 启动、首次设置权限、临时凭据失效和新凭据登录。

### 2026-12-13 · Docker `v0.5.0` 首发

- 推送版本标签时，GitHub Actions 为 Linux `amd64` 和 `arm64` 构建 API 与 Web 镜像，发布到 GHCR，再拉取镜像验证 Compose 启动和管理员登录。[Docker 部署与初始化](#docker-快速启动)

### 2026-12-12 · V5 网页翻译与移动工作台

- **网页翻译扩展 0.5.0**。支持 Chrome、Edge 和 Firefox 的原页划词及正文双语翻译，可暂停、重试失败段落和恢复原文。使用管理员开放的公共模型并计入站点额度，扩展译文不写入云端历史。
- **设备授权**。从侧栏「网页」进入设备列表，确认配对或撤销授权。站点管理员可关闭扩展功能。
- **工作台导航**。文本、图片、文档、网页和模型对照集中在左上角侧栏。手机顶栏将「译桌」和 TransStack 分两行显示，为右侧账号保留空间。切换「翻译」与「记录与学习」时，顶栏位置保持一致。
- **经典浅色**。默认采用浅蓝选中背景和深蓝文字。既有账户主题选择继续生效。修复蓝色主题在网页设备页和账户设置页的显示，以及旧版预览接口导致的主题保存失败。
- **部署升级**。Cloudflare Workers + D1 和 Docker + SQLite 共用设备配对和翻译接口。升级前备份，应用 `0006_extensions.sql` 与 `0007_extension_cancellation.sql` 迁移。[部署指南](docs/DEPLOYMENT.md) · [扩展使用手册](docs/EXTENSION.md) · [V5 验收记录](docs/V5_ACCEPTANCE.md)

<details open>
<summary><strong>2026-12-12</strong> · 十张登录封面和多语言语音试听</summary>

- 本地图库扩充至 10 张原创封面。桌面认证界面采用约 60:40 分栏，后台以小缩略图预览图库，Unsplash 加载失败时回退到本地轮换。
- 语音试听支持指定语言或按测试文本识别。首选声音与试听语言不匹配时，尝试该语言的设备语音并显示提示。
- 为 Safari 的语音启动增加状态、超时反馈和系统语音重试。能试听的语言取决于浏览器及设备可用的语音，与翻译 LLM 的语言范围无关。

</details>

- **v3**。统一登录、邀请码注册和密码重置界面，新增全屏账户与站点设置、六套主题和管理员 Unsplash 登录背景配置。[v3 实拍与验收](docs/V3_ACCEPTANCE.md)
- **P2 增强**。新增本地图片 OCR、文档分段翻译和导出、公共模型对照、AI 记忆文章与安全 LaTeX。

<details open>
<summary><strong>2026-12-07 至 2026-12-13</strong> · 多账户翻译与双平台部署</summary>

- 上线双栏翻译、邀请码注册、账号隔离、管理员后台和公共模型。
- 保留四种 AI 协议，增加自定义网关配置、历史收藏、私人 Action、词典和术语表。
- 接入 Cloudflare Workers + D1 和 Docker Compose + SQLite，补充数据库迁移、管理员 CLI、CI 与备份恢复说明。
- 通过本地 Docker、workerd/D1 和 Playwright 验收。远端 Cloudflare 和真实上游验收待执行。

</details>

## 文档与开源说明

- [部署与本地开发](docs/DEPLOYMENT.md)
- [备份、恢复与版本迁移](docs/MIGRATION.md)
- [接口、数据与安全](docs/API.md)
- [开发与验收报告](docs/TEST_REPORT.md)
- [v2.0 开发任务书](AI-web-translator_Codex_开发任务书_v2.md)

本项目保留 Poixe Translate 原有的 MIT 版权与许可。学习与翻译功能参考了 NextAI Translator 的使用方式，由本项目独立实现。[MIT License](LICENSE)
