import type { CSSProperties } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { paletteIds, palettes, type Palette } from "@/lib/appearance";
import { useThemeStore } from "@/stores/theme.store";

export default function AppearanceSettings({ choose, reset }: { choose: (palette: Palette) => void; reset: () => void }) {
  const { t } = useTranslation();
  const active = useThemeStore(state => state.palette);
  return <>
    <section className="surface settings-card form-stack">
      <h3>{t("v3.appearance.theme")}</h3>
      <div className="theme-grid" role="group" aria-label={t("v3.appearance.theme")}>
        {paletteIds.map(palette => {
          const [canvas, panel, accent] = palettes[palette].colors;
          return <button type="button" key={palette} aria-pressed={active === palette} className="theme-card" onClick={() => choose(palette)}>
            <span className="theme-preview" aria-hidden="true" style={{ "--sample-canvas": canvas, "--sample-panel": panel, "--sample-accent": accent } as CSSProperties}>
              <span /><span><i /><i /><i /></span>
            </span>
            <span>{t(`v3.appearance.palettes.${palette}`)}{active === palette && <Check size={16} aria-hidden="true" />}</span>
          </button>;
        })}
      </div>
    </section>
    <button type="button" className="self-start" disabled={active === "classic"} onClick={reset}>{t("v3.appearance.restore")}</button>
  </>;
}
