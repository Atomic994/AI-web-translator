# 译桌 · TransStack v4 验收

依据《TransStack_Codex_开发任务书_v4.md》，本轮沿用既有工作树。功能使用模拟账号、公开测试文字和模拟模型验收。

## 基线与复用

| 基线 | 核对结果 |
| --- | --- |
| 公开 `main` `5711e0e9` | 与 Git 远端公布的分支相符。已有文本工作台、SSE、账户、模型、历史、收藏和学习。 |
| 公开 `feat/advanced-translation` `e2925439` | 直接继承 `5711e0e9`，也是本地 HEAD 的父提交。已有 `/image` 同源 Tesseract OCR、`/document` 文档提取、`/compare` 模型对照及生词故事。在现有入口上改动，无需合并或覆盖这条分支。 |
| 本地 `feat/advanced-translation`，开工 HEAD `e90d398` | 有上轮尚未提交的 v3 工作。核对到全屏个人和管理员设置、六主题与原三态、浏览器工作区背景、统一认证壳、自有 WebP 登录图、Unsplash 管理接口和导航。沿用现有实现。实体设备软键盘和真实 Unsplash 仍未验收。 |
| 动手前实际运行 | lint、8 项单测，以及 Chromium 高级功能与历史查词的 5 条回归通过。旧版完整 v3 结果另见 [v3 验收报告](V3_ACCEPTANCE.md)。 |

交互参考了任务书列出的 Google 相机入口、Apple 拍后预览和 NextAI 回放设计。译桌使用原项目的代码、主题、权限和素材。

## 本轮改动

- 用户可见品牌由 `shared/brand.ts` 汇总，静态标题、公共站点默认值和界面共用。旧数据库只改默认回退值。已保存的站名原样保留，管理员可以在「设置 → 站点管理 → 站点设置 → 站点与注册」显式选择「使用默认站名」再保存。
- 主导航「翻译」直接进入文本工作台。「图片」「文档」「模型对照」在左上角「更多工具」侧栏同级显示，侧栏也可返回「文本」。历史、收藏、学习保持同组。
- 七个内置领域在工作台和后台列表跟随界面语言。管理员自行创建或重命名的领域显示已保存的名称。已有领域 ID 和实际翻译指令继续用于请求。
- 根据所有者的手机试用反馈，拍照和相册统一放在工作台的「图片」页（`/image`）。点击拍照会将后置相机提示传给浏览器。用户先看原图，能用手势或滑块裁切，能旋转或使用全图。浏览器处理 EXIF 方向，按项目原有文件和像素限制校验。HEIC/HEIF 无法打开时显示替代方法。
- 打开「翻译选项」时焦点停在面板，用户再选择操作、模型或领域。手机账号菜单与触发按钮同宽、两边对齐。
- 工作台页头、拍照工作区和「更多工具」侧栏根据屏幕安全区留出边距，避免横屏刘海遮住导航和操作按钮。
- 调用原有同源 Tesseract.js 7 Worker 与 WebAssembly。浏览器持有 Worker，从加载阶段起即可取消。重拍、移除照片或离开页面会释放旧任务与预览。语言包与照片保留在浏览器的处理链路内。选择德语或法语时才加载对应资源。
- 识别结果先进入可编辑原文。只有点击翻译才发送文字，图片页继续使用 `saveHistory: false`。支持复制译文及换目标语言后手动重译。
- OCR 置信度较低时保留识别文字并提醒校对。空白图、语言包加载失败和处理超时分别提示。语言包加载失败时，保留上一次校对结果或手工输入的文字。
- OCR 超时和停止操作也覆盖 Worker 启动前的 Canvas 编码。编码或预览失败时可缩小照片、重试或手工输入。停止翻译保留当前源文，旧任务结束时不会覆盖新任务。
- 历史恢复沿用明确的回放状态。旧模型和旧 Action 继续显示在历史中。恢复阶段保持请求量不变，选择重译或编辑后按现行授权解析模型与 Action。已删 Action 回退到内置翻译。

## 图片资源

测试图为本机生成的文字标签，不含用户照片。以下为 `4.0.0_best_int` 压缩包大小。在文本首页没有 OCR 资源请求。实际耗时受设备、网络和缓存影响。

