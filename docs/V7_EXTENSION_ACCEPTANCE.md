# TransStack V7 扩展与 PDF 验收记录

本记录对应《TransStack Codex 开发任务书 V7》在现有分支上的增量交付，保留 V5/V6 的配对、划词、正文翻译、Local/Server 双模式与部署方式。V7 是任务书编号；扩展版本为 `0.6.6`，服务器包版本为 `0.6.6`。

基线提交：`85c96b7`；发布版本：`v0.6.6`。验证环境：Windows PowerShell、Node.js `24.15.0`、npm `11.12.1`；桌面浏览器为 Google Chrome for Testing `159.0.8154.59`、Microsoft Edge `159.0.4402.55`、Mozilla Firefox `161.0.1`。所有测试均使用合成文本、合成 PDF/图片、模拟模型或测试实例，不使用生产账号或真实供应商密钥。

## 交付范围与实现映射

| 任务书交付项 | 状态 | 实现入口与边界 |
| --- | --- | --- |
| P0 工具栏手动翻译 | 已实现并验收 | `extension/popup.js`「输入翻译」页签；仅点击发送或 `Ctrl/⌘ + Enter` 时请求，后台内存保留运行状态，可停止/恢复/复制/清空。 |
| P0 划词与右键 | 已实现并验收 | `extension/content.js`、`extension/background.js`；右键菜单、快捷键、弹窗入口；按标签页显式开启的划词按钮，只点击后发送所选文字。 |
| P0 三浏览器候选包 | 已构建并实机验收，未提交商店 | `extension/version.json` 统一为 `0.6.6`；`scripts/build-extension.ts` 生成 Chromium/Firefox 正式包、开发包及 Chrome Web Store、Microsoft Edge、Firefox AMO 三个候选目录与校验清单。 |
| P1 正文双语与显示模式 | 已实现并验收 | `extension/article-content.js`；原文/双语/译文模式、恢复原文、滚动按需、停止/继续、失败重试；显示模式切换不发新请求。 |
| P1 动态页可靠性与缓存 | 已实现并验收 | 任务代次、节点归属检查、每批/每轮上限、内存会话缓存、显式重试与撤销处理；不含跨站浏览历史。 |
| P1 站点偏好 | 已实现并验收 | 仅按规范化 origin 保存目标语言、显示模式和禁用划词开关；不自动触发翻译，不保存路径/标题/时间/内容。 |
| P1 查词、上下文、生词本与术语表 | 已实现并验收 | 服务器 capabilities 检测；上下文原句默认关闭且需单独确认；保存生词本调用账号级作用域接口；术语表由服务端按账号/语言对选择性注入，不下发完整表。 |
| P1 PDF 文字层/扫描/混合三路线 | 已实现并验收 | `src/features/advanced/PdfWorkspace.tsx`、`pdfEngine.ts`、`pdfInspection.ts`、`ocrClient.ts`；本机分类，文字层直取，扫描页默认使用「设置 → OCR 服务」中唯一当前 OCR API（六家可选），也可显式选择 AI 或本机离线 OCR。 |
| PDF 校对翻译与双语阅读 | 已实现并验收 | 逐页校对/疑难标记/采用；只有已采用页的选中段落进入翻译；原文/双语/译文阅读，不发新请求。 |
| PDF 导出 | 已实现并验收 | UTF-8 文本、双语 Markdown、打印并另存为重新排版的双语 PDF；缺失页/译文明确标记，不覆盖原文件和原版式。 |
| 统一 OCR API / AI 兜底 / 双识别协作 | 已实现并验收（契约与模拟） | 六家服务商共用唯一当前全站 OCR：Google Cloud Vision、百度 OCR、PaddleOCR（自建）、Azure AI Vision、OCR.Space、Mistral OCR；图片与 PDF 共用；策略为 `api_only`、`fallback`、`collab`；未配置 OCR API 用视觉 AI，两者都不可用时才退回本机 Tesseract；已配置 OCR API 失败且未允许兜底时直接报错；真实第三方 Key 尚未实测。 |
| 提示词模板迁移到设置 | 已实现并验收 | 模板管理迁入「设置 → 翻译偏好」的 `PromptTemplatesPanel`；生词本/术语表保留在学习区；旧 `/actions` 重定向到 `/settings?section=translation&newAction=1`；沿用原表，无数据迁移。 |
| PDF 扩展入口 | 已实现并验收 | 扩展弹窗固定打开已配对实例的 `/document`；不读取浏览器内置 PDF 阅读器、当前 PDF、链接、文件名或路径。 |
| 三商店上架材料 | 候选材料与缺口清单已整理，未提交 | `dist-extensions/candidates/*/submission.json` 标注 `candidate-only-not-submitted`；[三商店提交材料](V7_STORE_SUBMISSION.md) 列出中英文文案草稿、权限/数据披露、审核步骤模板与仍缺项。 |

