# v2.0 开发与验收报告

开发基线为 Atomic994/AI-web-translator 的 `4db945cb4ac94f4aa94fc7af0400ba52cd1aa87b` 和本仓库的 v2.0 任务书。下文先记录 P0/P1 本地验收，再记录 P2 的新增功能和回归结果。

## 实现

- **账号和管理。** CLI 初始化、账号密码、一次性密码重置、邀请码批量创建及原子核销、服务端会话、角色和用户状态控制。管理后台支持用户搜索、按用户设置额度、供应商和模型管理、默认模型、领域模板、审计与用量。
- **共享模型。** 账号登录即可使用管理员发布的模型。四种适配器统一到服务端，保留自定义网关路径。API Key 在 D1 或 SQLite 以绑定供应商记录的 AES-GCM 密文保存。响应合并为同一套 SSE，区分完成、截断、上游异常与取消。
- **翻译与历史。** 响应式双栏、源语言检测与搜索、语言交换、复制、发音、手动或防抖自动翻译、键盘快捷键。历史需要用户同意，收藏可以单独保存。历史支持搜索、恢复、分页、删除、范围清空及 JSON 导出；退出后清理界面里的原文与译文。
- **P1。** 润色、摘要、解释、代码解释、私人 Action（排序、置顶、模型覆盖、输出格式）、安全 Markdown、显式查词与选词解释、生词本、随机复习、带公式转义的 CSV、私人术语表。词典输出来自所选公共模型。浏览器旧数据迁移需确认，可导入目标语、私人 Action 和无密钥供应商基础配置。
- **运维。** 同一套 Hono、Zod、SQL 迁移、协议和业务规则，分别通过 Worker+D1 或 Node 24+SQLite 执行。复用原 SPA、语言表、主题、i18next 和 shadcn/ui 控件。Docker 使用 Nginx SSE 透传和持久卷。GitHub Actions 移除了原有的自动发版和外部发布目标。

