# TransStack V6 验收记录

基线为 `87d20eb`，对应已发布的 `v0.5.2` 单容器服务器版。V6 在 `feat/v6-personal-deployment` 上从源码构建。验收环境为 Windows、Node `24.15.0`、Docker Desktop Linux/amd64 引擎 `29.0.1`、Compose `2.40.3` 和 Wrangler `4.173.1`。Linux WebKit 复测使用官方 `mcr.microsoft.com/playwright:v1.66.0-noble` 容器，并使用与项目 CI 相同的 Node `24.15.0`。翻译服务、账号、Unsplash 响应和备份样本均使用合成测试数据。

## 四个平台

| 平台和模式 | 状态 | 启动与观测结果 |
| --- | --- | --- |
| Docker 个人版 | 通过，Linux/amd64 | 从仅放有 Local Compose 的干净目录启动预构建本地测试镜像。`docker compose ps` 只有 `transstack-local`，状态健康。容器无挂载、`/data`、应用密钥、SQLite CLI 或 Node。`/healthz` 为 `200`。工作台免登录，历史和设置页直接访问并刷新成功，`/api`、认证和扩展 API 均为 `404`。 |
| Docker 服务器版 | 通过，Linux/amd64 | 一个容器和一个 SQLite 持久卷。空库创建管理员，临时密码完成首次设置，流式翻译、配对、撤销和在线 SQLite 备份通过。另用 `0.5.2` 镜像先写入合成资料，在同一隔离卷就地升级。升级后账号、原会话、邀请码、主题、历史、收藏、加密模型凭据和 Unsplash 配置均保留。 |
| Docker Linux/arm64 | 构建及 QEMU 烟测通过 | Buildx 构建了 Local 与 Server，`docker image inspect` 均显示 `linux/arm64`。本机通过隔离的 QEMU 运行 ARM 二进制。Local 的 `/healthz` 和 `/history` 为 `200`，认证 API 为 `404`。Server 完成 SQLite 迁移、自动建立管理员、读取临时密码、登录、验证首次设置前的权限限制、修改用户名及密码并重新登录。旧密码和旧会话已失效。原生 ARM 的 GitHub Actions 发布烟测仍待执行。 |
| Cloudflare 个人版 | 通过，本地 Static Assets | `wrangler.local.jsonc` 只有静态资产配置。Wrangler 本地打开直接进入工作台，已知深链正常，静态健康检查、OCR 资源和缺失 API 的 `404` 通过。静态配置 dry-run 通过。 |
| Cloudflare 服务器版 | 通过，本地 Workers + D1 | 独立本地 D1 应用全部 9 项迁移。验证管理员登录、资料预览、确认与下载，以及四种模型协议流式返回。Worker bundle dry-run 通过。 |
| Vercel 个人版 | 本地通过，真实 Preview 待验证 | 已构建 `vercel.json` 指定的 `dist-local`，配置通过 Vercel 官方 JSON Schema 和路由编译校验。本地按无扩展名 URL 和响应头规则验证了启动、深链、刷新与 `/api` 的 `404`。真实 Preview 需要已授权、已完成首次部署的独立测试项目。免登录临时部署会进入 Production。 |
| Vercel 外接服务器 | 本地 HTTPS 通过，托管验收待验证 | `deploy/vercel.hybrid.example.json` 通过官方 JSON Schema 和路由编译校验。按模板在本机搭建 HTTPS 前端与 HTTPS 反代，后端使用实际 Docker Server。验证了 `Secure`、`HttpOnly`、`SameSite=Lax` 会话、拒绝错误 `Origin`、管理员发出邀请、邀请注册、SSE 首段、取消传递到测试供应商、SQLite 重启后导出、扩展 API 配对和撤销、退出及 Cookie 删除。边缘代理及托管站点上的浏览器扩展待在真实 Vercel Preview 重测。 |
| GitHub Pages 个人版 | 通过，本地模拟 | 用仓库子路径 `/TransStack/` 和自定义域名根路径 `/` 分别构建和启动。验证 hash 深链刷新、独立数据库名、个人 JSON 导入导出与 API `404`。三种浏览器在子路径运行实际 OCR，图片识别结果为 `LOCAL OCR SAMPLE`。子路径产物 328 文件、29,650,614 字节，根路径产物 328 文件、29,649,833 字节，最大单文件 3,905,767 字节。发布工作流仅手动触发，本次未开启 Pages。 |