## 扩展候选包与权限

构建命令 `npm run build:extension` 与 `npm run build:extension -- --dev` 均通过。正式候选包：

| 目标 | 文件 | SHA-256 |
| --- | --- | --- |
| Chromium（Chrome Web Store / Edge 共用） | `dist-extensions/transstack-0.6.6-chromium.zip`；候选目录内含对应商店 ZIP | `9375dcde6c473aeeef26a4b8893c03ee5eef1db205f84bde751f741c9d48cb9b` |
| Firefox AMO | `dist-extensions/transstack-0.6.6-firefox.zip`；候选目录内含对应商店 ZIP | `5e799c97a1daa4264fd6297456ad127fe04223996fca0cb39ef63d444d434e10` |

Manifest 检查（`dist-extensions/manifest-checks.json`，两项均通过）：

- Manifest V3；权限仅 `activeTab`、`scripting`、`contextMenus`；`host_permissions` 为空；`optional_host_permissions` 为 `https://*/*`。
- 无常驻全站权限、无 `tabs`/`history`/`webRequest`/`downloads`、无声明式内容脚本、无远程代码；CSP 仅 `script-src 'self'`、`object-src 'none'`。
- 正式包仅允许 HTTPS；开发包额外允许 `http://localhost/*` 与 `http://127.0.0.1/*`。
- Chrome/Edge 最低版本 `116`；Firefox 最低版本 `140.0`，Gecko ID 固定为 `web-translation@transstack.local`。
- 版本兼容表见 `dist-extensions/version-compatibility.json`：核心协议 v1 兼容 V5 服务器；`dictionaryContext`、`saveVocabulary` 等扩展能力在服务器 `0.6.6` 提供，旧服务器按 capabilities 降级并提示。

## 真实浏览器扩展验收

验收脚本：`python tests/browser/extension_acceptance.py --browser chrome --browser edge --browser firefox`，使用真实桌面浏览器与 Selenium，不使用 Playwright 的补丁版 Firefox。Chrome 通过 ChromeDriver 加载解压候选包；Edge 通过 EdgeDriver 与显式「加载解压扩展」；Firefox 通过 geckodriver 临时加载解压候选包。测试前启动本地模拟 Server（开发通道，`http://localhost:8687`）。

结果文件：`artifacts/v7/extension-browser-acceptance.json`（最新三浏览器合并报告）。每个浏览器均通过以下 17 项：

1. 主机权限显式申请与确认（`host_permission_explicit`）
2. 配对授权与兑换（`pairing_approved_and_redeemed`）
3. 手动输入提交前零请求（`manual_input_no_send_before_submit`）
4. 手动输入仅点击后发送（`manual_input_sends_only_after_click`）
5. 手动任务恢复与停止（`manual_job_recovers_and_stops`）
6. 划词工具仅显式开启（`selection_tool_explicitly_enabled`）
7. 仅选中不发送（`selection_button_alone_sends_nothing`）
8. 点击只发送所选文字（`selection_click_sends_only_selected_text`）
9. 未确认时不带上下文原句（`lookup_omits_sentence_without_opt_in`）
10. 正文提取排除导航/页脚等排除内容（`article_filters_excluded_content`）
11. 原文模式隐藏译文（`article_original_mode_hides_translation`）
12. 译文模式保留结构（`article_translation_mode_keeps_records`）
13. 显示模式切换零新请求（`display_modes_make_no_new_requests`）
14. 滚动加载更多且缓存避免重复（`scroll_loads_more_and_cache_avoids_repeat`）
15. 恢复原文清除覆盖层并还原页面（`restore_removes_overlays_and_restores_source`）
16. PDF 入口只打开固定文档页（`pdf_entry_opens_fixed_document_only`）
17. 已撤销设备不能继续发送（`revoked_device_cannot_send`）

