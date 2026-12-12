# 部署与本地开发

两种方式都需要持久数据库、唯一站点 origin、数据库外保存的 256 bit 供应商主密钥。开发可用 loopback HTTP。公网服务使用 HTTPS，Cookie 自动启用 Secure。

## Docker Compose 与 SQLite

预构建版使用 `docker-compose.yml` 与 `compose.release.yml`，由 `.env` 中的 `TRANSSTACK_VERSION` 固定镜像版本。推荐用两个 Compose 文件拉取和启动，API 和 Web 始终使用同一标签。[预构建镜像部署与 Docker 命令行示例](../README.md#docker-快速启动)

### 从源码构建

要求 Docker Compose v2。复制 `.env.example` 为 `.env`，设置 `PUBLIC_ORIGIN`、`WEB_LISTEN` 和 `WEB_PORT`。Compose 默认只向本机公布 Nginx 8080，API 只在容器网络上开放。配置公网入口时，由宿主机 TLS 入口反代到该端口，保持原始 Host 和 HTTPS Origin，关闭 SSE 缓冲与缓存，读取超时至少 200 秒。Nginx 会覆盖传给 API 的 X-Real-IP。若需要按公网客户端 IP 限流，需在 Nginx 配置中对确定的公网入口地址启用 real-ip 解析，然后验证日志与限流归因。默认归因于 Nginx 所见的 TCP 来源，接入外层代理时可能合并多个用户的 IP 额度。

```sh
cp .env.example .env
mkdir -p secrets
node -e "require('node:fs').writeFileSync('secrets/provider_master_key', require('node:crypto').randomBytes(32).toString('base64url'), {flag:'wx',mode:0o600})"
# Linux 上确保容器内 UID 1000 可只读访问文件
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec api npm --silent run admin:initial-password
```

SQLite 在启动时执行版本化迁移，持久卷挂载到 `/data`。空库会按 `.env` 的 `ADMIN_USERNAME` 创建管理员，默认 `admin`。上面的终端命令只在首次配置使用临时密码时执行。预设初始密码时，用 `docker compose -f docker-compose.yml -f compose.admin-password.yml up -d --build --wait` 启动，通过 `ADMIN_PASSWORD_PATH` 指定可供容器 UID 1000 读取的私有文件。使用临时密码的管理员必须在首次登录后换密码，改名可选。使用预设密码时也可直接保留凭据。已有账户继续使用数据库中的凭据。备份路径、升级和恢复见 [备份与迁移](MIGRATION.md)。

回滚到 `v0.5.0` 时使用升级前的数据库和对应的供应商主密钥。旧版无法强制完成首次设置，回滚前请完成临时密码替换，或使用升级前的备份恢复到隔离库后再切换。

Docker 默认仅允许标准端口 HTTPS 公网出站。私有 New API 可以通过 `ALLOWED_PRIVATE_UPSTREAMS` 配置精确 origin，例如 `http://gateway.lan:3000`。API 在连接前解析并固定已检查的地址，保持原始主机用于 TLS 校验。不要将允许的 origin 指向开放正向代理。

可用 `docker compose build` 单独构建 API 和 Web 两个镜像，再用 `docker compose up -d --wait` 启动。API 镜像在启动时迁移 SQLite，Web 镜像在构建时编译前端并通过 Nginx 转发 `/api`。

## Workers、D1 与 Static Assets

先验证本地。

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
# 在 .dev.vars 中设置独立的随机 PROVIDER_MASTER_KEY 和测试 ADMIN_PASSWORD
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

本地 Wrangler 默认同一站点提供 SPA 和 API。纯前端 Vite 开发时可另开终端执行 `npm run dev:api`，在 `.env.local` 设 `PUBLIC_ORIGIN=http://localhost:5170` 和 `PROVIDER_MASTER_KEY`，再执行 `npm run dev`。

`v0.5.1` 新增 `0008_admin_setup.sql`。Workers 的 `DB` 绑定使用 D1，并以 `ASSETS` 绑定提供编译后的 `dist/`。`npx wrangler deploy --dry-run` 可校验构建产物与绑定。正式环境请设置该实例的 `PUBLIC_ORIGIN`，浏览器扩展按同一 origin 配对。扩展的安装和回滚见 [网页翻译扩展](EXTENSION.md)。

远端命令须针对已授权的目标账户和隔离数据库。以下是预发布顺序，远端验收的现状见 [测试报告](TEST_REPORT.md)。

1. 在单独的预发布 Wrangler 配置中设不同的 Worker 名称，运行 `npx wrangler d1 create ai-web-translator-staging`，填写返回的数据库名和 ID。尽量避免在共享配置中存部署凭据。
2. 配置预发布 Worker 的 `vars.PUBLIC_ORIGIN` 为准确 HTTPS origin。需要自选管理员名时设置 `vars.ADMIN_USERNAME`，默认 `admin`。如需 New API，自定义网关的标准端口 HTTPS origin 写入逗号分隔的 `vars.UPSTREAM_ORIGINS`。Worker 仍验证域名和重定向。部署者必须信任允许域名的 DNS 与运营者。
3. 构建并验证 Worker bundle。此步骤在本地运行。

   ```sh
   npm ci
   npm run build
   npx wrangler deploy --config wrangler.staging.jsonc --dry-run
   ```

4. 应用迁移并部署。将 `PROVIDER_MASTER_KEY` 和自选的 `ADMIN_PASSWORD`（12–128 字符）放入本地私有的 `.deploy-secrets` 文件，使用 JSON 对象保存两项键值，可避免密码中的 `$` 被 dotenv 展开。`ADMIN_PASSWORD` 是 Worker Secret，更新已有 Worker 也可通过 Cloudflare 控制台的 **Settings → Variables and Secrets** 或交互式 `wrangler secret put` 添加。每个数据库使用独立供应商主密钥。

   ```sh
   npx wrangler d1 migrations apply DB --config wrangler.staging.jsonc --remote
   npx wrangler deploy --config wrangler.staging.jsonc --secrets-file .deploy-secrets
   ```

5. 打开站点，用预设用户名和密码登录。空 D1 会创建管理员，随后可改名、改密码，或保留预设凭据。完成设置后可删除 `ADMIN_PASSWORD` Secret，并从私有部署文件中移除它。`PROVIDER_MASTER_KEY` 要继续保留。已有账号以 D1 中的凭据为准。确认模型使用、数据库、限额、CPU/内存与 SSE 后再上线。

   ```sh
   npx wrangler secret delete ADMIN_PASSWORD --config wrangler.staging.jsonc
   ```

也可采用 CLI。在应用迁移后、部署前执行 `CLOUDFLARE_ADMIN_CONFIG=wrangler.staging.jsonc npm run admin:create:cf -- owner --remote`，并按终端提示输入密码。此时 `.deploy-secrets` 只需配置 `PROVIDER_MASTER_KEY`。本地对应命令为 `npm run admin:create:cf -- owner --local`。[Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/) · [D1 迁移](https://developers.cloudflare.com/d1/reference/migrations/)

PBKDF2 的托管运行时上限可能低于任务书建议值，本项目统一采用 Argon2id 的 OWASP 最小参数，19 MiB、2 次、并行度 1。生产先按 Workers Paid 规划并实测，免费计划的 CPU 额度及托管并发内存承载未验收。[Workers 资源限制](https://developers.cloudflare.com/workers/platform/limits/) · [密码存储指南](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

## 首次使用

1. 以初始化的管理员登录，从右上角账户菜单进入 **设置 → 站点管理 → 供应商**，添加协议、基址和密钥。
2. 在 **模型** 手工填写模型 ID，或从 **拉取模型** 选一个。测试连接使用模型列表接口，列表不可用时可手工添加并用授权测试账号验证翻译。启用模型并开放给登录用户。
3. 可在 **站点设置** 设默认模型、语言及配额，然后签发邀请码。完整邀请码在创建时显示一次。用户访问注册页，输入账号密码和邀请码。
4. 浏览器会话按准确同源运行。若请求返回 `origin_denied`，确认 TLS 入口域名、协议、端口及 `PUBLIC_ORIGIN` 完全一致。

## GitHub Actions

CI 执行 lint、构建、单元测试、双运行时集成、Wrangler 本地迁移、dry-run、Playwright 和 Compose 构建。

发布 Docker 版本时，在 `main` 更新 `package.json`、`package-lock.json` 与 README 更新日志，将 Compose 默认版本和文档示例同步到本次发布号。提交后打与 `package.json` 一致的 `vMAJOR.MINOR.PATCH` 标签并推送。例如发布 `v0.5.1` 使用 `npm version 0.5.1 --no-git-tag-version`，提交后运行 `git tag -a v0.5.1 -m "TransStack v0.5.1"` 和 `git push --atomic origin main v0.5.1`。

标签推送会触发 **Publish Docker images**，分别为 API 和 Web 构建 Linux `amd64` 与 `arm64` 镜像并推送到 GHCR。工作流摘要会列出镜像标签和 digest，后续作业会拉取镜像验证首次管理员设置。需要重跑时，可以在该工作流中选同一个版本标签手动执行。发布使用仓库的 `GITHUB_TOKEN` 及作业的 `packages: write` 权限。公开镜像可匿名拉取。如果使用私有包，需用有包访问权限的账号执行 `docker login ghcr.io`，并在密码提示中输入带 `read:packages` 权限的 GitHub 经典个人访问令牌。

生产部署由有权限的人员在对应环境执行。Cloudflare Token 放入环境 Secrets，权限限制在指定账户的 Worker 与 D1。

## 文件处理与本地调试

图片 OCR 和 DOCX/PDF 提取都在浏览器中进行。发布时保留完整的 `dist/assets`，包括 OCR 引擎、语言数据、PDF Worker 和字体。Cloudflare Static Assets 和 Docker 构建都会包含这些文件。自定义反向代理应给 `.mjs` 返回 JavaScript MIME 类型，并允许同源 Worker、同源字体及 WebAssembly。

图片支持静态 JPG、PNG、WebP，单文件上限 8 MiB，最大 1200 万像素及单边 6000 像素。OCR 可选择英语，也可同时加载简体中文、繁体中文、日语、德语或法语。文档上限分别为 TXT/MD 512 KiB、DOCX 5 MiB、PDF 10 MiB 和 40 页。提取文字最多 60,000 个字符，一次最多生成 80 个翻译请求。分段依次处理并遵守模型输入限制与账号额度，失败或停止后可在原页继续。DOCX、PDF 导出为 UTF-8 文本，MD 导出为 UTF-8 Markdown。

图片和文档原文件留在浏览器。只有点击翻译后的文字进入共享 API 和所选模型。对照每个模型计一次请求，受账号并发上限约束。两种工作台以及记忆文章均不保存云端历史。无需数据库迁移即可从 P1 升级，备份与回滚仍使用现有流程。

`npm run build` 后运行 `npm run preview:local` 可预览生产构建，使用隔离的内存数据库和模拟模型。详见[本地调试站](../README.md#本地调试站)。

新增浏览器依赖的许可证随构建输出（`dist/assets/licenses`）。Tesseract.js、Tesseract.js Core 与 PDF.js 使用 Apache-2.0，KaTeX 使用 MIT，zip.js 使用 BSD-3-Clause。OCR 语言包的 npm 元数据标注 MIT，语言模型及其上游条款见 [Tesseract.js 训练数据](https://github.com/naptha/tessdata/blob/gh-pages/LICENSE) 和 [Tesseract OCR 训练数据](https://github.com/tesseract-ocr/tessdata_best/blob/main/LICENSE)。PDF 字符映射的 Adobe 版权文本位于 `dist/assets/pdf-v6/cmaps/LICENSE`。
