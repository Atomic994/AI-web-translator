import { Dialog, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { LANGUAGES } from "@/constants/languages";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

export default function LanguageSelectorDialog({ value, onChange, name }: { value: string; onChange: (value: string) => void; name: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const languages = useMemo(() => LANGUAGES.map(language => ({ ...language,
    label: t(language.i18nKey, { defaultValue: language.nativeName }),
  })).sort((a, b) => a.label.localeCompare(b.label)), [t]);
  const query = keyword.trim().toLocaleLowerCase();
  const matches = useMemo(() => languages.filter(language =>
    [language.label, language.nativeName, language.code, language.promptName, ...language.searchTerms]
      .some(value => value.toLocaleLowerCase().includes(query))), [languages, query]);
  return <Dialog open={open} onOpenChange={value => { setOpen(value); if (!value) setKeyword(""); }}>
    <DialogTrigger asChild><button type="button" className="quiet" aria-label={name}><Search size={17} /></button></DialogTrigger>
    <DialogContent className="language-dialog">
      <DialogTitle>{name}</DialogTitle>
      <DialogDescription className="sr-only">{t("common.preferences.select_language.dialog_description")}</DialogDescription>
      <input aria-label={t("common.preferences.select_language.search")} value={keyword}
        onChange={event => setKeyword(event.target.value)} placeholder={t("common.preferences.select_language.search")} />
      <div className="language-grid">
        {matches.map(language => <button className="quiet" type="button" key={language.code} aria-pressed={value === language.code}
          onClick={() => { onChange(language.code); setOpen(false); }}>{language.label} <small>{language.code}</small></button>)}
      </div>
    </DialogContent>
  </Dialog>;
}
