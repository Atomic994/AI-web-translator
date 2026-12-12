# v3 本地验收报告

验收依据为 2026-12-11 的《AI-web-translator_Codex_开发任务书_v3_修正版》及其同级 `reference/`。工作分支为 `feat/advanced-translation`，改版前对照使用该分支的 `e90d398`。截图均在本机用浏览器渲染，账号、翻译服务和 Unsplash 数据均为测试夹具。

## 页面实拍

| 页面 | 桌面浅色 · 1440×900 | 桌面深色 · 1440×900 | 手机浅色 · 390×844 | 手机深色 · 390×844 |
| --- | --- | --- | --- | --- |
| 登录 | [浅色](screenshots/v3/login-desktop-light.png) | [深色](screenshots/v3/login-desktop-dark.png) | [浅色](screenshots/v3/login-mobile-light.png) | [深色](screenshots/v3/login-mobile-dark.png) |
| 账户设置 | [外观](screenshots/v3/settings-desktop-light.png) | [外观](screenshots/v3/settings-desktop-dark.png) | [分类](screenshots/v3/settings-index-mobile-light.png) · [详情](screenshots/v3/settings-mobile-light.png) | [分类](screenshots/v3/settings-index-mobile-dark.png) · [详情](screenshots/v3/settings-mobile-dark.png) |
| 站点设置 | [浅色](screenshots/v3/admin-desktop-light.png) | [深色](screenshots/v3/admin-desktop-dark.png) | [分类](screenshots/v3/admin-index-mobile-light.png) · [详情](screenshots/v3/admin-mobile-light.png) | [分类](screenshots/v3/admin-index-mobile-dark.png) · [详情](screenshots/v3/admin-mobile-dark.png) |
| 登录背景配置 | [浅色](screenshots/v3/unsplash-desktop-light.png) | [深色](screenshots/v3/unsplash-desktop-dark.png) | [浅色](screenshots/v3/unsplash-mobile-light.png) | [深色](screenshots/v3/unsplash-mobile-dark.png) |

- 邀请码注册 [桌面](screenshots/v3/register-desktop-light.png) · [手机](screenshots/v3/register-mobile-light.png)
- 密码重置 [桌面](screenshots/v3/reset-desktop-light.png) · [手机](screenshots/v3/reset-mobile-light.png)
- Unsplash 模拟发布 [后台已发布与裁切预览](screenshots/v3/unsplash-published-desktop.png) · [登录页摄影署名](screenshots/v3/login-unsplash-attribution.png)
- 浏览器 DPR 2 [768×1024](screenshots/v3/login-768-dpr2.png) · [1440×900](screenshots/v3/login-1440-dpr2.png) · [1920×1080](screenshots/v3/login-1920-dpr2.png)
- 改版前登录 [桌面](screenshots/v3/before-login-desktop.png) · [手机](screenshots/v3/before-login-mobile.png)
- 改版前个人设置 [桌面](screenshots/v3/before-settings-desktop.png) · [手机](screenshots/v3/before-settings-mobile.png)
- 改版前站点设置 [桌面](screenshots/v3/before-admin-desktop.png) · [手机](screenshots/v3/before-admin-mobile.png)

### 工作台导航复验

本轮将文本、图片、文档和模型对照放在「翻译」下，将历史、收藏和学习放在「记录与学习」下。管理员从用户名菜单进入设置后，可在个人设置和站点管理之间切换。源语言与目标语言共用一个可搜索的展开列表，支持最近使用、当前项标记和键盘选择。

| 页面 | 桌面浅色 | 桌面深色 | 手机浅色 | 手机深色 |
| --- | --- | --- | --- | --- |
| 目标语言 | [浅色](screenshots/v3/workbench/languages-desktop-light.png) | [深色](screenshots/v3/workbench/languages-desktop-dark.png) | [浅色](screenshots/v3/workbench/languages-mobile-light.png) | [深色](screenshots/v3/workbench/languages-mobile-dark.png) |
| 个人设置 | [浅色](screenshots/v3/workbench/personal-desktop-light.png) | [深色](screenshots/v3/workbench/personal-desktop-dark.png) | [浅色](screenshots/v3/workbench/personal-mobile-light.png) | [深色](screenshots/v3/workbench/personal-mobile-dark.png) |
| 站点管理 | [浅色](screenshots/v3/workbench/admin-desktop-light.png) | [深色](screenshots/v3/workbench/admin-desktop-dark.png) | [浅色](screenshots/v3/workbench/admin-mobile-light.png) | [深色](screenshots/v3/workbench/admin-mobile-dark.png) |

截图来自局域网预览。手机使用 390×664 的触屏浏览器视口，桌面为 1440×900。局域网预览、Workers 与 Docker 均验证了登录后的语言选择器和账号入口。