| 浏览器 | 版本 | 启动方式 | 结果 | 耗时 |
| --- | --- | --- | --- | --- |
| Chrome | 159.0.8154.59 | 解压候选包，ChromeDriver | 17/17 通过 | 29.0 s |
| Firefox | 161.0.1 | 临时附加组件，geckodriver | 17/17 通过 | 37.6 s |
| Microsoft Edge | 159.0.4402.55 | 解压候选包，EdgeDriver + 显式加载 | 17/17 通过 | 40.5 s |

实机截图位于 `artifacts/v7/screenshots/`，每个浏览器均生成手动输入、划词翻译、正文双语、PDF 工作台四张（共 12 张）。这些是验收证据，不是商店尺寸素材；商店截图要求见 [三商店提交材料](V7_STORE_SUBMISSION.md)。

## 自动化测试与构建

| 检查 | 结果 | 覆盖内容 |
| --- | --- | --- |
| `npm run lint` | 通过 | ESLint 全仓检查（含新增 OCR/PDF/模板迁移代码与测试） |
| `npm run build` | 通过 | TypeScript 项目/服务器编译与 Vite 生产构建；仅有 Vite 既有的 chunk/依赖注释提示 |
| `npm test` | 28/28 通过 | 单元测试：PDF 分类/导出、六家 OCR 服务商请求/解析/失败映射与策略比较、视觉模型协议适配、OCR 请求校验等 |
| `npm run test:integration` | 12/12 通过 | 集成：六家 OCR 管理密钥、唯一当前服务与切换、范围、额度、路由边界；Worker+D1 热升级与四协议流式；现有账号、额度、个人资料、扩展等回归 |
| `npm run test:e2e` | 111/123 通过，10 跳过，2 失败（2026-12-15 完整记录） | Chromium/Firefox/WebKit 跨浏览器 E2E；统一 OCR 后的本轮定向复验见下方「2026-12-16 统一 OCR 全站复用复验」 |
| `npm run test:v6` | 21/21 通过（完整）；专项 6/6 | V6 的 Local/Server、个人资料搬迁与 PDF 回归；统一 OCR 后单独复跑 `personal-pdf.spec.ts` 6/6 |
| Docker 隔离冒烟 | 通过 | 当前源码重建 `transstack-server-v7-smoke:dev`，隔离项目 `transstack-v7-smoke-current`（5292/5293）验证 Web 入口、管理员初始化、流式翻译、扩展配对/批量/撤销、SQLite 备份 |
| `npm run build:extension` / `build:extension -- --dev` | 通过 | 两套 manifest、压缩包、开发包与三商店候选目录、checksum/manifest 检查 |
| `dist-extensions` 产物检查 | 通过 | 两种目标 manifest 均无远程代码与常驻主机权限；正式包 HTTPS-only；Firefox Gecko ID 稳定 |
| 真实桌面扩展验收 | 3/3 浏览器通过 | 见上节：Chrome、Edge、Firefox 各 17 项实机检查 |
| PDF 与统一 OCR 专项 E2E | 通过 | `advanced-pdf.spec.ts` 在 Chromium、Firefox、WebKit 三项目各 7 项；管理端标签定位修正后 2026-12-16 定向复跑通过 |

### E2E 重点断言