| 语言包 | 压缩字节 |
| --- | ---: |
| 英语 `eng` | 2,952,873 |
| 简体中文 `chi_sim` | 1,718,768 |
| 繁体中文 `chi_tra` | 1,656,239 |
| 日语 `jpn` | 2,030,256 |
| 德语 `deu` | 1,333,102 |
| 法语 `fra` | 707,406 |

增量训练数据的上游条款列在 [Apache-2.0 许可](TESSDATA-LICENSE.txt)。Worker 消息使用锁定的 Tesseract.js 7 版本，升级该依赖时应重跑图片用例及两套部署的资源加载测试。

Windows 桌面 Chromium 实测，英语首次 1.46 秒，简中首次/再次 1.69/0.93 秒，繁中 1.12/1.53 秒，日语 1.10/1.11 秒，德语 1.10/1.40 秒，法语 1.14/0.88 秒。测试使用本机 HTTP 与程序生成的短标签，时间包含资源加载和识别。

## 验收记录

| 检查 | 结果 |
| --- | --- |
| `npm ci --prefer-offline --no-audit` | 通过。首次被旧 Wrangler 调试进程锁住 `esbuild.exe` 和 `workerd.exe`，关闭该实例后重装成功。 |
| `npm run lint`、`npm run build -- --logLevel warn` | 通过。构建仍有 Vite 主分块体积提示。 |
| `npm test`、`npm run test:integration` | 8 项单测、7 项集成通过，含 SQLite 与 workerd/D1 的服务端回归。 |
| `npm run test:e2e` | v4 首次验收时，Chromium、Firefox、WebKit 完整回归共 56 项通过，4 项跳过，0 失败。首轮 WebKit 偶发在选图后等待预览超时，调整选图输入清理和图片页切换后，WebKit 专项连续三次和完整回归均通过。 |
| 2026-12-12 完整 E2E 复跑 | Chromium、Firefox、WebKit 共 70 项通过，8 项按计划跳过，0 失败，0 项不稳定，耗时 9.2 分钟。跳过项为只在 Chromium 执行的多语 OCR 压测和 Worker 请求拦截用例。三浏览器均完成选图交接、旋转裁切、校对和显式翻译，以及历史恢复回归。 |
| P0 补验 `npm run test:e2e -- tests/e2e/v4.spec.ts` | 三浏览器 12 项通过，6 项按计划跳过，0 失败。验证损坏图和超限图拒绝、粘贴图选区裁切、空白图提示、语言包下载失败及重试，以及断网后保留手工输入。WebKit、Firefox、Chromium 的粘贴用例均注入图片夹具并验证页面处理。另用本地模糊图确认低置信度提示保留了可编辑文字。 |
| OCR 生命周期 `npm run test:e2e -- tests/e2e/v4.spec.ts tests/e2e/advanced.spec.ts tests/e2e/history-dictionary.spec.ts` | 三浏览器 34 项通过，8 项按计划跳过，0 失败。覆盖编码卡住后的重试、预览失败后手工翻译、停止图片翻译后的手动重试。Chromium 额外验证退出期间 OCR Worker 结束，下一账号没有旧照片、原文或译文。 |
| 模型对照独立重试 | Chromium、Firefox、WebKit 均通过。停止一个模型后，另一个模型的译文保持可用。点击重试只为被停止的模型发送一条请求。 |
| 历史恢复与中文组词 | `npm run test:e2e -- tests/e2e/history-dictionary.spec.ts` 三浏览器 9 项通过。打开自动翻译时，恢复停用模型和已删除 Action 的记录保持零新增请求、零额度变化。浏览器模拟中文组词，确认组词期间不会翻译，提交后仅发出一次最终文本。关闭自动翻译时，从收藏恢复维持零新增请求、零额度变化，点击「重新翻译」才提交。 |
| 品牌升级 | 新装、旧设置缺站名、旧站名与自定义站名均验证。管理员显式恢复默认可立即更新标题。 |
| 图片边界 | 同源资源按需加载，文件 fixture 可识别。任务开始前无翻译 POST。取消识别、换图和 HEIC 提示后手工输入均通过自动化。CJK 测试允许 Tesseract 插入字间空格，保留原始文字供用户校对。 |
| `wrangler d1 migrations apply DB --local`、`wrangler deploy --dry-run`、`wrangler dev` | 通过。隔离 D1 应用了 `0001`–`0005`，最终构建打包了 290 个静态文件。Vite 重建后重启本地 Wrangler，验证 Static Assets 确实加载最终产物。浏览器实际加载 Worker、WASM JavaScript 和语言包，验证 MIME、CSP、认证深链、EXIF JPEG 和 WebP。 |
| Docker Compose config/build/local smoke | 通过。隔离 SQLite 卷和仅本机监听的 Nginx 验证邀请码、增量 SSE 和在线备份。同一镜像执行图片 OCR、EXIF JPEG、WebP、资源 MIME 与 CSP。 |
| 改目录后的局域网预览 | 本机验证通过。`transtock` 中的预览通过 `http://192.168.199.77:5273/login` 登录，验证侧栏、选图、本机识别、模拟翻译和 HTTP 下复制。Windows 宿主机和 WSL 分别通过此地址取得健康检查响应。手机连通性和原生相机留待真机验收。复核 Compose 项目名仍为 `translator-dev`。 |
| P0 双部署补验 | Workers/D1、Docker/SQLite 及局域网预览在当前构建下通过 EXIF 方向、语言包请求中断、恢复连接后重试。浏览器记录未出现 CSP 违规、图片上传或跨域请求。 |
| OCR 编码超时补验 | 本地 Workers/D1、Docker/SQLite 和局域网预览验证 EXIF 方向、模拟 Canvas 编码无响应、超时后保留草稿，以及重试后正常识别。测试将超时缩短为 150 毫秒，生产构建保留 90 秒时限。 |
| 2026-12-12 构建与部署复核 | lint、8 项单测、7 项集成测试、新构建、Wrangler dry-run 和 Docker Compose 配置通过。新构建与局域网预览的 284 个普通文件逐个核对 SHA-256，一致。已通过烟测的 Docker 镜像内，静态首页、OCR Worker、德语与法语语言包也与当前预览一致。 |
| 横屏安全区专项 | 修复前，注入 40px 顶部安全区后标题起点约为 20px，用例失败。修复后通过。三浏览器的导航安全区、拍照链路和语言选择专项共 7 项通过、2 项按计划跳过。安全区注入只在 Chromium 执行。Lint、构建、Wrangler dry-run 和 Docker Web 镜像构建通过。Docker 内样式文件哈希与本机构建一致，局域网预览返回同一版样式。 |
| 领域与正式图标专项 | 构建和 lint 通过。15 个界面语言文件的领域字典齐全。Chromium、Firefox、WebKit 共 7 项通过、2 项按计划跳过，验证领域随界面语言显示、自定义名称保留、请求仍使用原 ID、图标格式与尺寸及安全区回归。Wrangler dry-run 和 Docker Web 镜像构建通过。三个图标均由本地 Workers Static Assets、Docker Nginx 和局域网预览以正确 MIME 返回。 |
| 手机菜单与拍照入口复测 | Chromium、Firefox、WebKit 共 16 项通过、2 项按计划跳过。验证打开翻译选项后焦点停在面板、Tab 可进入内部字段、320px 和 390px 下账号菜单与按钮对齐，以及从图片页选择测试图并经 OCR、校对和手动翻译。另在中文 WebKit 的 iPhone 触屏模拟中验证三项反馈，新版真机结果待补。构建、lint、Wrangler dry-run、本地 Docker Web 构建通过。 |
| 左上角侧栏复测 | 构建和 lint 通过。Chromium、Firefox、WebKit 共 13 项通过、2 项按计划跳过。验证根页默认文本、侧栏的工具导航和键盘收起、各工具路由、窄屏账号菜单和从图片页选图至手动翻译。中文 WebKit 的 iPhone 触屏模拟验证左上角入口、同级工具和无横向溢出。 |
| 工作台提示、语音试听和登录图库 | 构建、lint、8 项单测和 7 项集成测试通过。全量 E2E 首轮 77 项通过、10 项按计划跳过，3 项因测试脚本同时匹配两个裁切预览标题而失败。修正后 Chromium、Firefox、WebKit 专项共 9 项通过，覆盖浏览器语音模拟、背景轮换、Unsplash 署名、CDN 报错和超时回退、手机认证页零背景请求。设备实际发音待测。 |
| 登录背景双部署复测 | Wrangler dry-run、本地 D1 迁移、Docker Compose 配置和 Web 镜像构建通过。Worker 重新启动后使用最终静态资源。两套部署的健康检查、站点配置、新封面的 WebP MIME，以及桌面浏览器刷新后两张封面的实际加载均通过。Docker 烟测用临时网络避开本机既有重叠子网。 |
| 十张图库、60:40 和 Safari 试听反馈 | 构建、lint、8 项单测、7 项集成测试通过。浏览器专项首轮 6 项通过、3 项因语音用例的选择器同时匹配语言下拉框和文本框而失败。修正后 Chromium、Firefox、WebKit 共 9 项通过，覆盖十张轮换、窄桌面分栏、三种认证页的窄屏行为，以及模拟的中文语音匹配、启动超时和系统语音重试。Wrangler dry-run、本地 Workers/D1 和 Docker/SQLite 的健康检查及新增缩略图和最大档 WebP 验证通过。iPhone 真机发音待复测。 |
| 实体 iPhone Safari、Android Chrome | iPhone Safari 已收到用户自测反馈和三张真机截图，检查范围见下方。相机权限、取景器、照片库、软键盘和真机耗时仍需逐项补记。Android Chrome 暂无真机结果。 |
| 真实 Unsplash、远端 D1 与生产部署 | 未执行。按任务范围仅运行模拟数据、本地实例和 dry-run。 |

