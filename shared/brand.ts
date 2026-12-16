const chineseName = "译桌";
const traditionalName = "譯桌";
const englishName = "TransStack";

export const brand = {
  chinese: `${chineseName} · ${englishName}`,
  chineseName,
  traditional: `${traditionalName} · ${englishName}`,
  traditionalName,
  english: englishName,
  chineseSubtitle: "多模型 AI 翻译工作台",
  traditionalSubtitle: "多模型 AI 翻譯工作台",
  englishSubtitle: "Multi-model AI Translation Workspace",
};

export function siteTitle(name: string | undefined, language: string | undefined) {
  const traditional = language === "zh-TW" || /^zh-(?:tw|hk|mo|hant)/i.test(language ?? "");
  const chinese = language?.startsWith("zh");
  const fallback = traditional ? brand.traditional : chinese ? brand.chinese : brand.english;
  return !name || name === brand.chinese || name === brand.traditional ? fallback : name;
}
