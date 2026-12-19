# TransStack 网页翻译扩展 V8 验收记录（0.6.8）

基线为 `main` 提交 `45a2fcc1905424629e480c632952d505038fa30d`（`v0.6.8`）。本记录对应未提交的工作树改动（`workingTree: dirty`），扩展与服务器版本均为 `0.6.8`。未执行提交、推送、公网部署、商店提交、签名发布或生产变更。

`0.6.9` 在以下验收代码上仅统一版本号并重新构建发布包；浏览器与性能数据对应本轮 `0.6.8` 验收构建。

## 完成范围

- 正文双语、选区翻译、查词、保存生词本与弹窗快速任务已拆分生命周期；查词/保存/关闭词卡不打断正文，旧会话或旧账号响应不能写入当前页面。
- 使用有效上限 `min(2000, model.maxInput, site.maxInput)` 按每批 8 片、每轮 40 片/12,000 字符装箱；超长段按句子及 Unicode 安全边界拆分并以稳定 ID 聚合。页面会话上限独立为 160 个采样文本/240 个节点，不自动提高。状态未知的请求不自动重发。
- 站点偏好只含规范化 origin、目标语言、显示模式与划词按钮开关。保存偏好、悬停、切换显示模式或显示词卡不会发起翻译；正文模式开启后，滚动可触发视口段落分批。重复词按实际 Selection Range 映射原句，上下文与生词本字段均需显式确认，不完整回传术语表。
- P1 已包含显式区域选译、增量 DOM/虚拟行/无限滚动与 SPA 清理、`Alt+Shift+P` 指针/焦点段翻译、最近语言对与显式第二目标语、受限表格/代码和原样式回滚、固定 `/document` PDF 工作台入口。未引入常驻全站访问、内置 PDF 读取、表单自动翻译、视频字幕或 Safari/iOS 支持。
- 构建脚本按实际 ZIP 字节计算哈希并写入三店候选目录，生成 `submission.json`、`checksums.json`、`manifest-checks.json`、`version-compatibility.json`、`source-manifest.json`、发布说明、审核材料与构建说明。

## 真实浏览器验收

测试机为 Windows 桌面环境；后端均为隔离夹具：内存 SQLite + 固定 100 ms 模拟模型。dev 使用 `dist-extensions/dev/` 开发包访问 `http://localhost:8689`；正式通道使用生产候选包访问本地隔离 HTTPS 夹具 `https://localhost:8688`（测试脚本允许本机证书，不是公网部署）。

| 浏览器 | 版本 | 加载方式 | dev localhost | 正式 HTTPS |
| --- | --- | --- | --- | --- |
| Chrome | `159.0.8154.59` | 候选解压目录（ChromeDriver） | 53/53，65.2 s | 53/53，66.0 s |
| Edge | `159.0.4402.55` | 候选解压目录（EdgeDriver，显式加载） | 53/53，79.6 s | 53/53，78.6 s |
| Firefox | `161.0.1` | 候选目录临时附加组件（geckodriver） | 53/53，93.3 s | 53/53，88.5 s |

三浏览器均覆盖配对/撤销、手动输入、选区与查词/生词本、正文与查词并行、分批及超长段恢复、三态切换、跨账号/SPA/虚拟行/无限滚动清理、显式区域翻译、固定 PDF 入口与受限段保护。全部报告记录 `signed: false`、`realProviderVerified: false`。

证据：`artifacts/extension-acceptance/extension-browser-acceptance-{dev,production}-{chrome,edge,firefox}.json`，截图位于 `artifacts/extension-acceptance/screenshots/`。

## 性能与回归

Chrome `159.0.8154.59`、dev localhost、固定 100 ms 上游延迟、每个场景运行 5 次；基线源码位于 `artifacts/v8-baseline-src`（dev ZIP `523140944a9ed56c72bd658541b75d116ba8e254652aa396dcea631ff41257d6`），候选 dev ZIP 为 `f6895f1688d7ac5c9cc390c6d9af3c8d5db5c86bbdad119bd1ccd6fb817345e1`。

