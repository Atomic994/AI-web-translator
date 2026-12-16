const chineseName = "译桌";
const traditionalName = "譯桌";
const englishName = "TransStack";

const localizedNames = {
  "zh-CN": chineseName,
  "zh-TW": traditionalName,
  yue: "譯枱",
  en: englishName,
  ja: "翻訳作業台",
  ko: "번역 작업대",
  ru: "Стол переводчика",
  fr: "Bureau de traduction",
  de: "Übersetzungswerkstatt",
  es: "Escritorio de traducción",
  pt: "Mesa de tradução",
  it: "Postazione di traduzione",
  nl: "Vertaalwerkbank",
  ar: "مكتب الترجمة",
  hi: "अनुवाद डेस्क",
  id: "Meja Terjemahan",
} as const;
type BrandLanguage = keyof typeof localizedNames;

function brandLanguage(language: string | undefined): BrandLanguage {
  const tag = (language ?? "").trim().toLowerCase().replace(/_/g, "-");
  if (!tag) return "en";
  if (tag === "zh" || /^zh-(?:cn|sg|hans)(?:-|$)/.test(tag)) return "zh-CN";
  if (/^(?:yue|zh-(?:hk|mo|hant-hk|hant-mo))(?:-|$)/.test(tag)) return "yue";
  if (/^zh-(?:tw|hant)(?:-|$)/.test(tag)) return "zh-TW";
  const base = tag.split("-")[0];
  return base in localizedNames ? base as BrandLanguage : "en";
}

function fullBrandName(name: string) {
  return name === englishName ? englishName : `${name} · ${englishName}`;
}

const defaultTitles = new Set<string>(Object.values(localizedNames).map(fullBrandName));

export const brand = {
  chinese: fullBrandName(chineseName),
  chineseName,
  traditional: fullBrandName(traditionalName),
  traditionalName,
  english: englishName,
  chineseSubtitle: "多模型 AI 翻译工作台",
  traditionalSubtitle: "多模型 AI 翻譯工作台",
  englishSubtitle: "Multi-model AI Translation Workspace",
};

/** Localized default site title for an interface language. */
export function brandTitle(language: string | undefined) {
  return fullBrandName(localizedNames[brandLanguage(language)]);
}

/** Parts of a localized default brand title for styled wordmark rendering. */
export function defaultBrandParts(title: string): { primary: string; secondary?: string } | undefined {
  if (title === englishName) return { primary: englishName };
  for (const name of Object.values(localizedNames)) {
    if (name !== englishName && title === fullBrandName(name)) return { primary: name, secondary: englishName };
  }
  return undefined;
}

export function siteTitle(name: string | undefined, language: string | undefined) {
  return !name || defaultTitles.has(name) ? brandTitle(language) : name;
}
