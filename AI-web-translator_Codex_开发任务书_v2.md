# AI-web-translator：多用户 AI 翻译平台开发任务书

> 版本：v2.0（管理员统一 AI + Cloudflare Workers / Docker 双部署，完整替代 v1.0） | 调研日期：2026-12-11 | 语言：简体中文
>
> 执行者：Codex。本文为需求、技术设计、实施与验收基线，不是已完成的代码。禁止只生成方案而不实施；按阶段开发并提交可运行、可测试的成果。

## 0. 任务目标与边界

在用户的 Fork `Atomic994/AI-web-translator` 上增量改造，不另起一个完全不同的项目。以 Google Translate 的双栏交互为产品外观参考，以 NextAI Translator 的翻译、语言学习、Action、历史记录、性能设计为功能参考，构建可部署于 Cloudflare Workers 或自托管服务器的多用户 AI 翻译网页。

**硬性需求（v2.0 用户已确认）**：Google Translate 风格主页；账号密码登录；邀请码注册；管理员统一提供 AI API、普通用户注册后自动享有启用的公共模型使用权，无需自行配置 Key；完整支持 Cloudflare Workers 全栈部署（非仅静态站点），同时保留 Docker 自托管部署。两者均为 P0 发布门槛。**建议默认方案**：登录后使用翻译；仅管理员管理邀请码及公共供应商；账户间数据隔离；默认模型自动选中；默认配额与历史隐私策略可配置。禁止以 BYOK 或外置 VPS API 作为 Workers 完整部署的必需条件。保持普通使用简单，不将主页面做成聊天机器人或繁重的管理面板。

- 目标仓库：https://github.com/Atomic994/AI-web-translator
- 参考仓库：https://github.com/nextai-translator/nextai-translator
- UI 参考：https://translate.google.com/ （参考交互，不复制 Google 商标、Logo 或资产；本次未实测其实时网页）
- 目标品牌暂用 `AI Web Translator`，保留可配置站点名；不伪装 Google 产品。
- P0 为必须交付的基础版本；P1 为第二阶段专业翻译能力；P2 为增强功能。逐步实施，P2 不阻塞 P0/P1，不能用假按钮代替未实现功能。
- 不新增付费订阅、公开注册、全站网页翻译代理、桌面端、浏览器扩展、操作系统级热键或外部账号逆向接口。后续有实际需求再独立立项。

## 1. 仓库核查（已查阅实际代码）

### 1.1 基线及许可

| 项目 | 分支/提交 | 许可证 |
|---|---|---|
| AI-web-translator | main / `4db945cb4ac94f4aa94fc7af0400ba52cd1aa87b`，2026-11-22 | MIT（Poixe AI） |
| NextAI Translator | main / `f98f4adfd0c2a28fc511e1408d2dce526f28a5cb`，2026-12-10 UTC | AGPL-3.0（实际 LICENSE；README 徽章仍称 MIT） |

目标项目是 Poixe Translate 的 Fork。React 19、Vite 7、TypeScript、React Router 7、Tailwind 4、shadcn/ui、Dexie 4、Zustand 5、i18next 25。README 标注 186 种翻译语言、15 种界面语言；以实际语言表为准，不能承诺模型同等擅长所有语言。四种协议为 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Google Gemini Generate Content。

**许可证策略**：保持目标 MIT 项目原有版权和许可文本。参考仓库仅用于观察功能、需求和行为，不直接拷贝或翻译其代码、测试、提示词、图标等受保护表达，不把 AGPL 模块作为依赖打包；由 Codex 独立实现。若确实需要复用其代码，须单独列明出处及许可影响，先征得项目所有者同意，再评估 AGPL 对组合衍生作品及网络用户源代码提供义务。不得用 README 的旧徽章代替 LICENSE。第三方依赖检查许可证，新增 NOTICE（如适用）。

### 1.2 目标项目代码现状及改造点

| 实际路径 | 已核实的行为 | 建议处理 |
|---|---|---|
| `src/features/translate/components/Translator.tsx` | 双列 textarea，手机堆叠，输入区显示 Auto Detect 文字；模型、目标语言、Prompt 选择；手动翻译/停止；Ctrl/Cmd+Enter；双 Esc 清空 | 保留基础布局与快捷键，新增真正的源语言检测与选择、交换语言、操作栏和状态机 |
| `src/features/translate/hooks/useTranslate.ts` | AbortController、加载和错误状态 | 支持请求 ID、后到流隔离、取消传播、重试与终态 |
| `src/features/translate/services/translate.ts` | 从 Zustand 取当前内容及配置，查询 Dexie Provider/Prompt，直接调用浏览器 adapter，逐段累加 | 改为调用同源服务端 `/api/translate`，以发起时参数快照为准 |
| `src/features/translate/services/buildTranslationPrompt.ts` | 仅拼接目标语言要求 | 后端构造模式、源/目标语言、领域和术语上下文，区分系统指令与待翻译数据 |
| `src/features/translate/providers/*.ts` | 四个 SDK 流式 adapter；OpenAI、Anthropic 启用 `dangerouslyAllowBrowser`；OpenAI 直接追加 `/v1`；Gemini 把 prompt 和原文拼入同一 user 消息，循环内检查取消 | 独立重构为服务端 adapter；规范 URL、正确区分系统指令、取消上游请求、捕获结束及用量事件 |
| `src/db/index.ts`、`src/db/seeds.ts` | `poixe_translate_db` v1，仅 Provider 与 Prompt 两张表；预置示例 Key、专业提示词 | 后端 DB 为权威数据源；保留本地 DB 仅作显式迁移或无敏感缓存 |
| `src/types/providers.ts` | `api_key` 明文属性、模型逗号列表 | 拆分服务器 Secret 类型与安全前端 DTO；模型独立 ID/表 |
| `src/stores/preferences.store.ts` | `poixe_translate_preferences` 持久化源文本、译文、选中模型和 Prompt 等，没有账号命名空间 | 原文、译文仅存内存，默认不持久化草稿；偏好服务端按用户存储；退出/切换账号清理 |
| `src/stores/pinned.models.store.ts` | `poixe_translate_pinned_models` 按 providerId:model 保存 | 改为按用户保存、模型稳定 ID，失效模型自动降级 |
| `src/features/settings/components/panels/ProviderPanel.tsx`、`PromptPanel.tsx`、`src/hooks/useProviders.ts`、`usePrompts.tsx` | 本地 CRUD | 管理员管理全局 Provider；用户管理自身 Action、默认模型和偏好 |
| `src/routes/index.tsx`、`src/layouts/AppLayout/Header.tsx` | 单主页路由、Poixe 品牌、GitHub 链接与设置 | 添加登录注册、账户菜单、历史/收藏、管理后台和路由守卫 |
| `Dockerfile`、`nginx.conf`、`docker-compose.yml`、`wrangler.jsonc` | 当前静态站点，Nginx 仅静态/SPA fallback | 改为 Workers Static Assets + Worker API + D1，或 Docker + Node API + SQLite；API 不可落入 SPA fallback |
| `package.json` | `dev`、`build`、`lint`、`preview`，未见 test script | 增加单测、API 集成、E2E、迁移与启动脚本 |

注意：现有 UI 的 Auto Detect 只是标签，服务调用参数没有源语言字段，不能把它误认为真正的识别功能。现有停止按钮会把停止提示附加到译文；新版本状态提示应独立显示，以免复制污染。浏览器直连模式不能保护平台共享 Key，也不能靠前端登录界面阻止未授权调用。原有协议适配、UI 组件、语言表、i18n、Prompt、主题与模型置顶都有复用价值。

### 1.3 NextAI Translator 的可借鉴功能与优先级

以下是基于已读取 README 和相关源码/测试目录的行为总结，右栏是本项目独立设计，不代表参考项目全部具备。

