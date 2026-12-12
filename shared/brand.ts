const chineseName = "译桌";
const englishName = "TransStack";

export const brand = {
  chinese: `${chineseName} · ${englishName}`,
  chineseName,
  english: englishName,
  chineseSubtitle: "多模型 AI 翻译工作台",
  englishSubtitle: "Multi-model AI Translation Workspace",
};

export function siteTitle(name: string | undefined, language: string | undefined) {
  const chinese = language?.startsWith("zh");
  return !name || name === brand.chinese ? (chinese ? brand.chinese : brand.english) : name;
}
