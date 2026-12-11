# AI Web Translator

一个适合团队和自托管的多账户 AI 翻译网页。管理员统一配置模型、密钥和额度，并发放邀请码。成员注册登录后即可使用已开放的公共模型。

项目基于 Poixe Translate 扩展，由 Atomic994 维护。[GitHub 仓库](https://github.com/Atomic994/AI-web-translator)

简体中文 · [English](README_EN.md)

[工作台](#翻译工作台) · [API 配置](#api-配置) · [Docker 快速启动](#docker-快速启动) · [Cloudflare Workers](#cloudflare-workers) · [最近更新](#更新日志)

## 翻译工作台

![AI Web Translator 双栏翻译界面，左侧是英文原文，右侧是分段生成的中文译文](docs/screenshots/translator-desktop.png)

[查看移动端界面](docs/screenshots/translator-mobile.png)。截图使用本地测试模型。

1. **注册与登录**。使用管理员发放的邀请码注册，登录后选用站点默认模型或其他已启用的公共模型。
2. **翻译**。输入文本，选择或自动检测源语言，选择目标语言，然后点击「翻译」。支持 `Ctrl/Cmd + Enter`、停止生成、复制和浏览器朗读。
3. **保存与学习**。可在设置中开启云端历史，也可直接收藏单条译文。工作台提供润色、摘要、代码解释、私人 Action 和 AI 查词，学习区提供生词复习和私人术语表。
4. **图片、文档与模型对照**。上传或粘贴图片后，可修改浏览器 OCR 提取的文字。文档支持 UTF-8 TXT/MD、DOCX 及 PDF 文本层，按段翻译并导出。选择 2 到 3 个已开放的模型可以并排比较结果。
5. **记忆文章与公式**。在生词本选择词条后手动生成 AI 记忆文章。译文切到 Markdown 时可渲染 LaTeX 公式，建议用独立的 `$$` 行包住块级公式。

### 本地调试站

使用 Node.js 24 运行 `npm ci`、`npm run build` 和 `npm run preview:local`，打开 [http://localhost:5271/login](http://localhost:5271/login)。测试账号是 `e2e-admin`，密码是 `local test fixture password only`。站点仅绑定本机，使用内存 SQLite 和两个模拟公共模型，重启会清空调试数据。OCR 和文档提取会在浏览器中实际运行。

## API 配置

| 接口协议 | 常见配置 |
| --- | --- |
| OpenAI Chat Completions | OpenAI 和提供 Chat Completions 的 New API 等兼容网关 |
| OpenAI Responses | OpenAI 和支持 Responses 接口的网关 |
| Anthropic Messages | Anthropic 和兼容 Messages 的上游 |
| Google Gemini Generate Content | Gemini 和兼容 Generate Content 的上游 |

管理员在「管理 → 供应商」填写接口协议、API 基址和密钥。在「模型」中填写上游模型 ID，启用模型并向登录用户开放。也可从供应商界面拉取模型列表。在「站点设置」选择默认模型，再到「邀请码」创建注册码。[API 与模型配置说明](docs/API.md)

## Docker 快速启动

使用 Docker Compose v2。以下命令需要本机安装 Node.js 24，用来生成主密钥文件。以仓库根目录为当前目录运行。

```sh
cp .env.example .env
mkdir -p secrets
node -e "require('node:fs').writeFileSync('secrets/provider_master_key', require('node:crypto').randomBytes(32).toString('base64url'), {flag:'wx',mode:0o600})"
docker compose up -d --build --wait
docker compose exec api npm run admin:create -- owner
```

浏览器访问 `http://localhost:8080`，使用刚初始化的管理员账号登录。Linux 上请确保容器 UID 1000 可读取密钥文件。公网使用时，为站点配置 HTTPS 入口，并将 `.env` 中的 `PUBLIC_ORIGIN` 设为该入口的完整 origin。[Docker 部署和反代说明](docs/DEPLOYMENT.md#docker-compose-与-sqlite)

## Cloudflare Workers

一个 Worker 提供 Static Assets 和同源 API，D1 保存账号、公共模型、历史和额度。使用 Node.js 24 和项目锁定的 Wrangler 版本。

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
```

在 `.dev.vars` 中设置独立的 32 字节 Base64URL 随机 `PROVIDER_MASTER_KEY`，再初始化本地 D1 和管理员。

```sh
npx wrangler d1 migrations apply DB --local
npm run admin:create:cf -- owner --local
npm run dev:worker
```

本地入口为 `http://localhost:8787`。远端需要独立的 D1、准确的 HTTPS `PUBLIC_ORIGIN` 和 Worker Secret。自定义 New API 网关还需配置批准的 HTTPS origin。[Cloudflare 部署说明](docs/DEPLOYMENT.md#workersd1-与-static-assets)

## 更新日志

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