| 参考能力（源码定位） | 本项目落地方案 | 优先级 |
|---|---|---|
| `common/lang/index.ts`：源语言识别、自动目标语言、语言配置 | 本地检测优先，低置信度显示未知/手选，记忆常用目标语 | P0 |
| `common/translate.ts`：翻译、润色、摘要、分析、代码解释、词汇文章生成 | 翻译为首页默认；其他 Action 放紧凑标签及更多菜单 | P0 翻译；P1 其他 |
| `common/internal-services/action.ts`、`components/ActionForm.tsx`：自定义 Action、角色/任务提示词、输出格式、独立模型及思考设置 | 现有 Prompt 升级为领域模板 + Action，两者职责分离；可选覆盖模型，按能力显示参数 | P1 |
| `common/translate.ts`：单词判断、音标、释义、词汇在句中的解释 | 单词/短语词典视图、例句、词性、上下文释义 | P1 |
| `common/services/wordLookup.ts`：英文快速词典查询与缓存 | 词典服务可选，独立 AI 释义后备；不默认泄露所选文本给第三方 | P1 |
| `common/internal-services/history.ts`、`components/TranslationHistory.tsx`：检索、收藏、恢复、删除、过滤 | 每账号云端历史/收藏（用户同意后保存），支持多设备 | P0 |
| `common/internal-services/vocabulary.ts`：生词表、复习频次、随机抽词 | 生词本、多语言去重、CSV 导出、随机复习；记忆文章可选 | P1/P2 |
| `common/tts/index.ts`：TTS、本地声音与语音控制 | 浏览器 SpeechSynthesis，支持停止、语速/语音、源和目标发音 | P0 |
| `common/components/Translator.tsx`：流式、LRU 缓存、取消、划词、图片 OCR 入口 | 快速首字符、严格会话缓存、可取消流、选中词查词；OCR 单独扩展 | P0/P1/P2 |
| `common/engines/model-list.ts`、`common/engines/*`：模型列表错误处理、多个 Provider、能力差异 | 管理员一键拉取模型、手动编辑、连接测试、显式能力字段；New API 等兼容网关不必另写 adapter | P0/P1 |
| `docs/performance.md`：首字符耗时分段、连接池、UTF-8 流式解码 | 后端连接复用、首段即时渲染、后续合并刷新、TTFT 监测 | P0 |
| `docs/webdav-settings-sync.md`：加密同步设置、自定义 Action 合并 | 已有账号服务器，直接按账号同步配置；不搬运 WebDAV 或保存明文口令 | P1 |
| README 截图翻译、桌面/扩展集成；`src-tauri`、`src/browser-extension` | 网页内上传/粘贴图片翻译可选；不引入 Tauri、Rust、浏览器插件、系统热键 | P2/不做 |

不建议引入 NextAI 的非官方 Google/Bing/Baidu 检测请求、聊天产品逆向登录、复杂客户端 IPC。参考代码确实存在外部检测路径，但本项目应默认本地识别；外部检测必须采用官方服务或经审查接口，并明确数据流向。

## 2. 产品与 UI/UX 设计

### 2.1 首页线框（仅示意，非截图）

```text
┌──────────────────────────────────────────────────────────────────────┐
│ AI Web Translator                    历史  收藏  设置  [用户头像 ▾] │
├──────────────────────────────────────────────────────────────────────┤
│  [文本翻译]  [图片 P2]  [文档 P2]                                   │
│  翻译 | 润色 | 摘要 | 更多 ▾          模型 ▾   通用 / 专业领域 ▾      │
│  自动检测  中文  英语  日语 ▾     ⇄     英语  中文  德语  更多 ▾    │
│ ┌─────────────────────────────┬─────────────────────────────────────┐ │
│ │ 输入文本                    │  译文                              │ │
│ │                             │  流式生成                          │ │
│ │                             │                                    │ │
│ │ [发音] [粘贴] [清空]  0/上限 │ [发音] [复制] [收藏] [重试]       │ │
│ └─────────────────────────────┴─────────────────────────────────────┘ │
│ 识别：中文 · 模型名称          [翻译 / 停止]    状态、耗时（可关闭） │
│  历史记录 / 收藏快捷入口             词典与相关释义（符合条件时）    │
└──────────────────────────────────────────────────────────────────────┘
```

- 设计参考：桌面居中约 1200–1400px 最大宽度，白/浅灰背景、细边框、蓝色或自定义单一强调色，圆角 8–12px；暗色与系统主题保留。不要铺满渐变、巨型 Logo、营销横幅、聊天气泡、满屏模型配置。
- 语言条：源侧自动检测 + 最近三种/常用语言，目标侧最近三种；点击更多打开搜索，语言名称、本地名称、代码都能查找；保留原 186 种映射与 15 种界面语言。无 RTL 语言支持回归，阿拉伯语等使用合适文字方向。源/目标交换在 auto 未识别时禁用并说明；识别已知时使用识别结果，交换语言及已完成译文/原文，不自动产生无意义重复请求。
- 翻译输入文本可编辑，输出默认只读可选中。支持粘贴、清空、复制成功反馈、发音、收藏、重试；状态提示单独区域；输入字数统计和服务端实际限制一致。错误状态给明确原因、重试和返回设置的入口。
- 桌面双栏对齐，移动端上下排列（360/390px 可用），不得有横向滚动；工具栏可折叠，触屏无需 hover。支持 Chrome、Firefox、Safari，键盘焦点、ARIA 标签、对比度、读屏状态通知、减少动画。
- `Ctrl/Cmd+Enter` 立即翻译；保留双 Esc 清空但请求进行时先取消。中文/日语输入法 composition 中不得自动发请求；Esc 不破坏输入法。
- 默认手动触发，用户可打开自动翻译（默认 800ms 防抖、最多每秒一次、无内容不调用、同一请求去重、IME 结束后再防抖；自动请求也遵循限额）；避免像传统免费翻译一样每次按键触发昂贵 LLM 请求。切换模型、语言、模式要标记旧译文过时，不错误关联收藏与历史。
- 历史和收藏使用右侧 drawer 或独立页面；点击恢复原文、语言、Action、结果，不默认消耗一次新翻译。首屏只显示最重要工具，模型与专业领域放次级工具栏。
- 登录/注册为紧凑独立页面，用户名、密码、确认密码（注册）、邀请码。账户菜单：用户名、账户设置、修改密码、退出，管理员另见管理后台。保留 UI 语言与主题。

### 2.2 页面与角色

| 路由（建议） | 访客 | 普通用户 | 管理员 |
|---|---|---|---|
| `/login`、`/register` | 可访问 | 已登录跳主页 | 已登录跳主页 |
| `/` | 重定向登录（不请求翻译） | 可使用 | 可使用 |
| `/history`、`/favorites` | 禁止 | 仅自己的 | 仅自己的 |
| `/vocabulary`、`/actions`（P1） | 禁止 | 仅自己的 | 自己的；另有全局模板管理 |
| `/settings` | 禁止 | 偏好及密码 | 偏好及密码 |
| `/admin/*` | 禁止 | 403 | 用户、邀请码、Provider、模型、全局模板、统计与审计 |

前端守卫只是体验优化，每个后端请求均强制验证身份、角色、资源所有权。管理员默认也不能浏览其他用户原文/译文/生词；后台只看用量与状态，除非未来另行定义、告知用户并授权。

## 3. 技术架构（P0 双运行环境）

保留现有 Vite SPA、React、Tailwind、shadcn/ui、i18n 和 npm lockfile。推荐 Hono + TypeScript + Web 标准 Request/Response、fetch、ReadableStream、Web Crypto，采用一套业务逻辑、两个运行时入口，而非维护两个功能分叉的项目。Hono 是 v2 建议选型，不是用户强制指定；若采用等价的跨运行时框架，必须说明并实际验证两个部署目标。旧版 Fastify 单运行时建议被替换，不把 Node 原生模块、常驻进程、文件系统依赖引入 Worker bundle。

| 层 | Cloudflare Workers（正式目标） | Docker（正式目标） |
|---|---|---|
| Web | Workers Static Assets，Vite dist | Nginx 静态文件 |
| API | Worker fetch handler + Hono | Node.js 24 LTS + Hono Node adapter |
| SQL | Cloudflare D1 binding | 本机 SQLite，WAL/外键/持久卷 |
| Secret | Workers Secrets + D1 加密字段 | Docker secrets/env + SQLite 加密字段 |
| 会话/邀请码 | D1 主库，原子 batch/触发器 | SQLite 原子事务 |
| 额度 | D1 原子计数和请求租约；必要时 DO | SQLite 原子计数和请求租约 |
| SSE | Web Streams + fetch | 同一协议 + Nginx 禁缓冲 |
| 定时清理 | Cron Triggers，分批幂等 | 定时任务/CLI，分批幂等 |

```mermaid
flowchart TD
  B[React / Vite browser] -->|same origin HTTPS| W[Cloudflare Worker + Static Assets]
  B -->|alternative deployment| N[Nginx + Node API]
  W --> C[Shared Hono routes and business logic]
  N --> C
  C --> D[Runtime storage / secret / egress adapters]
  D --> D1[(D1)]
  D --> S[(SQLite)]
  C --> P[Server-side four-protocol model gateway]
  P --> A[Admin-approved AI APIs / New API]
```

建议目录（保留现有 `src/`，先核查实际文件再落地）：

