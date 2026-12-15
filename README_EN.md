<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">TransStack</h1>

<hr />

<p align="center">Multi-model AI translation workspace for individuals and teams</p>

<p align="center"><a href="README.md">简体中文</a> · English</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="License: MIT" /></a>
  <a href="https://github.com/Atomic994/TransStack/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Atomic994/TransStack/ci.yml?branch=main&amp;style=flat-square&amp;label=CI&amp;logo=githubactions&amp;logoColor=white" alt="CI status" /></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-24-339933?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 24" /></a>
  <a href="https://github.com/Atomic994/TransStack/stargazers"><img src="https://img.shields.io/github/stars/Atomic994/TransStack?style=flat-square&amp;label=Stars&amp;logo=github&amp;color=0969da" alt="GitHub stars" /></a>
  <a href="https://github.com/Atomic994/TransStack/issues"><img src="https://img.shields.io/github/issues/Atomic994/TransStack?style=flat-square&amp;label=Issues&amp;color=2ea44f" alt="GitHub issues" /></a>
</p>

<p align="center">
  <a href="#personal-and-server-editions">Editions</a> ·
  <a href="#docker-quick-start">Docker quick start</a> ·
  <a href="#run-locally-with-cloudflare-workers-and-d1">Cloudflare Workers + D1</a> ·
  <a href="#project-details">Documentation</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">Releases</a>
</p>

---

## Personal and server editions

For the browser-only personal edition, download `docker-compose.local.yml` from the release and run `docker compose -f docker-compose.local.yml pull` followed by `docker compose -f docker-compose.local.yml up -d --wait`. The default `docker-compose.yml` runs the server with SQLite and accounts. Both editions exchange versioned JSON from **Settings → Personal data**. The personal edition can also run on Cloudflare Static Assets, Vercel or GitHub Pages. [Docker quick start](README.md#docker-快速启动) · [Deployment guide](docs/DEPLOYMENT.md) · [V6 verification](docs/V6_ACCEPTANCE.md)

### Personal and server feature comparison

| Feature | Personal Local | Server |
| --- | --- | --- |
| Sign-in, invitation registration and password reset | **Not available**. The workbench opens without an account. | Account sign-in, invitation registration and password reset |
| Admin console, users and roles | **Not available** | Users, roles, invitations and site management |
| AI model source | Each user enters a browser-accessible endpoint, model ID and session key | Administrators configure encrypted provider keys and publish shared models |
| User-supplied API key | Required for the user's own model connection | Not required for administrator-managed models |
| Default model, public model access and quotas | **No site-wide controls**; each user chooses a model | Default model, public model access, account quotas and usage reporting |
| History, favorites, vocabulary and glossary | Stored in IndexedDB in the current browser | Stored in SQLite or D1 and available across signed-in devices |
| Cloud-history switch and explicit favorites | No cloud history; favorites stay in the browser | Cloud history can be disabled while explicit favorites remain saved |
| Usage statistics and quotas | **No server-side reporting** | Request, character and model usage reporting |
| Browser translation extension | **Not available**; pairing needs the server backend | Extension pairing, selection lookup and full-page translation |
| Unsplash login background and site settings | **Not available** | Local covers, Unsplash, themes and other site settings |
| Text translation, image OCR, documents, model comparison and AI dictionary | Supported with a browser-connected model | Supported with administrator-published models |
| Personal-data import, export and merge | Versioned JSON supported | Versioned JSON supported |
| Cross-device sharing and centralized backup | **Not available**; export and import manually | SQLite/D1 data with backup and restore |
| Deployment | Docker static site, Cloudflare Static Assets, Vercel or GitHub Pages | Docker with SQLite or Cloudflare Workers with D1 |

Multi-model AI Translation Workspace. TransStack builds on the MIT-licensed Poixe Translate. Administrators configure the shared AI providers and issue invitation codes. Members can sign in and translate with any enabled public model. The gateway supports OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, and Google Gemini Generate Content, including compatible custom gateways.

Open **Image** from the top-left **More tools** sidebar, then select **Take photo** or **Choose photo** to review, rotate and crop an image. OCR runs in the browser. Proofread the extracted text before sending it to a model with **Translate**. Supported images are still JPG, PNG and WebP, up to 8 MiB, 12 megapixels and 6000 pixels per edge. If HEIC/HEIF fails, try a compatible image or screenshot. Local OCR packs cover English plus optional Simplified Chinese, Traditional Chinese, Japanese, German or French. Translation uses the network.

Open **More tools** for document translation and model comparison. The workbench extracts text from TXT, Markdown, DOCX and text-based PDF files. You can compare two or three public models side by side, create a practice story from vocabulary, and render LaTeX in Markdown. [Local preview and test credentials](README.md#本地调试站)

## Docker quick start

Use Docker Compose v2 and the `latest` images on GHCR. The images support Linux `amd64` and `arm64` and do not require a local image build. Each release updates `latest`. Both editions listen on container port `8687`, and the Compose files map host port `8687` to the same container port. `ghcr.io/atomic994/transstack` serves the frontend and API in one container on one port with SQLite in a named volume. `ghcr.io/atomic994/transstack-local` is the browser-only personal edition. The [Chinese Docker quick start](README.md#docker-快速启动) provides copyable steps for both editions using Docker Compose or the Docker CLI (`docker pull` and `docker run`), including `.env` and master-key setup.

To deploy the server edition with Docker Compose, download `.env.example` for this release, copy it to `.env`, and prepare the master key file once.

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.yml
docker compose pull
docker compose up -d --wait
```

On an empty database, the API creates an administrator with the username `admin` or the `ADMIN_USERNAME` set in `.env`. If you use the generated temporary password, read it with `docker compose exec transstack npm --silent run admin:initial-password` in your own terminal. Visit `http://localhost:8687`, sign in, and set a new password. You can also change the username during setup.

For a preset initial password, save a password of 12–128 characters in a private file and download `compose.admin-password.yml` from the same release. On the first startup, run `docker compose -f docker-compose.yml -f compose.admin-password.yml pull` followed by `docker compose -f docker-compose.yml -f compose.admin-password.yml up -d --wait`. Set `ADMIN_PASSWORD_PATH` if you use a path other than `./secrets/admin_password`. On Linux, give container UID 1000 read access to the password file and the master key file. Existing accounts keep their credentials when upgrading. Use the exact HTTPS `PUBLIC_ORIGIN` behind a TLS proxy. The [deployment guide](docs/DEPLOYMENT.md) also covers optional image builds from source and reverse-proxy setup.

When upgrading from the two-container deployment, back up the database, stop the old services, and use the same Compose project name, SQLite volume, and master key with the new configuration. Keep `TRANSSTACK_VERSION=latest` in `.env`. [Upgrade and rollback](docs/MIGRATION.md#从双容器升级到单镜像)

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
