<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">TransStack</h1>

<p align="center">Espace de travail de traduction IA multi-modèles pour les particuliers et les équipes</p>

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
  <a href="#editions">Éditions</a> ·
  <a href="#features">Fonctionnalités</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#cloudflare">Cloudflare</a> ·
  <a href="#vercel">Vercel</a> ·
  <a href="#github-pages">GitHub Pages</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">Versions</a>
</p>

---

TransStack est un espace de travail de traduction IA multi-modèles basé sur le projet Poixe Translate, sous licence MIT et maintenu par Atomic994. Dans l’édition Serveur, les administrateurs configurent les fournisseurs, les clés et les quotas ; l’édition Personnelle ne nécessite aucun compte et conserve les données dans le navigateur.

<a id="editions"></a>
## Éditions

| Fonctionnalité | Personnelle Locale | Serveur |
| --- | --- | --- |
| Connexion, invitations, administration et quotas | Non inclus ; s’ouvre directement | Utilisateurs, rôles, invitations, modèles, quotas, verrouillage de connexion par IP et journal de l’IP source |
| Configuration des modèles | Point de terminaison accessible depuis le navigateur et clé de session par utilisateur | Clés de fournisseur chiffrées gérées par les administrateurs |
| Historique, favoris, vocabulaire, glossaire | IndexedDB dans le navigateur actuel | SQLite ou D1, synchronisé entre appareils |
| Statistiques d’utilisation et historique cloud | Aucun rapport côté serveur | Statistiques d’utilisation ; l’historique cloud peut être désactivé |
| Texte, OCR, PDF, comparaison et dictionnaire IA | Pris en charge | Pris en charge |
| Extension de navigateur | Indisponible | Appairage, outils de sélection, traduction d’articles et accès au PDF |
| Déploiement | Docker, Cloudflare, Vercel ou GitHub Pages | Docker avec SQLite ou Cloudflare Workers avec D1 |

Les deux éditions exportent, prévisualisent et fusionnent le JSON de données personnelles depuis **Paramètres → Données personnelles**. Consultez le [guide de déploiement](docs/DEPLOYMENT.md) et le [guide de migration](docs/MIGRATION.md).

<a id="features"></a>
## Fonctionnalités

### Espace de travail de traduction

Compatible avec OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, Google Gemini et les passerelles compatibles. L’espace de travail comprend l’historique, les favoris, le vocabulaire, les glossaires privés, la comparaison de 2–3 modèles, un dictionnaire IA, la révision du vocabulaire, des histoires d’entraînement et le rendu Markdown/LaTeX.

Les modèles de prompt personnalisés se gèrent dans **Paramètres → Préférences de traduction** ; les administrateurs gèrent les modèles de domaine sur la même page. Le modèle d’un modèle de prompt est facultatif : laissez-le non lié pour suivre le modèle de traduction actuel, ou sélectionnez un modèle pour le fixer. Voir [API et configuration des modèles](docs/API.md).

### Images, PDF et OCR partagé

**Plus d’outils → Image** accepte les JPG, PNG et WebP jusqu’à 8 Mio, 12 mégapixels et 6000 px par côté. **Documents → PDF** classe localement les pages texte, numérisées et vides, prend en charge la relecture et la traduction par paragraphe, les vues originale/bilingue/traduite et l’export UTF-8, Markdown bilingue ou l’impression PDF. Voir le [guide PDF](docs/PDF.md).

Images et PDF partagent le fournisseur actif unique dans **Paramètres → Service OCR** :

| Fournisseur | Connexion |
| --- | --- |
| Google Cloud Vision | Clé API |
| Baidu OCR | Clé Bearer Baidu AI Cloud Qianfan (distinct de PaddleOCR open source) |
| PaddleOCR | Point de terminaison compatible PaddleX pour un OCR hébergé Baidu/PaddlePaddle ou auto-hébergé, clé Bearer facultative |
| Tencent Cloud OCR | SecretId + SecretKey |
| Alibaba Cloud OCR | AccessKey ID + AccessKey Secret |
| TextIn | `x-ti-app-id` + `x-ti-secret-code` |
| Mathpix | `app_id` + `app_key` |
| Azure AI Vision | Point de terminaison de ressource et clé d’abonnement (API Read) |
| OCR.Space | Clé API, Engine 3 |
| Mistral OCR | Clé API, sortie Markdown page par page |
| Service auto-hébergé | URL compatible OpenAI + ID de modèle pour LM Studio, Ollama et services similaires ; clé API facultative |

Les stratégies disponibles sont API OCR uniquement, API OCR avec repli IA et API OCR avec vérification croisée IA. Sans API OCR, TransStack utilise un modèle IA doté de vision, puis Tesseract local si aucune voie cloud n’est disponible. Les clés Serveur sont chiffrées et testables ; les réglages Locaux restent dans l’IndexedDB du navigateur.

### Extension de navigateur

L’extension est en version `0.6.8`, identique au serveur. Elle propose la traduction manuelle, la traduction de sélection via le menu contextuel, des raccourcis ou un bouton par onglet, la recherche de termes, l’enregistrement au vocabulaire, la traduction bilingue d’articles, les préférences par site et un accès fixe à l’espace PDF du site. Elle prend en charge Chrome, Edge et Firefox pour ordinateur :

