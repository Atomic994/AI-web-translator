# 译桌 v5 开发验收

日期为 2026 年 12 月 12 日。开发基线为 `9d231755`，交付分支为 `feat/v5-web-translation`，主要实现提交为 `446eade`。使用合成德语、法语测试页、临时账号和模拟模型。实现保留译桌品牌，并复用 v4 图片 OCR、文档、模型对照、历史恢复及设置。

P0-Web、P0 和 P1 已通过本轮本地验收。生产环境、真实模型供应商和 v4 手机相机补验均独立于本轮。

## 默认工作台

参考为当日实际打开的 Google 翻译公开网页。使用无历史和无登录的 Chromium 160、简体中文、浅色、100% 缩放及 DPR 1。390 px 截图使用移动网页设置。译桌截图使用本机测试实例，译文为模拟模型输出。

| 视口和状态 | Google 翻译参考 | 译桌运行实拍 |
| --- | --- | --- |
| 1440×900 空白 | [![参考](screenshots/v5/reference-1440-empty.png)](screenshots/v5/reference-1440-empty.png) | [![译桌](screenshots/v5/transstack-1440-empty.png)](screenshots/v5/transstack-1440-empty.png) |
| 1440×900 源语言菜单 | [![参考](screenshots/v5/reference-1440-languages.png)](screenshots/v5/reference-1440-languages.png) | [![译桌](screenshots/v5/transstack-1440-languages.png)](screenshots/v5/transstack-1440-languages.png) |
| 1440×900 德语至简中 | [![参考](screenshots/v5/reference-1440-translated.png)](screenshots/v5/reference-1440-translated.png) | [![译桌](screenshots/v5/transstack-1440-translated.png)](screenshots/v5/transstack-1440-translated.png) |
| 390×844 空白 | [![参考](screenshots/v5/reference-390-empty.png)](screenshots/v5/reference-390-empty.png) | [![译桌](screenshots/v5/transstack-390-empty.png)](screenshots/v5/transstack-390-empty.png) |
| 390×844 源语言菜单 | [![参考](screenshots/v5/reference-390-languages.png)](screenshots/v5/reference-390-languages.png) | [![译桌](screenshots/v5/transstack-390-languages.png)](screenshots/v5/transstack-390-languages.png) |
| 390×844 德语至简中 | [![参考](screenshots/v5/reference-390-translated.png)](screenshots/v5/reference-390-translated.png) | [![译桌](screenshots/v5/transstack-390-translated.png)](screenshots/v5/transstack-390-translated.png) |

| 实测项 | Google 翻译 | 译桌经典浅色 |
| --- | --- | --- |
| 页面和输入面板 | `#ffffff` / `#ffffff` | `#fcfdff` / `#ffffff` |
| 空白译文面板 | `#f0f4f9` | `#f0f4fa` |
| 工具选中背景和文字 | `#d3e3fd` / `#0842a0` | `#e0ebfc` / `#244f9d` |
| 主文字和次文字 | 顶栏 `#1f1f1f`，原文控件 `#444746` | `#232b3a` / `#536078` |
| 输入面板边线和圆角 | `#e1e3e1`，16 px | `#dbe2ec`，14 px |
| 桌面顶栏高度、工具栏位置和宽度 | 64 px，`x=80, y=74, w=1280` | 60 px，`x=100, y=76, w=1240` |
| 桌面输入和译文栏宽 | 各 636 px，中间留 8 px | 各 619 px，由细线分隔 |
| 移动顶栏和工具栏左距 | 56 px，首个工具距左 12 px | 60 px，首个工具距左 12 px |

译桌保留独立顶栏、账号菜单、书库入口和显式翻译操作。桌面输入框高度为 200 px，移动端为 142 px。Google 桌面空态输入面板测得 166 px，移动空态折叠译文区域。译桌移动空态保留译文面板及复制、朗读位置。语言列表复用了译桌的语种、最近使用和搜索功能。320 px 无横向溢出，767 px 是单栏，768 px 切换为双栏。以 320×350 缩小视口模拟键盘占位，原文保持焦点时翻译按钮仍可滚动到可见区域。长文、复制及朗读调用通过模拟模型和浏览器 API 夹具验证。显式主题继续生效，旧记录有主题字段且缺少显式标记时按用户选择保留。

## 扩展浏览器证据

Windows 上的三种桌面浏览器均使用带界面的独立测试配置，正文回归预先授权回环测试主机。Linux 容器使用 Xvfb 虚拟显示器运行具备原生界面的浏览器，Chrome 和 Edge 加载原始解压包，Firefox 临时加载原始 ZIP。服务端仅使用模拟模型。[Chrome 划词、正文、滚动及恢复实录](screenshots/v5/chrome-flow.mp4)

| 浏览器 | 划词 | 正文双语 | 实拍 |
| --- | --- | --- | --- |
| Chrome `158.0.8127.38` | 登录回跳、配对、原页译文、Esc、撤销、多标签隔离、空选区及长选区零计量、换实例后清理并重新配对通过 | 首屏、滚动、法语追加、过滤、取消、恢复、轻路由、失败重试及 40 段后继续通过，另验 12,000 字符上限和替换原段后丢弃旧译文 | [划词](screenshots/v5/chrome-selection.png) · [正文](screenshots/v5/chrome-article.png) |
| Edge `159.0.4402.55` | 登录回跳、配对、原页译文、Esc、撤销、多标签隔离、空选区及长选区零计量、换实例后清理并重新配对通过 | 首屏、滚动、法语追加、过滤、取消、恢复、轻路由、失败重试、40 段后继续通过 | [划词](screenshots/v5/msedge-selection.png) · [正文](screenshots/v5/msedge-article.png) |
| Firefox `161.0.1` | 临时安装、登录回跳、配对、原页译文、Esc、多标签、空选区、换实例后重新配对通过。WebDriver 验证浏览器原生右键在无常驻权限的第二主机触发翻译 | 滚动、法语追加、停止及恢复通过 | [划词](screenshots/v5/firefox-selection.png) · [正文](screenshots/v5/firefox-article.png) |

