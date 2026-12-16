<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">TransStack</h1>

<p align="center">Spazio di lavoro di traduzione IA multi-modello per privati e team</p>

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
  <a href="#editions">Edizioni</a> ·
  <a href="#features">Funzionalità</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#cloudflare">Cloudflare</a> ·
  <a href="#vercel">Vercel</a> ·
  <a href="#github-pages">GitHub Pages</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">Versioni</a>
</p>

---

TransStack è uno spazio di lavoro di traduzione IA multi-modello basato sul progetto Poixe Translate, con licenza MIT e mantenuto da Atomic994. Nell’edizione Server gli amministratori configurano provider, chiavi e quote; l’edizione Personale non richiede account e conserva i dati nel browser.

<a id="editions"></a>
## Edizioni

| Funzionalità | Personale Locale | Server |
| --- | --- | --- |
| Accesso, inviti, amministrazione e quote | Non inclusi; si apre direttamente | Utenti, ruoli, inviti, modelli, quote, blocco accesso per IP e registrazione dell’IP sorgente |
| Configurazione modelli | Endpoint accessibile dal browser e chiave di sessione per utente | Chiavi provider cifrate gestite dagli amministratori |
| Cronologia, preferiti, vocabolario, glossario | IndexedDB nel browser corrente | SQLite o D1, sincronizzati tra dispositivi |
| Statistiche di utilizzo e cronologia cloud | Nessun report lato server | Statistiche di utilizzo; la cronologia cloud può essere disattivata |
| Testo, OCR, PDF, confronto e dizionario IA | Supportati | Supportati |
| Estensione browser | Non disponibile | Abbinamento, strumenti di selezione, traduzione articoli e accesso PDF |
| Distribuzione | Docker, Cloudflare, Vercel o GitHub Pages | Docker con SQLite o Cloudflare Workers con D1 |

Entrambe le edizioni esportano, visualizzano in anteprima e uniscono JSON di dati personali da **Impostazioni → Dati personali**. Vedi la [guida alla distribuzione](docs/DEPLOYMENT.md) e la [guida alla migrazione](docs/MIGRATION.md).

<a id="features"></a>
## Funzionalità

### Spazio di lavoro di traduzione

Supporta OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, Google Gemini e gateway compatibili. Lo spazio di lavoro include cronologia, preferiti, vocabolario, glossari privati, confronto tra 2–3 modelli, dizionario IA, ripasso del vocabolario, storie di pratica e rendering Markdown/LaTeX.

I modelli di prompt personalizzati si gestiscono in **Impostazioni → Preferenze di traduzione**; gli amministratori gestiscono i modelli di dominio nella stessa pagina. Il modello del template è facoltativo: lascialo non fisso per seguire il modello di traduzione corrente, oppure seleziona un modello per fissarlo. Vedi [API e configurazione dei modelli](docs/API.md).

### Immagini, PDF e OCR condiviso

**Altri strumenti → Immagine** accetta JPG, PNG e WebP fino a 8 MiB, 12 megapixel e 6000 px per lato. **Documenti → PDF** classifica localmente pagine di testo, scansionate e vuote, supporta correzione e traduzione per paragrafo, viste originale/bilingue/tradotta ed esportazione UTF-8, Markdown bilingue o stampa PDF. Vedi la [guida PDF](docs/PDF.md).

Immagini e PDF condividono l’unico provider attivo in **Impostazioni → Servizio OCR**:

| Provider | Connessione |
| --- | --- |
| Google Cloud Vision | Chiave API |
| Baidu OCR | Chiave Bearer Baidu AI Cloud Qianfan (separata dal PaddleOCR open source) |
| PaddleOCR | Endpoint compatibile PaddleX per OCR ospitato Baidu/PaddlePaddle o self-hosted, chiave Bearer facoltativa |
| Tencent Cloud OCR | SecretId + SecretKey |
| Alibaba Cloud OCR | AccessKey ID + AccessKey Secret |
| TextIn | `x-ti-app-id` + `x-ti-secret-code` |
| Mathpix | `app_id` + `app_key` |
| Azure AI Vision | Endpoint della risorsa e chiave di sottoscrizione (API Read) |
| OCR.Space | Chiave API, Engine 3 |
| Mistral OCR | Chiave API, output in stile Markdown pagina per pagina |
| Servizio self-hosted | URL compatibile OpenAI + ID modello per LM Studio, Ollama e servizi simili; chiave API facoltativa |

Le strategie disponibili sono solo API OCR, API OCR con fallback IA e API OCR con verifica incrociata IA. Senza API OCR, TransStack usa un modello IA con capacità visive e, se nessuna via cloud è disponibile, Tesseract locale. Le chiavi Server sono cifrate e testabili; le impostazioni Locali restano nell’IndexedDB del browser.

### Estensione browser