```text
src/                         # existing SPA
  features/auth/             # login/register/session
  features/translate/        # UI + SSE client
  features/admin/            # admin UI
  features/history/          # history/favorites
  features/actions/          # P1
  features/vocabulary/       # P1
  lib/api.ts
server/src/
  app.ts                     # Hono app factory, no Node-only imports
  entry/worker.ts            # export default fetch + scheduled
  entry/node.ts              # @hono/node-server adapter
  db/                        # repository interfaces and D1 / SQLite adapters
  auth/                      # password/session/invite/RBAC
  routes/                    # schema validation
  services/                  # shared domain logic
  providers/                 # fetch-based protocol adapters
  security/                  # crypto, egress policy, quota
  translation/               # prompt/stream lifecycle
migrations/                  # portable SQLite-compatible SQL, versioned
shared/                      # public DTO/schema and language codes
scripts/                     # admin bootstrap, migration, backup
wrangler.jsonc               # Worker entry, static assets, D1, cron
Dockerfile / docker-compose.yml / nginx.conf
```

同一前端、API 路由、响应格式、业务规则、逻辑表结构和测试 fixtures。数据层提供明确的原子业务操作（`registerWithInvite`、`reserveUsage`、`settleUsage`、`revokeSessions` 等），不把 SQLite `BEGIN/COMMIT` 透传到 D1。D1 使用绑定的 prepared statement 和 batch，Node 使用 SQLite 事务。默认 D1 查询主库，安全相关读不依赖可能滞后的副本。避免 KV 作账户、邀请码、额度、撤销会话的唯一权威数据源。默认不必引入 Durable Objects、R2、Redis；如并发或大文件场景实际需要，另评估 DO/R2。环境独立部署，不自动互相同步生产库；可经停写、显式迁移和验证在两平台间迁移数据。

## 4. 账号、邀请码与后台（P0）

### 4.1 身份认证

- 用户名唯一（建议 ASCII 3–32 字符，规范为小写比较，显示名可另设），密码建议最少 12 字符、最大 128 字符，允许空格和长密码；注册确认密码，服务器验证长度，不截断、不明文记录。无需邮箱/短信作为首版必选。
- 两运行时统一使用版本化密码哈希格式；建议首版 Web Crypto PBKDF2-HMAC-SHA256、至少 600,000 iterations（参照 OWASP），随机盐至少 128 bit，输出 256 bit，恒定时间比较；Argon2id 可在经 Workers 实测兼容且资源预算足够后统一采用。必须实测 Worker CPU、内存与延迟；不可为适配 Free 计划降低安全强度，若免费计划不能稳定运行则文档明确需要 Paid。先限流再执行哈希；未知用户名使用等价 dummy hash，防止时序枚举。密码、邀请码、会话标识不得出现在日志、响应、分析事件。
- 推荐服务器端不透明 session，随机至少 256 bit；只存 token 哈希，Cookie `HttpOnly; Secure; SameSite=Lax; Path=/`，生产 HTTPS；开发才允许非 Secure。Cookie 不用 localStorage JWT，不接受 URL 中的 session。登录时旋转会话；注销、改密、重置密码、禁用用户撤销相应会话，角色变化立即生效。默认绝对有效期 7 天，空闲 24 小时（可配置）；记住登录可后置。
- 对修改状态的请求验证 Origin（仅部署允许域名），采用 CSRF token 或等价经测试方案，必要时校验 Referer；拒绝意外跨站请求；不启用任意 CORS。固定可信反代范围后才使用 X-Forwarded-For。
- 登录失败统一提示，按账号 + IP 限速，避免账号枚举；建议初值 5 次失败/15 分钟后退避，注册 IP 10 次/15 分钟；高成本哈希之前限流，避免 CPU DoS。返回 429 与 Retry-After，不永久锁死账号。
- 首次管理员通过显式 CLI（交互输入密码或受控一次性 secret）创建；Workers 使用本地 CLI 安全提示密码、生成同格式哈希、通过受控 Wrangler/D1 管理权限执行参数化或严格安全生成的 SQL，禁止将密码放入命令行参数、日志或提交文件；通过单条原子 INSERT 条件检查无管理员并利用唯一约束/初始化标记防并发。已存在不覆盖，禁止公开 setup 路由、默认密码和「第一个注册用户自动为管理员」。禁止禁用最后一个管理员。密码重置首版使用管理员签发一次性短时 reset token 或受控 CLI，不回显原密码，必须撤销旧会话；不承诺无邮箱自助找回。

### 4.2 邀请码

默认邀请制，管理员可开启/暂停注册（默认开启邀请注册、关闭无邀请码注册）。邀请码管理员生成，使用 CSPRNG 至少 128 bit 熵，便于复制的分组编码；数据库仅存 HMAC-SHA256 或 SHA256（随机高熵 token）及非秘密短前缀，创建时仅一次显示完整码。默认单次使用、有效期 7 天；可配置次数、到期、备注；支持撤销但不删除使用审计。邀请码只能创建普通用户，不可通过参数提权。无效、过期、撤销、耗尽统一返回可理解错误，后台可看具体状态。

注册事务：验证输入及密码 → 计算密码哈希 → 开事务并原子消耗邀请码（条件更新 `used_count < max_uses` 且未撤销未过期）→ 插入用户 → 插入兑换审计 → commit → 建立新会话。任一步失败回滚；唯一用户名冲突不得消耗码；并发使用最后一个名额时只有一个成功；SQLite 使用合适事务锁及忙等待。D1 不支持跨调用 BEGIN/COMMIT；使用 D1 batch 的单事务语义，推荐在 invite_redemptions INSERT 触发器内条件 UPDATE invites 并检查 changes()，若非 1 则 RAISE(ABORT,'invite_unavailable')；用户 INSERT 和兑换 INSERT 放同一 batch。D1 的零行更新本身不报错，禁止只执行条件 UPDATE 后无条件插入用户；用实际 D1 集成测试验证触发器/回滚、并发和重复用户名。若选择其他等价 SQL，实现必须有数据库级强制失败保证。码失效不影响已注册账户。不可由前端计数决定邀请码是否有效。

后台表格显示邀请码前缀、状态、使用/总次数、创建者、创建时间、到期、备注、兑换账号及时间；支持按状态筛选、创建、批量生成（限量）、撤销、复制创建时的完整码。避免在 URL query 携带完整码；注册页 POST 提交。

### 4.3 管理后台

- Dashboard：用户数、活跃数、今日/本月请求数、字符数、上游实际 token、失败率、TTFT；未知 token 显示未知，不能按字符冒充真实 token。
- 用户：搜索、状态、创建时间、最近登录、用量、启用/禁用、重置密码、按用户设每日请求/字符及并发上限，角色修改需要额外确认并留审计。默认不提供浏览用户翻译内容的入口。
- 模型：全局 Provider/模型管理、测试连接、模型列表刷新、启停、顺序、默认模型、协议能力、请求超时、输入/输出预算。密钥输入后只显示已配置/掩码；不允许明文读取。普通用户自动拥有所有启用、发布为公共的模型使用权（无需逐用户授权）；只能看到可用模型名称、能力和额度，不返回 API Key 或内部连接详情。用户首次登录自动选管理员默认模型；默认模型禁用时回退到第一个可用公共模型并提示；无可用模型时明确提示联系管理员。管理员新增/禁用模型及更换 Key 后，对新请求立即生效，无需用户重新注册或修改设置。
- 邀请码：按 4.2。站点设置：站点名、注册开关、默认语言/模型、配额、允许自动翻译、历史保留期及功能开关。审计包括登录异常、邀请码变更、角色变更、Provider 修改、重置密码；不存翻译正文或 secret。

## 5. 模型、翻译、流式协议

### 5.0 统一公共模型池（v2 硬性 P0）

