<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">TransStack</h1>

<p align="center">Multi-Modell-KI-Übersetzungsarbeitsbereich für Einzelpersonen und Teams</p>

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
  <a href="#editions">Editionen</a> ·
  <a href="#features">Funktionen</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#cloudflare">Cloudflare</a> ·
  <a href="#vercel">Vercel</a> ·
  <a href="#github-pages">GitHub Pages</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">Versionen</a>
</p>

---

TransStack ist ein Multi-Modell-KI-Übersetzungsarbeitsbereich auf Basis des MIT-lizenzierten Projekts Poixe Translate, betreut von Atomic994. In der Server-Edition konfigurieren Administratoren Anbieter, Schlüssel und Kontingente; die persönliche Edition benötigt kein Konto und speichert Daten im Browser.

<a id="editions"></a>
## Editionen

| Funktion | Persönlich Lokal | Server |
| --- | --- | --- |
| Anmeldung, Einladungen, Verwaltung und Kontingente | Nicht enthalten; öffnet direkt | Benutzer, Rollen, Einladungen, Modelle, Kontingente, IP-basierte Anmeldesperre und Protokollierung der Quell-IP |
| Modellkonfiguration | Vom Browser erreichbarer Endpunkt und Sitzungsschlüssel pro Benutzer | Verschlüsselte Anbieterschlüssel, verwaltet von Administratoren |
| Verlauf, Favoriten, Vokabular, Glossar | IndexedDB im aktuellen Browser | SQLite oder D1, geräteübergreifend synchronisiert |
| Nutzungsstatistiken und Cloud-Verlauf | Keine serverseitigen Berichte | Nutzungsstatistiken; Cloud-Verlauf kann deaktiviert werden |
| Text, OCR, PDF, Vergleich und KI-Wörterbuch | Unterstützt | Unterstützt |
| Browsererweiterung | Nicht verfügbar | Kopplung, Auswahlwerkzeuge, Artikelübersetzung und PDF-Zugang |
| Bereitstellung | Docker, Cloudflare, Vercel oder GitHub Pages | Docker mit SQLite oder Cloudflare Workers mit D1 |

Beide Editionen exportieren, prüfen und führen persönliche Daten als JSON unter **Einstellungen → Persönliche Daten** zusammen. Siehe [Bereitstellungshandbuch](docs/DEPLOYMENT.md) und [Migrationshandbuch](docs/MIGRATION.md).

<a id="features"></a>
## Funktionen

### Übersetzungsarbeitsbereich

Unterstützt OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, Google Gemini und kompatible Gateways. Der Arbeitsbereich umfasst Verlauf, Favoriten, Vokabular, private Glossare, Vergleich von 2–3 Modellen, ein KI-Wörterbuch, Vokabelwiederholung, Übungsgeschichten und Markdown/LaTeX-Darstellung.

Benutzerdefinierte Prompt-Vorlagen werden unter **Einstellungen → Übersetzungseinstellungen** verwaltet; Administratoren verwalten Domänenvorlagen auf derselben Seite. Ein Vorlagenmodell ist optional: nicht festgelegt folgt es dem aktuellen Übersetzungsmodell, oder wählen Sie ein Modell zum Festlegen. Siehe [API und Modellkonfiguration](docs/API.md).

### Bilder, PDF und gemeinsames OCR

**Weitere Werkzeuge → Bild** akzeptiert JPG, PNG und WebP bis 8 MiB, 12 Megapixel und 6000 px pro Kante. **Dokumente → PDF** klassifiziert Text-, Scan- und leere Seiten lokal, unterstützt Korrektur und absatzweise Übersetzung, Original-/Zweisprachig-/Übersetzungsansichten sowie UTF-8-, zweisprachigen Markdown- oder PDF-Druckexport. Siehe [PDF-Handbuch](docs/PDF.md).

Bilder und PDFs teilen sich den einzigen aktiven Anbieter unter **Einstellungen → OCR-Dienst**:

| Anbieter | Verbindung |
| --- | --- |
| Google Cloud Vision | API-Schlüssel |
| Baidu OCR | Baidu AI Cloud Qianfan Bearer-Schlüssel (getrennt von Open-Source-PaddleOCR) |
| PaddleOCR | PaddleX-kompatibler Endpunkt für gehostetes OCR von Baidu/PaddlePaddle oder selbst gehostet, optionaler Bearer-Schlüssel |
| Tencent Cloud OCR | SecretId + SecretKey |
| Alibaba Cloud OCR | AccessKey ID + AccessKey Secret |
| TextIn | `x-ti-app-id` + `x-ti-secret-code` |
| Mathpix | `app_id` + `app_key` |
| Azure AI Vision | Ressourcenendpunkt und Abonnementschlüssel (Read-API) |
| OCR.Space | API-Schlüssel, Engine 3 |
| Mistral OCR | API-Schlüssel, seitenweises Markdown-ähnliches Ergebnis |
| Selbst gehosteter Dienst | OpenAI-kompatible URL + Modell-ID für LM Studio, Ollama und ähnliche Dienste; optionaler API-Schlüssel |

Verfügbare Strategien sind nur OCR-API, OCR-API mit KI-Fallback und OCR-API mit KI-Kreuzprüfung. Ohne OCR-API verwendet TransStack ein KI-Modell mit Bildverständnis und danach lokales Tesseract, falls kein Cloud-Weg verfügbar ist. Serverschlüssel werden verschlüsselt und können per Verbindungstest geprüft werden; lokale Einstellungen bleiben im IndexedDB des Browsers.

### Browsererweiterung