L’estensione è alla versione `0.6.7`, allineata al server. Offre traduzione manuale, traduzione della selezione tramite menu contestuale, scorciatoie o pulsante per scheda, ricerca di termini, salvataggio nel vocabolario, traduzione bilingue di articoli, preferenze per sito e un accesso fisso all’area PDF del sito. Supporta Chrome, Edge e Firefox desktop:

```sh
npm run build:extension
```

L’output va in `dist-extensions/`. Vedi le [note per l’invio allo store](docs/STORE_SUBMISSION.md) e la [guida dell’estensione](docs/EXTENSION.md).

### Anteprima locale

Con Node.js 24:

```sh
npm ci
npm run build
npm run preview:local
```

Apri `http://localhost:8687/login` con `admin` / `password`. L’anteprima usa SQLite in memoria e modelli fittizi. Per i test in LAN, imposta `TRANSLATOR_PREVIEW_LAN_IP` con l’IPv4 LAN del computer prima di avviare; usa questa anteprima con password di test solo su una rete affidabile.

<a id="docker"></a>
## Docker

Le immagini supportano Linux `amd64` e `arm64` sulla porta `8687`. Le release aggiornano il tag di versione e `latest`:

- Server: `ghcr.io/atomic994/transstack:0.6.7`
- Personale: `ghcr.io/atomic994/transstack-local:0.6.7`

### Edizione personale

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
```

Apri `http://localhost:8687` e configura endpoint accessibile dal browser, ID modello e chiave di sessione in **Impostazioni → Preferenze di traduzione**. `LOCAL_WEB_PORT`, `LOCAL_WEB_LISTEN` e `TRANSSTACK_LOCAL_VERSION` sovrascrivono i valori predefiniti di Compose.

### Edizione server

Prepara `.env` e la chiave master in una directory vuota:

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

Valori chiave di `.env`: `TRANSSTACK_VERSION=latest` (`0.6.7` per fissare), `PUBLIC_ORIGIN`, `WEB_LISTEN` / `WEB_PORT`, `PROVIDER_MASTER_KEY_PATH`, `ADMIN_USERNAME` e `ALLOWED_PRIVATE_UPSTREAMS` facoltativo.

Avvia il servizio e leggi la password amministratore temporanea generata:

```sh
docker compose pull
docker compose up -d --wait
docker compose exec transstack npm --silent run admin:initial-password
```

Apri `http://localhost:8687`, accedi con `ADMIN_USERNAME` e cambia la password. Per impostare una password iniziale usa `compose.admin-password.yml`; la [guida alla distribuzione](docs/DEPLOYMENT.md#docker-compose-与-sqlite) tratta anche Docker CLI e proxy inversi.

Usa HTTPS per accesso pubblico o LAN e allinea `PUBLIC_ORIGIN` all’URL del browser. Per aggiornare, esegui il backup di SQLite e della chiave master, mantieni nome progetto, volume e chiave master, aggiorna la versione e avvia `docker compose pull && docker compose up -d --wait`. Le migrazioni SQLite `0010`–`0014` vengono eseguite all’avvio.

<a id="cloudflare"></a>
## Cloudflare Workers e D1

Un unico Worker serve asset statici e API, con i dati in D1:

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

Imposta in `.dev.vars` un `PROVIDER_MASTER_KEY` casuale di 32 byte in Base64URL, un `ADMIN_PASSWORD` di test e un `ADMIN_USERNAME` facoltativo. URL locale: `http://localhost:8787`. Per la produzione configura i due segreti come Worker secret e applica prima le migrazioni D1. Vedi [distribuzione Cloudflare](docs/DEPLOYMENT.md#workersd1-与-static-assets).

<a id="vercel"></a>
## Vercel

Vercel ospita l’edizione Personale Locale; `vercel.json` imposta già `npm ci`, `npm run build:local` e `dist-local`.

1. Importa `Atomic994/TransStack`, mantieni la radice del repository e scegli Vite.
2. Distribuisci e apri l’URL HTTPS.
3. Configura endpoint del modello e chiave di sessione in **Impostazioni → Preferenze di traduzione**.

Ogni origine ha uno storage del browser separato; account, quote ed estensione richiedono l’edizione Server. Vedi [distribuzione Vercel](docs/DEPLOYMENT.md#vercel).

<a id="github-pages"></a>
## GitHub Pages

1. Imposta **Settings → Pages → Source** su **GitHub Actions**.
2. Esegui **Actions → Deploy TransStack personal demo → Run workflow** su `main`.
3. Dopo `build` e `deploy`, apri `https://<owner>.github.io/TransStack/`.

Usa solo dati sintetici nella demo pubblica. Vedi [distribuzione GitHub Pages](docs/DEPLOYMENT.md#github-pages).

## Riferimenti e licenza

Le funzionalità si ispirano a [poixeai/translate](https://github.com/poixeai/translate) e [NextAI Translator](https://github.com/nextai-translator/nextai-translator). TransStack è distribuito con [licenza MIT](LICENSE).
