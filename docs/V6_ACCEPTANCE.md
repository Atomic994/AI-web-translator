# TransStack V6 验收记录

基线为 `87d20eb`，对应已发布的 `v0.5.2` 单容器服务器版。V6 在 `feat/v6-personal-deployment` 上从源码构建。验收环境为 Windows、Node `24.15.0`、Docker Desktop Linux/amd64 引擎 `29.0.1`、Compose `2.40.3` 和 Wrangler `4.173.1`。Linux WebKit 复测使用官方 `mcr.microsoft.com/playwright:v1.66.0-noble` 容器，并使用与项目 CI 相同的 Node `24.15.0`。翻译服务、账号、Unsplash 响应和备份样本均使用合成测试数据。

## 变更清单

| 任务书交付项 | 实现及入口 |
| --- | --- |
| 部署时选择个人版或服务器版 | `Dockerfile` 的 `local` 和 `runtime` 目标分别由 `docker-compose.local.yml` 与 `docker-compose.yml` 启动。`vite.config.ts` 在构建时固定模式，`src/deployment.ts` 与路由读取该配置。 |
| 个人版浏览器存储与直连翻译 | `src/lib/localData.ts` 提供 IndexedDB 存储，`src/lib/localRequest.ts` 接入页面请求。`src/features/auth/LocalModels.tsx` 配置会话模型，`src/features/translate/services/localTranslation.ts` 处理浏览器直连。 |
| 两版个人资料搬迁 | `shared/personalData.ts` 定义版本化 JSON 与合并规则，`src/features/auth/PersonalDataSettings.tsx` 提供预览和确认。服务器使用 `server/src/personal.ts` 和 `0009_personal_data.sql`，个人版在 IndexedDB 中合并。 |
| Cloudflare、Vercel、GitHub Pages 配置 | `wrangler.local.jsonc` 托管静态个人版，`wrangler.jsonc` 提供 Workers 和 D1。`vercel.json` 提供静态配置，`deploy/vercel.hybrid.example.json` 提供独立 HTTPS 后端模板。Pages 使用手动触发的 `.github/workflows/deploy-pages.yml`。 |
| 验证与部署手册 | `.github/workflows/ci.yml` 验证两版构建及运行，`.github/workflows/docker.yml` 核验双架构镜像。`tests/v6/` 覆盖搬迁、模式隔离、Pages 和旧库回滚。入口、首次登录和运维步骤见 [部署手册](DEPLOYMENT.md) 与 [迁移手册](MIGRATION.md)。 |

## 四个平台

