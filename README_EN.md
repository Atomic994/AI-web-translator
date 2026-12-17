<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">TransStack</h1>

<p align="center">Multi-model AI translation workspace for individuals and teams</p>

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README_EN.md">English</a> · <a href="README_ES.md">Español</a> · <a href="README_PT_BR.md">Português (Brasil)</a> · <a href="README_FR.md">Français</a> · <a href="README_DE.md">Deutsch</a> · <a href="README_JA.md">日本語</a> · <a href="README_KO.md">한국어</a> · <a href="README_ID.md">Bahasa Indonesia</a> · <a href="README_HI.md">हिन्दी</a> · <a href="README_AR.md">العربية الفصحى الحديثة</a> · <a href="README_IT.md">Italiano</a> · <a href="README_NL.md">Nederlands</a> · <a href="README_RU.md">Русский</a> · <a href="README_ZH_TW.md">繁體中文（台灣）</a> · <a href="README_ZH_HK.md">繁體中文（港澳）</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="License: MIT" /></a>
  <a href="https://github.com/Atomic994/TransStack/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Atomic994/TransStack/ci.yml?branch=main&amp;style=flat-square&amp;label=CI&amp;logo=githubactions&amp;logoColor=white" alt="CI status" /></a>
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-24-339933?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js 24" /></a>
  <a href="https://github.com/Atomic994/TransStack/stargazers"><img src="https://img.shields.io/github/stars/Atomic994/TransStack?style=flat-square&amp;label=Stars&amp;logo=github&amp;color=0969da" alt="GitHub stars" /></a>
  <a href="https://github.com/Atomic994/TransStack/issues"><img src="https://img.shields.io/github/issues/Atomic994/TransStack?style=flat-square&amp;label=Issues&amp;color=2ea44f" alt="GitHub issues" /></a>
</p>

<p align="center">
  <a href="#editions">Editions</a> ·
  <a href="#features">Features</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#cloudflare-workers-and-d1">Cloudflare</a> ·
  <a href="#vercel">Vercel</a> ·
  <a href="#github-pages">GitHub Pages</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">Releases</a>
</p>

---

TransStack is a multi-model AI translation workspace based on the MIT-licensed Poixe Translate project and maintained by Atomic994. Administrators configure providers, keys and quotas for the server edition; the personal edition needs no account and keeps data in the browser.

This README is available in 16 languages; use the language bar at the top to switch.

## Editions

| Feature | Personal Local | Server |
| --- | --- | --- |
| Sign-in, invitations, admin and quotas | Not included; opens directly | Users, roles, invitations, models, quotas, IP-based login lockout and source IP logging |
| Model configuration | Browser-accessible endpoint and session key per user | Encrypted provider keys managed by administrators |
| History, favorites, vocabulary, glossary | IndexedDB in the current browser | SQLite or D1, synced across devices |
| Usage reporting and cloud history | No server-side reporting | Usage stats; cloud history can be disabled |
| Text, OCR, PDF, comparison and AI dictionary | Supported | Supported |
| Browser extension | Not available | Pairing, selection tools, article translation and PDF entry |
| Deployment | Docker, Cloudflare, Vercel or GitHub Pages | Docker with SQLite or Cloudflare Workers with D1 |

Both editions export, preview and merge personal-data JSON from **Settings → Personal data**. See the [deployment guide](docs/DEPLOYMENT.md) and [migration guide](docs/MIGRATION.md).

## Features

### Translation workspace

Supports OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, Google Gemini and compatible gateways. The workspace includes history, favorites, vocabulary, private glossaries, 2–3 model comparison, an AI dictionary, vocabulary review, practice stories and Markdown/LaTeX rendering.

Custom prompt templates are managed in **Settings → Translation preferences**; administrators manage domain templates on the same page. A template model is optional: leave it unfixed to follow the current translation model, or select a model to pin it. See [API and model configuration](docs/API.md).

### Images, PDF and shared OCR

**More tools → Image** accepts JPG, PNG and WebP up to 8 MiB, 12 megapixels and 6000 px per edge. **Documents → PDF** classifies text-layer, scanned and blank pages locally, supports proofreading and paragraph translation, original/bilingual/translated views, and UTF-8, bilingual Markdown or print-to-PDF export. See the [PDF guide](docs/PDF.md).

Images and PDFs share the single active provider in **Settings → OCR service**:

| Provider | Connection |
| --- | --- |
| Google Cloud Vision | API key |
| Baidu OCR | Baidu AI Cloud Qianfan bearer key (separate from open-source PaddleOCR) |
| PaddleOCR | PaddleX-compatible endpoint for Baidu/PaddlePaddle hosted or self-hosted OCR, optional bearer key |
| Tencent Cloud OCR | SecretId + SecretKey |
| Alibaba Cloud OCR | AccessKey ID + AccessKey Secret |
| TextIn | `x-ti-app-id` + `x-ti-secret-code` |
| Mathpix | `app_id` + `app_key` |
| Azure AI Vision | Resource endpoint and subscription key (Read API) |
| OCR.Space | API key, Engine 3 |
| Mistral OCR | API key, page-by-page Markdown-style output |
| Self-hosted service | OpenAI-compatible URL + model ID for LM Studio, Ollama and similar services; optional API key |

