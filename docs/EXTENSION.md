# 译桌网页翻译扩展（0.6.8）

译桌网页翻译扩展让已配对的译桌服务器用户在当前网页中翻译手动输入、选区和正文，并把 PDF 用户引导到网站的本地 PDF 工作台。扩展只支持已部署并启用扩展功能的 **Server 路线**（Docker+SQLite 或 Workers+D1）；Local 个人版不可配对。扩展版本 `0.6.8` 与服务器 `0.6.8` 配套使用，核心接口仍兼容较早版本的服务器，能力不足时降级并提示。

## 功能概览

| 能力 | 行为与边界 |
| --- | --- |
| 手动输入翻译 | 弹窗「输入翻译」页签。输入/粘贴文字后由用户点击发送或按 `Ctrl/⌘ + Enter`；不会在按键或粘贴时自动发送。运行中可停止、复制、清空；关闭弹窗不会取消后台任务，重开弹窗可恢复进度，浏览器重启后清空。 |
| 划词与右键 | 右键菜单「用译桌翻译」或快捷键翻译当前选区。翻译面板可复制、停止、打开译桌。 |
| 可选的划词浮窗按钮 | 需在每个标签页显式勾选开启；仅对当前标签页生效，切换页面、域名或标签后不自动沿用。只选中文字不会发送请求，点击翻译按钮才发送所选词句。 |
| 查词与上下文 | 选区支持「查词」，可在服务端支持能力时附带当前原句。附带原句默认关闭且需在面板中单独确认；查词或保存生词本都只发送用户确认的文本。 |
| 保存生词本 | 服务器 `0.6.6` 及以上支持把查词结果保存到账号生词本，可选择是否附带原句；旧服务器隐藏入口并提示升级，不发起不兼容请求。 |
| 私人术语表 | 服务器在账号级术语表启用时按目标语言、源语言和原文选择性注入翻译，不把完整术语表发入扩展或页面脚本。 |
| 正文逐段双语 | 在弹窗「当前页」开启「翻译正文」，滚动时按需加载靠近视口的段落；支持停止/继续、失败段重试、恢复原文。正文支持原文、双语、译文三种显示模式，切换只读当前结果，不发新请求。 |
| 站点偏好 | 可按规范化 origin 保存目标语言、显示模式、禁用划词按钮；不包含路径、标题、时间或内容。站点偏好只作为默认行为，不会自动触发整页翻译。 |
| 快捷键 | 默认 `Alt+Shift+T` 翻译选区、`Alt+Shift+A` 开关正文模式；若与浏览器或其他扩展冲突未分配，可右键菜单或弹窗操作，也可在浏览器扩展快捷键页调整。 |
| PDF 翻译入口 | 弹窗提供固定「PDF 翻译…」入口，只打开已配对实例的 `/document` 页面，由用户在网站里选择本地 PDF。扩展不读取当前 PDF、内置阅读器、链接或文件名，也不携带文件或路径。 |

## 构建和安装

```sh
npm ci
npm run build:extension
npm run build:extension -- --dev
```

- 正式候选包输出到 `dist-extensions/`：Chromium 与 Firefox 的 `0.6.8` ZIP、解压目录、`checksums.json`、`manifest-checks.json`、`version-compatibility.json`、`RELEASE_NOTES.md`，以及 `candidates/chrome-web-store/`、`candidates/microsoft-edge/`、`candidates/firefox-amo/` 三商店候选目录。候选目录包含 `submission.json`（状态为 `candidate-only-not-submitted`）、发布说明、`STORE_SUBMISSION.md` 提交材料、ZIP 与解压扩展目录。
- 开发测试包输出到 `dist-extensions/dev/`，允许 `http://localhost` 和 `http://127.0.0.1`。正式候选包只允许 HTTPS 实例。
- Chrome/Edge 共用同一 Chromium manifest；Firefox 使用同一业务源码派生 manifest，并保留稳定 Gecko ID `web-translation@transstack.local`。三商店不共享提交状态，Chrome、Edge、Firefox 均未由本项目自动提交或发布。