| 段落场景 | 基线首段中位数 | 候选首段中位数 | 变化 |
| --- | ---: | ---: | ---: |
| 10 段 | 351.8 ms | 276.9 ms | -21.3% |
| 50 段 | 368.0 ms | 263.0 ms | -28.5% |
| 200 段 | 352.7 ms | 261.4 ms | -25.9% |

200 段场景达到会话上限：40 批/请求、160 个片段、17,395 字符；500 次合成 DOM 变化后根查询/批次/浮层增量均为 0，未授权文本 0，重复片段/请求/译文 0；恢复后扩展残留节点与迟到请求/浮层均为 0。全部场景未超过基线 10% 劣化阈值。证据：`artifacts/extension-performance/baseline-chrome-dev.json`、`candidate-chrome-dev.json`。

回归结果：`npm run lint` 通过；`npm test` 41/41；`npm run test:integration` 14/14；`npm run test:e2e` 128 通过、10 跳过；`npm run test:v6` 24 通过；`npm run test:workflows` 通过；`npm audit --audit-level=moderate` 0 漏洞；`npm run build`、`npm run build:local`、`npm run build:extension`、`npm run build:extension -- --dev` 均通过。正式候选连续两次构建哈希一致。

## 候选包与商店材料（0.6.8 验收构建）

| 商店候选目录 | 候选包 | SHA-256 | 状态 |
| --- | --- | --- | --- |
| `dist-extensions/candidates/chrome-web-store/` | `transstack-0.6.8-chrome-web-store.zip` | `bc8b49922ed66ba1820cfc0012bba8efaea0ffcc9163249daf79e5ae616843b5` | 未提交、未签名 |
| `dist-extensions/candidates/microsoft-edge/` | `transstack-0.6.8-microsoft-edge.zip` | `bc8b49922ed66ba1820cfc0012bba8efaea0ffcc9163249daf79e5ae616843b5` | 未提交、未签名 |
| `dist-extensions/candidates/firefox-amo/` | `transstack-0.6.8-firefox-amo.zip` | `5492e120af611b9d7f60fc6f2403a1f4a843807497f5a427f7edc02735a193a6` | 未提交、未签名 |

上述哈希由实际 ZIP 复算，与各目录 `submission.json`、`checksums.json`、`STORE_SUBMISSION.md` 及生产目录记录一致；Chromium 两个目录共用同一字节。三店审核文案与待办见 `docs/STORE_SUBMISSION.md` 和对应候选目录内的 `STORE_SUBMISSION.md`。回退说明见 `docs/EXTENSION.md`：关闭服务端扩展、撤销设备、回退应用镜像/Worker，并保留扩展相关迁移表；本任务未执行生产回退。

## 未验证项

- 真实模型/OCR 供应商、生产凭据、真实网站广泛抽查未运行；本轮仅使用模拟模型与合成内容。
- Docker+SQLite 与 Workers+D1 的实际部署、迁移和重启未运行；浏览器验收使用内存 SQLite 夹具，仓库集成测试不等同于两类部署验收。
- Chrome/Edge 116 与 Firefox 140 最低版本未实机运行；旧服务器能力缺失与 Local 不可配对未做三浏览器组合实测。
- 未签名候选无法验证 Chrome Web Store/Edge 商店安装包、更新、回滚，以及 Firefox AMO 同 ID 永久安装/跨重启升级；需所有者批准并完成签名后再验。
- 未部署公开审核实例、公开 HTTPS 隐私政策与支持页，未重拍商店规格的 1280×800 截图；支持 URL、隐私 URL 与审核账号仍为空。
- 未提交任何商店，未触发 GitHub CI（因未提交/推送），未做生产部署或发布后监控验证。
