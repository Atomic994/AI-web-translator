<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">TransStack</h1>

<p align="center">개인과 팀을 위한 멀티 모델 AI 번역 작업 공간</p>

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
  <a href="#editions">에디션</a> ·
  <a href="#features">기능</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#cloudflare">Cloudflare</a> ·
  <a href="#vercel">Vercel</a> ·
  <a href="#github-pages">GitHub Pages</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">릴리스</a>
</p>

---

TransStack은 MIT 라이선스인 Poixe Translate 프로젝트를 기반으로 Atomic994가 유지 관리하는 멀티 모델 AI 번역 작업 공간입니다. 서버 버전에서는 관리자가 제공자, 키, 할당량을 설정하고, 개인용 버전은 계정 없이 바로 사용하며 데이터를 브라우저에 보관합니다.

<a id="editions"></a>
## 에디션

| 기능 | 개인용 Local | 서버 버전 |
| --- | --- | --- |
| 로그인, 초대, 관리자, 할당량 | 없음. 바로 열 수 있음 | 사용자, 역할, 초대, 모델, 할당량, IP 기반 로그인 잠금 및 원본 IP 기록 |
| 모델 설정 | 브라우저에서 접근 가능한 엔드포인트와 사용자별 세션 키 | 관리자가 관리하는 암호화된 제공자 키 |
| 기록, 즐겨찾기, 어휘, 용어집 | 현재 브라우저의 IndexedDB | SQLite 또는 D1, 기기 간 동기화 |
| 사용량 통계 및 클라우드 기록 | 서버 측 통계 없음 | 사용량 통계. 클라우드 기록은 끌 수 있음 |
| 텍스트, OCR, PDF, 모델 비교, AI 사전 | 지원 | 지원 |
| 브라우저 확장 프로그램 | 사용 불가 | 페어링, 선택 도구, 문서 번역, PDF 진입점 |
| 배포 | Docker, Cloudflare, Vercel, GitHub Pages | SQLite를 포함한 Docker 또는 D1을 포함한 Cloudflare Workers |

두 버전 모두 **설정 → 개인 데이터**에서 개인 데이터 JSON을 내보내고, 미리 보고, 병합할 수 있습니다. [배포 가이드](docs/DEPLOYMENT.md)와 [마이그레이션 가이드](docs/MIGRATION.md)도 참고하세요.

<a id="features"></a>
## 기능

### 번역 작업 공간

OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, Google Gemini 및 호환 게이트웨이를 지원합니다. 기록, 즐겨찾기, 어휘, 개인 용어집, 2–3개 모델 비교, AI 사전, 어휘 복습, 연습 이야기, Markdown/LaTeX 렌더링을 제공합니다.

사용자 지정 프롬프트 템플릿은 **설정 → 번역 기본 설정**에서 관리하며, 관리자는 같은 페이지에서 도메인 템플릿을 관리합니다. 템플릿 모델은 선택 사항입니다. 고정하지 않으면 현재 번역 모델을 따르고, 모델을 선택하면 해당 모델에 고정됩니다. 자세한 내용은 [API 및 모델 설정](docs/API.md)을 참고하세요.

### 이미지, PDF, 통합 OCR

**도구 더보기 → 이미지**는 JPG, PNG, WebP를 지원하며 최대 8 MiB, 1200만 화소, 각 변 6000 px입니다. **문서 → PDF**는 텍스트 레이어, 스캔, 빈 페이지를 로컬에서 분류하고 교정 및 단락 번역, 원문/이중 언어/번역 보기, UTF-8, 이중 언어 Markdown, PDF 인쇄 내보내기를 지원합니다. 자세한 내용은 [PDF 가이드](docs/PDF.md)를 참고하세요.

이미지와 PDF는 **설정 → OCR 서비스**에서 활성화된 하나의 제공자를 함께 사용합니다.

| 제공자 | 연결 방식 |
| --- | --- |
| Google Cloud Vision | API 키 |
| Baidu OCR | Baidu AI Cloud Qianfan Bearer 키(오픈 소스 PaddleOCR과 별개) |
| PaddleOCR | PaddleX 호환 엔드포인트. Baidu/PaddlePaddle 호스팅 또는 자체 호스팅 OCR, Bearer 키는 선택 |
| Tencent Cloud OCR | SecretId + SecretKey |
| Alibaba Cloud OCR | AccessKey ID + AccessKey Secret |
| TextIn | `x-ti-app-id` + `x-ti-secret-code` |
| Mathpix | `app_id` + `app_key` |
| Azure AI Vision | 리소스 엔드포인트 및 구독 키(Read API) |
| OCR.Space | API 키, Engine 3 |
| Mistral OCR | API 키, 페이지별 Markdown 형식 출력 |
| 자체 호스팅 서비스 | OpenAI 호환 URL + 모델 ID(LM Studio, Ollama 등), API 키는 선택 |

사용 가능한 전략은 OCR API만, AI 폴백을 사용하는 OCR API, AI 교차 검증을 사용하는 OCR API입니다. OCR API가 없으면 TransStack은 이미지 인식이 가능한 AI 모델을 사용하고, 클라우드 경로를 모두 사용할 수 없으면 로컬 Tesseract를 사용합니다. 서버 키는 암호화되며 연결 테스트가 가능합니다. Local 설정은 브라우저 IndexedDB에 저장됩니다.

### 브라우저 확장 프로그램

확장 프로그램 버전은 서버와 동일한 `0.6.7`입니다. 수동 번역, 컨텍스트 메뉴·단축키·탭 버튼을 통한 선택 번역, 용어 검색, 어휘 저장, 문서 이중 언어 번역, 사이트별 설정, 웹사이트 PDF 작업 공간으로의 고정 진입점을 제공합니다. 데스크톱 Chrome, Edge, Firefox를 지원합니다.

