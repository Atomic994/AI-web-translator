# TransStack

[简体中文](README.md) · English

Multi-model AI Translation Workspace. TransStack builds on the MIT-licensed Poixe Translate. Administrators configure the shared AI providers and issue invitation codes. Members can sign in and translate with any enabled public model. The gateway supports OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, and Google Gemini Generate Content, including compatible custom gateways.

Open **Image** from the top-left **More tools** sidebar, then select **Take photo** or **Choose photo** to review, rotate and crop an image. OCR runs in the browser. Proofread the extracted text before sending it to a model with **Translate**. Supported images are still JPG, PNG and WebP, up to 8 MiB, 12 megapixels and 6000 pixels per edge. If HEIC/HEIF fails, try a compatible image or screenshot. Local OCR packs cover English plus optional Simplified Chinese, Traditional Chinese, Japanese, German or French. Translation uses the network.

Open **More tools** for document translation and model comparison. The workbench extracts text from TXT, Markdown, DOCX and text-based PDF files. You can compare two or three public models side by side, create a practice story from vocabulary, and render LaTeX in Markdown. [Local preview and test credentials](README.md#本地调试站)

## V5 updates

- The extension for Chrome, Edge, and Firefox translates selected text or displays bilingual paragraphs on the current page. Pair or revoke devices from **More tools → Web pages**. Extension translations stay out of cloud history.
- The mobile header keeps **Translate** and **Library** in the same positions across pages. In the Chinese interface, the two parts of the brand stack to preserve room for the account name.
- Classic light uses blue accents in the workbench and account settings. Saving a theme also works with older local preview servers.
- Workers with D1 and Docker with SQLite share the extension API. [Build, installation, and rollback guide](docs/EXTENSION.md) · [Full changelog in Chinese](README.md#更新日志)

## Deploy with Docker Compose

Use Docker Compose v2 and the first tagged release, `v0.5.0`. The versioned API and Web images are built by GitHub Actions for Linux `amd64` and `arm64`. If the packages require authentication, run `docker login ghcr.io --username YOUR_GITHUB_USERNAME` with a personal access token (classic) that has `read:packages` and access to the packages.

Copy `.env.example` to `.env` and prepare the master key file once. The [Chinese Docker guide](README.md#docker-快速启动) includes the key generation command and a standalone `docker run` example.

```sh
docker compose -f docker-compose.yml -f compose.release.yml pull
docker compose -f docker-compose.yml -f compose.release.yml up -d --no-build --wait
docker compose -f docker-compose.yml -f compose.release.yml exec api npm run admin:create -- owner
```

Docker deployments require you to create the administrator. Enter a password of at least 12 characters at the hidden terminal prompt. Use `.env` for `TRANSSTACK_VERSION`, `PUBLIC_ORIGIN`, and port settings. On Linux, give container UID 1000 read access to the master key file. Visit `http://localhost:8080`, sign in, and configure a provider and public model. Use the exact HTTPS `PUBLIC_ORIGIN` behind a TLS proxy.

## Run locally with Cloudflare Workers and D1

Use Node.js 24 and the locked Wrangler dependency.

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run admin:create:cf -- owner --local
npm run dev:worker
```

Set a random 32-byte base64url `PROVIDER_MASTER_KEY` in `.dev.vars` before starting the Worker. With a Cloudflare staging account, create an isolated D1 database, replace the placeholder database ID, set the canonical origin and any approved upstream origins, apply remote migrations, initialize the administrator and deploy with the secret file. The [deployment guide](docs/DEPLOYMENT.md) lists the commands and the remaining remote release checks.

## Project details

- [Deployment and CI](docs/DEPLOYMENT.md)
- [Backup, recovery and migration](docs/MIGRATION.md)
- [API and security](docs/API.md)
- [Verification report](docs/TEST_REPORT.md)

The original MIT copyright and license remain in [LICENSE](LICENSE). NextAI Translator served as a feature reference. The implementation in this repository was developed independently.
