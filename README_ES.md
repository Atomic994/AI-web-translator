<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">TransStack</h1>

<p align="center">Espacio de trabajo de traducción con IA multimodelo para personas y equipos</p>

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
  <a href="#editions">Ediciones</a> ·
  <a href="#features">Funciones</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#cloudflare">Cloudflare</a> ·
  <a href="#vercel">Vercel</a> ·
  <a href="#github-pages">GitHub Pages</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">Versiones</a>
</p>

---

TransStack es un espacio de trabajo de traducción con IA multimodelo basado en el proyecto Poixe Translate, con licencia MIT y mantenido por Atomic994. En la edición de servidor, los administradores configuran proveedores, claves y cuotas; la edición personal no requiere cuenta y guarda los datos en el navegador.

<a id="editions"></a>
## Ediciones

| Función | Personal Local | Servidor |
| --- | --- | --- |
| Inicio de sesión, invitaciones, administración y cuotas | No incluye; se abre directamente | Usuarios, roles, invitaciones, modelos, cuotas, bloqueo de inicio de sesión por IP y registro de la IP de origen |
| Configuración de modelos | Endpoint accesible desde el navegador y clave de sesión por usuario | Claves de proveedor cifradas gestionadas por administradores |
| Historial, favoritos, vocabulario, glosario | IndexedDB en el navegador actual | SQLite o D1, sincronizado entre dispositivos |
| Estadísticas de uso e historial en la nube | Sin informes del servidor | Estadísticas de uso; el historial en la nube se puede desactivar |
| Texto, OCR, PDF, comparación y diccionario de IA | Compatible | Compatible |
| Extensión del navegador | No disponible | Emparejamiento, herramientas de selección, traducción de artículos y entrada a PDF |
| Despliegue | Docker, Cloudflare, Vercel o GitHub Pages | Docker con SQLite o Cloudflare Workers con D1 |

Ambas ediciones exportan, previsualizan y combinan el JSON de datos personales desde **Configuración → Datos personales**. Consulta la [guía de despliegue](docs/DEPLOYMENT.md) y la [guía de migración](docs/MIGRATION.md).

<a id="features"></a>
## Funciones

### Espacio de trabajo de traducción

Compatible con OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, Google Gemini y pasarelas compatibles. El espacio de trabajo incluye historial, favoritos, vocabulario, glosarios privados, comparación de 2–3 modelos, diccionario de IA, repaso de vocabulario, historias de práctica y renderizado de Markdown/LaTeX.

Las plantillas de prompt personalizadas se gestionan en **Configuración → Preferencias de traducción**; los administradores gestionan las plantillas de dominio en la misma página. El modelo de una plantilla es opcional: déjalo sin fijar para seguir el modelo actual de traducción o selecciona un modelo para fijarlo. Consulta [API y configuración de modelos](docs/API.md).

### Imágenes, PDF y OCR compartido

**Más herramientas → Imagen** acepta JPG, PNG y WebP de hasta 8 MiB, 12 megapíxeles y 6000 px por lado. **Documentos → PDF** clasifica localmente las páginas de texto, escaneadas y en blanco, admite corrección y traducción por párrafos, vistas original/bilingüe/traducida y exportación UTF-8, Markdown bilingüe o impresión a PDF. Consulta la [guía de PDF](docs/PDF.md).

Las imágenes y los PDF comparten el único proveedor activo en **Configuración → Servicio OCR**:

| Proveedor | Conexión |
| --- | --- |
| Google Cloud Vision | Clave de API |
| Baidu OCR | Clave Bearer de Baidu AI Cloud Qianfan (distinto del PaddleOCR de código abierto) |
| PaddleOCR | Endpoint compatible con PaddleX para OCR alojado de Baidu/PaddlePaddle o autohospedado, clave Bearer opcional |
| Tencent Cloud OCR | SecretId + SecretKey |
| Alibaba Cloud OCR | AccessKey ID + AccessKey Secret |
| TextIn | `x-ti-app-id` + `x-ti-secret-code` |
| Mathpix | `app_id` + `app_key` |
| Azure AI Vision | Endpoint del recurso y clave de suscripción (API Read) |
| OCR.Space | Clave de API, Engine 3 |
| Mistral OCR | Clave de API, salida Markdown página por página |
| Servicio autohospedado | URL compatible con OpenAI + ID de modelo para LM Studio, Ollama y servicios similares; clave de API opcional |

Las estrategias disponibles son solo API de OCR, API de OCR con respaldo de IA y API de OCR con verificación cruzada de IA. Sin una API de OCR, TransStack utiliza un modelo de IA con capacidad de visión y, si ninguna ruta en la nube está disponible, Tesseract local. Las claves del servidor se cifran y se pueden probar las conexiones; la configuración Local permanece en IndexedDB del navegador.

### Extensión del navegador

