import i18n, { type BackendModule } from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import en from "./locales/en.json";
import v3En from "./v3/en.json";
import v3Zh from "./v3/zh-CN.json";
import v4En from "./v4/en.json";
import v4Zh from "./v4/zh-CN.json";

const locales = import.meta.glob<{ default: typeof en }>(["./locales/*.json", "!./locales/en.json"]);
const supportedLngs = ["en", ...Object.keys(locales).map(path => path.slice("./locales/".length, -5))];
const localBackend: BackendModule = {
  type: "backend",
  init() {},
  read(language, _namespace, callback) {
    const load = locales[`./locales/${language}.json`];
    if (!load) { callback(null, {}); return; }
    void load().then(module => callback(null, language === "zh-CN" ? { ...module.default, v3: v3Zh, v4: v4Zh } : module.default))
      .catch((error: Error) => callback(error, null));
  },
};

void i18n.use(LanguageDetector).use(localBackend).use(initReactI18next).init({
  resources: { en: { translation: { ...en, v3: v3En, v4: v4En } } },
  supportedLngs,
  partialBundledLanguages: true,
  nonExplicitSupportedLngs: false,
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  detection: {
    order: ["localStorage", "navigator", "htmlTag"],
    caches: ["localStorage"],
    convertDetectedLanguage: value => /^zh-(?:hk|mo|hant)$/i.test(value) ? "zh-TW"
      : /^zh(?:-hans|-sg)?$/i.test(value) ? "zh-CN" : value,
  },
});

export default i18n;
