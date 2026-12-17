# TransStack 三商店提交材料与检查清单

本文件是 **未提交的候选资料草稿**。当前扩展 `0.7.0` 在已完成三浏览器实机验证的 `0.6.8` V8 代码基础上统一版本并重新构建候选包，但没有向 Chrome Web Store、Microsoft Edge Add-ons 或 Firefox AMO 提交、签名或公开发布。以下内容供所有者核对后补全外部材料再提交；实际字段、字符限制和素材规格以提交当天各商店开发者后台为准。

## 当前状态

| 目标 | 本地候选包 | 官方提交状态 | 提交前仍缺 |
| --- | --- | --- | --- |
| Chrome Web Store（桌面 Chrome 116+） | `dist-extensions/candidates/chrome-web-store/transstack-0.7.0-chrome-web-store.zip` | 未提交 | 公开 HTTPS 隐私政策 URL、商店后台账号与开发者资料、符合规格的实机截图/图标、可访问的审核测试实例与说明、数据使用披露确认 |
| Microsoft Edge Add-ons（桌面 Edge 116+） | `dist-extensions/candidates/microsoft-edge/transstack-0.7.0-microsoft-edge.zip` | 未提交 | Partner Center 账号、独立商店资料、公开 HTTPS 隐私政策 URL、截图、审核测试实例与声明 |
| Firefox AMO（桌面 Firefox 140+） | `dist-extensions/candidates/firefox-amo/transstack-0.7.0-firefox-amo.zip` | 未提交、未签名 | AMO 开发者账号、公开 HTTPS 隐私政策/支持页面、审核测试实例、截图、确定公开上架或 unlisted XPI 的签名路径；未签名 ZIP 目前只能临时加载 |

候选包 SHA-256：

- Chromium（Chrome/Edge 共用）：`7cb96128cee192798e793b5c84a0b71bf329a70b1e5c1fe95579654396f1fe92`
- Firefox：`acd23893873cb38d6bf7c61480057a8d66e1d4d095920fe1cb44f09c80e3ef5c`

以上哈希由实际生产 ZIP 复算，并与三个候选目录的 `submission.json`、`checksums.json`、`source-manifest.json` 一致；连续两次生产构建相同。本地 dev 及正式 HTTPS 隔离站的三浏览器结果、性能对比和明确未验证项见 [V8 验收记录](EXTENSION_V8_ACCEPTANCE.md)。这些记录不等于已提交、已签名或已公开。

目标浏览器为桌面 Chrome、Microsoft Edge、桌面 Firefox；Safari/iOS 扩展不在本轮范围。Chrome 上架对应 Chrome Web Store，不是 Google Play。

## 商店文案（中英文草稿）

### 名称与简短介绍

| 字段 | 中文 | English |
| --- | --- | --- |
| 扩展名称 | 译桌网页翻译 · TransStack | TransStack Web Translator |
| 简短介绍 | 划词、正文双语与手动输入翻译，连接你自己的译桌服务器。 | Translate selections, articles and manual input through your paired TransStack server. |

### 详细说明（可直接改写入商店后台）

**中文草稿：**

译桌网页翻译配合你自己或组织部署的 TransStack 服务器，为网页阅读提供明确的翻译入口：

- 在工具栏弹窗中输入或粘贴文字，点击发送或按 Ctrl/⌘ + Enter 后才翻译。
- 划选网页文字，通过右键菜单、快捷键或按标签页显式开启的划词按钮查看译文；可选查词和主动保存到生词本。
- 开启正文翻译后，按滚动位置逐段呈现双语结果，可停止、继续、重试失败段落、恢复原文，并在原文/双语/译文间切换。
- 为当前网站保存目标语言、显示模式或禁用划词按钮的偏好；站点偏好不会自动触发翻译。
- 提供 PDF 翻译入口，打开已配对服务器的文档工作台，由你自行选择本地 PDF；扩展本身不读取浏览器内置 PDF 阅读器或上传文件。

使用前需要一个可访问的 TransStack 服务器实例，并在译桌网页中完成设备配对。扩展不内置公共模型密钥，也不把用户原文写入云端历史。只有你主动触发的纯文本才会发送到指定的译桌服务器及其模型供应商。

