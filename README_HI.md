<p align="center">
  <img src="public/favicon-classic.svg" width="96" height="96" alt="TransStack logo" />
</p>

<h1 align="center">TransStack</h1>

<p align="center">व्यक्तियों और टीमों के लिए बहु-मॉडल AI अनुवाद कार्यक्षेत्र</p>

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
  <a href="#editions">संस्करण</a> ·
  <a href="#features">विशेषताएँ</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#cloudflare">Cloudflare</a> ·
  <a href="#vercel">Vercel</a> ·
  <a href="#github-pages">GitHub Pages</a> ·
  <a href="https://github.com/Atomic994/TransStack/releases">रिलीज़</a>
</p>

---

TransStack एक बहु-मॉडल AI अनुवाद कार्यक्षेत्र है, जो MIT लाइसेंस वाले Poixe Translate प्रोजेक्ट पर आधारित है और Atomic994 द्वारा संचालित है। सर्वर संस्करण में प्रशासक प्रदाता, कुंजियाँ और कोटा कॉन्फ़िगर करते हैं; व्यक्तिगत संस्करण को खाते की आवश्यकता नहीं होती और डेटा ब्राउज़र में रहता है।

<a id="editions"></a>
## संस्करण

| सुविधा | व्यक्तिगत Local | सर्वर |
| --- | --- | --- |
| साइन-इन, आमंत्रण, प्रशासन और कोटा | शामिल नहीं; सीधे खुलता है | उपयोगकर्ता, भूमिकाएँ, आमंत्रण, मॉडल, कोटा, IP-आधारित लॉगिन लॉक और स्रोत IP लॉगिंग |
| मॉडल कॉन्फ़िगरेशन | ब्राउज़र से सुलभ एंडपॉइंट और प्रति उपयोगकर्ता सत्र कुंजी | प्रशासकों द्वारा प्रबंधित एन्क्रिप्टेड प्रदाता कुंजियाँ |
| इतिहास, पसंदीदा, शब्दावली, शब्दकोश | वर्तमान ब्राउज़र में IndexedDB | SQLite या D1, उपकरणों के बीच सिंक |
| उपयोग रिपोर्ट और क्लाउड इतिहास | सर्वर-साइड रिपोर्ट नहीं | उपयोग आँकड़े; क्लाउड इतिहास बंद किया जा सकता है |
| टेक्स्ट, OCR, PDF, तुलना और AI शब्दकोश | समर्थित | समर्थित |
| ब्राउज़र एक्सटेंशन | उपलब्ध नहीं | पेयरिंग, चयन उपकरण, लेख अनुवाद और PDF प्रवेश |
| परिनियोजन | Docker, Cloudflare, Vercel या GitHub Pages | SQLite के साथ Docker या D1 के साथ Cloudflare Workers |

दोनों संस्करण **सेटिंग्स → व्यक्तिगत डेटा** से व्यक्तिगत डेटा JSON निर्यात, पूर्वावलोकन और मर्ज कर सकते हैं। [परिनियोजन गाइड](docs/DEPLOYMENT.md) और [माइग्रेशन गाइड](docs/MIGRATION.md) देखें।

<a id="features"></a>
## विशेषताएँ

### अनुवाद कार्यक्षेत्र

OpenAI Chat Completions, OpenAI Responses, Anthropic Messages, Google Gemini और संगत गेटवे का समर्थन करता है। कार्यक्षेत्र में इतिहास, पसंदीदा, शब्दावली, निजी शब्दकोश, 2–3 मॉडलों की तुलना, AI शब्दकोश, शब्दावली दोहराव, अभ्यास कहानियाँ और Markdown/LaTeX रेंडरिंग शामिल हैं।

कस्टम प्रॉम्प्ट टेम्पलेट **सेटिंग्स → अनुवाद प्राथमिकताएँ** में प्रबंधित होते हैं; प्रशासक उसी पृष्ठ पर डोमेन टेम्पलेट प्रबंधित करते हैं। टेम्पलेट मॉडल वैकल्पिक है: स्थिर न रखें तो वर्तमान अनुवाद मॉडल का पालन करता है, या मॉडल चुनकर उसे स्थिर करें। [API और मॉडल कॉन्फ़िगरेशन](docs/API.md) देखें।

### चित्र, PDF और साझा OCR