本地加载方式：

1. **Chrome**：`npm run build:extension` 后解压 Chromium 候选包，打开 `chrome://extensions`，启用开发者模式，点「加载已解压的扩展程序」并选择含 `manifest.json` 的目录。
2. **Microsoft Edge**：解压同一 Chromium ZIP，打开 `edge://extensions`，启用开发者模式，加载解压目录。
3. **Firefox 140 及以上桌面版**：`npm run build:extension` 后，打开 `about:debugging#/runtime/this-firefox`，点「临时载入附加组件」选择 Firefox ZIP 或解压目录的 `manifest.json`。未签名临时包在浏览器重启后卸载，只用于本地测试；长期安装需经 AMO 签名的版本（公开上架或 unlisted XPI）。
4. **本地模拟服务**：运行 `npm run build` 和 `npm run preview:local`，使用开发包，在扩展设置填写 `http://localhost:8687`。独立内存数据库的测试账号为 `admin` / `password`，使用模拟模型；合成正文位于 `http://localhost:8687/__fixtures/help.html`，重启会重建测试数据。

## 配置、配对与使用

1. 打开扩展设置，填写译桌站点的完整 origin（例如 `https://translate.example.com`；本地开发为 `http://localhost:8687`）。扩展只向该 origin 发起 API 请求；浏览器主机权限按实际 origin 申请。
2. 点「打开译桌授权」，在译桌网页登录并核对账号与配对编号，点击授权；回到扩展完成配对。配对确认短时有效，设备授权默认 30 天。可在扩展设置覆盖模型、目标语言和快捷键，未覆盖时沿用账号/站点默认。
3. 在扩展工具栏打开弹窗：
   - **输入翻译**：输入文字，点击发送或按 `Ctrl/⌘ + Enter`；查看状态、停止、复制或清空。
   - **当前页**：翻译选区；按需为本标签页启用划词按钮；查词、显式附句重查或保存到生词本；翻译正文；切换显示模式和站点偏好；打开 PDF 文档工作台。
4. 正文翻译每批最多 8 段和 2,000 字符，每轮最多 40 段和 12,000 字符，并受账号/站点额度与并发限制。滚动时只处理靠近视口的段落，重试只提交失败段；恢复原文或 `Esc` 清除扩展插入的节点。当前会话保留部分缓存，页面或账号切换、撤销设备、后台重启时清空。
5. 如需撤销，在译桌「网页」页的已配对设备列表中撤销，或在扩展设置中解除配对。撤销后设备凭据失效，后续请求被拒绝。

## 权限与版本兼容

两套正式候选 manifest 均为 Manifest V3：

- `permissions`: `activeTab`、`scripting`、`contextMenus`
- `host_permissions`: `[]`
- `optional_host_permissions`: `["https://*/*"]`（正式包）；开发包额外允许回环 HTTP 来源
- 无 `tabs`、`history`、`webRequest`、`downloads`、常驻全站 host 权限、`<all_urls>`、内容脚本声明或远程代码执行；CSP 仅允许 `script-src 'self'`、`object-src 'none'`
- 最低版本：Chrome / Edge `116`，Firefox `140.0`

兼容关系：

| 组件 | 能力 |
| --- | --- |
| 扩展 0.6.8 + 服务器 0.6.8 | 全部功能，包括查词上下文、保存生词本和术语表选择性注入 |
| 扩展 0.6.8 + 0.6.6 及更早服务器 | 手动输入、选区翻译、右键、正文逐段翻译等基础能力可用；扩展读取服务器 capabilities，缺少的能力不显示或明确提示更新服务器，不发起不兼容请求 |
| 扩展 0.6.8 + Local 个人版 | 不可配对；提示该部署模式不支持扩展 |

可通过 `GET /api/extension/v1/models` 返回的 capabilities 检测服务端能力；完整协议版本见 `dist-extensions/version-compatibility.json`。

## 隐私与数据流