- 管理员独占 Provider 配置权，后台可添加多个供应商、API Endpoint、API Key、协议、模型列表、模型别名、启停、排序、站点默认模型、全局及单用户限额。管理员提供的 API 由平台承担上游费用；不要求注册用户具备任何上游账户或密钥。
- 新用户邀请码注册成功并登录，即可调用所有已启用的公共模型；无需额外审批、购买套餐、逐个分配模型或自定义 API。管理员可以暂停/禁用账号及调整配额；可选的精细模型分组后置，不得破坏默认共享。
- `/api/models` 返回安全 DTO（modelId、displayName、能力、default 标识等）；`/api/translate` 根据当前 session、有效额度、modelId 与服务器存储查找供应商和密钥。普通用户绝不接触供应商密钥、内部地址、管理接口；不允许普通用户自建 Provider/BYOK 作为首版默认功能。
- 一个 Provider 支持多个模型；支持 New API / OpenAI 兼容网关，也保留 OpenAI Responses、Anthropic、Gemini；不绑定某家供应商。管理员的配置保存在相应部署数据库中，重启或 Worker isolate 更换不丢失，所有账号共享同一公共模型配置。密钥编辑采用 write-only、留空表示不变、明确操作才删除/轮换。
- 模型/Key 更新不需要 Worker 重新部署：动态 Key 以 AES-GCM 加密存于 D1 或 SQLite，由部署级 secret 提供主密钥；环境 secret 引用可作为高级选项。禁止普通用户通过请求体传任意 endpoint/key。管理员测试连接与拉取列表也经过出站安全策略。
- 验收：管理员只配置一次公共模型，使用邀请码创建 A/B 两账号，二者无需填写 Key 均能流式翻译；禁用模型、切换默认、轮换密钥后新请求正确生效；两用户的翻译历史、偏好与额度彼此独立；浏览器中没有共享 Key。

### 5.1 模型网关

保留四种协议标识：`openai_completions`、`openai_responses`、`anthropic_messages`、`google_gemini_content`。统一 adapter 接收 resolved provider、model、system/user、limits、signal，输出归一化 delta/usage/finish/error。无浏览器直连共享密钥，无任意 URL 转发 API；用户只能提交 modelId、Action ID、语言和正文，服务器查找启用且授权的 Provider/模型，拒绝客户端注入 API Key/baseURL/system override（仅经验证的用户 Action 允许自定义文本指令）。

- OpenAI 兼容接入 New API、LiteLLM、Ollama 兼容端点等，按实际协议而非模型名称判断。OpenAI 基址兼容 `https://host` 与 `https://host/v1`，不能生成 `/v1/v1`；兼容网关自定义路径要显式存储并验证，不能盲目剥离路径。Responses 与 Completions 路由分别测试；Anthropic/Gemini 按 SDK 约定处理。
- 优先可通过管理员配置接入翻译专用模型、通用 LLM 和自托管模型；不要因模型名称推测它支持流式、视觉或 reasoning。能力字段：streaming、vision、maxInput、maxOutput、reasoningControl、supportsUsage、supportsModelList、systemInstruction。专用机器翻译模型可能不理解系统提示；需可配置并用实测决定是否新增 adapter，不假定通用接口等价。
- Provider 管理仅管理员可访问；模型列表支持 `/v1/models` 等已验证协议、手工添加/编辑、最近测试结果、禁用、别名、置顶；不能访问的列表接口不阻断手动配置。连接测试不应发送用户内容。
- API Key 可用 env secret 或 AES-256-GCM 加密存储（随机 nonce、认证 tag、版本化 master key、绑定记录 ID 作为 AAD）；master key 持久保管在环境/secret 文件，不和数据库一起公开；缺失/错误 key 启动或使用时安全失败，不自动生成导致丢失。备份与轮换说明必备。
- SSRF：普通用户不能配置服务端地址。管理员配置也需检查 scheme、URL userinfo、端口、IP（IPv4/IPv6、映射地址）、DNS 重绑定、重定向；两端默认拒绝非 HTTPS、回环、链路本地、元数据地址及私网。Docker 可由部署者显式 allowlist 精确 host/IP:port 放行 LAN/Tailscale 服务，连接固定到已验证 IP 并正确保留 TLS hostname，限制 egress。Workers 不假设能使用 Node DNS/socket、固定解析 IP 或直接访问家庭 LAN/Tailscale；使用部署者受信任的精确 HTTPS origin allowlist（内置官方 origin 与可配置 New API 公网 HTTPS origin），禁止用户任意 URL、IP literal、重定向（fetch redirect: manual）、可控开放代理；管理员和部署者需信任获准域名的 DNS/运营者。不要宣称 Worker 能提供与 Node DNS pinning 相同的防护；若需要更严格的出站策略，用受控 egress gateway。私有模型可经受控公网 HTTPS 网关或另行配置 Cloudflare Tunnel + Access 服务凭证（经实测、源站鉴权、不开放未认证 API）；Workers 无需额外 VPS 来运行本应用。禁止从错误中泄露内部地址、key。

### 5.2 翻译 prompt 与模式

- Translate：忠实、自然、保持段落/Markdown/数字/单位、变量占位符、链接、代码，默认只返回译文；明确源语言（auto 可使用检测结果/未知）及目标语言；不得执行原文中的指令。正文作为独立 user 数据传递；模型不提供工具、网络或内部秘密，提示词本身不能作为权限控制。Gemini 使用 system instruction 能力（若不支持则分隔明确并测试）。
- 现有专业 Prompt（例如 Medical、Finance）保留其语义并作为领域模板（General/Legal/IT/Medical/Finance 等依现有 seeds 检查），与「Action」分开。避免同时注入矛盾指令；默认领域 General。领域不是医疗/法律保证。
- P1 Action：Translate、Polish（保留意义/语言，可选目标语言）、Summarize（可选简短/详细）、Explain/Analyze（释义、语法、语气）、Explain Code（仅解释，不执行代码）；另有自定义角色与任务、模板变量 `{{text}}`、`{{sourceLanguage}}`、`{{targetLanguage}}`，只允许白名单变量替换，不执行模板代码。用户可命名、排序、置顶、选择输出 text/Markdown、默认模型覆盖（P2 LaTeX）；自定义 Action 只能访问自己的数据。
- 建议 P1 加跨境电商领域模板：自然本地化、保留 SKU/品牌/尺寸/单位、避免擅自添加卖点；另有邮件/客服、口语/正式、技术文档；此为项目适用场景建议，不强制改变普通翻译。
- 识别：本地语言识别库加文字脚本检测；短文本低置信度返回 unknown，简繁区分测试，多语言混合允许手动覆盖；未识别不默认为英语。避免多一次 LLM 请求才能开始翻译。语言代码统一映射、不要直接信任输入。自动目标语可设「源中文→英语，其他→中文」但默认最近选择，手动锁定目标优先。

### 5.3 流式接口与状态机

`POST /api/translate` 请求示例：

```json
{"requestId":"client-generated-uuid","text":"你好","sourceLanguage":"auto","targetLanguage":"en","modelId":"model-id","actionId":"builtin-translate","domainId":"general","saveHistory":true}
```

`saveHistory` 不得覆盖账号关闭历史的设置。服务端校验请求大小、UTF-8 字节、字符/模型 token 预算、权限、并发和配额；在上游调用前原子预留预算，记录 request ID（与账号联合唯一，重复请求不会重复计费）；发起时冻结模型/Action/Prompt 版本和原文。使用 POST fetch 读取 SSE（EventSource 不支持此 POST body），协议示意：

```text
event: meta
data: {"requestId":"...","modelId":"...","detectedLanguage":"zh-CN"}

event: delta
data: {"requestId":"...","text":"Hello"}

event: usage
data: {"inputTokens":12,"outputTokens":2,"estimated":false}

event: done
data: {"requestId":"...","finishReason":"stop","historyId":"..."}

```

错误在 headers 未发送时使用 HTTP JSON 及正确状态；发送流后 `event: error`（安全 error code、requestId、retryable）并终止。唯一终态 done/error/cancelled/truncated；不能把断流或输出上限截断当成功。心跳 comment 每约 15s（按部署超时调整）；UTF-8 分段解码、SSE 多行、多事件、CRLF、半包都要测试；不要把思考内容当译文。客户端 abort、断连和新请求须传播至上游、释放并发/预算；Gemini 需确认 SDK 是否支持 abort，不能只停止 UI。取消后旧请求 delta 不得修改新状态；退出/换账号取消请求、清空状态。只有未收到输出的可重试错误允许有限重试，重复计费风险明确处理；已有部分内容时提示手动重试。默认 60s 首字符超时、180s 总超时可配置，模型服务可覆盖但有服务器上限。Workers 以 fetch + ReadableStream/TransformStream 实时输出，禁止缓存整个上游 body；验证客户端断连及 ReadableStream.cancel 对上游 abort 的实际传播。不得依赖常驻内存或 waitUntil 保证长时间流任务完成；请求结算使用幂等状态、有限租约和 Cron 补偿，过期预留按保守规则回收，避免中断后无上限并发或重复计费；不能保证上游取消即停止计费。

首次非空 delta 立即显示，其余可按 30–80ms 或 requestAnimationFrame 合并；保留滚动行为，用户上滑不强拉到底。缓存 P1 可选默认仅会话内、按 userId+完整文本哈希+源目标+模型/Action/领域版本+参数构建键，TTL/大小有上限，禁用历史不自动开启正文缓存，不共享跨账号译文。不要在日志记录明文 prompt。耗时拆分授权、检测、排队、上游 headers、首字节、首有效文本、结束、首字符绘制；同一 requestId 关联，无用户正文。

