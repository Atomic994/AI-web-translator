export type ExtraStrings = Record<string, string>;

type LocaleState = {
  language: string;
  extra: Record<string, ExtraStrings>;
};

const state: LocaleState = { language: "en", extra: {} };

export function setActiveLanguage(language: string) {
  state.language = language || "en";
}

export function setExtraBundle(language: string, extra: ExtraStrings) {
  state.extra[language] = extra;
}

export function getLocaleState() {
  return state;
}
