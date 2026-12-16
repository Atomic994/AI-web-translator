import { getLocaleState } from "./state.ts";

export function isChineseUi(language?: string | null): boolean {
  return /^(?:zh|yue)(?:-|$)/i.test(language ?? "");
}

/**
 * Localizes a UI string that was written as a Chinese/English pair.
 * Chinese (simplified) keeps the original Chinese text, English keeps the
 * original English text, and every other language looks up the translation
 * keyed by the English source string.
 */
export function label(cn: string, en: string): string {
  const { language, extra } = getLocaleState();
  if (language === "zh-CN") return cn;
  if (language === "en") return en;
  return extra[language]?.[en] ?? en;
}

/** Localizes an English-only key (used by shared helpers without a Chinese source). */
export function tx(en: string): string {
  const { language, extra } = getLocaleState();
  if (language === "en") return en;
  return extra[language]?.[en] ?? en;
}

/** Replaces `{name}` placeholders in an already localized template. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match);
}

/** Localizes a templated Chinese/English pair and fills its placeholders. */
export function labelFill(cn: string, en: string, values: Record<string, string | number>): string {
  return fill(label(cn, en), values);
}