**English draft:**

TransStack Web Translator works with a TransStack server that you or your organization operate:

- Type or paste text in the toolbar popup; translation starts only after you click Send or press Ctrl/⌘ + Enter.
- Translate selected page text through the context menu, shortcuts, or an explicit per-tab selection button; optionally look up terms and save them to your vocabulary after confirmation.
- Turn on article translation to load bilingual paragraphs near the viewport as you scroll. Pause, resume, retry failed paragraphs, restore the original page, and switch between original, bilingual and translated display modes.
- Save origin-scoped preferences such as target language, display mode and whether selection buttons are disabled. Preferences never trigger automatic translation.
- Open the paired server's PDF workbench from an explicit PDF entry; you choose a local PDF on the website. The extension does not read the built-in PDF viewer or upload files.

A paired TransStack server is required. The extension contains no model-provider key, and translations triggered from the extension are not saved to site history. Only text you explicitly submit is sent to your configured TransStack server and its selected model provider.

## 权限与数据披露草稿

### Manifest 权限理由

| 权限 | 用途 | 页面注入时机 |
| --- | --- | --- |
| `activeTab` | 用户点击扩展工具栏或从右键命令操作时，临时访问当前标签页 | 用户操作后 |
| `scripting` | 按需注入选区浮窗或正文双语脚本/样式 | 用户操作后 |
| `contextMenus` | 为选区提供「用译桌翻译」右键入口 | 用户右键时 |
| 可选主机权限 `https://*/*` | 用户填写自托管的 HTTPS 译桌实例地址后，允许后台向该地址发请求 | 用户配置并在配对流程中确认后 |

没有 `tabs`、`history`、`webRequest`、`downloads`、`cookies` 或常驻 `<all_urls>` 主机权限；没有声明式内容脚本；没有远程可执行代码。CSP 仅允许扩展自身脚本。Local 个人版不支持配对。

### 数据类别与用途（提交时按各商店分类逐项核对）

| 数据 | 是否传输/保存 | 说明 |
| --- | --- | --- |
| 网站内容 | 用户触发后传输；不持久保存到扩展存储/站点历史 | 包括手动输入文本、选区文字、经用户开启后选取的可见正文段落；可通过面板显式勾选附带当前原句 |
| 身份验证信息 | 保存扩展来源的 IndexedDB；随请求发送到配对服务器 | 设备授权凭据与配对信息，用于认证和撤销；不发送给网页内容脚本 |
| 用户活动/浏览记录 | 不收集 | 站点偏好只按 origin 保存目标语言、显示模式和禁用划词开关，不含路径、标题、时间或历史 |
| 位置、财务、健康、通信等 | 扩展不申请此类权限或主动采集 | 用户手动输入的文本可能包含任意内容；提交时按商店定义核实是否归入其他用户内容类别 |
| 广告、出售、画像 | 不做 | 不投放广告、不出售数据、不用于信用/贷款/保险等用途 |

数据处理边界：

- 扩展只把用户确认的文本发送到用户配置的译桌服务器，再由该服务器发送给管理员启用的模型供应商；不内置模型供应商 Key。
- 原文、译文与手动任务留在后台内存会话，扩展重启即清理；扩展翻译不写入译桌云端历史。
- 页面加载、滚动、选择文字、保存站点偏好或切换显示模式不会自动发送翻译请求。
- 详情见 [扩展说明](EXTENSION.md) 和 [PDF 文档](PDF.md)。

### 隐私政策草稿（需由所有者审核并托管到公开 HTTPS URL）

草稿要点：TransStack 扩展仅在你主动使用翻译、查词或保存生词本功能时，把你确认的文字发送到你配置的 TransStack 实例；该实例管理员配置的模型供应商会按相应条款处理文字。扩展在本地保存设备授权、实例地址、模型/语言设置及按站点 origin 的功能偏好，不保存翻译原文/译文或浏览历史，不向广告商出售数据，也不用于与翻译无关的用途。你可随时在译桌网页撤销设备或在浏览器移除扩展。联系信息、生效日期、数据控制者名称、保留期、跨境/第三方供应商清单与用户权利请求渠道须在上架前补全并发布为公开 URL。