| 页面证据 | iPhone WebKit 模拟 | Android Chromium 模拟 | 桌面 Chromium |
| --- | --- | --- | --- |
| 入口 | [查看](screenshots/v4/iphone-webkit-emulation-entry.png) | [查看](screenshots/v4/android-chromium-emulation-entry.png) | [查看](screenshots/v4/desktop-chromium-entry.png) |
| 更多工具侧栏 | [查看](screenshots/v4/iphone-webkit-emulation-tools.png) | [查看](screenshots/v4/android-chromium-emulation-tools.png) | [查看](screenshots/v4/desktop-chromium-tools.png) |
| 预览与裁切 | [查看](screenshots/v4/iphone-webkit-emulation-crop.png) | [查看](screenshots/v4/android-chromium-emulation-crop.png) | [查看](screenshots/v4/desktop-chromium-crop.png) |
| OCR 后校对 | [查看](screenshots/v4/iphone-webkit-emulation-proofread.png) | [查看](screenshots/v4/android-chromium-emulation-proofread.png) | [查看](screenshots/v4/desktop-chromium-proofread.png) |
| 翻译与复制 | [查看](screenshots/v4/iphone-webkit-emulation-result.png) | [查看](screenshots/v4/android-chromium-emulation-result.png) | [查看](screenshots/v4/desktop-chromium-result.png) |

