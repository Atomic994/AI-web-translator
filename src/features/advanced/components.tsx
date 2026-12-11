import { useTranslation } from "react-i18next";
import { LANGUAGES } from "@/constants/languages";

export type Label = (zh: string, en: string) => string;

export function LanguageField({ label, value, onChange, automatic }: {
  label: string; value: string; onChange: (value: string) => void; automatic?: string;
}) {
  const { t } = useTranslation();
  return <label>{label}<select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
    {automatic && <option value="auto">{automatic}</option>}
    {LANGUAGES.map(language => <option value={language.code} key={language.code}>
      {t(language.i18nKey, { defaultValue: language.nativeName })}
    </option>)}
  </select></label>;
}