**और टूल → चित्र** JPG, PNG और WebP को 8 MiB, 12 मेगापिक्सेल और प्रत्येक किनारे 6000 px तक स्वीकार करता है। **दस्तावेज़ → PDF** टेक्स्ट परत, स्कैन और खाली पृष्ठों को स्थानीय रूप से वर्गीकृत करता है, प्रूफ़रीडिंग और अनुच्छेद अनुवाद, मूल/द्विभाषी/अनुवादित दृश्य, तथा UTF-8, द्विभाषी Markdown या PDF प्रिंट निर्यात का समर्थन करता है। [PDF गाइड](docs/PDF.md) देखें।

चित्र और PDF **सेटिंग्स → OCR सेवा** में सक्रिय एकमात्र प्रदाता साझा करते हैं:

| प्रदाता | कनेक्शन |
| --- | --- |
| Google Cloud Vision | API कुंजी |
| Baidu OCR | Baidu AI Cloud Qianfan Bearer कुंजी (ओपन-सोर्स PaddleOCR से अलग) |
| PaddleOCR | PaddleX-संगत एंडपॉइंट: Baidu/PaddlePaddle होस्टेड या स्व-होस्टेड OCR, वैकल्पिक Bearer कुंजी |
| Tencent Cloud OCR | SecretId + SecretKey |
| Alibaba Cloud OCR | AccessKey ID + AccessKey Secret |
| TextIn | `x-ti-app-id` + `x-ti-secret-code` |
| Mathpix | `app_id` + `app_key` |
| Azure AI Vision | संसाधन एंडपॉइंट और सदस्यता कुंजी (Read API) |
| OCR.Space | API कुंजी, Engine 3 |
| Mistral OCR | API कुंजी, पृष्ठ-दर-पृष्ठ Markdown शैली आउटपुट |
| स्व-होस्टेड सेवा | LM Studio, Ollama और समान सेवाओं के लिए OpenAI-संगत URL + मॉडल ID; वैकल्पिक API कुंजी |

उपलब्ध रणनीतियाँ हैं केवल OCR API, AI फ़ॉलबैक वाला OCR API, और AI क्रॉस-चेक वाला OCR API। OCR API न होने पर TransStack दृष्टि-सक्षम AI मॉडल का उपयोग करता है, और यदि कोई भी क्लाउड मार्ग उपलब्ध न हो तो स्थानीय Tesseract का। सर्वर कुंजियाँ एन्क्रिप्टेड होती हैं और कनेक्शन जाँचे जा सकते हैं; Local सेटिंग्स ब्राउज़र के IndexedDB में रहती हैं।

### ब्राउज़र एक्सटेंशन

एक्सटेंशन का संस्करण `0.7.0` है, जो सर्वर के समान है। यह मैन्युअल अनुवाद, कॉन्टेक्स्ट मेनू, शॉर्टकट या प्रति-टैब बटन से चयन अनुवाद, शब्द खोज, शब्दावली में सहेजना, द्विभाषी लेख अनुवाद, साइट प्राथमिकताएँ और वेबसाइट के PDF कार्यक्षेत्र तक स्थिर पहुँच देता है। यह डेस्कटॉप Chrome, Edge और Firefox का समर्थन करता है:

```sh
npm run build:extension
```

आउटपुट `dist-extensions/` में जाता है। [स्टोर सबमिशन नोट्स](docs/STORE_SUBMISSION.md) और [एक्सटेंशन गाइड](docs/EXTENSION.md) देखें।

### स्थानीय पूर्वावलोकन

Node.js 24 के साथ:

```sh
npm ci
npm run build
npm run preview:local
```

`http://localhost:8687/login` खोलें और `admin` / `password` से साइन इन करें। पूर्वावलोकन इन-मेमोरी SQLite और नकली मॉडल का उपयोग करता है। LAN परीक्षण के लिए शुरू करने से पहले `TRANSLATOR_PREVIEW_LAN_IP` को कंप्यूटर के LAN IPv4 पर सेट करें; परीक्षण पासवर्ड वाले पूर्वावलोकन का उपयोग केवल भरोसेमंद नेटवर्क पर करें।

<a id="docker"></a>
## Docker

इमेज Linux `amd64` और `arm64` तथा पोर्ट `8687` का समर्थन करती हैं। रिलीज़ संस्करण टैग और `latest` अपडेट करती हैं:

- सर्वर: `ghcr.io/atomic994/transstack:0.7.0`
- व्यक्तिगत: `ghcr.io/atomic994/transstack-local:0.7.0`

### व्यक्तिगत संस्करण

```sh
curl -fLO https://raw.githubusercontent.com/Atomic994/TransStack/main/docker-compose.local.yml
docker compose -f docker-compose.local.yml pull
docker compose -f docker-compose.local.yml up -d --wait
```

