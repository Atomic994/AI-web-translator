<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">TransStack</h1>

<p align="center">AI-vertaalwerkruimte voor meerdere modellen voor individuen en teams</p>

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
  <a href="#editions">Edities</a> ·
  <a href="#features">Functies</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#cloudflare">Cloudflare</a> ·
  <a href="#vercel">Vercel</a> ·
  <a href="#github-pages">GitHub Pages</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">Releases</a>
</p>

---

TransStack is een AI-vertaalwerkruimte voor meerdere modellen, gebaseerd op het MIT-gelicentieerde Poixe Translate-project en onderhouden door Atomic994. In de servereditie configureren beheerders providers, sleutels en quota; de persoonlijke editie heeft geen account nodig en bewaart gegevens in de browser.

<a id="editions"></a>
## Edities

| Functie | Persoonlijk Lokaal | Server |
| --- | --- | --- |
| Inloggen, uitnodigingen, beheer en quota | Niet inbegrepen; opent direct | Gebruikers, rollen, uitnodigingen, modellen, quota, IP-gebaseerde inlogblokkering en loggen van bron-IP |
| Modelconfiguratie | Vanuit de browser bereikbaar endpoint en sessiesleutel per gebruiker | Versleutelde providersleutels beheerd door beheerders |
| Geschiedenis, favorieten, woordenschat, glossarium | IndexedDB in de huidige browser | SQLite of D1, gesynchroniseerd tussen apparaten |
| Gebruiksstatistieken en cloudgeschiedenis | Geen rapportage op de server | Gebruiksstatistieken; cloudgeschiedenis kan worden uitgeschakeld |
| Tekst, OCR, PDF, vergelijking en AI-woordenboek | Ondersteund | Ondersteund |
| Browserextensie | Niet beschikbaar | Koppeling, selectietools, artikelvertaling en PDF-ingang |
| Implementatie | Docker, Cloudflare, Vercel of GitHub Pages | Docker met SQLite of Cloudflare Workers met D1 |

Beide edities exporteren, bekijken en voegen persoonlijke JSON-gegevens samen via **Instellingen → Persoonlijke gegevens**. Zie de [implementatiegids](docs/DEPLOYMENT.md) en de [migratiegids](docs/MIGRATION.md).

<a id="features"></a>
## Functies

### Vertaalwerkruimte

Ondersteunt OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, Google Gemini en compatibele gateways. De werkruimte bevat geschiedenis, favorieten, woordenschat, privéglossaria, vergelijking van 2–3 modellen, een AI-woordenboek, woordenschat herhalen, oefenverhalen en Markdown/LaTeX-weergave.

Aangepaste promptsjablonen worden beheerd in **Instellingen → Vertaalvoorkeuren**; beheerders beheren domeinsjablonen op dezelfde pagina. Een sjabloonmodel is optioneel: laat het niet vastzetten om het huidige vertaalmodel te volgen, of kies een model om het vast te zetten. Zie [API en modelconfiguratie](docs/API.md).

### Afbeeldingen, PDF en gedeelde OCR

**Meer hulpmiddelen → Afbeelding** accepteert JPG, PNG en WebP tot 8 MiB, 12 megapixels en 6000 px per zijde. **Documenten → PDF** classificeert tekst-, scan- en lege pagina’s lokaal, ondersteunt proeflezen en alineavertaling, weergaven origineel/tweetalig/vertaald en export naar UTF-8, tweetalige Markdown of afdrukken naar PDF. Zie de [PDF-gids](docs/PDF.md).

Afbeeldingen en PDF’s delen de enige actieve provider onder **Instellingen → OCR-dienst**:

| Provider | Verbinding |
| --- | --- |
| Google Cloud Vision | API-sleutel |
| Baidu OCR | Baidu AI Cloud Qianfan Bearer-sleutel (los van open-source PaddleOCR) |
| PaddleOCR | PaddleX-compatibel endpoint voor door Baidu/PaddlePaddle gehoste of zelfgehoste OCR, optionele Bearer-sleutel |
| Tencent Cloud OCR | SecretId + SecretKey |
| Alibaba Cloud OCR | AccessKey ID + AccessKey Secret |
| TextIn | `x-ti-app-id` + `x-ti-secret-code` |
| Mathpix | `app_id` + `app_key` |
| Azure AI Vision | Resource-endpoint en abonnementssleutel (Read-API) |
| OCR.Space | API-sleutel, Engine 3 |
| Mistral OCR | API-sleutel, Markdown-achtige uitvoer per pagina |
| Zelfgehoste dienst | OpenAI-compatibele URL + model-ID voor LM Studio, Ollama en vergelijkbare diensten; optionele API-sleutel |

Beschikbare strategieën zijn alleen OCR-API, OCR-API met AI-fallback en OCR-API met AI-kruiscontrole. Zonder OCR-API gebruikt TransStack een AI-model met beeldbegrip en daarna lokale Tesseract als geen enkele cloudroute beschikbaar is. Serversleutels worden versleuteld en verbindingen kunnen worden getest; lokale instellingen blijven in de IndexedDB van de browser.

### Browserextensie