本轮构建、lint、8 项单测和 7 项集成测试均通过。三浏览器 E2E 完整复跑通过 48 项。首轮 WebKit 有两项失败，分别涉及恢复历史和切换翻译页后打开语言列表。新增用例改为等待目标页面标题出现后再点击语言按钮，两项均在复跑中通过。Workers 本地迁移、静态资产打包及 Docker 的 SSE 与 SQLite 备份也通过。本轮自动化使用触屏视口模拟，实体手机尚未实测。

## 参考与代码改动

| 参考 | 翻译器 v3 |
| --- | --- |
| 修正版的四张设置实拍及 Image Studio 固定提交 `b583bf1fe9e4750dbf941970affc6d22bd587e65` 中的 `SettingsModal.tsx` 和 `AppearanceSettings.tsx` | `SettingsLayout.tsx` 提供全屏顶栏、208 px 桌面分类栏和独立滚动详情。`SettingsPage.tsx` 与 `AdminPage.tsx` 分别保留个人、站点的原有字段，移动端按分类进入详情。 |
| 六张主题样卡和工作区背景预览 | `appearance.ts`、`theme.store.ts`、`theme.css` 与 `theme-init.js` 共用主题值、账户隔离的色板和背景，以及 CSP 兼容的首屏主题。服务端三态继续同步。 |
| Image Studio 的 `AccountGate.tsx`、壳比例和窄屏规则 | `AuthShell.tsx`、`AuthForm.tsx`、`LoginBackdrop.tsx` 共用翻译器的品牌、会话和三种认证流程。图片由翻译器绘制，手机直接显示表单。 |
| 任务书的 Unsplash 配置和官方 API 规则 | `LoginBackgroundSettings.tsx` 管理连接、预览、应用和撤回。`server/src/login-background.ts` 在两套运行时共享权限、加密、校验、下载统计与发布逻辑。`0005_login_background.sql` 追加配置和发布尝试两张表。 |
| 既有 CSP、翻译和学习行为 | `public/_headers`、`nginx.conf` 的图像白名单新增 `images.unsplash.com`。Vite 将字体输出为同源文件。学习表单在模型列表返回时保留草稿，客户端在收到终止事件时即时显示流式结果。 |

## 独立登录封面

《Across languages》是本次为翻译器绘制的纸页、网格与原创文字组合。生成脚本从几何形状、色值和文字排版绘制 1920×2400 母版，随后缩小导出三档 WebP。原始参考图与摄影均未进入绘制流程。Pillow 12.2.0 调用本机 Georgia 和 Segoe UI 字体进行栅格化，分发内容为生成后的 WebP。

| 分辨率 | 文件体积 |
| --- | ---: |
| 960×1200 | 33,102 B |
| 1440×1800 | 58,484 B |
| 1920×2400 | 82,222 B |

后续增加的《阅读桌》使用同一脚本从头绘制 1920×2400 母版。构图包括橄榄色衬页、带原创文字的笔记页和铅笔，使用与原封面相同的 4:5 比例和裁切焦点。三档 WebP 依次为 36,332 B、60,128 B 和 83,412 B。

本地图库继续扩充至 10 张，新增《海岸线》《夜行列车》《田野笔记》《纸上桥梁》《城市来信》《缓潮》《红线》《清晨索引》。八张新封面由同一脚本绘制原创图案与排版，母版均为 1920×2400，新封面的最高分辨率 WebP 为 60,814–82,432 B。全部十张额外生成 320×400 WebP 缩略图供后台图库读取。

封面文件放在 `public/login-cover/`，避免 Nginx 把认证页面 `/login` 识别成静态目录。桌面使用 `object-fit: cover`、焦点 `center 49%`，按容器半屏宽度和竖图撑满可用高度所需的宽度中较大一项选择档位。实拍中 768、1440、1920 px 宽的 DPR 2 页面各请求一张图，分别选择 1920、1440、1920 px 档位。以 Pillow 重新生成时，指定同款系统字体可复现构图。

```powershell
python scripts/generate-login-cover.py --serif C:/Windows/Fonts/georgia.ttf --sans C:/Windows/Fonts/segoeui.ttf
```

## 本地运行与逐页复核

1. `npm ci` 后运行 `npm run build`、`npm run preview:local`，在 `http://localhost:5271/login` 用 README 的测试账号进入。本机如有旧预览，可用 `TRANSLATOR_PREVIEW_PORT` 指定空闲端口。
2. 在 1440 和 390 px 宽度查看三个认证入口，切换系统浅深色并刷新。在账户设置依次选择六种色板，调整四种背景，返回工作台后刷新核对。
3. 以管理员身份打开站点设置，移动端逐层进入「站点设置 → 站点与注册」。编辑站名、切换分组后回看草稿，保存并刷新确认。
4. 在「站点设置 → 登录背景」按 README 测试 Unsplash。自动化用本地 WebP 模拟官方 CDN，人工预览的测试照片会在远程不可用时回退。浏览器测试覆盖候选、裁切、署名、发布、撤回和图片加载失败。管理员密钥、邀请码和令牌使用本地模拟值。
5. 按 [部署文档](DEPLOYMENT.md) 分别对 Workers 和 Docker 复核深链接、主题脚本、管理员权限和 API 响应。两套环境共用 API、数据库迁移和前端产物。