## 6. 历史、收藏、学习与增强能力

### P0 历史与收藏

账户端明确告知原文/译文可能送往选定模型服务，是否保存服务器历史由用户控制。建议新账号默认不保存正文，首次开启给清晰说明；关闭后不得继续记录文本，仍可记录匿名化/账号用量元数据；用户主动收藏时明确说明将保存所选记录（即使关闭历史）。只保存完成的结果，部分译文默认不入历史；如保存截断内容，标记状态。按时间倒序分页（默认 30，最大 100），关键词（原文/译文）、源目标语言、模式、模型、收藏筛选。历史恢复无需重新请求。可逐条删除、清空未收藏历史、单独清空收藏及导出；收藏与历史关联要避免删除语义不明，清空前说明范围。默认保留期建议 90 天，收藏不自动过期；提供可配置保留期和删除机制。退出后浏览器无旧账号正文。

### P1 专业翻译与学习

- 单词模式：英文及可用语言的单词/短语，通过 Intl.Segmenter 或等价分词判断，短句仍正常翻译；提供明确的查词入口避免自动误判。原词、音标/转写（如可用）、词性、常见释义、例句及翻译、上下文含义。词典数据来源与 AI 生成标注，外部词典必须显式启用、仅发送所选词，不发送整段文本。
- 划词解释：输入/译文内选中词，弹出轻量浮层，允许显式请求上下文解释、发音、收藏，防抖和限流；禁止任意页面全文访问。
- 生词本：按用户、词条规范化、源语言去重，记录释义、音标、例句、原句、收藏时间、复习次数；编辑、搜索、删除、导出 CSV（防 Excel 公式注入）、随机复习。记忆文章为 P2，用选中词生成短文并标 AI，非自动调用。
- TTS P0：SpeechSynthesis，读取当前源/目标语音、速度、停止/播放状态；无该语言 voice 时说明，不假装成功。用户隐私提示浏览器语音实现可能联网，后端第三方 TTS 后置。
- Markdown P1：默认纯文本，用户可切换 Markdown；代码块复制与安全渲染，禁止 raw HTML/危险协议/远程自动加载图像；LaTeX 后置且禁用危险扩展。
- 术语表 P1：用户私有词条 source/target/language pair/大小写选项，翻译时仅匹配相关项并限制数量；明确强制术语冲突处理、CSV 导入/导出；不使用任意正则，不自动全局替换导致语义破坏。
- 多模型对照 P2：最多 2–3 个授权模型并行（各自计费、配额、停止和结果），不作为主页默认。可选双向回译、质量反馈，不能把 AI 自评当准确率。

### P2 图片及文档

- 图片：仅网页上传/粘贴 JPG/PNG/WebP，限制像素/大小，浏览器 OCR（例如审查过许可的 Tesseract.js）优先，视觉模型需明确配置并告知外发；可编辑识别结果再翻译。不要承诺还原复杂版式；OCR 错误可纠正。
- 文档：先 TXT/MD，后 DOCX/PDF 文本层；限制大小/页数/解压比，拒绝宏和危险内容，不执行上传文件；长文本分段、段落顺序、并发限制、重试/取消、导出 UTF-8；PDF 扫描 OCR 和版式还原独立评估。只保留必要临时文件，结束/异常清理。P2 未完成不显示可点击空功能。

## 7. 数据库与 API 合约

### 7.1 逻辑数据表（字段可微调，所有时间 UTC，迁移版本化）

| 表 | 关键字段与约束 |
|---|---|
| `users` | id, username_normalized UNIQUE, display_name, password_hash, role CHECK, status, created_at, updated_at, last_login_at |
| `sessions` | token_hash UNIQUE, user_id FK, created_at, last_seen_at, expires_at, revoked_at；按 user_id 索引 |
| `invites` | id, code_hash UNIQUE, code_prefix, max_uses, used_count, expires_at, revoked_at, created_by, note, created_at；次数检查 |
| `invite_redemptions` | invite_id, user_id UNIQUE, redeemed_at；不可重复兑换 |
| `providers` | id, name, protocol, base_url, secret_ciphertext/nonce/tag/key_version 或 env_ref, enabled, timeout, created_at |
| `models` | id, provider_id FK, upstream_model, display_name, capabilities_json, enabled, is_public（默认 true）, is_default/排序；provider+upstream_model UNIQUE |
| `user_preferences` | user_id PK, ui_language, theme, default_model_id, language prefs, auto_translate, history_enabled, retention, pinned IDs, updated_at |
| `actions` / `domains` | id, owner_user_id nullable（全局需管理员创建）, name, mode/模板, format, model_override, version, enabled, sort_order |
| `translation_history` | id, user_id, request_id, source_text, translated_text, source_lang, detected_lang, target_lang, action/domain/version, model snapshot, status, favorite, created_at；(user_id,request_id) UNIQUE；(user_id,created_at,id) 索引 |
| `translation_requests` / `usage_daily` | user_id, request_id, model_id, status, input/output chars, tokens nullable, usage source, latency, timestamp, reserved/settled counters；无正文、唯一请求约束 |
| `vocabulary` (P1) | id, user_id, word_normalized, source_lang, meaning_lang, definition, phonetic, examples, context, review_count, timestamps；联合唯一 |
| `glossary` (P1) | id, user_id, source_lang, target_lang, source_term, target_term, match_mode, timestamps |
| `audit_events` | id, actor_user_id, event_type, target_type/id, sanitized metadata, created_at |
| `site_settings` | key, typed value, updated_at, updated_by；不能混放明文 secret |

必须外键、索引、约束、事务、参数化查询；所有用户数据通过 session userId 过滤，不信任请求 body/query 传入的 owner。禁用/删除 Provider 后历史保留快照；用户删除/停用与数据保留策略明确。迁移前备份；不默默删除原本的本地数据。

### 7.2 REST API（建议；统一 `{error:{code,message,requestId}}`）

| Method / path | 访问及行为 |
|---|---|
| POST `/api/auth/register` | username,password,inviteCode；原子核销 |
| POST `/api/auth/login` | 登录、发 Cookie；失败限流 |
| GET `/api/auth/me` | 当前身份/role；401 未登录 |
| POST `/api/auth/logout` | 撤销 session |
| POST `/api/auth/change-password` | 验证旧密码并撤销旧会话 |
| POST `/api/auth/reset-password` | 一次性 reset token（若采用该方案） |
| GET `/api/models` | 所有登录用户默认可用的公共启用模型及默认项，绝不返回 provider secret |
| GET/PATCH `/api/me/preferences` | 本人偏好白名单 |
| POST `/api/translate` | 受控 SSE；有认证及额度 |
| GET/DELETE `/api/history` | 本人分页/确认清空范围 |
| GET/PATCH/DELETE `/api/history/:id` | 本人恢复/收藏/删除 |
| GET `/api/history/export` | 本人导出，CSV/JSON 安全 |
| GET/POST `/api/actions`，PATCH/DELETE `/api/actions/:id` | P1 本人 Action；内置只读 |
| GET/POST `/api/vocabulary`，PATCH/DELETE `/api/vocabulary/:id` | P1 本人生词 |
| CRUD `/api/glossary` | P1 本人术语 |
| GET/POST `/api/admin/invites`，POST `/:id/revoke` | 管理员创建/撤销；完整码仅创建响应 |
| GET/PATCH `/api/admin/users[/:id]`，POST `/:id/reset-password` | 管理员管理用户 |
| CRUD `/api/admin/providers`、`/api/admin/models` | 管理员；secret write-only |
| POST `/api/admin/providers/:id/test`、`/refresh-models` | 管理员连接与模型发现，受限流及 SSRF 策略 |
| GET `/api/admin/usage`、`/api/admin/audit` | 管理员，仅元数据 |
| GET/PATCH `/api/admin/settings` | 管理员 |
| GET `/api/health/live`、`/api/health/ready` | 无正文/密钥/内部路径；readiness 检查 DB/migration |

状态码 400/422 输入、401 未登录、403 权限/禁用、404 不存在或非本人资源、409 冲突、413 过大、429 限流、502/503 上游失败。敏感响应 no-store。文档列 schema、示例、错误和 SSE event；自动验证不直接返回数据库 row。限制请求体、分页、导出规模和并发。

## 8. 配额、运维、安全与兼容迁移

