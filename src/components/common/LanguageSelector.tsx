import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { useTranslation } from "react-i18next";

const LANGUAGES = [
    { code: "en", label: "English", short: "EN" },
    { code: "zh-CN", label: "简体中文", short: "CN" },
    { code: "zh-TW", label: "繁體中文", short: "TW" },
    { code: "yue", label: "粵語", short: "YU" },
    { code: "ja", label: "日本語", short: "JA" },
    { code: "ko", label: "한국어", short: "KO" },
    { code: "ru", label: "Русский", short: "RU" },
    { code: "fr", label: "Français", short: "FR" },
    { code: "de", label: "Deutsch", short: "DE" },
    { code: "es", label: "Español", short: "ES" },
    { code: "pt", label: "Português", short: "PT" },
    { code: "it", label: "Italiano", short: "IT" },
    { code: "nl", label: "Nederlands", short: "NL" },
    { code: "ar", label: "العربية", short: "AR" },
    { code: "hi", label: "हिन्दी", short: "HI" },
    { code: "id", label: "Bahasa Indonesia", short: "ID" },
];

export default function LanguageSelector() {
    const { i18n, t } = useTranslation();
    const currentLang = i18n.resolvedLanguage || "en";
    const dir = i18n.dir() === "rtl" ? "rtl" : "ltr";

    const handleChange = (lang: string) => {
        void i18n.changeLanguage(lang);
    };

    return (
        <>
            <Select dir={dir} value={currentLang} onValueChange={handleChange}>
                <SelectTrigger aria-label={t("v3.settings.language")} className="auth-select-trigger">
                    <SelectValue placeholder={t("common.settings.language.select")} />
                </SelectTrigger>
                <SelectContent position="popper" align="start" sideOffset={6} collisionPadding={4} className="auth-select-content bg-popover text-popover-foreground">
                    {LANGUAGES.map((lang) => {
                        return (
                            <SelectItem
                                key={lang.code}
                                value={lang.code}
                            >
                                {lang.label}
                            </SelectItem>
                        )
                    })}
                </SelectContent>
            </Select>
        </>
    )
}
