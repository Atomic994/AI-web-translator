/**
 * Language-specific guidance appended to translation prompts so regional and
 * register-sensitive languages are produced in the expected written form.
 */
export function languageGuidance(code: string): string {
  switch (code) {
    case "yue":
      return "Target language guidance: Write in authentic written Cantonese as used in Hong Kong and Guangdong. Use natural Cantonese grammar, vocabulary and sentence particles (for example 嘅, 咗, 喺, 唔, 佢, 啲, 咁, 嚟, 睇, 俾) where appropriate. Do not output Standard Written Chinese or Mandarin, and do not merely convert Simplified Chinese characters into Traditional Chinese.";
    case "zh-TW":
      return "Target language guidance: Write in Traditional Chinese following Taiwan conventions for vocabulary, grammar, phrasing and punctuation (for example 軟體, 網路, 程式, 檔案, 影片, 資訊, 預設, 支援, 介面). Do not use Mainland Chinese wording or a mechanical Simplified-to-Traditional character conversion.";
    case "ar":
      return "Target language guidance: Write in Modern Standard Arabic (Modern Standard Arabic / الفصحى). Use formal MSA grammar, vocabulary, spelling and punctuation; avoid colloquial, regional or dialectal Arabic.";
    default:
      return "";
  }
}
