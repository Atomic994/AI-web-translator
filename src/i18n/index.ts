import i18n, { type BackendModule } from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import en from "./locales/en.json";
import v3En from "./v3/en.json";
import v4En from "./v4/en.json";
import { setActiveLanguage, setExtraBundle } from "./state.ts";

type Bundle = Record<string, unknown>;

const locales = import.meta.glob<{ default: typeof en }>(["./locales/*.json", "!./locales/en.json"]);
const v3Locales = import.meta.glob<{ default: Bundle }>("./v3/*.json");
const v4Locales = import.meta.glob<{ default: Bundle }>("./v4/*.json");
const extraLocales = import.meta.glob<{ default: Record<string, string> }>("./extra/*.json");
const supportedLngs = ["en", ...Object.keys(locales).map(path => path.slice("./locales/".length, -5))];

async function loadPart<T>(sources: Record<string, () => Promise<{ default: T }>>, path: string) {
  const loader = sources[path];
  return loader ? (await loader()).default : undefined;
}

const localBackend: BackendModule = {
  type: "backend",
  init() {},
  read(language, _namespace, callback) {
    const load = locales[`./locales/${language}.json`];
    if (!load) { callback(null, {}); return; }
    void Promise.all([
      load(),
      loadPart(v3Locales, `./v3/${language}.json`),
      loadPart(v4Locales, `./v4/${language}.json`),
      loadPart(extraLocales, `./extra/${language}.json`),
    ]).then(([module, v3, v4, extra]) => {
      if (extra) setExtraBundle(language, extra);
      callback(null, {
        ...module.default,
        ...(v3 ? { v3 } : {}),
        ...(v4 ? { v4 } : {}),
        ...(extra ? { extra } : {}),
      });
    }).catch((error: Error) => callback(error, null));
  },
};

function supportedLanguage(value: string): string | undefined {
  const normalized = value.toLowerCase().replace(/_/g, "-");
  if (normalized === "zh" || normalized === "zh-cn" || normalized === "zh-sg" || normalized === "zh-hans" ||
    normalized.startsWith("zh-hans-")) return "zh-CN";
  if (normalized === "zh-tw" || normalized === "zh-hk" || normalized === "zh-mo" || normalized === "zh-hant" ||
    normalized.startsWith("zh-hant-")) return "zh-TW";
  if (supportedLngs.includes(normalized)) return normalized;
  const base = normalized.split("-")[0];
  return supportedLngs.includes(base) ? base : undefined;
}

type ExtraBundle = { extra?: Record<string, string> };

function syncLocale(language?: string) {
  const active = language || i18n.resolvedLanguage || i18n.language || "en";
  setActiveLanguage(active);
  const extra = (i18n.getResourceBundle(active, "translation") as ExtraBundle | undefined)?.extra;
  if (extra) setExtraBundle(active, extra);
}

const ready = i18n.use(LanguageDetector).use(localBackend).use(initReactI18next).init({
  resources: {
    en: { translation: { ...en, v3: v3En, v4: v4En } },
  },
  supportedLngs,
  partialBundledLanguages: true,
  nonExplicitSupportedLngs: false,
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  detection: {
    order: ["localStorage", "navigator", "htmlTag"],
    caches: ["localStorage"],
    convertDetectedLanguage: value => supportedLanguage(value) ?? value,
  },
});

void ready.then(() => syncLocale());
i18n.on("languageChanged", language => syncLocale(language));
i18n.on("loaded", () => syncLocale());

export default i18n;