采用 Argon2id，参数为 19 MiB、2 次、并行度 1，两端格式一致。调整依据是托管 Workers 的原生 PBKDF2 迭代上限曾与建议的 600,000 次不兼容。应用层没有为免费计划降低工作因子。本地 workerd 登录的一次样本约 194 ms，属于总响应耗时，托管平台 CPU 和峰值内存仍须实测。[密码存储指南](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [workerd PBKDF2 跟踪](https://github.com/cloudflare/workerd/issues/1346)

## 本地验收

环境为 Windows、Node.js 24.15.0、Docker Desktop Linux 容器、锁定 Wrangler 4.173.1、Playwright 1.66.0。四协议与 Docker 链路的测试上游均使用自有模拟服务。

| 核验 | 结果与覆盖 |
| --- | --- |
| `npm run lint`、`npm run build` | 通过。基线构建通过，原有 lint 6 错误，现已修复。 |
| `npm test` | 6 项通过。SSE 分包、语言识别、URL、出站限制、密码哈希和密钥密文。 |
| `npm run test:integration` | 5 套通过。SQLite、workerd/D1、账号生命周期、P1 隔离、备份恢复。 |
| `npm run test:e2e` | 6 项通过。Chromium、Firefox、WebKit 各验证注册到翻译的主流程和 P1 浏览器流程，主流程覆盖 1440/768/390/360 px、暗色、快捷键、搜索、恢复、退出。WebKit 为 Playwright 测试引擎。 |
| `npm audit --audit-level=moderate` | 当前锁文件报告 0 项漏洞。 |
| Wrangler | `d1 migrations apply DB --local`、管理员 CLI、`deploy --dry-run` 通过。实际 `wrangler dev` 验证 SPA 深链、CSP、认证、API JSON 404。两次触发清理任务后，过期测试记录已清除。D1 导出恢复到独立本地持久目录后查到初始化的管理员记录。 |
| Docker Compose | `config`、构建、健康检查通过。实际 Nginx 入口通过两名邀请码用户的翻译和在线 SQLite 备份测试。本地 fixture 的两次首段约 255、264 ms，下一段分别间隔约 114、109 ms。 |
| Workers 流式计时 | workerd 8 次请求到首段样本，p50 约 232 ms，p95 约 335 ms，包含模拟的 100 ms 分段间隔。浏览器首字符单独绘制、生产负载和第三方网关延迟需补测。 |

## 任务书矩阵

| 编号 | 结论 |
| --- | --- |
| AUTH-01～05 | 本地通过。20 个并发注册争抢单次码时仅一人成功；重复用户名、失效码、会话旋转/撤销、并发重置、禁用、最后管理员、后台权限及跨站请求均有测试。 |
| DATA-01/02 | 本地主要路径通过。覆盖账号隔离、历史 opt-in、主动收藏和取消、清理和 P1 资源。旧版真实浏览器数据迁移和外层 TLS 入口仍需目标环境验证。 |
| MODEL-01～03、SHARE-01/02 | 模拟通过。四协议、New API 路径、用量和结束帧、禁用回退、直接调用权限、普通用户 DTO。在真实模型上核对各家超时、网关列表和模型能力待授权。 |
| SEC-01～03 | 本地覆盖 DTO、哈希、加密、源校验、静态 CSP、出站准入、重定向拒绝、Markdown 与 CSV。未做远端 DNS 运营者、完整浏览器存储审计或第三方服务压测。 |
| SSE-01/02、QUOTA-01 | 本地覆盖 CJK 分包、CRLF、单一流终态、Node 取消、同请求去重、并发额度、Worker 全站额度及 Docker 分段。托管 Workers 断连、外层代理、重启后的现场容量待验证。 |
| UI-01/02、PERF-01 | Playwright 三种浏览器引擎主流程通过。真实 Safari、实际音频设备、真实输入法与读屏组合及生产负载未实测。本地识别结合文字脚本与统计语言检测，短文本或简繁共用字可能返回未知。 |
| OPS-01、CF-01/02/04 | 本地迁移、管理员初始化、导出与恢复、账号持久性、D1 并发和额度通过。远端 Time Travel、跨平台生产切换与旧库回滚待演练。 |
| CF-03/05 | workerd 本地完成四协议、双账户、SSE 与 origin 限制；真实 staging、主密钥实际轮换、远端 CPU/内存与至少一次经授权的真实 API 流未执行。 |
| P1-01 | 本地通过 Action、模型覆盖、术语、词典 API、生词本、私有资源权限和安全 Markdown。单词音标、释义与例句取决于模型生成。 |

## 交付边界

- 保留原语言资源和语言选择能力。新增账号、管理和学习文案以简体中文及英文为主，其余界面语言会对部分新增功能回退到英文。
- 公共模型需要管理员输入自己的上游密钥。管理员连接测试使用模型列表端点，可手工添加没有模型列表的网关模型。
- P1 会话级译文缓存、第三方词典、推理参数细分未启用。默认采用浏览器 TTS，语音来源取决于设备。
- 翻译历史的正文持久化、会话与一次性密码重置已验证本地行为。首屏 JS 已比原版减小，Vite 仍提示主分块超过 500 kB。
- 上述为 P0/P1 基线。P2 增强及其补充测试见下节。
- 生产发布仍需 staging Worker、授权模型和生产反代实测。

操作步骤见 [部署与本地开发](DEPLOYMENT.md)，数据库升级、恢复、回滚与密钥轮换见 [备份与迁移](MIGRATION.md)，接口见 [API、数据与安全](API.md)。

## P2 增强验收

v2.0 第 10 节定义 Phase 4，交付范围为图片 OCR、文档翻译、多模型对照、记忆文章和 LaTeX。任务书的优先级编号截止 P2。此阶段沿用同一个翻译 API、鉴权、模型池、限额和流式协议，两种部署共用实现，无新增数据库迁移。

| 功能 | 实现与核验 |
| --- | --- |
| 图片 OCR | 上传或粘贴 JPG、PNG、WebP，限制文件和像素。同源引擎在浏览器内识别，支持修改结果再翻译。端到端测试使用实际生成的 PNG，核对识别时没有向翻译 API 提交原文件。 |
| 文档翻译 | 支持 UTF-8 TXT/MD、DOCX 与 PDF 文本层。测试覆盖 DOCX 宏拒绝、PDF Worker 加载、可编辑原文、段落顺序、停止后从当前段继续及 UTF-8 导出。 |
| 模型对照 | 选择两个或三个公共模型，各自使用额度、流式输出及停止控制。测试覆盖两个模型结果、单独停止和云端历史关闭。默认单账号并发为 2，选择第三个需要管理员将并发上限提高到 3 或以上。 |
| 记忆文章 | 从生词本手动选词，最多 12 个，按所选模型与语言生成短文并标记 AI 生成。浏览器测试使用固定模拟响应。 |
| LaTeX | Markdown 模式中使用 KaTeX。保留 HTML、远程图片和危险链接限制。测试覆盖公式渲染和原有 Markdown 安全规则。 |

构建修复包括 Tesseract.js 许可证文件名、Nginx 对 PDF Worker 的模块 MIME 类型，以及统一 KaTeX 的直接和传递依赖版本。PDF 和 OCR 大资源按需请求，API 容器从构建依赖中排除这批浏览器库。

| 命令或环境 | P2 回归结果 |
| --- | --- |
| `npm run lint`、`npm run build` | 通过，主分块仍有大于 500 kB 的 Vite 提示。 |
| `npm test`、`npm run test:integration` | 8 项单元测试、5 套集成通过，包括 SQLite 和 workerd/D1。 |
| `npm run test:e2e` | Chromium、Firefox、WebKit 共 15 项通过。新增功能走真实浏览器，AI 使用模拟上游。 |
| `npm audit` | 0 项已报告漏洞。 |
| `wrangler deploy --dry-run`、`wrangler dev --local` | 打包通过，本地 SPA、OCR Worker、训练文件及 PDF Worker 可访问，模块 MIME 类型正确。 |
| `docker compose config --quiet`、`docker compose build`、本地冒烟 | 两个镜像构建成功。Nginx 与 SQLite API 健康，两名邀请码用户分别收到流式结果。实测首段 383/289 ms，后续段间隔 95/115 ms。在线备份通过。Nginx 可提供 OCR 和 PDF Worker，PDF Worker 返回 `text/javascript`。 |

本地预览使用 `npm run preview:local`，默认入口为 [http://localhost:5271/login](http://localhost:5271/login)。账号和路径见 [README](../README.md#本地调试站)，截图为 [双模型对照](screenshots/model-comparison.png)。扫描 PDF 可逐页截图后使用图片 OCR。复杂版式还原、双向回译和真实模型质量对照暂未纳入此阶段。远端 staging、真实 AI 网关、生产反代和计费仍需目标环境验收。