De extensie heeft versie `0.6.9`, gelijk aan de server. Ze biedt handmatig vertalen, selectievertaling via contextmenu, sneltoetsen of een knop per tabblad, termen zoeken, opslaan in woordenschat, tweetalige artikelvertaling, sitevoorkeuren en een vaste ingang naar de PDF-werkruimte van de website. Ondersteunt desktop-Chrome, Edge en Firefox:

```sh
npm run build:extension
```

Uitvoer gaat naar `dist-extensions/`. Zie de [store-indieningsnotities](docs/STORE_SUBMISSION.md) en de [extensiegids](docs/EXTENSION.md).

### Lokale voorbeeldweergave

Met Node.js 24:

```sh
npm ci
npm run build
npm run preview:local
```

Open `http://localhost:8687/login` met `admin` / `password`. De voorbeeldweergave gebruikt SQLite in het geheugen en proefmodellen. Stel voor LAN-tests `TRANSLATOR_PREVIEW_LAN_IP` vóór het starten in op het LAN-IPv4-adres van de computer; gebruik deze voorbeeldweergave met testwachtwoord alleen op een vertrouwd netwerk.

<a id="docker"></a>
## Docker

De images ondersteunen Linux `amd64` en `arm64` op poort `8687`. Releases werken de versietag en `latest` bij:

- Server: `ghcr.io/atomic994/transstack:0.6.9`
- Persoonlijk: `ghcr.io/atomic994/transstack-local:0.6.9`

### Persoonlijke editie

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
```

Open `http://localhost:8687` en configureer een vanuit de browser bereikbaar endpoint, model-ID en sessiesleutel in **Instellingen → Vertaalvoorkeuren**. `LOCAL_WEB_PORT`, `LOCAL_WEB_LISTEN` en `TRANSSTACK_LOCAL_VERSION` overschrijven de standaardwaarden van Compose.

### Servereditie

Bereid `.env` en de hoofdsleutel voor in een lege map:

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

Belangrijke `.env`-waarden: `TRANSSTACK_VERSION=latest` (`0.6.9` om vast te pinnen), `PUBLIC_ORIGIN`, `WEB_LISTEN` / `WEB_PORT`, `PROVIDER_MASTER_KEY_PATH`, `ADMIN_USERNAME` en optioneel `ALLOWED_PRIVATE_UPSTREAMS`.

Start de dienst en lees het gegenereerde tijdelijke beheerderswachtwoord:

```sh
docker compose pull
docker compose up -d --wait
docker compose exec transstack npm --silent run admin:initial-password
```

Open `http://localhost:8687`, log in met `ADMIN_USERNAME` en wijzig het wachtwoord. Gebruik voor een initieel wachtwoord `compose.admin-password.yml`; de [implementatiegids](docs/DEPLOYMENT.md#docker-compose-与-sqlite) behandelt ook Docker CLI en reverse proxies.

Gebruik HTTPS voor openbare of LAN-toegang en stem `PUBLIC_ORIGIN` af op de browser-URL. Maak bij upgrades een back-up van SQLite en de hoofdsleutel, behoud de projectnaam, het volume en de hoofdsleutel, werk de versie bij en voer `docker compose pull && docker compose up -d --wait` uit. SQLite-migraties `0010`–`0014` lopen bij het starten.

<a id="cloudflare"></a>
## Cloudflare Workers en D1

Eén Worker levert statische bestanden en de API, met gegevens in D1:

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

Stel in `.dev.vars` een willekeurige 32-byte Base64URL-`PROVIDER_MASTER_KEY`, een test-`ADMIN_PASSWORD` en optioneel `ADMIN_USERNAME` in. Lokale URL: `http://localhost:8787`. Configureer voor productie beide geheimen als Worker-secrets en pas eerst D1-migraties toe. Zie [Cloudflare-implementatie](docs/DEPLOYMENT.md#workersd1-与-static-assets).

<a id="vercel"></a>
## Vercel

Vercel host de Persoonlijke Lokale editie; `vercel.json` stelt al `npm ci`, `npm run build:local` en `dist-local` in.

1. Importeer `Atomic994/TransStack`, behoud de repository-root en kies Vite.
2. Implementeer en open de HTTPS-URL.
3. Configureer een model-endpoint en sessiesleutel in **Instellingen → Vertaalvoorkeuren**.

Elke origin heeft aparte browseropslag; accounts, quota en de extensie vereisen de servereditie. Zie [Vercel-implementatie](docs/DEPLOYMENT.md#vercel).

<a id="github-pages"></a>
## GitHub Pages

1. Stel **Settings → Pages → Source** in op **GitHub Actions**.
2. Voer **Actions → Deploy TransStack personal demo → Run workflow** uit op `main`.
3. Open na `build` en `deploy` `https://<owner>.github.io/TransStack/`.

Gebruik alleen synthetische gegevens in de openbare demo. Zie [GitHub Pages-implementatie](docs/DEPLOYMENT.md#github-pages).

## Referenties en licentie

De functionaliteit is gebaseerd op [poixeai/translate](https://github.com/poixeai/translate) en [NextAI Translator](https://github.com/nextai-translator/nextai-translator). TransStack wordt uitgebracht onder de [MIT-licentie](LICENSE).