Available strategies are OCR API only, OCR API with AI fallback and OCR API plus AI cross-check. Without an OCR API, TransStack uses a vision-capable AI model, then local Tesseract if neither cloud route is available. Server keys are encrypted and can be connection-tested; Local settings stay in browser IndexedDB.

### Browser extension

The extension is version `0.7.0`, matching the server. It provides manual translation, selection translation through the context menu, shortcuts or a per-tab button, term lookup, vocabulary saving, bilingual article translation, site preferences and a fixed entry to the website's PDF workbench. It supports desktop Chrome, Edge and Firefox:

```sh
npm run build:extension
```

Outputs go to `dist-extensions/`. See [store submission notes](docs/STORE_SUBMISSION.md) and the [extension guide](docs/EXTENSION.md).

### Local preview

With Node.js 24:

```sh
npm ci
npm run build
npm run preview:local
```

Open `http://localhost:8687/login` with `admin` / `password`. The preview uses in-memory SQLite and mock models. For LAN testing, set `TRANSLATOR_PREVIEW_LAN_IP` to the computer's LAN IPv4 before starting; only use this test-password preview on a trusted network.

## Docker

Images support Linux `amd64` and `arm64` on port `8687`. Releases update the version tag and `latest`:

- Server: `ghcr.io/atomic994/transstack:0.7.0`
- Personal: `ghcr.io/atomic994/transstack-local:0.7.0`

### Personal edition

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
```

Open `http://localhost:8687` and configure a browser-accessible endpoint, model ID and session key in **Settings → Translation preferences**. `LOCAL_WEB_PORT`, `LOCAL_WEB_LISTEN` and `TRANSSTACK_LOCAL_VERSION` override Compose defaults.

### Server edition

Prepare `.env` and the master key in an empty directory:

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/.env.example
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.yml
test -e .env || cp .env.example .env
mkdir -p secrets
if [ ! -e secrets/provider_master_key ]; then
  (set -eC
   master_key=$(docker run --rm --entrypoint node ghcr.io/atomic994/transstack:latest \
     -p 'require("node:crypto").randomBytes(32).toString("base64url")')
   umask 077
   printf '%s\n' "$master_key" > secrets/provider_master_key)
fi
sudo chown 1000 secrets/provider_master_key
```

Key `.env` values: `TRANSSTACK_VERSION=latest` (`0.7.0` to pin), `PUBLIC_ORIGIN`, `WEB_LISTEN` / `WEB_PORT`, `PROVIDER_MASTER_KEY_PATH`, `ADMIN_USERNAME` and optional `ALLOWED_PRIVATE_UPSTREAMS`.

Start and read the generated temporary administrator password:

```sh
docker compose pull
docker compose up -d --wait
docker compose exec transstack npm --silent run admin:initial-password
```

Open `http://localhost:8687`, sign in with `ADMIN_USERNAME`, and change the password. To set an initial password, use `compose.admin-password.yml`; the [deployment guide](docs/DEPLOYMENT.md#docker-compose-与-sqlite) also covers the Docker CLI and reverse proxies.

Use HTTPS for public or LAN access and match `PUBLIC_ORIGIN` to the browser URL. For upgrades, back up SQLite and the master key, keep the existing project name, volume and master key, update the version, then run `docker compose pull && docker compose up -d --wait`. SQLite migrations `0010`–`0014` run on startup.

## Cloudflare Workers and D1

One Worker serves static assets and the API, with data in D1:

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

Set a random 32-byte Base64URL `PROVIDER_MASTER_KEY`, a test `ADMIN_PASSWORD` and optional `ADMIN_USERNAME` in `.dev.vars`. Local URL: `http://localhost:8787`. For production, configure the two secrets as Worker secrets and apply D1 migrations first. See [Cloudflare deployment](docs/DEPLOYMENT.md#workersd1-与-static-assets).

## Vercel

Vercel hosts the Personal Local edition; `vercel.json` already sets `npm ci`, `npm run build:local` and `dist-local`.

1. Import `Atomic994/TransStack`, keep the repository root and choose Vite.
2. Deploy and open the HTTPS URL.
3. Configure a model endpoint and session key in **Settings → Translation preferences**.

Each origin has separate browser storage; accounts, quotas and the extension require the server edition. See [Vercel deployment](docs/DEPLOYMENT.md#vercel).

## GitHub Pages

1. Set **Settings → Pages → Source** to **GitHub Actions**.
2. Run **Actions → Deploy TransStack personal demo → Run workflow** on `main`.
3. After `build` and `deploy`, open `https://<owner>.github.io/TransStack/`.

Use only synthetic data on the public demo. See [GitHub Pages deployment](docs/DEPLOYMENT.md#github-pages).

## References and license

Functionality references [poixeai/translate](https://github.com/poixeai/translate) and [NextAI Translator](https://github.com/nextai-translator/nextai-translator). TransStack is released under the [MIT License](LICENSE).
