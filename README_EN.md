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
  <a href="#deploy-to-vercel">Vercel</a> ·
  <a href="#deploy-to-github-pages">GitHub Pages</a> ·
  <a href="#references">References</a> ·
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

## Deploy to Vercel

Vercel hosts the browser-only **Personal Local** edition. The repository's root `vercel.json` configures Vite, Clean URLs, security headers and these build settings:

| Setting | Value |
| --- | --- |
| Install Command | `npm ci` |
| Build Command | `npm run build:local` |
| Output Directory | `dist-local` |

1. In Vercel, choose **Add New → Project** and import `Atomic994/TransStack`.
2. Keep **Root Directory** at the repository root, select **Vite**, and retain `vercel.json`.
3. If the dashboard does not load the values automatically, enter the Install Command, Build Command and Output Directory shown above.
4. Select **Deploy**, then open the fixed Production HTTPS URL. Personal mode opens directly without an account.
5. In **Settings → Translation preferences**, add a browser-accessible model endpoint, upstream model ID and session key.

The static build can also be checked locally with `npm ci` and `npm run build:local`. Production, Preview and custom-domain origins have separate browser storage. Accounts, invitations, the admin console, cloud history, quotas and the browser extension require the Docker or Cloudflare server edition. See the [Vercel deployment guide](docs/DEPLOYMENT.md#vercel).

## Deploy to GitHub Pages

GitHub Pages publishes the **Personal Local** edition as an open-source demo from a public repository. The workflow at `.github/workflows/deploy-pages.yml` detects the Pages base path, builds personal mode and deploys `dist-local/`.

1. Open **Settings → Pages** in the GitHub repository.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Open **Actions → Deploy TransStack personal demo → Run workflow**, select `main`, and run it.
4. Wait for the `build` and `deploy` jobs, then open `https://<owner>.github.io/TransStack/`. For this repository the address is `https://atomic994.github.io/TransStack/`.
5. Project sites use hash routes such as `/TransStack/#/history`. After configuring a custom domain, run the workflow again so it rebuilds for the root path.

The equivalent local build command is `TRANSSTACK_PAGES_BASE=/TransStack/ npm run build:local`. History, favorites, vocabulary and glossary remain in IndexedDB for the current origin. Use synthetic data on the public demo and host sensitive data on your own domain. Accounts, invitations, the admin console, cloud history, quotas and the extension require the Docker or Cloudflare server edition. See the [GitHub Pages deployment guide](docs/DEPLOYMENT.md#github-pages).

## References

TransStack references functionality from [poixeai/translate](https://github.com/poixeai/translate) and [NextAI Translator](https://github.com/nextai-translator/nextai-translator).

## License

TransStack is released under the [MIT License](LICENSE). You may use, copy, modify, merge, publish, distribute, sublicense, or sell copies of the software subject to the license terms. When distributing the software or substantial portions of it, you must retain the original copyright notice and permission notice. The software is provided “as is”, without warranties of any kind, express or implied. The complete terms are in [LICENSE](LICENSE).