部署命令、端口、初始化账号、邀请注册及受控反代设置见 [部署手册](DEPLOYMENT.md)。实际账户的 Cloudflare 发布、Vercel Preview、GitHub Pages 发布及 GHCR 发布均未执行。

## 资料、权限和行为

| 检查 | 状态 | 证据 |
| --- | --- | --- |
| Local 模式隔离 | 通过 | 无认证、历史和扩展 API 请求。直接访问扩展等服务器功能路径有不可用说明。已有 Server 后端故障时显示重试，浏览器仍留在 Server 模式。 |
| 本地模型与持久化 | 通过 | 浏览器通过真实 CORS 请求读取模拟 OpenAI Chat Completions 的 SSE。测试生成历史、收藏、生词和术语，刷新与重启静态容器后资料仍在。新浏览器上下文拿不到旧资料。未填写会话 Key 与错误 Key 分别显示对应提示。 |
| Docker 同地址切换与恢复 | 通过 | 先停止服务器，在同端口启动 Local。Local 的 `/history`、`/healthz` 返回 `200`，即使带旧会话访问 `/api/auth/me` 也返回 `404`。重新用原 Compose 项目、SQLite 卷和主密钥启动 Server 后，原会话、账号、历史、收藏和加密供应商凭据仍可使用。 |
| 四条资料路线 | 通过 | Chromium、Firefox、WebKit 验证 Local → Local、Local → Server、Server → Local、Server → Server。校验重复导入、原日期、历史收藏关联、词汇、术语和无 Key/模型端点的导出。 |
| JSON 安全与兼容性 | 通过 | SQLite 集成测试导出 117 条有效可见历史，超出原历史列表分页上限。覆盖过期条目预览、缺失模型和私人 Action 名称、无导入收据、换账号或会话、未知格式版本、敏感字段注入、超大请求和强制写入失败后的事务回滚。存储恶意 HTML 作为原样文本，译文通过现有安全 Markdown 渲染。迁移未生成翻译请求或用量。D1 另验证预览、原子落库与导出。 |
| 扩展 | 通过，真实桌面浏览器 | Firefox 临时安装验证登录、配对、划词、双语正文和访问纯前端时的后端提示。Chrome、Edge 验证 Server 配对、划词、双语正文、恢复和撤销。Chrome 工具栏恢复点击的坐标自动化两次失败，复测使用扩展自身的恢复消息通过。测试包预先授予回环测试站的权限。 |
| 旧版回归 | Chromium、Firefox 和 Linux WebKit 通过 | Windows 全量复测为 83 通过、6 个 WebKit 用例超时、10 按原配置跳过。Windows 的 Chromium 33 项和 Firefox 28 项通过。Linux 容器 WebKit 为 28 通过、5 跳过。另在 Windows 上逐项复测了 6 个曾超时的用例，全部通过。每个非 Chromium 项目跳过 5 个依赖 Chromium 的安全区、OCR 资源和请求拦截用例。 |