扩展的数据流是：**用户确认的纯文本 → 用户配置的译桌服务器 → 管理员开放的模型供应商**。扩展不会内置或携带模型供应商 Key。

- 只由用户操作触发：手动发送、选区按钮/快捷键/右键、正文开启后的按需批次、显式确认的上下文查词。页面加载、滚动、显示模式切换、保存站点偏好均不会自动翻译。
- 页面正文过滤导航、页眉页脚、隐藏元素、表单、代码块等非正文区域；复杂页面的正文语义仍取决于页面结构，结果应人工复核。
- 选区翻译默认不附原句；只有用户在面板勾选「附带所在原句」并点击「结合原句重查」时才把上下文原句发出。保存生词本附带原句同样需要显式勾选。
- 设备授权、实例 origin、模型/语言选择和站点偏好保存在扩展来源的 IndexedDB；站点偏好只含规范化 origin 与 `targetLanguage` / `displayMode` / `disableSelection`，不含页面路径、标题、内容或时间。
- 原文、译文、手动任务与文章会话缓存只在后台内存中保留；不写入站点历史、扩展持久存储、URL 或日志。后台重启、切换账号/实例/模型/语言或点击恢复原文后清理相应缓存。
- 点击停止会取消当前批次；已发送请求的用量按服务器规则结算。结果未知时不会自动重放，只有用户再次确认才提交。
- Firefox 商店数据声明当前为 `websiteContent` 与 `authenticationInfo`（配对/设备凭据）；提交前需由维护者按最终上架文案再次核对。

更细的第三方商店披露草稿与提交前置项见 [商店提交材料](STORE_SUBMISSION.md)。第三方服务条款由其各自决定。

## 故障排查

- **无法配对或提示更新服务器**：确认访问的是 Server 版（不是 Local/静态个人版），检查 `PUBLIC_ORIGIN` 与实际 origin 一致，并确认服务器版本至少支持扩展接口。
- **正文无法注入**：浏览器内部页（`chrome://`、`about:`、扩展页）、受限页面、跨站 iframe 和浏览器内置 PDF 阅读器不可注入。此时使用手动输入翻译，或点击「PDF 翻译…」到网站文档页选择本地文件。
- **划词按钮不出现**：确认已在当前标签页的弹窗里启用，且站点偏好未勾选禁用；切换页面后需重新启用。右键菜单和快捷键仍可使用。
- **快捷键无响应**：浏览器可能因冲突未分配；到 `chrome://extensions/shortcuts`（Chrome/Edge）或 `about:addons` 的扩展快捷键设置中检查。
- **查询/生词本不可用**：旧服务器缺少能力、账号未启用术语表或当前额度不足。扩展会提示版本/权限/额度原因，且不会把完整术语表发到页面。

## 管理和回滚

1. 管理员在「站点管理」关闭网页扩展后，设备翻译 API 拒绝新请求；网页登录和网页端翻译仍可使用（取决于其他设置）。
2. 需要彻底切断时，在译桌「网页」页撤销已配对设备，并让用户在浏览器禁用或卸载扩展。
3. 回退服务端时，恢复上一版应用镜像或 Worker 构建；保留扩展相关迁移表（`0006_extensions.sql`、`0007_extension_cancellation.sql`、`0010_ocr_services.sql`、`0011_dedicated_ocr.sql`、`0012_unified_ocr.sql`）。旧版应用可继续使用原有字段。操作前按 [部署手册](DEPLOYMENT.md) 和 [迁移手册](MIGRATION.md) 核对数据库与供应商主密钥。
4. 商店如需撤回，应在各自商店后台下架/停用候选版本并停止投放；当前交付没有执行任何商店提交、签名发布或生产部署。

## 测试与提交

扩展构建会输出 `checksums.json`、`manifest-checks.json` 和 `version-compatibility.json`。构建与回归测试覆盖扩展包结构、协议兼容和桌面 Chrome、Edge、Firefox；商店上架材料与仍缺项见 [商店提交材料](STORE_SUBMISSION.md)。
