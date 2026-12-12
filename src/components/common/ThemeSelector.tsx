import { Palette as PaletteIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isPalette, paletteIds } from "@/lib/appearance";
import { useThemeStore } from "@/stores/theme.store";

export default function ThemeSelector() {
  const { t } = useTranslation();
  const palette = useThemeStore(state => state.palette);
  const select = useThemeStore(state => state.selectGuest);
  return <label className="auth-option">
    <PaletteIcon size={17} aria-hidden="true" />
    <select aria-label={t("v3.appearance.theme")} value={palette} onChange={event => {
      if (isPalette(event.target.value)) select(event.target.value);
    }}>
      {paletteIds.filter(id => id !== "classic").map(id => <option key={id} value={id}>{t(`v3.appearance.palettes.${id}`)}</option>)}
    </select>
  </label>;
}