- **PDF 页型与不上传**：合成混合 PDF 在本机分为文字层、待识别、空白页；打开与分类阶段云端/翻译请求为零；本机 OCR 识别后文字仍为零外发。
- **确认与最小发送**：AI/OCR API 在确认前零请求；确认后请求只含选中页的 `data:image/png;base64,...`（经缩放时为 JPEG）与页号，不含原 PDF、文件名、路径、其他页或整份文档。
- **统一路线与策略**：图片与 PDF 均优先调用当前 OCR API；本机离线 OCR 零图外传；`api_only` 只调用 OCR API；`fallback` 仅失败页调用 AI 兜底；`collab` 对不一致结果保留 OCR API 原文并标记疑难、保存 AI 备选且可手动采用。
- **管理端与限额**：管理员下拉为六家服务商；保存 OCR 设置与每批/每日限额后，响应不回显已存密钥；未授权用户/禁用服务/超范围/超额/重复请求返回明确错误。
- **提示词模板迁移**：自定义模板出现在「设置 → 翻译偏好」，翻译页可选择；「新建提示词模板」跳到设置并打开新建表单；旧 `/actions` 跳转且生词/术语仍可用。
- **PDF 校对与导出**：未采用页不可翻译；只发送已采用页选中段落；Markdown/UTF-8 导出包含缺失标记；Chromium 用打印生成新 PDF 并重新打开验证中文/德语数字单位；Firefox/WebKit 验证真实打印媒体样式显示双语打印稿且隐藏应用控件。
- **多语言**：德语和法语扫描页按需加载本机语言包，识别后仅发送校对采用文字。

> 完整 `npm run test:e2e` 与 `npm run test:v6` 的实际计数、失败项和复跑结论见下方「完整回归结果」；专项复跑的 PDF 跨浏览器 21/21 与扩展实机验收结果不依赖该汇总。

## 局域网预览调试

为手机局域网调试启动的本地预览服务：

- 上游构建：`npm run build` 后运行 `npm run preview:local`。
- 监听：`http://127.0.0.1:8687` 与 `http://192.168.199.77:8687`；`/api/health/ready` 与 `/login` 实测返回 200。
- 预览测试账号：`admin` / `password`；使用内存 SQLite 与模拟模型，重启清空。只应在可信局域网临时开启。
- 若手机无法连接，需确认手机与电脑在同一可达网络，并在 Windows 管理员 PowerShell 放行专用网络的本地子网 TCP 8687（当前自动化环境无管理员权限，未修改防火墙规则）：
  ```powershell
  New-NetFirewallRule -DisplayName "TransStack LAN Preview 8687" -Direction Inbound -Protocol TCP -LocalPort 8687 -Profile Private -RemoteAddress LocalSubnet -Action Allow
  ```
  调试完成后停止进程，并可用 `Remove-NetFirewallRule -DisplayName "TransStack LAN Preview 8687"` 移除规则。

## 隐私、数据流与许可证核对

| 项目 | 验收结论 |
| --- | --- |
| 扩展默认不自动发送 | 浏览器实机验收：手动输入、划词按钮、正文开启前及显示模式切换均有零请求断言；仅有用户显式触发才发送。 |
| 扩展不读取 PDF | 弹窗 PDF 入口只导航到固定 `/document`；网络/导航检查无 PDF、路径、文件名或 `file://` 外传。 |
| PDF 与本机 OCR | 原 PDF 仅在浏览器内读取；本机 Tesseract 路线页图不出网；云端路线只发确认后的选中页图。 |
| 扩展持久化 | IndexedDB 只保存实例地址、模型/语言、站点偏好与设备授权；原文/译文、任务、会话缓存仅内存；后台重启清理。 |
| 服务器密钥 | `PROVIDER_MASTER_KEY` 加密模型供应商与六家 OCR 服务商密钥；管理接口不回显；OCR 结果不写站点历史。 |
| 许可证边界 | 沿用项目 MIT 与既有 Poixe/第三方许可证；V7 参考公开产品行为做自有实现，未复制竞品源码、Prompt、规则库、素材或图标；新增浏览器依赖许可证随 `dist/assets/licenses` 输出。 |