`http://localhost:8687` खोलें और **सेटिंग्स → अनुवाद प्राथमिकताएँ** में ब्राउज़र-सुलभ एंडपॉइंट, मॉडल ID और सत्र कुंजी कॉन्फ़िगर करें। `LOCAL_WEB_PORT`, `LOCAL_WEB_LISTEN` और `TRANSSTACK_LOCAL_VERSION` Compose डिफ़ॉल्ट को ओवरराइड करते हैं।

### सर्वर संस्करण

खाली डायरेक्टरी में `.env` और मास्टर कुंजी तैयार करें:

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

मुख्य `.env` मान: `TRANSSTACK_VERSION=latest` (स्थिर करने के लिए `0.7.0`), `PUBLIC_ORIGIN`, `WEB_LISTEN` / `WEB_PORT`, `PROVIDER_MASTER_KEY_PATH`, `ADMIN_USERNAME` और वैकल्पिक `ALLOWED_PRIVATE_UPSTREAMS`।

सेवा शुरू करें और बना हुआ अस्थायी प्रशासक पासवर्ड पढ़ें:

```sh
docker compose pull
docker compose up -d --wait
docker compose exec transstack npm --silent run admin:initial-password
```

`http://localhost:8687` खोलें, `ADMIN_USERNAME` से साइन इन करें और पासवर्ड बदलें। प्रारंभिक पासवर्ड सेट करने के लिए `compose.admin-password.yml` का उपयोग करें; [परिनियोजन गाइड](docs/DEPLOYMENT.md#docker-compose-与-sqlite) में Docker CLI और रिवर्स प्रॉक्सी भी शामिल हैं।

सार्वजनिक या LAN पहुँच के लिए HTTPS का उपयोग करें और `PUBLIC_ORIGIN` को ब्राउज़र URL से मेल कराएँ। अपग्रेड के लिए SQLite और मास्टर कुंजी का बैकअप लें, प्रोजेक्ट नाम, वॉल्यूम और मास्टर कुंजी बनाए रखें, संस्करण अपडेट करें और `docker compose pull && docker compose up -d --wait` चलाएँ। SQLite माइग्रेशन `0010`–`0014` स्टार्टअप पर चलते हैं।

<a id="cloudflare"></a>
## Cloudflare Workers और D1

एक Worker स्थिर एसेट और API परोसता है, डेटा D1 में रहता है:

```sh
npm ci
npm run build
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev:worker
```

`.dev.vars` में यादृच्छिक 32-बाइट Base64URL `PROVIDER_MASTER_KEY`, परीक्षण `ADMIN_PASSWORD` और वैकल्पिक `ADMIN_USERNAME` सेट करें। स्थानीय URL: `http://localhost:8787`। उत्पादन के लिए दोनों रहस्यों को Worker सीक्रेट के रूप में सेट करें और पहले D1 माइग्रेशन लागू करें। [Cloudflare परिनियोजन](docs/DEPLOYMENT.md#workersd1-与-static-assets) देखें।

<a id="vercel"></a>
## Vercel

Vercel व्यक्तिगत Local संस्करण होस्ट करता है; `vercel.json` पहले से `npm ci`, `npm run build:local` और `dist-local` सेट करता है।

1. `Atomic994/TransStack` आयात करें, रिपॉज़िटरी रूट रखें और Vite चुनें।
2. परिनियोजित करें और HTTPS URL खोलें।
3. **सेटिंग्स → अनुवाद प्राथमिकताएँ** में मॉडल एंडपॉइंट और सत्र कुंजी कॉन्फ़िगर करें।

प्रत्येक ओरिजिन का ब्राउज़र स्टोरेज अलग होता है; खाते, कोटा और एक्सटेंशन के लिए सर्वर संस्करण आवश्यक है। [Vercel परिनियोजन](docs/DEPLOYMENT.md#vercel) देखें।

<a id="github-pages"></a>
## GitHub Pages

1. **Settings → Pages → Source** को **GitHub Actions** पर सेट करें।
2. `main` पर **Actions → Deploy TransStack personal demo → Run workflow** चलाएँ।
3. `build` और `deploy` के बाद `https://<owner>.github.io/TransStack/` खोलें।

सार्वजनिक डेमो पर केवल कृत्रिम डेटा उपयोग करें। [GitHub Pages परिनियोजन](docs/DEPLOYMENT.md#github-pages) देखें।

## संदर्भ और लाइसेंस

यह कार्यक्षेत्र [poixeai/translate](https://github.com/poixeai/translate) और [NextAI Translator](https://github.com/nextai-translator/nextai-translator) से प्रेरित है। TransStack [MIT लाइसेंस](LICENSE) के अंतर्गत जारी है।
