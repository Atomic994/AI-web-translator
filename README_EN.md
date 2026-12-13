# TransStack

[简体中文](README.md) · English

## Personal and server editions

Use `docker compose -f docker-compose.local.yml up -d --build --wait` for the browser-only personal edition. The default `docker-compose.yml` still runs the server with SQLite and accounts. Build the server image from this checkout to use the V6 personal-data screens with the existing deployment. Both editions exchange versioned JSON from **Settings → Personal data**. The personal edition can also run on Cloudflare Static Assets, Vercel or GitHub Pages. [Deployment guide](docs/DEPLOYMENT.md) · [V6 verification](docs/V6_ACCEPTANCE.md)

Multi-model AI Translation Workspace. TransStack builds on the MIT-licensed Poixe Translate. Administrators configure the shared AI providers and issue invitation codes. Members can sign in and translate with any enabled public model. The gateway supports OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, and Google Gemini Generate Content, including compatible custom gateways.

Open **Image** from the top-left **More tools** sidebar, then select **Take photo** or **Choose photo** to review, rotate and crop an image. OCR runs in the browser. Proofread the extracted text before sending it to a model with **Translate**. Supported images are still JPG, PNG and WebP, up to 8 MiB, 12 megapixels and 6000 pixels per edge. If HEIC/HEIF fails, try a compatible image or screenshot. Local OCR packs cover English plus optional Simplified Chinese, Traditional Chinese, Japanese, German or French. Translation uses the network.

Open **More tools** for document translation and model comparison. The workbench extracts text from TXT, Markdown, DOCX and text-based PDF files. You can compare two or three public models side by side, create a practice story from vocabulary, and render LaTeX in Markdown. [Local preview and test credentials](README.md#本地调试站)

## V5 updates

- The extension for Chrome, Edge, and Firefox translates selected text or displays bilingual paragraphs on the current page. Pair or revoke devices from **More tools → Web pages**. Extension translations stay out of cloud history.
- The mobile header keeps **Translate** and **Library** in the same positions across pages. In the Chinese interface, the two parts of the brand stack to preserve room for the account name.
- Classic light uses blue accents in the workbench and account settings. Saving a theme also works with older local preview servers.
- Workers with D1 and Docker with SQLite share the extension API. [Build, installation, and rollback guide](docs/EXTENSION.md) · [Full changelog in Chinese](README.md#更新日志)

## Deploy with Docker Compose

Use Docker Compose v2 and release `v0.5.2`. The `ghcr.io/atomic994/transstack` image serves the frontend and API on one port. GitHub Actions builds it for Linux `amd64` and `arm64`.

Copy `.env.example` to `.env` and prepare the master key file once. The [Chinese Docker guide](README.md#docker-快速启动) includes the key generation command and a standalone `docker run` example.

```sh
docker compose pull
docker compose up -d --no-build --wait
docker compose exec transstack npm --silent run admin:initial-password
```

On an empty database, the API creates an administrator with the username `admin` or the `ADMIN_USERNAME` set in `.env`. Read the generated temporary password with the final command in your own terminal. Visit `http://localhost:8080`, sign in, and set a new password. You can also change the username during setup.

For a preset initial password, save a password of 12–128 characters in a private file and add `-f compose.admin-password.yml` to the Compose startup command. Set `ADMIN_PASSWORD_PATH` if you use a path other than `./secrets/admin_password`. On Linux, give container UID 1000 read access to the password file and the master key file. Existing accounts keep their credentials when upgrading. Use the exact HTTPS `PUBLIC_ORIGIN` behind a TLS proxy.

When upgrading from the two-container deployment, back up the database, stop the old services, and use the same Compose project name, SQLite volume, and master key with the new configuration. Update `TRANSSTACK_VERSION` to `0.5.2` in `.env`. [Upgrade and rollback](docs/MIGRATION.md#从双容器升级到单镜像)

## Run locally with Cloudflare Workers and D1

Use Node.js 24 and the locked Wrangler dependency.

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

Set a random 32-byte base64url `PROVIDER_MASTER_KEY` and a test `ADMIN_PASSWORD` in `.dev.vars` before starting the Worker. Set `ADMIN_USERNAME` to use a name other than `admin`. For a hosted Worker, configure `ADMIN_PASSWORD` as a Worker Secret, apply the D1 migrations, and sign in with the chosen credentials. You can update or keep the preset credentials on the setup page. The [deployment guide](docs/DEPLOYMENT.md) covers deploying to Cloudflare and creating an administrator with the alternative CLI.

## Project details

- [Deployment and CI](docs/DEPLOYMENT.md)
- [Backup, recovery and migration](docs/MIGRATION.md)
- [API and security](docs/API.md)
- [Verification report](docs/TEST_REPORT.md)

The original MIT copyright and license remain in [LICENSE](LICENSE). NextAI Translator served as a feature reference. The implementation in this repository was developed independently.