Die Erweiterung hat Version `0.6.9` passend zum Server. Sie bietet manuelle Übersetzung, Auswahlübersetzung über Kontextmenü, Tastenkürzel oder Tab-Schaltfläche, Begriffsabfrage, Speichern im Vokabular, zweisprachige Artikelübersetzung, Website-Einstellungen und einen festen Zugang zum PDF-Arbeitsbereich der Website. Unterstützt Desktop-Chrome, Edge und Firefox:

```sh
npm run build:extension
```

Die Ausgabe liegt in `dist-extensions/`. Siehe [Store-Einreichungshinweise](docs/STORE_SUBMISSION.md) und [Erweiterungshandbuch](docs/EXTENSION.md).

### Lokale Vorschau

Mit Node.js 24:

```sh
npm ci
npm run build
npm run preview:local
```

Öffnen Sie `http://localhost:8687/login` mit `admin` / `password`. Die Vorschau nutzt In-Memory-SQLite und Mock-Modelle. Für LAN-Tests setzen Sie vor dem Start `TRANSLATOR_PREVIEW_LAN_IP` auf die LAN-IPv4 des Rechners; nutzen Sie diese Vorschau mit Testpasswort nur in einem vertrauenswürdigen Netzwerk.

<a id="docker"></a>
## Docker

Die Images unterstützen Linux `amd64` und `arm64` auf Port `8687`. Releases aktualisieren das Versionstag und `latest`:

- Server: `ghcr.io/atomic994/transstack:0.6.9`
- Persönlich: `ghcr.io/atomic994/transstack-local:0.6.9`

### Persönliche Edition

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
```

Öffnen Sie `http://localhost:8687` und konfigurieren Sie einen vom Browser erreichbaren Endpunkt, Modell-ID und Sitzungsschlüssel unter **Einstellungen → Übersetzungseinstellungen**. `LOCAL_WEB_PORT`, `LOCAL_WEB_LISTEN` und `TRANSSTACK_LOCAL_VERSION` überschreiben Compose-Standardwerte.

### Server-Edition

Bereiten Sie `.env` und den Hauptschlüssel in einem leeren Verzeichnis vor:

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

Wichtige `.env`-Werte: `TRANSSTACK_VERSION=latest` (`0.6.9` zum Festlegen), `PUBLIC_ORIGIN`, `WEB_LISTEN` / `WEB_PORT`, `PROVIDER_MASTER_KEY_PATH`, `ADMIN_USERNAME` und optional `ALLOWED_PRIVATE_UPSTREAMS`.

Starten Sie den Dienst und lesen Sie das erzeugte temporäre Administratorkennwort:

```sh
docker compose pull
docker compose up -d --wait
docker compose exec transstack npm --silent run admin:initial-password
```

Öffnen Sie `http://localhost:8687`, melden Sie sich mit `ADMIN_USERNAME` an und ändern Sie das Passwort. Für ein Anfangspasswort verwenden Sie `compose.admin-password.yml`; das [Bereitstellungshandbuch](docs/DEPLOYMENT.md#docker-compose-与-sqlite) behandelt auch Docker CLI und Reverse-Proxys.

Verwenden Sie HTTPS für öffentlichen oder LAN-Zugriff und stimmen Sie `PUBLIC_ORIGIN` mit der Browser-URL ab. Für Upgrades sichern Sie SQLite und den Hauptschlüssel, behalten Projektname, Volume und Hauptschlüssel, aktualisieren die Version und führen `docker compose pull && docker compose up -d --wait` aus. SQLite-Migrationen `0010`–`0014` laufen beim Start.

<a id="cloudflare"></a>
## Cloudflare Workers und D1

Ein Worker liefert statische Dateien und API, die Daten liegen in D1:

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

Legen Sie einen zufälligen 32-Byte-Base64URL-`PROVIDER_MASTER_KEY`, ein Test-`ADMIN_PASSWORD` und optional `ADMIN_USERNAME` in `.dev.vars` fest. Lokale URL: `http://localhost:8787`. Für Produktion beide Geheimnisse als Worker-Secrets konfigurieren und zuerst D1-Migrationen anwenden. Siehe [Cloudflare-Bereitstellung](docs/DEPLOYMENT.md#workersd1-与-static-assets).

<a id="vercel"></a>
## Vercel

Vercel hostet die persönliche Lokal-Edition; `vercel.json` legt bereits `npm ci`, `npm run build:local` und `dist-local` fest.

1. Importieren Sie `Atomic994/TransStack`, behalten Sie das Repository-Stammverzeichnis und wählen Sie Vite.
2. Bereitstellen und die HTTPS-URL öffnen.
3. Modellendpunkt und Sitzungsschlüssel unter **Einstellungen → Übersetzungseinstellungen** konfigurieren.

Jeder Origin hat getrennten Browserspeicher; Konten, Kontingente und die Erweiterung benötigen die Server-Edition. Siehe [Vercel-Bereitstellung](docs/DEPLOYMENT.md#vercel).

<a id="github-pages"></a>
## GitHub Pages

1. Setzen Sie **Settings → Pages → Source** auf **GitHub Actions**.
2. Führen Sie **Actions → Deploy TransStack personal demo → Run workflow** auf `main` aus.
3. Öffnen Sie nach `build` und `deploy` `https://<owner>.github.io/TransStack/`.

Verwenden Sie in der öffentlichen Demo nur synthetische Daten. Siehe [GitHub-Pages-Bereitstellung](docs/DEPLOYMENT.md#github-pages).

## Referenzen und Lizenz

Die Funktionen orientieren sich an [poixeai/translate](https://github.com/poixeai/translate) und [NextAI Translator](https://github.com/nextai-translator/nextai-translator). TransStack wird unter der [MIT-Lizenz](LICENSE) veröffentlicht.