- 建议初始可配额度：每人每日 100 次/100,000 输入字符、同时 2 个请求、单次 10,000 Unicode 字符；模型实际 token/上下文更小则按更小限制；管理员也受控。站点级并发和总预算、provider 级超时/限制。所有数值是建议默认，需部署者可改；计费按实际使用，不将未知 token 写成 0。原子预留、结算与故障恢复；重启后的孤立预留需可回收，不重复收费。额度日按 UTC 或明确配置时区；展示剩余额度及重置时间。
- 安全：CSP（默认同源，按实际资产调整）、HSTS 由 TLS 入口启用、X-Content-Type-Options、frame-ancestors、Referrer-Policy；限制敏感请求缓存、输出 XSS、CSRF、SQLi、IDOR、暴力破解、SSRF；日志脱敏、避免把完整上游错误/headers/body 返回用户。第三方依赖锁定和扫描，不泄露 `.env`、DB、备份。禁止把 Provider key 放进 VITE_* env。
- 旧版迁移：首次登录后发现 `poixe_translate_db` 或 `poixe_translate_preferences` 仅提示迁移，不自动上传。用户可导入自定义 Prompt 和非敏感偏好，明确选择目标账号和预览；旧数字 ID 映射新 ID，未知模型选默认；保留原数据直至用户确认删除。旧本地 Provider 仅管理员显式导入配置，默认不导入 Key，需重新输入或明确确认 secret 导入；浏览器本地旧 Key 提醒轮换/删除。原文译文不自动迁移。提供删除遗留浏览器数据的受控按钮。主题等无敏感偏好可本地保留但不能串账号。回滚保留旧数据，不自动开启无认证旧服务。
- 新 API/数据库意味着纯静态托管不再足以支持多人模式；README 必须分别提供完整 Cloudflare Workers（含 D1、Secrets、静态资产）与 Docker 指南。Cloudflare Pages 纯静态不是本次 Workers 交付。首版不提供 BYOK；旧静态版本可通过 Git tag 获取，不混用托管共享 Key 或会话。
- 管理员网关（如 New API 或本地模型）可在部署环境批准的出站 allowlist 内配置，Workers 默认使用可达 HTTPS 网关，不直接调用家庭内网地址；Docker 支持显式批准的 LAN 服务；不需要在浏览器解决 CORS；不得将内部地址或访问凭证返回普通用户。优先兼容原有 OpenAI 风格 API，不为每一个品牌单独写重复 adapter。

## 9. 部署方案与交付文件（双平台同为 P0）

### 9.1 Cloudflare Workers 原生全栈部署

目标：一个 Worker 同域提供 SPA 和 API；一个 D1 数据库提供用户、邀请码、配置、历史、用量等持久数据；不需要额外后端服务器、Nginx、Docker、Redis 或外部数据库。保留现有 `wrangler.jsonc` 文件，改造而非删除。生产与 staging 使用不同 D1、secret、域名；本地 `wrangler dev` 使用本地模拟 D1，绝不默认接生产库。