| 平台和模式 | 状态 | 启动与观测结果 |
| --- | --- | --- |
| Docker 个人版 | 通过，Linux/amd64 | 从仅放有 Local Compose 的干净目录启动预构建本地测试镜像。`docker compose ps` 只有 `transstack-local`，状态健康。容器无挂载、`/data`、应用密钥、SQLite CLI 或 Node。`/healthz` 为 `200`。工作台免登录，历史和设置页直接访问并刷新成功，`/api`、认证和扩展 API 均为 `404`。 |
| Docker 服务器版 | 通过，Linux/amd64 | 一个容器和一个 SQLite 持久卷。空库创建管理员，临时密码完成首次设置，流式翻译、配对、撤销和在线 SQLite 备份通过。另用 `0.5.2` 镜像先写入合成资料，在同一隔离卷就地升级。升级后账号、原会话、邀请码、主题、历史、收藏、加密模型凭据和 Unsplash 配置均保留。 |
| Docker Linux/arm64 | `v0.6.1` 原生 ARM 发布烟测通过 | 发布工作流在 `ubuntu-24.04-arm` 分别拉取并启动 Local 和 Server，两项 Compose 烟测成功。本机对开发镜像也完成 QEMU 烟测，覆盖 Local 的静态路由与 API 隔离，以及 Server 的迁移、首次管理员设置和旧会话失效。 |
| Cloudflare 个人版 | 通过，本地 Static Assets | `wrangler.local.jsonc` 只有静态资产配置。Wrangler 本地打开直接进入工作台，已知深链正常，静态健康检查、OCR 资源和缺失 API 的 `404` 通过。静态配置 dry-run 通过。 |
| Cloudflare 服务器版 | 通过，本地 Workers + D1 | 空库应用 9 项迁移。另以 `0.5.2` 实际 Worker 写入隔离 D1，再升级并验证快照恢复。管理员登录、资料导入导出及四种模型协议流式返回已通过。Worker bundle dry-run 通过。 |
| Vercel 个人版 | 本地通过，真实 Preview 待验证 | 已构建 `vercel.json` 指定的 `dist-local`，配置通过 Vercel 官方 JSON Schema 和路由编译校验。本地按无扩展名 URL 和响应头规则验证了启动、深链、刷新与 `/api` 的 `404`。真实 Preview 需要已授权、已完成首次部署的独立测试项目。免登录临时部署会进入 Production。 |
| Vercel 外接服务器 | 本地 HTTPS 通过，托管验收待验证 | `deploy/vercel.hybrid.example.json` 通过官方 JSON Schema 和路由编译校验。按模板在本机搭建 HTTPS 前端与 HTTPS 反代，后端使用实际 Docker Server。验证了 `Secure`、`HttpOnly`、`SameSite=Lax` 会话、拒绝错误 `Origin`、管理员发出邀请、邀请注册、SSE 首段、取消传递到测试供应商、SQLite 重启后导出、扩展 API 配对和撤销、退出及 Cookie 删除。边缘代理及托管站点上的浏览器扩展待在真实 Vercel Preview 重测。 |
| GitHub Pages 个人版 | 通过，本地模拟 | 仓库子路径 `/TransStack/` 和域名根路径 `/` 均验证了 hash 深链刷新、个人 JSON 导入导出、API `404` 和实际 OCR。两份部署在同一浏览器中的资料保持独立。发布工作流由维护者手动触发。 |

部署命令、端口、初始化账号、邀请注册及受控反代设置见 [部署手册](DEPLOYMENT.md)。GHCR 已有 `v0.6.1` 发布证据，详见后文。Cloudflare 和 GitHub Pages 的托管发布及 Vercel Preview 仍待相应环境的验证。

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

脚本还会在独立卷中以 `0.5.2` 恢复升级前快照，并再次启动原升级卷，检查升级后新增的账号仍在。已构建同一份源码的其他本地镜像也可通过 `TRANSLATOR_V6_SERVER_IMAGE`、`TRANSLATOR_V6_LOCAL_IMAGE` 和 `TRANSLATOR_V6_IMAGE_TAG` 指定。镜像变量填写名称，标签由 `TRANSLATOR_V6_IMAGE_TAG` 统一指定。

```sh
npx wrangler d1 migrations apply DB --config wrangler.jsonc --local
npx wrangler dev --config wrangler.jsonc
npx wrangler dev --config wrangler.local.jsonc --local --port 8788 --persist-to .wrangler/state-static
npx wrangler deploy --config wrangler.jsonc --dry-run
npx wrangler deploy --config wrangler.local.jsonc --dry-run
```

在不同终端运行两个 `wrangler dev`。个人版的 `8788` 端口和 `.wrangler/state-static` 状态目录独立于服务器版，首页可用作健康探测。Server 本地初始化需要按手册设置模拟管理员密码和测试主密钥。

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

本轮用当前源码镜像和已发布的 `0.5.2` 完成了隔离卷演练。升级保留旧会话、主题、历史收藏、邀请码、模型密钥和 Unsplash 配置。另用升级前快照和同一主密钥启动 `0.5.2`，确认迁移停留在 `0008`，旧账号可登录，收藏和主题可读，模型凭据可解密。随后重新启动升级卷，升级后新增的账号仍可登录。