任务书列出的公开对照来源（仅行为/架构参考）：[沉浸式翻译](https://immersivetranslate.com/en/docs/usage/)、[阅读蛙 Read Frog](https://www.readfrog.app/en/docs)、[简易翻译 Simple Translate](https://github.com/sienori/simple-translate)、[NextAI Translator](https://github.com/nextai-translator/nextai-translator)、[BabelDOC](https://github.com/funstory-ai/BabelDOC)、[PDF-OCR-Translater](https://github.com/Newblimp/PDF-OCR-Translater)。未引入上述仓库作为依赖，也未复制其代码或受保护素材。

## 未实测项与已知限制

- **真实第三方 OCR 端点**：Google Cloud Vision、百度 OCR、PaddleOCR、Azure AI Vision、OCR.Space、Mistral OCR 及真实视觉模型端点的网络连通、真实配额、跨域与法德识别效果均未用生产/真实密钥实测；当前验收使用六服务商严格契约 mock、集成模拟与浏览器端到端模拟。首次启用真实服务前，请用受控测试 Key/自建 PaddleOCR 实例执行一次「测试连接」与合成页识别，并核对额度消耗。
- **Local 浏览器直连 OCR**：Local 设置支持全部六家，配置与 Key 保存在当前浏览器 IndexedDB，不上传服务器或进入个人资料导出，可在「设置 → OCR 服务」测试连接、清除密钥或删除配置。浏览器直连要求服务商允许当前页面 origin 的 CORS；商业服务商若不支持浏览器直连，请使用 Server 版转发或自建可配置 CORS 的 PaddleOCR。Google Cloud Vision 与 PaddleOCR 的直连已在浏览器 E2E 模拟通过，其余服务商和真实第三方跨域连通待用实际端点验证。
- **商店上架**：未向任一商店提交、未签名 Firefox 公开发布、未部署生产。当前候选包可以进入提交准备，但公开隐私政策 URL、符合规格的商店截图、开发者账号、审核测试实例与最终数据披露尚未完成；Firefox ZIP 未签名，重启后临时加载会卸载。
- **PDF 版式**：不承诺保留原 PDF 精确坐标、图表、页码布局；导出是重新排版的文本/Markdown/打印稿。浏览器系统打印对话框在 Firefox/WebKit 需人工选择「另存为 PDF」，自动化只验证打印媒体输出与内容；Chromium 已生成并回读验证 PDF。
- **复杂版式/低质量扫描**：旋转、低对比、多栏、表格与模糊数字的 OCR 仍依赖供应商/语言包并允许人工校对；不会自动猜测不可辨字符或序号。
- **PDF 范围**：仅支持用户选择且 ≤10 MiB、≤40 页、≤60,000 字符的本地 PDF；加密/损坏/超限文件会拒绝并提示；不读取浏览器内置 PDF 查看器，不做视频字幕、电子书或图片/漫画 OCR。
- **浏览器扩展范围**：不支持 Safari/iOS 扩展；本地预览与验证均在桌面 Chrome/Edge/Firefox；正式上架前仍需按商店政策复核权限、数据披露与文案。

## 回滚与安全降级

- 扩展端：在浏览器禁用/卸载扩展；在译桌「网页」页撤销已配对设备后，旧设备令牌立即失效。已加载的旧包不会自动更新。
- 服务端：恢复上一版 Docker 镜像或 Worker 部署，保留扩展/OCR 相关迁移表与原字段；`0012_unified_ocr.sql` 兼容保留 `0006`/`0007`/`0010`/`0011` 数据并迁移为唯一当前 OCR。回退前备份 SQLite/D1 与 `PROVIDER_MASTER_KEY`，不要删除主密钥。
- 功能降级：未配置 OCR API 时，图片与 PDF 扫描页仍可使用管理员开放的视觉 AI；视觉模型也不可用时才使用本机 Tesseract；明确选择本机离线路线时不依赖云端。旧服务器下扩展基础翻译可用、新能力隐藏并提示。
- 无自动尝试新供应商或自动重放未知费用请求；停止后仅保留已完成结果，重试需用户明确触发。

## 复现命令

```sh
npm ci
npm run lint
npm run build
npm test
npm run test:integration
npm run build:extension
npm run build:extension -- --dev
npm run test:e2e -- --reporter=line --trace=off
npm run test:v6 -- --reporter=line --trace=off
```

扩展实机验收（需本机已安装 Chrome for Testing、Edge、Firefox 与对应 driver，且 `npm run preview:local` 处于运行状态）：

```sh
python -m pip install --user selenium==4.38.0 pyautogui==0.9.54
python tests/browser/extension_acceptance.py --browser chrome --browser edge --browser firefox
```

## 完整回归结果

2026-12-15 在基线 `85c96b7` 的未提交 V7 工作区实际执行：

| 检查 | 实际结果 | 说明 |
| --- | --- | --- |
| `npm test` | 22/22 通过 | PDF/OCR/提供商/请求校验单测 |
| `npm run test:integration` | 12/12 通过 | 服务端、Worker/D1 与扩展集成 |
| `npm run lint` / `npm run build` / `npm run build:local` | 通过 | 含 TypeScript、Vite 与双 Wrangler `--dry-run` |
| `npm run build:extension` / `npm run build:extension -- --dev` | 通过 | 生成 Chromium/Firefox 候选包、开发包和三商店候选目录 |
| `npm run test:workflows` | 通过 | Workflow 定义校验 |
| `npm run test:e2e` | 111 通过、10 跳过、2 失败（123 项，约 14.8 分钟） | 失败均为 WebKit；不是全绿，明细见下 |
| `npm run test:v6` | 21/21 通过（约 4.1 分钟） | Local/Server、个人资料搬迁与 PDF 回归 |
| `tests/e2e/advanced-pdf.spec.ts` 专项 | 21/21 通过 | Chromium/Firefox/WebKit 各 7 项复跑通过 |
| 三浏览器扩展实机验收 | Chrome/Edge/Firefox 各 17/17 通过 | 报告 `artifacts/v7/extension-browser-acceptance.json` |
| Docker 镜像重建与隔离冒烟 | 通过 | `docker build --target runtime -t transstack-server-v7-smoke:dev .` 后，在不触碰 8687 预览进程的隔离 Compose 项目验证：Web 路由/静态资源/CSP、管理员临时口令替换、增量 SSE 流式翻译、账号与权限、扩展配对/批量翻译/设备撤销、SQLite 备份；测试后已 `compose down -v` 清理 |

完整 E2E 的两项失败：

- `tests/e2e/v3.spec.ts:102`（WebKit）：密码重置流程登录后停留在 Loading；单独复跑仍失败。
- `tests/e2e/v3.spec.ts:336`（WebKit）：移动后台设置草稿用例失败；单独复跑通过，属于不稳定项。

两项均位于既有 V3 回归用例，目前没有证据表明由 V7 新增的 OCR/PDF/模板迁移代码导致，但不将其标记为通过；交付结论保持「核心 V7 专项通过，完整 E2E 仍有 2 项 WebKit 失败」。

> 真实 Google Cloud Vision、百度 OCR、PaddleOCR、Azure AI Vision、OCR.Space、Mistral OCR 与真实视觉模型端点仍未用生产密钥/真实实例实测；上述结果基于契约 mock、模拟端点与浏览器端到端验收。

### 2026-12-15 后续界面修正复验

针对自定义提示词模板模型文案、OCR 服务入口与 Local 测试连接、文档上传控件三项修正，另行执行：

| 检查 | 实际结果 | 说明 |
| --- | --- | --- |
| `npm run lint` | 通过 | ESLint 全仓检查 |
| `npm run build` / `npm run build:local` | 通过 | Server 与 Local 构建均通过 TypeScript 与 Vite 构建 |
| 主站 Chromium 定向回归 | 11/11 通过 | `advanced.spec.ts`、`learning.spec.ts`、`advanced-pdf.spec.ts` |
| Local Chromium 定向回归 | 2/2 通过 | `tests/v6/personal-pdf.spec.ts`，覆盖 OCR 配置刷新后保留、Google/Paddle 测试连接、错误 Key 提示与 PDF/导出 |
| 局域网 390 px 手机视口检查 | 通过 | 确认「设置 → OCR 服务」顶层入口、模板“不固定（跟随翻译页当前模型）”、文档自定义上传卡片及 Local OCR 测试连接界面可见 |

### 2026-12-16 统一 OCR 全站复用复验

本次把 OCR 收敛为全站唯一当前服务，并扩充为六家下拉（Google Cloud Vision、百度 OCR、PaddleOCR 自建、Azure AI Vision、OCR.Space、Mistral OCR），图片与 PDF 共用，Local 与 Server 均可配置；本记录基于未提交工作区与最终构建产物实际复跑：

| 检查 | 实际结果 | 说明 |
| --- | --- | --- |
| `npm run lint` | 通过 | ESLint 全仓检查 |
| `npx tsc -p tsconfig.server.json --noEmit` / `npm run build` / `npm run build:local` | 通过 | 服务器与前端类型检查、主站和 Local 生产构建均通过；仅有既有 Vite chunk 与 zod 注释提示 |
| `npm test` | 28/28 通过 | 六家服务商目录、请求构造、响应解析、失败映射、Azure 轮询、拒绝重定向与规范化文本比较等 |
| `npm run test:integration` | 12/12 通过 | 唯一当前 OCR、启停切换、密钥不回显、权限/额度、`/api/ocr/recognize` 与旧路径兼容等 |
| `npx playwright test tests/e2e/advanced-pdf.spec.ts tests/e2e/advanced.spec.ts` | 33/33 通过（3.3 分钟） | Chromium、Firefox、WebKit；PDF 7 项×3 + 高级用例 4 项×3，覆盖当前 OCR API 优先、三种策略、管理端六家下拉与密钥不回显、图片 OCR 优先当前 API 而非本机 |
| `npm run test:v6 -- tests/v6/personal-pdf.spec.ts` | 6/6 通过（41.4 秒） | Chromium、Firefox、WebKit；Local 六家下拉、IndexedDB 持久化、测试连接错误提示、无 OCR API 时直连视觉 AI 与 PDF/导出 |
| 首轮合并回归中的问题 | 已修正/复跑通过 | 管理员表单 `OCR pages per batch` 与 `AI OCR pages per batch` 的标签模糊匹配导致 3 项 strict-mode 失败，改用精确匹配后 3/3 通过；WebKit 模型对比重试用例首轮超时、单项复跑通过，最终专项全绿 |

未在统一 OCR 改造后重跑完整 `npm run test:e2e`；2026-12-15 全量记录中的 2 项既有 WebKit 失败仍按未通过保留。上述第三方 OCR 结果仍为契约 mock、集成模拟与浏览器端到端模拟，没有使用真实第三方 API Key。

局域网最新预览已用重建后的 `dist` 启动于 `http://192.168.199.77:8687`（同时监听 `127.0.0.1:8687`）；`/api/health/ready` 与 `/login` 返回 200，管理员登录后 `/api/ocr/capabilities` 与 `/api/admin/ocr/config` 均返回六家服务商（`google`、`baidu`、`paddle`、`azure`、`ocrspace`、`mistral`）。

当前运行会话不是管理员，尝试添加 Windows 防火墙入站规则返回“拒绝访问”；本机三个防火墙配置均为启用且默认入站阻止，未发现 8687 或 `node.exe` 的显式允许规则。因此电脑本机访问 `192.168.199.77:8687` 已验证通过，但手机能否跨设备访问仍取决于是否已在管理员 PowerShell 中执行上方「局域网预览调试」的放行命令，未将其标记为已放行。

### 2026-12-16 v0.6.6 版本同步复验

- 根项目、锁文件、服务器构建信息与扩展 `extension/version.json` 均同步为 `0.6.6`，Chromium/Firefox 正式与开发候选包已重新生成，SHA-256 见上表。
- `npm run lint`、`npm test`（28/28）、`npm run test:integration`（12/12）、`npm run test:workflows`、`npm run build`、`npm run build:local` 均通过。
- PDF/OCR 专项跨浏览器 E2E 33/33 通过；Local 个人版 PDF 专项 6/6 通过。
- 真实桌面三浏览器 17/17 验收对应同一套 V7 扩展逻辑；本次版本同步只更新包版本并重建候选包，未改动扩展交互逻辑。
