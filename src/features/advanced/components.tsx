import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { LANGUAGES } from "@/constants/languages";

export type Label = (zh: string, en: string) => string;

export function WorkbenchNav() {
  const { pathname } = useLocation();
  const { i18n } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const links = [
    ["/", zh ? "文本" : "Text"],
    ["/image", zh ? "图片" : "Image"],
    ["/document", zh ? "文档" : "Document"],
    ["/compare", zh ? "模型对照" : "Compare models"],
  ];
  return <nav className="control-row workbench-nav" aria-label={zh ? "翻译方式" : "Translation modes"}>
    {links.map(([path, label]) => <Link key={path} to={path} aria-current={pathname === path ? "page" : undefined}>{label}</Link>)}
  </nav>;
}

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