导入的白名单、冲突和留存规则见 [个人资料搬迁](DEPLOYMENT.md#个人资料搬迁)。私人 Action 配置需要在目标实例重建，可读名称随相关历史保留。

## 可复现命令

从干净检出先运行 `npm ci`。以下命令使用任务书基线上的构建配置，Pages 环境变量示例使用 POSIX shell。

```sh
npm run lint
npm audit --audit-level=moderate
npm run build
npm run build:local
TRANSSTACK_PAGES_BASE=/TransStack/ TRANSSTACK_LOCAL_OUTPUT_DIR=dist-local-pages npm run build:local
TRANSSTACK_PAGES_BASE=/ TRANSSTACK_LOCAL_OUTPUT_DIR=dist-local-pages-root npm run build:local
npm run build:extension
npm run build:extension -- --dev
npm test
npm run test:integration
npx playwright install chromium firefox webkit
npm run test:e2e
npm run test:v6
```

Lint 通过，依赖审计返回 0 个已报漏洞。单元测试 9 项、集成测试 10 项、V6 端到端 12 项均通过。两版前端、服务器 TypeScript、Pages 根路径与子路径、正式和开发扩展产物均已构建。Vite 输出了依赖注释和大分块警告，构建正常结束。Linux WebKit 使用 `npm run test:e2e -- --project=webkit --reporter=line --trace=off` 执行。

用实际静态容器代替 Playwright 本地静态测试服务时，可执行下面这组命令。`TRANSLATOR_V6_SCREENSHOTS=1` 让 Chromium 用例更新图片，`TRANSLATOR_V6_RESTART_LOCAL=1` 会重启指定的隔离测试项目。

```sh
docker build --target local -t transstack-local-v6-validation:dev .
LOCAL_WEB_PORT=55746 TRANSSTACK_LOCAL_IMAGE=transstack-local-v6-validation TRANSSTACK_LOCAL_VERSION=dev \
  docker compose -f docker-compose.local.yml -p transstack-v6-local-check up -d --wait
TRANSLATOR_V6_LOCAL_ORIGIN=http://localhost:55746 node tests/static-docker-smoke.ts -p transstack-v6-local-check
TRANSLATOR_V6_LOCAL_ORIGIN=http://localhost:55746 TRANSLATOR_V6_SCREENSHOTS=1 TRANSLATOR_V6_RESTART_LOCAL=1 npm run test:v6
docker compose -f docker-compose.local.yml -p transstack-v6-local-check stop
```

按部署手册准备独立的服务器 `.env` 与主密钥，启动 Server Compose 后可运行 `node tests/docker-admin-smoke.ts`。旧卷升级及切换测试使用独立的 Compose 项目和合成资料。运行前确认 `55753` 和 `55754` 空闲。

```sh
docker pull ghcr.io/atomic994/transstack:0.5.2
docker build --target runtime -t transstack-server-v6-validation:dev .
docker build --target local -t transstack-local-v6-validation:dev .
node --experimental-transform-types tests/v6/upgrade-docker.ts
```

```sh
npx wrangler d1 migrations apply DB --config wrangler.jsonc --local
npx wrangler dev --config wrangler.jsonc
npx wrangler dev --config wrangler.local.jsonc
npx wrangler deploy --config wrangler.jsonc --dry-run
npx wrangler deploy --config wrangler.local.jsonc --dry-run
```

分别运行两个 `wrangler dev`。Server 本地初始化需要按手册设置模拟管理员密码和测试主密钥。

## 页面实拍

以下是浏览器运行截图。桌面为 `1440 × 900`，移动视口为 `390 × 844`。画面使用合成测试资料。

| 页面 | 桌面 | 移动视口 |
| --- | --- | --- |
| 个人版工作台 | [截图](screenshots/v6/local-workbench-desktop.png) | [截图](screenshots/v6/local-workbench-mobile.png) |
| 个人版资料管理 | [截图](screenshots/v6/local-personal-data-desktop.png) | [截图](screenshots/v6/local-personal-data-mobile.png) |
| 服务器版工作台 | [截图](screenshots/v6/server-workbench-desktop.png) | [截图](screenshots/v6/server-workbench-mobile.png) |
| 服务器版资料管理 | [截图](screenshots/v6/server-personal-data-desktop.png) | [截图](screenshots/v6/server-personal-data-mobile.png) |

## 升级与回滚

1. 升级前备份数据库和供应商主密钥。Docker 沿用站点域名、Compose 项目名和 `sqlite` 数据卷。Workers 沿用原绑定 D1 与原 Worker Secret。`0009_personal_data.sql` 在迁移中复制历史表并重建索引。
2. 要从 Server 临时切到个人版，先导出个人资料，再停止原 Compose 项目，保留原卷。使用 Local Compose 启动。要返回 Server，先停 Local，再用原项目名、原卷和主密钥启动 Server。浏览器资料如需跨站点，手动备份和导入。
3. 要回滚到 `0.5.2`，先导出升级后的新资料并备份当前实例，在隔离卷或库恢复升级前备份并校验，再用旧镜像和对应主密钥启动。这样可以随时回到 V6。D1 先走隔离实例的备份与恢复流程。详见 [备份与迁移](MIGRATION.md)。