2026-12-12 的新界面浏览器截图包括[浅色桌面登录与《阅读桌》](screenshots/v4/desktop-login-reading-desk.png)、[深色手机尺寸的本地背景图库](screenshots/v4/mobile-settings-background-gallery.png)和[深色手机尺寸的语音试听](screenshots/v4/mobile-settings-speech-preview.png)。手机尺寸截图来自 390 px 触屏模拟。

后续实拍包括[桌面 60:40 与《海岸线》](screenshots/v4/desktop-login-sixty-forty.png)、[十张封面的后台图库](screenshots/v4/desktop-background-gallery.png)和[手机尺寸的中文试听设置](screenshots/v4/mobile-settings-speech-language.png)。语音设置截图来自 390 px 触屏模拟。

## 本地运行、升级和回滚

1. `npm ci`、`npm run build`、`npm run preview:local`。调试账号为 `admin`，密码为 `password`。局域网地址和端口通过 README 中的预览环境变量设置。含十张封面及新版语音试听的本轮预览为 `http://192.168.199.77:5276/login`。
2. Docker 与 Workers 各按 [部署文档](DEPLOYMENT.md) 在隔离的本地数据库验证。v4 未新增数据库迁移。若数据库尚未应用 v3 的 `0005_login_background.sql`，先使用当前仓库的既有迁移流程完成升级。
3. 本地工作目录使用 `transtock`。改名时在本地 `.env` 固定原 Compose 项目名 `translator-dev`，仓库配置保持原样。其他已有实例可设置自己的 `COMPOSE_PROJECT_NAME` 或在命令中加 `-p` 指定原项目名。升级和回退都使用同一个项目名、卷、主密钥和 origin。
4. 如需临时隐藏拍照，在 `src/features/advanced/ImageFileButtons.tsx` 的 `inputs` 中移除 `camera` 配置行再重新构建。保留 `gallery` 配置即可继续相册、桌面选图和粘贴。整版回滚使用同一数据库及密钥恢复前一版 Worker + 静态资源，或恢复配套的 Docker API 与 Nginx 镜像。