La extensión tiene la versión `0.7.0`, igual que el servidor. Ofrece traducción manual, traducción de selección mediante menú contextual, atajos o botón por pestaña, búsqueda de términos, guardado en vocabulario, traducción bilingüe de artículos, preferencias por sitio y acceso fijo al área de PDF del sitio. Compatible con Chrome, Edge y Firefox de escritorio:

```sh
npm run build:extension
```

La salida se genera en `dist-extensions/`. Consulta las [notas de envío a la tienda](docs/STORE_SUBMISSION.md) y la [guía de la extensión](docs/EXTENSION.md).

### Vista previa local

Con Node.js 24:

```sh
npm ci
npm run build
npm run preview:local
```

Abre `http://localhost:8687/login` con `admin` / `password`. La vista previa usa SQLite en memoria y modelos simulados. Para pruebas en LAN, define `TRANSLATOR_PREVIEW_LAN_IP` con la IPv4 LAN del equipo antes de iniciar; usa esta vista previa con contraseña de prueba solo en una red de confianza.

<a id="docker"></a>
## Docker

Las imágenes admiten Linux `amd64` y `arm64` en el puerto `8687`. Las versiones actualizan la etiqueta de versión y `latest`:

- Servidor: `ghcr.io/atomic994/transstack:0.7.0`
- Personal: `ghcr.io/atomic994/transstack-local:0.7.0`

### Edición personal

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
```

Abre `http://localhost:8687` y configura un endpoint accesible desde el navegador, el ID del modelo y la clave de sesión en **Configuración → Preferencias de traducción**. `LOCAL_WEB_PORT`, `LOCAL_WEB_LISTEN` y `TRANSSTACK_LOCAL_VERSION` sobrescriben los valores predeterminados de Compose.

### Edición de servidor

Prepara `.env` y la clave maestra en un directorio vacío:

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

Valores clave de `.env`: `TRANSSTACK_VERSION=latest` (`0.7.0` para fijar una versión), `PUBLIC_ORIGIN`, `WEB_LISTEN` / `WEB_PORT`, `PROVIDER_MASTER_KEY_PATH`, `ADMIN_USERNAME` y `ALLOWED_PRIVATE_UPSTREAMS` opcional.

Inicia el servicio y lee la contraseña temporal del administrador generada:

```sh
docker compose pull
docker compose up -d --wait
docker compose exec transstack npm --silent run admin:initial-password
```

Abre `http://localhost:8687`, inicia sesión con `ADMIN_USERNAME` y cambia la contraseña. Para establecer una contraseña inicial usa `compose.admin-password.yml`; la [guía de despliegue](docs/DEPLOYMENT.md#docker-compose-与-sqlite) también cubre Docker CLI y proxies inversos.

Usa HTTPS para acceso público o en LAN y haz coincidir `PUBLIC_ORIGIN` con la URL del navegador. Para actualizar, respalda SQLite y la clave maestra, conserva el nombre del proyecto, el volumen y la clave maestra, actualiza la versión y ejecuta `docker compose pull && docker compose up -d --wait`. Las migraciones de SQLite `0010`–`0014` se ejecutan al iniciar.

<a id="cloudflare"></a>
## Cloudflare Workers y D1

Un solo Worker sirve los recursos estáticos y la API, con los datos en D1:

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

Define un `PROVIDER_MASTER_KEY` aleatorio de 32 bytes en Base64URL, una `ADMIN_PASSWORD` de prueba y `ADMIN_USERNAME` opcional en `.dev.vars`. URL local: `http://localhost:8787`. Para producción, configura ambos secretos como secretos del Worker y aplica las migraciones D1 primero. Consulta [despliegue en Cloudflare](docs/DEPLOYMENT.md#workersd1-与-static-assets).

<a id="vercel"></a>
## Vercel

Vercel aloja la edición Personal Local; `vercel.json` ya define `npm ci`, `npm run build:local` y `dist-local`.

1. Importa `Atomic994/TransStack`, conserva la raíz del repositorio y elige Vite.
2. Despliega y abre la URL HTTPS.
3. Configura un endpoint de modelo y una clave de sesión en **Configuración → Preferencias de traducción**.

Cada origen tiene almacenamiento de navegador independiente; las cuentas, cuotas y la extensión requieren la edición de servidor. Consulta [despliegue en Vercel](docs/DEPLOYMENT.md#vercel).

<a id="github-pages"></a>
## GitHub Pages

1. Configura **Settings → Pages → Source** en **GitHub Actions**.
2. Ejecuta **Actions → Deploy TransStack personal demo → Run workflow** en `main`.
3. Después de `build` y `deploy`, abre `https://<owner>.github.io/TransStack/`.

Usa solo datos sintéticos en la demostración pública. Consulta [despliegue en GitHub Pages](docs/DEPLOYMENT.md#github-pages).

## Referencias y licencia

Funcionalidad basada en [poixeai/translate](https://github.com/poixeai/translate) y [NextAI Translator](https://github.com/nextai-translator/nextai-translator). TransStack se publica bajo la [licencia MIT](LICENSE).
