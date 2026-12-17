import { Palette as PaletteIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isPalette, paletteIds } from "@/lib/appearance";
import { useThemeStore } from "@/stores/theme.store";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function ThemeSelector() {
  const { i18n, t } = useTranslation();
  const palette = useThemeStore(state => state.palette);
  const select = useThemeStore(state => state.selectGuest);
  const dir = i18n.dir() === "rtl" ? "rtl" : "ltr";
  return <Select dir={dir} value={palette} onValueChange={value => {
    if (isPalette(value)) select(value);
  }}>
    <SelectTrigger aria-label={t("v3.appearance.theme")} className="auth-select-trigger auth-theme-trigger">
      <PaletteIcon size={17} aria-hidden="true" className="auth-theme-icon" />
      <SelectValue />
    </SelectTrigger>
    <SelectContent position="popper" align="start" sideOffset={6} collisionPadding={4} className="auth-select-content auth-theme-content bg-popover text-popover-foreground">
      {paletteIds.map(id => <SelectItem key={id} value={id}>{t(`v3.appearance.palettes.${id}`)}</SelectItem>)}
    </SelectContent>
  </Select>;
}