本地 Workerd 的 D1 升级演练使用 `0.5.2` 实际 Worker 生成两条合成译文，分别为自动历史和手动收藏。应用 `0009` 后逐字段核对旧记录，并通过接口验证两种账号的现有会话、主题、邀请码、用量、模型密钥和 Unsplash 密钥。原资料可以导出并在重复导入预览中识别。回退演练将迁移前的本地 D1 快照交给 `0.5.2` Worker，验证旧账号、收藏和模型凭据。再启动升级后的库时，升级后新增账号和收藏变更仍在。快照演练只使用本地持久化目录，托管 D1 的恢复另按部署环境验收。

## 发布镜像与本地回归

2026 年 12 月 14 日，从 GHCR 拉取已发布的 `0.6.1` 个人版和服务器版，两者均包含 Linux `amd64` 和 `arm64` 清单。本机 Linux/amd64 引擎使用发行标签下的配置，在隔离目录分别以 Compose 和 `docker run` 启动两版。四种组合的健康检查均为 `200`，两种服务器启动方式均可读取空库生成的临时管理员密码。

核对 `v0.6.1` 对应提交 `6739a9c` 的发布工作流。Server 与 Local 的发布作业成功，`ubuntu-latest` 与 `ubuntu-24.04-arm` 上的四项验证作业均通过。每项作业检查双架构清单、拉取发布镜像、启动 Compose，并执行相应的服务器管理员或静态版隔离测试。该结果对应已发布的镜像。 [GitHub Actions 运行记录](https://github.com/Atomic994/TransStack/actions/runs/49204923235)

当前工作树的 `runtime` 和 `local` Dockerfile 目标也分别完成构建，并用 `--pull never` 启动。两个健康检查为 `200`，静态版 `/api/auth/me` 为 `404`。本次构建使用本地镜像标签。

服务器和个人版构建、lint、9 项单元测试及 10 项集成测试通过。Chromium、Firefox 和 WebKit 的 21 项专项端到端测试通过，覆盖主题登录继承、账户切换、语言下划线的中间帧、减少动态效果、窄屏圆角、历史恢复和查词标签。V6 端到端 12 项通过。iPhone 视口的 WebKit 触屏模拟也观察到下划线的中间帧，真机留待外部验收。Vercel 托管验证按部署者安排留待后续。

同日用锁定的 Wrangler 4.173.1 复测当前工作树。两套配置的 dry-run 均通过。空白本地 D1 应用 `0001` 至 `0009` 全部迁移。隔离状态目录后，两版可同时启动。Static Assets 首页及 `/history` 刷新通过，OCR Worker 与英语数据返回 `200`，浏览器启动没有发出本站 API 请求，手动访问 `/api/auth/me` 返回 `404`。实际本地 Worker 中通过管理员初始化、改名换密码、重新登录后沿用登录页主题、邀请码注册和普通账号权限检查。资料导入预览未写入，确认后的记录在 Wrangler 重启后仍可导出。重复预览跳过已导入记录，另一账号看不到该记录。

Chromium、Firefox 和 WebKit 的 6 项 GitHub Pages 本地端到端复测通过，覆盖深链刷新、API `404`、不同路径资料隔离和子路径实际 OCR。侧栏修复后再次构建根路径和 `/TransStack/` 子路径，最终产物分别为 28,020,960 字节和 28,021,741 字节，各含 316 个文件，最大单文件为 3,905,767 字节。

全量浏览器回归为 91 项通过、10 项按配置跳过、1 项失败。失败项为 Chromium 横屏安全区测试，原因是滑入动画把侧栏标题移过安全区边界。将侧栏动画改为逐步显露后，在重建产物上复测了横屏安全区、双语页头、手机菜单和语言选择，10 项通过，2 项因 Chromium 专属的安全区注入能力按配置跳过。动作帧采样确认标题在动画起始、中间和结束时的横坐标均为 56 像素。修复后的两种 Docker 镜像、Cloudflare dry-run、服务器和个人版构建及 lint 均通过。

## 最终工作树的 Linux 干净回归

2026 年 12 月 14 日，将工作树文件复制到全新的 Ubuntu 24.04.5 容器，使用 Playwright `v1.66.0-noble` 和 CI 锁定的 Node `24.15.0`。从空目录执行 `npm ci`，重建服务器版、个人版、Pages 根路径和 `/TransStack/` 子路径，以及正式和开发版浏览器扩展。依赖审计、lint、9 项单元测试、10 项集成测试、9 项本地 D1 迁移和两套 Wrangler dry-run 均通过。

最终工作树的完整浏览器回归为 **92 项通过、10 项按配置跳过、0 项失败**。Chromium、Firefox、WebKit 均通过适用用例，包含前一轮出现回归的 Chromium 横屏安全区。原始日志和 Playwright JSON 保存在本机 `test-results/v6-linux-clean/`。

Linux 的 V6 专项在 WebKit 阶段停止更新，查询该容器时 Docker Desktop 引擎返回 `500`，该次专项未取得完成结果。在 Windows 上用对应的最终前端产物完整复跑 `npm run test:v6`，Chromium、Firefox、WebKit 共 **12 项通过**，覆盖四条资料搬迁路线、Pages 子路径 OCR 和服务器故障时的模式隔离。Windows 日志和 Playwright JSON 位于本机 `test-results/v6-final-windows/`。

GitHub Pages 专项随后补齐根路径。Chromium、Firefox、WebKit 共 **6 项通过**。每种浏览器都在 `/` 与 `/TransStack/` 刷新历史深链、分别导入和导出不同的合成术语，并在两处识别同一张合成 OCR 样图。两份术语未串读，浏览器未发出本站 API 请求，直接探测两处 API 均为 `404`。日志位于本机 `test-results/v6-pages-both-paths/`。

## 大资料备份补充验收

复核发现，导出虽然保留完整记录，但超过单个导入文件 8 MiB 上限的 JSON 无法在译桌自身导入，此前只能由用户手工拆分数组。现在普通备份仍下载一个 JSON；超过文件大小或记录数上限时，自动下载 ZIP，其中的 JSON 每份都不超过 8 MiB 且每类不超过 10,000 条。原有记录、日期、收藏标记和其余字段不改写；可移植偏好单独成一份，仍由导入者选择是否应用。只导出空分类时仍生成可导入的空备份。

本轮使用 30 条各含较长译文的合成历史，验证压缩包内三份 JSON 均符合版本 1 格式和单份大小上限。分别导入全新的本地资料库后，30 条记录全部找回；重复导入同一组文件的新增数为 0。Chromium、Firefox、WebKit 的「a large personal backup downloads as importable JSON parts」三套浏览器均通过。又对实际构建的当前源码静态容器执行同一测试，三套浏览器均通过。浏览器拒绝 IndexedDB 时，三套浏览器都显示「无法读取或保存本地资料」提示；Local 的登录、注册、重置密码、后台和扩展直达入口也统一显示该模式不支持。

以下为本次补充修改后的当前工作树结果，不替代上文各次历史验收的环境记录：

| 检查 | 结果 |
| --- | --- |
| `npm test` | 12 项通过，新增普通导出、空分类导出、文件字节与记录数拆分测试 |
| `npm run test:integration` | 10 项通过，包括 SQLite 与 Workers/D1 现有集成套件 |
| `npm run lint`、`npm audit --audit-level=moderate` | 通过，审计未报告漏洞 |
| 服务器版、个人版、Pages 根路径及 `/TransStack/` 子路径构建 | 全部通过；保留 Vite 关于依赖注释及大分块的警告 |
| 两套 Wrangler `--dry-run` | 通过。服务器配置列出 D1 与 Static Assets；本地静态配置无绑定 |
| `npm run test:v6` | Chromium、Firefox、WebKit 共 **18 项通过** |
| `npm run test:e2e` | 原有浏览器套件 **92 项通过、10 项按项目配置跳过、0 项失败** |
| 当前源码 `local` 与 `runtime` Docker 镜像构建 | 均通过 |
| Docker Local 容器烟测 | 通过；仅有浏览器路由，无应用 API、Node、SQLite、Secret 或挂载卷 |
| Docker Server 容器烟测 | 通过；网页、资源类型、缓存与 CSP，以及首次管理员设置和改名改密均通过 |