```sh
npm run build:extension
```

La sortie se trouve dans `dist-extensions/`. Voir les [notes de soumission au store](docs/STORE_SUBMISSION.md) et le [guide de l’extension](docs/EXTENSION.md).

### Aperçu local

Avec Node.js 24 :

```sh
npm ci
npm run build
npm run preview:local
```

Ouvrez `http://localhost:8687/login` avec `admin` / `password`. L’aperçu utilise SQLite en mémoire et des modèles simulés. Pour un test en LAN, définissez `TRANSLATOR_PREVIEW_LAN_IP` avec l’IPv4 LAN de l’ordinateur avant le démarrage ; n’utilisez cet aperçu à mot de passe de test que sur un réseau de confiance.

<a id="docker"></a>
## Docker

Les images prennent en charge Linux `amd64` et `arm64` sur le port `8687`. Les versions mettent à jour le tag de version et `latest` :

- Serveur : `ghcr.io/atomic994/transstack:0.6.8`
- Personnelle : `ghcr.io/atomic994/transstack-local:0.6.8`

### Édition personnelle

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
```

Ouvrez `http://localhost:8687` et configurez un point de terminaison accessible depuis le navigateur, l’ID de modèle et la clé de session dans **Paramètres → Préférences de traduction**. `LOCAL_WEB_PORT`, `LOCAL_WEB_LISTEN` et `TRANSSTACK_LOCAL_VERSION` remplacent les valeurs par défaut de Compose.

### Édition serveur

Préparez `.env` et la clé maître dans un répertoire vide :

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

Valeurs clés de `.env` : `TRANSSTACK_VERSION=latest` (`0.6.8` pour épingler), `PUBLIC_ORIGIN`, `WEB_LISTEN` / `WEB_PORT`, `PROVIDER_MASTER_KEY_PATH`, `ADMIN_USERNAME` et `ALLOWED_PRIVATE_UPSTREAMS` facultatif.

Démarrez le service et lisez le mot de passe temporaire administrateur généré :

```sh
docker compose pull
docker compose up -d --wait
docker compose exec transstack npm --silent run admin:initial-password
```

Ouvrez `http://localhost:8687`, connectez-vous avec `ADMIN_USERNAME` et changez le mot de passe. Pour définir un mot de passe initial, utilisez `compose.admin-password.yml` ; le [guide de déploiement](docs/DEPLOYMENT.md#docker-compose-与-sqlite) couvre aussi la CLI Docker et les proxys inverses.

Utilisez HTTPS pour un accès public ou LAN et faites correspondre `PUBLIC_ORIGIN` à l’URL du navigateur. Pour mettre à niveau, sauvegardez SQLite et la clé maître, conservez le nom de projet, le volume et la clé maître, mettez à jour la version puis exécutez `docker compose pull && docker compose up -d --wait`. Les migrations SQLite `0010`–`0014` s’exécutent au démarrage.

<a id="cloudflare"></a>
## Cloudflare Workers et D1

Un seul Worker sert les ressources statiques et l’API, avec les données dans D1 :

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

Définissez une `PROVIDER_MASTER_KEY` aléatoire de 32 octets en Base64URL, un `ADMIN_PASSWORD` de test et un `ADMIN_USERNAME` facultatif dans `.dev.vars`. URL locale : `http://localhost:8787`. Pour la production, configurez les deux secrets comme secrets Worker et appliquez d’abord les migrations D1. Voir [déploiement Cloudflare](docs/DEPLOYMENT.md#workersd1-与-static-assets).

<a id="vercel"></a>
## Vercel

Vercel héberge l’édition Personnelle Locale ; `vercel.json` définit déjà `npm ci`, `npm run build:local` et `dist-local`.

1. Importez `Atomic994/TransStack`, conservez la racine du dépôt et choisissez Vite.
2. Déployez et ouvrez l’URL HTTPS.
3. Configurez un point de terminaison de modèle et une clé de session dans **Paramètres → Préférences de traduction**.

Chaque origine possède son propre stockage navigateur ; les comptes, quotas et l’extension nécessitent l’édition Serveur. Voir [déploiement Vercel](docs/DEPLOYMENT.md#vercel).

<a id="github-pages"></a>
## GitHub Pages

1. Définissez **Settings → Pages → Source** sur **GitHub Actions**.
2. Lancez **Actions → Deploy TransStack personal demo → Run workflow** sur `main`.
3. Après `build` et `deploy`, ouvrez `https://<owner>.github.io/TransStack/`.

Utilisez uniquement des données synthétiques sur la démo publique. Voir [déploiement GitHub Pages](docs/DEPLOYMENT.md#github-pages).

## Références et licence

Les fonctionnalités s’inspirent de [poixeai/translate](https://github.com/poixeai/translate) et de [NextAI Translator](https://github.com/nextai-translator/nextai-translator). TransStack est publié sous [licence MIT](LICENSE).
