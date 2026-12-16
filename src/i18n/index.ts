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
const localeBases: Record<string, string> = { yue: "zh-TW" };

async function loadPart<T>(sources: Record<string, () => Promise<{ default: T }>>, path: string) {
  const loader = sources[path];
  return loader ? (await loader()).default : undefined;
}

function isRecord(value: unknown): value is Bundle {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function mergeBundle(base: Bundle | undefined, override: Bundle | undefined): Bundle | undefined {
  if (!base) return override;
  if (!override) return base;
  const merged: Bundle = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const previous = merged[key];
    merged[key] = isRecord(previous) && isRecord(value) ? mergeBundle(previous, value) : value;
  }
  return merged;
}

function mergeExtra(base: Record<string, string> | undefined, override: Record<string, string> | undefined) {
  if (!base) return override;
  if (!override) return base;
  return { ...base, ...override };
}

function loadLanguage(language: string) {
  return Promise.all([
    loadPart(locales, `./locales/${language}.json`),
    loadPart(v3Locales, `./v3/${language}.json`),
    loadPart(v4Locales, `./v4/${language}.json`),
    loadPart(extraLocales, `./extra/${language}.json`),
  ]);
}

const localBackend: BackendModule = {
  type: "backend",
  init() {},
  read(language, _namespace, callback) {
    if (!locales[`./locales/${language}.json`]) { callback(null, {}); return; }
    const base = localeBases[language];
    void Promise.all([
      loadLanguage(language),
      base ? loadLanguage(base) : Promise.resolve(undefined),
    ]).then(([[module, v3, v4, extra], fallback]) => {
      const [baseModule, baseV3, baseV4, baseExtra] = fallback ?? [];
      const bundle = mergeBundle(baseModule, module);
      if (!bundle) { callback(null, {}); return; }
      const mergedV3 = mergeBundle(baseV3, v3);
      const mergedV4 = mergeBundle(baseV4, v4);
      const mergedExtra = mergeExtra(baseExtra, extra);
      if (mergedExtra) setExtraBundle(language, mergedExtra);
      callback(null, {
        ...bundle,
        ...(mergedV3 ? { v3: mergedV3 } : {}),
        ...(mergedV4 ? { v4: mergedV4 } : {}),
        ...(mergedExtra ? { extra: mergedExtra } : {}),
      });
    }).catch((error: Error) => callback(error, null));
  },
};

function supportedLanguage(value: string): string | undefined {
  const normalized = value.toLowerCase().replace(/_/g, "-");
  if (normalized === "zh" || normalized === "zh-cn" || normalized === "zh-sg" || normalized === "zh-hans" ||
    normalized.startsWith("zh-hans-")) return "zh-CN";
  if (normalized === "zh-hk" || normalized === "zh-mo" || normalized === "zh-hant-hk" ||
    normalized === "zh-hant-mo" || normalized === "yue" || normalized.startsWith("yue-")) return "yue";
  if (normalized === "zh-tw" || normalized === "zh-hant" || normalized.startsWith("zh-hant-")) return "zh-TW";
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
  fallbackLng: { yue: ["zh-TW", "en"], default: ["en"] },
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