## 审核测试环境说明（待准备）

商店审核员无法通过当前仅本机可用的 `localhost` 预览或固定测试密码验证真实上架包，因此提交前必须准备一个隔离的 HTTPS 审核实例。该步骤涉及部署测试环境，按项目约束需先获得所有者确认；当前没有执行部署。

审核材料模板：

1. 提供可公开访问的 HTTPS 测试实例 URL（仅测试账号、合成内容和独立数据库，不使用生产密钥或真实用户数据）。
2. 在审核备注中写明固定账号/密码（由提交时填写），以及扩展设置中应填写的完整 origin。
3. 审核步骤：安装扩展 → 打开扩展设置 → 填入 origin → 点「打开译桌授权」→ 用测试账号登录并授权 → 回到扩展完成配对 → 打开弹窗「输入翻译」提交示例文字 → 打开提供的合成文章页测试划词和正文模式 → 检查站点偏好不触发自动翻译 → 点「PDF 翻译…」确认只打开固定文档页 → 在译桌网页撤销设备并确认扩展请求被拒绝。
4. 说明扩展必须连接受控测试服务器，不内置任何模型密钥；测试页面与 PDF 均为合成资料。
5. 说明失败与降级：旧服务器或未启用能力时显示明确提示，不发送不兼容请求。

## 截图与商店素材清单

本地实机验证截图覆盖手动输入、划词翻译、正文双语、PDF 工作台，但尺寸为各浏览器窗口实拍（约 1473–1500 px 宽），**不是可直接提交的商店规格素材**。上架前需用正式/生产同构候选包、合成内容、无敏感地址/测试标识的干净浏览器窗口重拍，并统一输出：

| 素材 | 建议画面 | 共同规格（以各后台当前要求复核） |
| --- | --- | --- |
| 截图 1 | 弹窗「输入翻译」，显示输入与译文，不出现真实账号 | PNG 或 JPEG，1280 × 800，无透明背景、无浏览器调试条/开发者工具 |
| 截图 2 | 合成文章页的划词翻译浮窗，显示按钮触发后的译文 | 同上；Chrome/Edge/Firefox 可分别实拍 |
| 截图 3 | 同一文章页的正文双语模式或原文/双语/译文切换 | 同上 |
| 可选截图 4 | 网站 PDF 文档工作台（不是扩展内的 PDF 阅读器） | 同上，注明来自已配对网站入口 |
| 图标 | 32 / 180 px 现有扩展图标；Chrome/Edge 商店头像与 AMO 图标按各自后台 | 不放大失真，确保透明背景与清晰轮廓 |

截图中不要出现真实 API Key、生产域名、个人账号、版权未授权文章或供应商密钥。商店描述中不宣称未实现的功能（如自动翻译、内置 Key、直接注入浏览器内置 PDF 阅读器、字幕翻译）。

## 提交前检查清单

- [ ] 所有者确认可提交，并明确 Chrome Web Store、Edge Partner Center、Firefox AMO 各自的账号与上架主体。
- [ ] 冻结版本号 `0.7.0`，重新执行构建、lint、单测、集成、端到端与三浏览器候选包验证，核对 ZIP SHA-256。
- [ ] 完成并托管公开 HTTPS 隐私政策、支持联系页；如商店要求，补充主页/许可信息。
- [ ] 准备并验收隔离的 HTTPS 审核实例、合成测试账号与审核步骤；不把生产密钥或真实数据放入扩展或审核备注。
- [ ] 重拍并检查三张及以上 1280 × 800 实拍图、图标与文案，逐项校对中英文拼写与权限说明。
- [ ] 按最终 manifest 与行为重新核对数据披露（Chrome 用户数据、Edge 数据披露、Firefox `browser_specific_settings.gecko.data_collection_permissions`）。
- [ ] Firefox 明确选择公开 AMO 上架或 unlisted 签名分发；未经 AMO 签名不得把 ZIP 当作永久安装包交付。
- [ ] 在商店后台提交后记录提交编号、审核状态、版本号与回滚/下架人；当前均为未提交状态。