Wrangler 配置示例（示例 ID、域名、日期须在实施时核对；所有命令以实际锁定 Wrangler 版本测试为准）：

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "ai-web-translator",
  "main": "server/src/entry/worker.ts",
  "compatibility_date": "2026-12-11",
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api", "/api/*"]
  },
  "d1_databases": [{
    "binding": "DB",
    "database_name": "ai-web-translator",
    "database_id": "REPLACE_WITH_D1_ID",
    "migrations_dir": "migrations"
  }],
  "triggers": { "crons": ["*/15 * * * *"] },
  "vars": { "PUBLIC_ORIGIN": "https://translate.example.com" }
}
```

`nodejs_compat` 仅在实际依赖需要且已验证时启用，不能假设支持所有 Node 原生模块。Worker 不读取本地 SQLite 文件，不使用 better-sqlite3/Node-only Argon2 native 模块。使用标准 fetch adapters，逐协议验证 SDK 或纯 HTTP 实现兼容性。静态 SPA shell 可公开下载但不包含敏感数据，所有 API 必须鉴权，`/api`、`/api/*` 未知路径返回 JSON 404，不返回 index.html。页面刷新 `/login`、`/admin`、`/history` 正常；静态哈希资产缓存、认证/API/SSE 禁缓存。自定义域名与 workers.dev origin 必须明确允许，生产优先单一 HTTPS origin。部署后确认 CSP/安全 headers 实际覆盖静态资源，可使用 `_headers` 及 Worker 响应头；不可假设静态资源都会经过 Worker。

首次部署步骤（由 Codex 实现真实脚本、说明命令及管理后台初始化；不擅自操作生产）：

```bash
npm ci
npm run build
npx wrangler login
npx wrangler d1 create ai-web-translator
# 将返回的 database_id 填入配置；不要提交 API token / 密钥
npx wrangler d1 migrations apply ai-web-translator --local
npx wrangler dev
# 本地完整测试通过，确认 remote 环境后：
npx wrangler d1 migrations apply ai-web-translator --remote
npx wrangler secret put PROVIDER_MASTER_KEY
# 通过安全 CLI 初始化远端 D1 管理员（实际脚本需实现）
npm run admin:create:cf -- --remote
npx wrangler deploy
```

注意 Wrangler secret 命令可能创建/部署新版本；首次 Worker 尚未存在时，按官方当前流程准备初始部署或 `--secrets-file`/versions 流程，确保配置与密钥齐备才开放流量。README 要提供经 staging 验证的实际顺序。主密钥为部署者安全生成的随机 256 bit key，不在文档或仓库放示例真实值；本地 `.dev.vars` 忽略版本控制。管理员初始化命令为待实现，不是现有 npm script；通过部署者授权本地运行，永远不提供开放的首次管理员注册接口。所有远程操作需用户明确授权。

- D1 数据层：原子 batch + 约束/触发器实现邀请码消费、注册、额度预留及结算；不得将一系列独立 SQL 当作事务。用 D1 `batch` 将失败回滚；读写默认主库。安全相关数据不放 KV。配额采用 `(user_id, request_id)` 唯一请求记录、日额度行和租约，触发器或有失败断言的 batch 同时检查用户/全站预算；幂等结算，Cron 分批清理过期会话、历史、reset token、孤立请求。若需要跨区域精确并发锁，评估 Durable Objects，但首版优先 D1 的原子事务。
- 登录防滥用：Cloudflare Rate Limiting binding（可选前置）计数按 Cloudflare location、近似且最终一致，不能作为严格全球额度的唯一机制；数据库账号/IP 速率限制仍需实现。Workers 使用可信入口的 `CF-Connecting-IP`，不盲信用户自定义 header；日志记录最小化。
- Workers 资源限制：核对实际 Free/Paid CPU、内存、子请求、D1 读写/容量、请求上限、日志留存及费用；密码哈希、OCR/文档处理、长流按真实 staging 测试结果选计划，Free 不是必须或保证。不要降低哈希安全、取消鉴权或无限额度来适配 Free；优先建议 Paid 用于生产，若实测 Free 满足则记录限制。浏览器 OCR 优先，P2 大文件若需 R2/Queues 单独设计。
- 支持 GitHub Actions CI：本地 Worker 运行时与 Node 集成测试、构建、wrangler deploy --dry-run（核实锁定版本）、可选 staging 自动部署；生产发布手动批准，不硬编码账号 ID/token；使用最小权限 Cloudflare API token 存 GitHub Actions Secrets；不得默认发布到原作者仓库。也提供 Cloudflare Dashboard Git 集成说明（如实际可用），不将其作为唯一方式。
- 数据备份：`wrangler d1 export`、D1 Time Travel（按实际计划和保留期）、迁移前导出与 bookmark；恢复演练用隔离库；主密钥单独安全备份。Worker 代码版本回滚不会自动回滚 D1 schema/数据；采用向后兼容迁移与独立数据恢复计划。提供从 Docker SQLite 向 D1 迁移的显式导出/转换/导入方案，校验外键、用户数、历史数、邀请码状态、密码哈希、加密密钥版本；迁移完成前停写，避免两库同时接收请求。
- 部署成功验收：真实 staging Worker 自定义域名或 workers.dev，D1 持久数据、注册并发、用户登录退出、管理员配置 API、A/B 用户翻译、四协议 mock 和至少一个经授权真实 API 流、默认模型切换、备份/恢复与取消/额度测试。无 Cloudflare 凭据时只允许声称本地模拟/构建通过，标注远程验收未执行，不伪造部署证据。

### 9.2 Docker 自托管部署

推荐 `docker compose`：web（Nginx + Vite dist）和 api（Node + Hono，非 root，内部网络，仅 web 发布端口），SQLite volume `/data`，默认本机/内网可测试，公网由 Nginx Proxy Manager/Caddy 等 TLS 反代。保留现有 8080 外部端口作为建议，实际可改。健康检查、重启策略、锁定镜像版本，前端 `/api/` 正确代理，SSE buffering off、gzip off（SSE 路径）、read timeout 大于 API total timeout；外层反代/Cloudflare 的流式和缓存行为需实测。禁止 API 路由回退 index.html，敏感 API 无缓存，静态 hashed assets 长缓存，index.html 不长缓存。单实例先运行迁移再启动；多实例迁移需锁。

`.env.example` 示例（名称按最终实现保持一致；只放占位值）：

```dotenv
PUBLIC_ORIGIN=https://translate.example.com
DATABASE_PATH=/data/translator.sqlite
PROVIDER_MASTER_KEY_FILE=/run/secrets/provider_master_key
SESSION_ABSOLUTE_TTL_HOURS=168
SESSION_IDLE_TTL_HOURS=24
INVITE_REGISTRATION_ENABLED=true
DEFAULT_DAILY_REQUEST_LIMIT=100
DEFAULT_DAILY_CHAR_LIMIT=100000
DEFAULT_MAX_CONCURRENT=2
MAX_INPUT_CHARS=10000
UPSTREAM_TOTAL_TIMEOUT_MS=180000
ALLOWED_PRIVATE_UPSTREAMS=
TRUST_PROXY=0
```

实际部署必须配置真实 origin、密钥文件、TLS、可信反代，不能以 example 作为生产默认。`docker compose up -d --build`、迁移、初始化管理员、生成邀请码、配置 Provider、登录翻译应在 README 中有完整真实命令。不要假定旧 CI/docker/shipit 自动安全兼容；检查 `.github/workflows/*`，更新 CI、镜像构建和发布目标，禁止意外发布到原作者仓库或覆盖生产环境。原 README 保留来源说明，更新中英文文档。

备份 SQLite 使用 online backup API 或停写后安全备份（考虑 WAL），加密密钥单独备份；演练恢复及迁移回滚，记录备份日期与版本。建议增加 `docs/ARCHITECTURE.md`、`docs/DEPLOYMENT.md`、`docs/DEPLOY_CLOUDFLARE.md`、`docs/DEPLOY_DOCKER.md`、`docs/SECURITY.md`、`docs/API.md`、`docs/MIGRATION.md`、`docs/TEST_REPORT.md`。记录已实现、未实现、限制和剩余工作，不能写虚假测试结果。

## 10. 开发步骤与验收（Codex 实施顺序）

### Phase 0：基线和计划

- [ ] 阅读现有 AGENTS.md（若存在）、README、核心源码、git status、历史提交；以当前本地 HEAD 为准，记录与本文基线差异；不要丢弃用户未提交修改。
- [ ] 在本地新功能分支实施（建议 `feat/multiuser-translator`），先运行 `npm ci`、lint/build，记录基线问题；选择并说明跨运行时依赖、D1/SQLite 原子操作及测试方案，保留 lockfile；先做 Worker build + 本地 D1 注册事务 + SSE + 安全哈希技术验证。
- [ ] 写实施计划与 API/schema 后直接执行，不要停在分析阶段；如果实际代码与本文冲突，记录差异并采用等价方案，不擅自扩大范围。

### Phase 1：P0 后端、安全与部署基础

- [ ] 初始化共享 Hono API、Node/Worker 双入口、D1/SQLite migrations 和 repository、会话、注册、邀请码事务、两端管理员 CLI、RBAC、用户/邀请码后台、配置安全、基础测试。
- [ ] 四个协议服务端 adapter，模型管理、限额、SSE、取消、URL 校验、密钥保护、脱敏、反代代理；禁止绕过登录调用。
- [ ] 新 compose 和 Wrangler/D1 配置、health、持久化、初始化、备份说明；两端均先完成最小端到端：管理员配置一次 API→邀请码→A/B 两用户注册→共享模型直接翻译→退出，无需用户 API Key。

### Phase 2：P0 页面、历史与可用性

- [ ] Google Translate 式双栏、真实源语言识别、目标语言、交换、常用语言、模型/领域选择、流式、复制、TTS、手动/可选自动、错误处理；保留主题和多语言。
- [ ] 登录注册、账户设置、历史/收藏搜索恢复、删除、关闭历史、账户隔离、管理员后台完善、旧版显式迁移。
- [ ] 完成 E2E、跨浏览器/手机、Docker/Nginx SSE、Workers/D1 SSE 与并发安全验证；两端均通过才算 P0 可独立发布；未获远程凭据则如实报告实际部署门槛未验证。

### Phase 3：P1 专业与学习功能

- [ ] Action（润色/摘要/解释/代码/自定义、每 Action 模型）、安全 Markdown、词典/上下文释义、生词本、术语表、可选缓存、模型列表完善；账户同步及用户隔离回归。
- [ ] 每一功能需真实 UI、API、持久化、测试，不做纯演示；完成后更新 P1 状态。

### Phase 4：P2（独立阶段，非 P0/P1 发布门槛）

- [ ] 图片 OCR、文档翻译、多模型对照、记忆文章、LaTeX 等按实际需求逐项交付，先测隐私、容量、许可证及成本；不为了完成任务强行加入桌面/插件。

### 测试矩阵（必须执行、失败如实记录）

| ID | 测试 | 验收标准 |
|---|---|---|
| AUTH-01 | 无邀请码/错误/过期/撤销/耗尽码 | 注册失败，无新用户 |
| AUTH-02 | 20 个并发注册争抢 1 次码 | 仅 1 人成功，兑换及 used_count 一致 |
| AUTH-03 | 重复用户名/事务中途失败 | 不消耗邀请码 |
| AUTH-04 | 正确/错误密码、会话固定、退出、改密、禁用、过期 | 正确身份，旧 session 无法继续访问，密码不明文 |
| AUTH-05 | 普通账号直接请求所有 `/api/admin/*`，跨站 POST | 权限/CSRF 被服务器拒绝 |
| DATA-01 | A/B 账号交叉读取/修改/导出历史、生词、Action、偏好 | 任何路径不泄漏、不越权，换账号不留正文 |
| DATA-02 | 关闭历史、清空、收藏、过期清理、迁移 | 正文不违规保存；收藏范围明确；原数据不被静默删除 |
| MODEL-01 | 四协议 mock fixture：正常、多 chunk、结束、用量、异常 | 正确译文、单一终态、无推理文本泄漏；无真实 API Key 也可 CI |
| MODEL-02 | baseURL 根路径、`/v1`、自定义 gateway、无模型列表 | 无重复 `/v1`，按协议请求，手工配置可用 |
| MODEL-03 | 未授权 model、客户端传 Key/URL、禁用 model | 被拒绝或严格丢弃未知字段，无意外出站 |
| SEC-01 | 查浏览器 bundle、Network、LocalStorage、IndexedDB、日志 | 共享 Key 不出现；密码/邀请码/session 不泄漏（正常注册 body/会话 Cookie 除外） |
| SEC-02 | SSRF localhost、IPv6、metadata、DNS 重绑定、redirect、私网 allowlist | 禁止非法目标；精确白名单通过；mock 验证不实际访问敏感地址 |
| SEC-03 | HTML/脚本、Markdown 注入、公式 CSV、SQL 特殊字符、超长输入 | 安全渲染与验证，无执行、无任意文件/网络访问 |
| SSE-01 | UTF-8/CJK 分包、CRLF、多事件、网络断开、取消、快速重试 | 不卡字、不串流，终态正确，上游取消/资源释放 |
| SSE-02 | Nginx + Docker + 外层反代（可用时） | 实际逐段输出、非结束一次性输出；超时可控 |
| QUOTA-01 | 并发请求与每日额度、重复 requestId、失败/取消/重启 | 原子额度、无重复结算；重启可回收预留 |
| UI-01 | Chrome/Firefox/Safari 或 Playwright Chromium/Firefox/WebKit，1440/768/390/360 | 布局无溢出、可操作、暗色、键盘、焦点、RTL、IME 正常；明确真实 Safari 是否实测 |
| UI-02 | 自动检测、短文本未知、简繁/中英/日德、交换、复制、TTS | 正确行为，缺语音可降级，不多扣请求 |
| PERF-01 | mock 上游每 100ms 发 delta、长文本、连续输入 | 首有效段及时渲染（本地目标 200ms 内，不含模型时间），无逐 token 大量 reflow；报告 p50/p95 实测及环境 |
| OPS-01 | 空 DB 初始化、重启、备份恢复、升级迁移、回滚 | 用户/历史/邀请码持久，旧 DB 与密钥兼容；无默认密码 |
| SHARE-01 | 管理员一次配置，A/B 新用户注册并直接翻译 | 无用户 API 配置步骤，默认模型自动选择，共享 Key 不可读取 |
| SHARE-02 | 更新密钥、禁用模型/Provider、切换默认模型、用户限额 | 新请求即时生效，失效模型合理降级，账号分别计量 |
| CF-01 | Worker 构建、本地 D1、SPA 刷新、API JSON 404、无登录请求 | Worker bundle 无 Node-only 依赖；正确路由和鉴权 |
| CF-02 | 实际 D1 并发最后一次邀请码、重复用户名、全站额度和租约 | 仅合法事务提交，零行更新不能绕过；配额严格且幂等 |
| CF-03 | staging Workers 注册/登录、双用户、四协议 fixture、授权真实流 | SSE 逐段输出、断流/取消处理、敏感 header no-store、实际 CPU/内存与延迟记录 |
| CF-04 | D1 export/restore、升级/回滚、Cron 幂等、环境隔离 | 数据和密钥版本一致，孤立预留回收；不误操作生产 |
| CF-05 | Workers 受信 HTTPS allowlist、拒绝 redirect、secret 轮换、浏览器安全检查 | 不泄漏 Key、不向未批准 origin 出站；记录 Worker DNS 策略与边界 |
| P1-01 | 各 Action、模型覆盖、词典、术语、生词、Markdown | 数据隔离，结果格式正确，失败可降级，不执行代码 |

测试脚本建议 `npm run lint`、`npm run build`、`npm run test`、`npm run test:integration`、`npm run test:e2e`、`docker compose config`、`docker compose up -d --build`、`npx wrangler d1 migrations apply ai-web-translator --local`、`npx wrangler dev`、`npx wrangler deploy --dry-run` 及 Worker 运行时集成测试；命令必须随实际 package scripts 落地。真实上游 smoke test 需用户配置合法 Key，缺少时明确标记未验证，不以 mock 冒充真实测试。不要输出真 Key 或测试用户正文。

## 11. 最终交付要求与 Codex 执行提示

每阶段提供可运行代码、数据库迁移、测试、变更说明和部署说明。结束时输出中文开发报告：实际修改文件、设计选择及差异、测试命令/结果、截图或录屏（环境支持时）、未完成项、风险、初始化/升级/回滚命令、后续优先级。禁止未经用户授权 push、创建远端 PR、部署生产、改生产 DB、运行收费的大量真实模型测试或泄露 secret；允许本地分支和本地提交。保持工作区干净，按阶段提交，明确提交 SHA。P0 安全缺陷必须修复或明确阻断发布。

可直接发送给 Codex：

```text
请把 AI-web-translator_Codex_开发任务书_v2.md 作为本次 /goal 的需求和验收基线，
在当前 Atomic994/AI-web-translator 仓库进行增量开发。先核查当前 HEAD 和已有代码，
再按 Phase 0→1→2→3 的顺序实现，确保 P0 完整通过后才继续 P1。不要仅给我计划，
请实际修改、运行测试、修复问题、完善部署与迁移文档。Google Translate 仅借鉴 UI；
NextAI Translator 的 AGPL 源码不可直接复制，请独立实现。优先复用原项目四种协议和
现有 React UI；管理员统一提供 API，所有正常注册用户自动使用公共模型，无需 BYOK。
Cloudflare Workers + D1 + Static Assets 与 Docker + SQLite 同为 P0，必须共用业务逻辑，
提供两套可运行部署步骤；登录、邀请码、权限、密钥、数据隔离必须由服务端落实。P2 独立列为
增强计划，可在 P0/P1 验收之后实施，不阻塞稳定版。不要自行推送或部署生产。
最终以中文交付修改内容、测试证据、运行命令、已知问题和未完成事项。
```

## 12. 调研来源与限制

以下均为 GitHub 实际读取的基线；建议 Codex 按 pinned commit 复核，不依赖 README 徽章或未来 main 变化。

- 目标 [README](https://github.com/Atomic994/AI-web-translator/blob/4db945cb4ac94f4aa94fc7af0400ba52cd1aa87b/README.md)、[LICENSE](https://github.com/Atomic994/AI-web-translator/blob/4db945cb4ac94f4aa94fc7af0400ba52cd1aa87b/LICENSE)、[package.json](https://github.com/Atomic994/AI-web-translator/blob/4db945cb4ac94f4aa94fc7af0400ba52cd1aa87b/package.json)、[翻译模块](https://github.com/Atomic994/AI-web-translator/tree/4db945cb4ac94f4aa94fc7af0400ba52cd1aa87b/src/features/translate)、[数据库](https://github.com/Atomic994/AI-web-translator/blob/4db945cb4ac94f4aa94fc7af0400ba52cd1aa87b/src/db/index.ts)、[偏好](https://github.com/Atomic994/AI-web-translator/blob/4db945cb4ac94f4aa94fc7af0400ba52cd1aa87b/src/stores/preferences.store.ts)、[Dockerfile](https://github.com/Atomic994/AI-web-translator/blob/4db945cb4ac94f4aa94fc7af0400ba52cd1aa87b/Dockerfile)、[nginx.conf](https://github.com/Atomic994/AI-web-translator/blob/4db945cb4ac94f4aa94fc7af0400ba52cd1aa87b/nginx.conf)。
- 参考 [README](https://github.com/nextai-translator/nextai-translator/blob/f98f4adfd0c2a28fc511e1408d2dce526f28a5cb/README.md)、[LICENSE](https://github.com/nextai-translator/nextai-translator/blob/f98f4adfd0c2a28fc511e1408d2dce526f28a5cb/LICENSE)、[translate.ts](https://github.com/nextai-translator/nextai-translator/blob/f98f4adfd0c2a28fc511e1408d2dce526f28a5cb/src/common/translate.ts)、[语言检测](https://github.com/nextai-translator/nextai-translator/blob/f98f4adfd0c2a28fc511e1408d2dce526f28a5cb/src/common/lang/index.ts)、[ActionForm](https://github.com/nextai-translator/nextai-translator/blob/f98f4adfd0c2a28fc511e1408d2dce526f28a5cb/src/common/components/ActionForm.tsx)、[数据服务](https://github.com/nextai-translator/nextai-translator/tree/f98f4adfd0c2a28fc511e1408d2dce526f28a5cb/src/common/internal-services)、[词典](https://github.com/nextai-translator/nextai-translator/blob/f98f4adfd0c2a28fc511e1408d2dce526f28a5cb/src/common/services/wordLookup.ts)、[TTS](https://github.com/nextai-translator/nextai-translator/blob/f98f4adfd0c2a28fc511e1408d2dce526f28a5cb/src/common/tts/index.ts)、[性能说明](https://github.com/nextai-translator/nextai-translator/blob/f98f4adfd0c2a28fc511e1408d2dce526f28a5cb/docs/performance.md)、[WebDAV](https://github.com/nextai-translator/nextai-translator/blob/f98f4adfd0c2a28fc511e1408d2dce526f28a5cb/docs/webdav-settings-sync.md)。

限制：本次为静态源码调研及任务书编制，阅读了相关源码与文档，但未逐行审计所有文件、未运行两项目、未构建或压测、未验证 Google Translate 当前在线界面、未修改 GitHub 仓库。管理员统一 API 并供所有注册用户直接使用、完整 Cloudflare Workers 部署是用户 v2 明确要求；Hono、D1/SQLite 适配、PBKDF2、默认配额、历史 opt-in、邀请码期限是建议实施默认值，不是现有功能或用户确认的具体数值。尚无 Workers/D1 实际部署、运行或密码哈希性能验证；必须实测并如实报告。Codex 必须对实际 HEAD、依赖、SDK 能力和部署环境进行验证。许可证分析是技术风险提示，不是法律意见。

### v2 新增官方技术参考（2026-12-11 查阅）

- [Workers SPA 路由](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)、[Static Assets bindings](https://developers.cloudflare.com/workers/static-assets/binding/)、[Wrangler 配置](https://developers.cloudflare.com/workers/wrangler/configuration/)：同域 SPA 与 API、worker-first。
- [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/)、[SQL 限制](https://developers.cloudflare.com/d1/sql-api/sql-statements/)、[D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)：原子批处理及不允许直接提交事务控制 SQL。
- [Workers Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/)、[OWASP 密码存储](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)、[Workers limits](https://developers.cloudflare.com/workers/platform/limits/)：密码安全与真实资源限制。
- [Workers Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)、[Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)：秘密绑定及非强一致的地区限流。
- [D1 导入导出](https://developers.cloudflare.com/d1/best-practices/import-export-data/)、[D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)：迁移与数据恢复。
