# AI Web Translator

基于 Poixe Translate（MIT）的多账户 AI 翻译网页。管理员配置公共模型与邀请码，登录用户直接使用模型。支持 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Google Gemini Generate Content，以及相应协议的 New API 等模型网关。

- [部署与本地开发](docs/DEPLOYMENT.md)
- [备份、恢复与版本迁移](docs/MIGRATION.md)
- [接口、架构与安全](docs/API.md)
- [开发与验收报告](docs/TEST_REPORT.md)
- [v2.0 开发任务书](AI-web-translator_Codex_开发任务书_v2.md)

Cloudflare Workers 使用 D1 和 Static Assets。Docker Compose 使用 Nginx、Node.js 24 和持久化 SQLite。两种部署共用同一套 API、迁移和 SPA。

本项目保留 [原始 MIT 许可证](LICENSE)。NextAI Translator 只作功能参考，相关功能在本仓库独立实现。