## 正式图标

所有者选定 **03 对照阅读**。登录页和工作台显示随主题着色的标志。浏览器使用 [SVG favicon](../public/favicon.svg) 和 [32px PNG](../public/favicon-32.png)，Safari 主屏幕使用经典蓝色主题的 [180px 图标](../public/apple-touch-icon.png)。[原始候选对照](brand-candidates/comparison.png) 留作选型记录。

## 真机验收与后续

2026-12-12，所有者提供三张 Safari 真机页面截图。[旧版工作台和当时的拍照／相册入口](screenshots/v4/iphone-safari-device-workspace.png)、[旧版更多工具侧栏](screenshots/v4/iphone-safari-device-tools.png)、[历史页](screenshots/v4/iphone-safari-device-history.png)。所有者随后反馈翻译选项自动打开内部菜单、账号菜单偏宽和拍照入口重复，并确认修改后这三处交互在手机端复测通过。工具导航移至左上角后，所有者再次在手机端确认侧栏等界面通过。

- 在 iPhone 上用 Safari、在 Android 上用 Chrome，连接预览电脑所在的局域网并登录。测试用文字可在另一屏幕显示或写在纸上，例如 `READING ROOM / OPEN AT 09:00`。
- 先打开工作台左上角的侧栏，进入「图片」再点「拍照」。取消后确认仍可输入文字，再拍取测试图。核对预览方向，旋转一次并裁出一行。点击「识别文字」，校对原文并确认译文区保持空白，再点翻译、复制并粘贴回空白输入框确认。
- 从「相册」换一张横图或竖图，重复识别。若系统支持拒绝相机访问，再确认拒绝后仍可从相册识别或手工输入。弱网时可在识别资源加载阶段停止，恢复连接后重试。
- 在原文框调出软键盘，编辑测试文字，收起键盘后确认仍能看到「开始翻译」。横竖屏各检查一次，确认拍照、裁切、识别和翻译按钮可触达。
- 各自填下面一列。首次和再次耗时均从点击「识别文字」计到可编辑原文出现，记录所用语言和网络。截图或录屏只展示测试图，可用一段录屏交代取消、重拍和复制结果。
- 按任务书顺序，P0 含真机矩阵。P1 的译文查词、会话前进/后退、逐条历史复制和 Action 快捷入口/试用待 P0 真机验收后开始。真实 Action 与历史过滤、历史恢复和回退行为继续使用现有能力。
- P2 的语音输入、面对面对话、照片区域叠译、Listing 硬信息检查和模型评分保留为后续候选。

| 真机检查 | iPhone Safari | Android Chrome |
| --- | --- | --- |
| 测试日期、手机型号、系统与浏览器版本 | 2026-12-12，iPhone Safari。机型及版本待补 | 待填写 |
| 局域网访问和导航 | 已通过。截图显示工作台、记录与学习导航、历史页和旧版侧栏。左上角侧栏由所有者后来在手机上复测确认 | 待测 |
| 相机拍照、相册选图 | 旧版工作台入口已确认可见。新版图片页入口、系统取景和选图结果待复测 | 待测 |
| 取消、重拍、拒权或相机不可用时的降级 | 待测 | 待测 |
| 横图和竖图方向、旋转、裁切和恢复全图 | 待测 | 待测 |
| 软键盘校对、手动翻译、复制和粘贴 | 待测 | 待测 |
| OCR 语言、网络、首次与再次耗时 | 待测 | 待测 |
| 截图或录屏、异常步骤 | 已收到页面截图。所有者确认翻译选项、账号菜单、拍照入口三处交互复测通过；拍照链路证据待补 | 待填写 |