Linux 会话中，三个浏览器的原生授权都只显示 `localhost`。授权后在无常驻权限的 `127.0.0.1` 测试页执行原生右键，读取系统剪贴板核对复制值，再按 Esc 关闭。Chrome 另验证拒绝授权时保持未配对，并通过工具栏弹窗启动正文、滚动加载和恢复原文。

| Linux 浏览器 | 原生权限 | 原生右键 | 复制后的结果 |
| --- | --- | --- | --- |
| Chrome `159.0.8154.58` | [授权弹窗](screenshots/v5/native-chrome-permission.png) | [右键菜单](screenshots/v5/native-chrome-menu.png) | [原页译文](screenshots/v5/native-chrome-native-result.png) |
| Edge `159.0.4402.55` | [授权弹窗](screenshots/v5/native-edge-permission.png) | [右键菜单](screenshots/v5/native-edge-menu.png) | [原页译文](screenshots/v5/native-edge-native-result.png) |
| Firefox ESR `153.9.0` | [授权弹窗](screenshots/v5/native-firefox-permission.png) | [右键菜单](screenshots/v5/native-firefox-menu.png) | [原页译文](screenshots/v5/native-firefox-native-result.png) |

[Chrome 正文操作入口](screenshots/v5/native-chrome-article-popup.png) · [滚动加载后的双语结果](screenshots/v5/native-chrome-article.png)

批次跟踪记录核对了段落 ID、字符数、取消及过滤结果。三种浏览器都通过恢复原文后在同页再次开启、已译段落零重发的检查。Chrome 强制终止扩展后台后，浮窗清除，扩展重启时保留配对，翻译不会重放。Chrome 还验证了受限页提示，以及缺少正文区域时提示改用划词并保持零请求。

手动复跑时安装开发包，在扩展设置输入 `http://localhost:5271`，确认浏览器只请求该主机访问权，并用本机测试账号完成配对。另开 `http://127.0.0.1:5271/__fixtures/help.html`，拖选第一段，在原生右键菜单使用「用译桌翻译」。验证译文在同页出现，点「复制译文」后粘贴到测试文本框，最后按 Esc 关闭。

## 代码和部署回归

| 检查 | 结果 |
| --- | --- |
| `npm run lint`、`npm run build` | 通过。Vite 提示主包大于 500 kB。 |
| `npm test` | 9 通过，含 SSE 终止事件与传输关闭解耦的回归。 |
| `npm run test:integration` | 8 通过，含 SQLite 和 workerd/D1。核对配对原子兑换、同源会话确认、设备隔离、批结果对齐、请求去重、用量和停用。 |
| 取消与隔离 | D1 真流测试验证设备专用取消和重复请求拒绝。SQLite 验证扩展请求不写历史，并合用网站额度账本。 |
| Wrangler 本地迁移及 dry-run | 7 个迁移已应用，Worker 绑定 D1 与 Static Assets。`wrangler dev` 中健康检查和 SPA 路由返回 200。 |
| Docker Compose 与 SQLite | API 和 Web 镜像已在本机构建。以临时 Compose 网络避开已有网段，在两容器内通过管理员初始化、成员登录、Nginx 流式输出、扩展配对/批译/撤销和在线备份。 |
| 网站 Playwright | 最终全量 80 通过、10 个计划跳过、0 失败。校正列表刷新及图片重试的测试同步，并修复 SSE 完成后阻塞在传输关闭的问题。三个引擎的主题首帧、历史恢复、Action 和图片停止/重试共 12 项专项复测通过。 |
| `npm audit --audit-level=moderate` | 通过，审计返回 0 项漏洞。 |
| 正式包地址限制 | 通过。HTTPS 保留配置的端口，生产包拒绝 HTTP、路径、查询和账号密码。开发包只为回环主机放行 HTTP。 |
| V4 设备及远端 | v4 的 iPhone/Android 相机真机补验单独跟踪。本次使用本地 D1、SQLite、模拟模型，远端与生产操作未运行。 |

10 个计划跳过项是 v4 的 Chromium 专项，在 Firefox 和 WebKit 中各跳过 5 项，包括 DevTools 安全区注入、多语 OCR 资源覆盖和 Worker 请求拦截。系统语音听感与真实供应商翻译质量未通过这套模拟环境验收。

## 构建产物

扩展版本为 `0.5.0`。四个 ZIP 在 Windows 和 Linux 分别构建，SHA-256 一致。安装、解绑、隐私与回滚见 [扩展使用手册](EXTENSION.md)。

| ZIP | SHA-256 |
| --- | --- |
| `transstack-0.5.0-chromium.zip` | `93e356545cf793ef2523289af151094ac90b3edb5dc2e7bfcfaf1ebb7ba70fc9` |
| `transstack-0.5.0-firefox.zip` | `04677bdf6e5c94754511296c286892631fa6422148f1647cfa5cc2dd5d5aab52` |
| `transstack-0.5.0-chromium-dev.zip` | `07c542fa769a8d1089c9bbb6c4124277f56bc5107f07c17f9c3b443bf511b615` |
| `transstack-0.5.0-firefox-dev.zip` | `f83fdc6e217ddf8937301a69a13cb9a45c408117676e8f18907a22e7d6d75f2d` |