## 检查结果

| 检查 | 状态 | 证据 |
| --- | --- | --- |
| `npm ci --prefer-offline --no-audit` | 通过 | Node 24.15.0 下安装 599 个锁定依赖。首次执行遇到本地 Wrangler 占用 `esbuild.exe`，结束同项目的调试实例后重跑通过。 |
| `npm run lint`、`npm run build -- --logLevel warn` | 通过 | TypeScript 服务端和前端编译成功。Vite 继续提示有主分块超过 500 kB，构建成功。 |
| `npm test` | 通过 | 8 项全过，包含 SSE、四协议 URL、凭据绑定、Worker 出站、图像头校验。 |
| `npm run test:integration` | 通过 | 7 项全过，含 SQLite 与 workerd/D1、四协议和双成员翻译、账号隔离、历史及用量、备份恢复、Unsplash 并发、加密、429、断网和超时。 |
| `npm run test:e2e -- --reporter=dot` | 通过 | Chromium、Firefox、WebKit 各 15 项，共 45 项通过。含认证、权限、设置分组、草稿失败留存、六套主题、系统切换、刷新与账号隔离、旧数据导出及 Unsplash 发布和回退。 |
| 额外认证错误演练 | 通过 | 在真实 Chromium 页面模拟登录 429 与断网，验证可读错误和用户名保留。 |
| `npx wrangler d1 migrations apply DB --local` | 通过 | 使用隔离的 `.wrangler/v3-accept` 持久目录应用 `0001` 至 `0005`。 |
| `npx wrangler deploy --dry-run` | 通过 | 打包 Worker、D1 绑定和 290 个静态文件。 |
| 本地 `wrangler dev` 浏览器烟测 | 通过 | 三个认证入口、`/settings`、`/admin` 的直接访问与刷新，登录、首屏脚本、本地 WebP、CSP 及登录后的未知 API JSON 404。 |
| `docker compose config --quiet`、`docker compose build` | 通过 | Node API 和 Nginx Web 镜像构建成功。通过隔离的子网和 SQLite 卷运行。 |
| Docker HTTP、浏览器与数据烟测 | 通过 | 在实际 Nginx 验证深链直达与刷新、同源首屏脚本、WebP、CSP、JSON 404。两个邀请码账号共享模拟模型，收到分段 SSE，在线 SQLite 备份成功。首次浏览器检查发现 `/login` 与静态目录冲突，迁移封面路径后复验通过。 |
| 屏幕尺寸及颜色 | 通过 | 在 1440×900、768×1024、390×844 和 320 px 检查布局，复核三档 DPR 2 实拍。在 Chromium 计算的主要前景、弱文本、按钮和状态文本色对中，最低对比为 5.94:1。 |
| 真实 Unsplash、远端 Cloudflare、生产部署 | 未运行 | 本轮验收使用 Stub 和隔离环境，无需真实 Key、远端 D1 或真实模型。 |
| 真机软键盘和第三方密码管理器 | 未运行 | 浏览器测试覆盖 320 px、缩小视口后滚动至提交按钮、密码显隐和语义化 `autocomplete`。系统软键盘和密码管理器弹窗需要对应实体设备或真实浏览器配置。 |

六套色板和壁纸在本浏览器按账号保存，跨设备同步沿用原三态。新增界面文案覆盖简中和英语，其他语言使用既有翻译及英语回退。Unsplash 当前仅查看每个图集前 12 张，适用于从候选图里固定选择一张。

## 回滚顺序

1. 管理员进入「站点设置 → 登录背景」，点击「切回本地背景」。打开新的访客窗口访问三个认证入口，核对 `/api/site` 省略 `loginPhoto`。
2. 如需撤回整版，备份数据库、当前应用版本与配套主密钥。先在隔离环境验证，再将前端资产、Hono API 和 CSP 随应用版本一起恢复到原版本。Docker 用相同版本的 web 和 api 镜像，Workers 用对应的 Worker 和 Static Assets 版本。
3. 保留 `0005_login_background.sql` 创建的表和迁移记录。它只追加表，向后兼容 v2 的账号、邀请码、翻译历史和配额。按 [备份与恢复流程](MIGRATION.md) 处理确实需要的数据库恢复。