```sh
npm run build:extension
```

출력은 `dist-extensions/`에 생성됩니다. [스토어 제출 안내](docs/STORE_SUBMISSION.md)와 [확장 프로그램 가이드](docs/EXTENSION.md)를 참고하세요.

### 로컬 미리보기

Node.js 24에서 실행합니다.

```sh
npm ci
npm run build
npm run preview:local
```

`http://localhost:8687/login`을 열고 `admin` / `password`로 로그인합니다. 미리보기는 메모리 내 SQLite와 모의 모델을 사용합니다. LAN 테스트는 시작 전에 `TRANSLATOR_PREVIEW_LAN_IP`를 컴퓨터의 LAN IPv4로 설정하세요. 테스트 비밀번호 미리보기는 신뢰할 수 있는 네트워크에서만 사용하세요.

<a id="docker"></a>
## Docker

이미지는 Linux `amd64`, `arm64` 및 포트 `8687`을 지원합니다. 릴리스는 버전 태그와 `latest`를 갱신합니다.

- 서버: `ghcr.io/atomic994/transstack:0.6.7`
- 개인용: `ghcr.io/atomic994/transstack-local:0.6.7`

### 개인용 버전

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
```

`http://localhost:8687`을 열고 **설정 → 번역 기본 설정**에서 브라우저에서 접근 가능한 엔드포인트, 모델 ID, 세션 키를 설정하세요. `LOCAL_WEB_PORT`, `LOCAL_WEB_LISTEN`, `TRANSSTACK_LOCAL_VERSION`으로 Compose 기본값을 덮어쓸 수 있습니다.

### 서버 버전

빈 디렉터리에서 `.env`와 마스터 키를 준비합니다.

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

주요 `.env` 값: `TRANSSTACK_VERSION=latest`(고정하려면 `0.6.7`), `PUBLIC_ORIGIN`, `WEB_LISTEN` / `WEB_PORT`, `PROVIDER_MASTER_KEY_PATH`, `ADMIN_USERNAME`, 선택 사항인 `ALLOWED_PRIVATE_UPSTREAMS`.

서비스를 시작하고 생성된 임시 관리자 비밀번호를 확인합니다.

```sh
docker compose pull
docker compose up -d --wait
docker compose exec transstack npm --silent run admin:initial-password
```

`http://localhost:8687`을 열고 `ADMIN_USERNAME`으로 로그인한 뒤 비밀번호를 변경하세요. 초기 비밀번호를 지정하려면 `compose.admin-password.yml`을 사용합니다. [배포 가이드](docs/DEPLOYMENT.md#docker-compose-与-sqlite)에는 Docker CLI와 리버스 프록시도 설명되어 있습니다.

공개 또는 LAN 액세스에는 HTTPS를 사용하고 `PUBLIC_ORIGIN`을 브라우저 URL과 일치시키세요. 업그레이드 시 SQLite와 마스터 키를 백업하고 프로젝트 이름, 볼륨, 마스터 키를 유지한 채 버전을 갱신한 뒤 `docker compose pull && docker compose up -d --wait`를 실행합니다. SQLite 마이그레이션 `0010`–`0014`는 시작 시 실행됩니다.

<a id="cloudflare"></a>
## Cloudflare Workers 및 D1

하나의 Worker가 정적 자산과 API를 제공하며 데이터는 D1에 저장됩니다.

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

`.dev.vars`에 무작위 32바이트 Base64URL `PROVIDER_MASTER_KEY`, 테스트용 `ADMIN_PASSWORD`, 선택 사항인 `ADMIN_USERNAME`을 설정하세요. 로컬 URL은 `http://localhost:8787`입니다. 프로덕션에서는 두 비밀을 Worker 비밀로 설정하고 먼저 D1 마이그레이션을 적용하세요. 자세한 내용은 [Cloudflare 배포](docs/DEPLOYMENT.md#workersd1-与-static-assets)를 참조하세요.

<a id="vercel"></a>
## Vercel

Vercel은 개인용 Local 버전을 호스팅합니다. `vercel.json`에는 이미 `npm ci`, `npm run build:local`, `dist-local`이 설정되어 있습니다.

1. `Atomic994/TransStack`을 가져오고 저장소 루트를 유지한 채 Vite를 선택합니다.
2. 배포한 뒤 HTTPS URL을 엽니다.
3. **설정 → 번역 기본 설정**에서 모델 엔드포인트와 세션 키를 설정합니다.

각 오리진은 브라우저 저장소가 분리되어 있습니다. 계정, 할당량, 확장 프로그램에는 서버 버전이 필요합니다. 자세한 내용은 [Vercel 배포](docs/DEPLOYMENT.md#vercel)를 참고하세요.

<a id="github-pages"></a>
## GitHub Pages

1. **Settings → Pages → Source**를 **GitHub Actions**로 설정합니다.
2. `main`에서 **Actions → Deploy TransStack personal demo → Run workflow**를 실행합니다.
3. `build`와 `deploy` 후 `https://<owner>.github.io/TransStack/`을 엽니다.

공개 데모에서는 합성 데이터만 사용하세요. 자세한 내용은 [GitHub Pages 배포](docs/DEPLOYMENT.md#github-pages)를 참고하세요.

## 참고 프로젝트 및 라이선스

기능은 [poixeai/translate](https://github.com/poixeai/translate)와 [NextAI Translator](https://github.com/nextai-translator/nextai-translator)를 참고했습니다. TransStack은 [MIT 라이선스](LICENSE)로 배포됩니다.
