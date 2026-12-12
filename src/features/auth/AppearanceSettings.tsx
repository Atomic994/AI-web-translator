import { useRef, useState, type CSSProperties, type ChangeEvent } from "react";
import { Check, ImagePlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SettingsHelp } from "@/components/common/SettingsLayout";
import { defaultWallpaper, paletteIds, palettes, prepareWallpaper, wallpaperImage, type Palette, type Wallpaper } from "@/lib/appearance";
import { useThemeStore } from "@/stores/theme.store";
import { useSession } from "./session";

const kinds = ["default", "solid", "gradient", "image"] as const;

export default function AppearanceSettings({ choose, reset }: { choose: (palette: Palette) => void; reset: () => Promise<boolean> }) {
  const { t } = useTranslation();
  const { user } = useSession();
  const wallpaper = useThemeStore(state => state.wallpaper);
  const active = useThemeStore(state => state.palette);
  const setWallpaper = useThemeStore(state => state.setWallpaper);
  const [showUpload, setShowUpload] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [loading, setLoading] = useState(false);
  const generation = useRef(0);
  const kind = showUpload ? "image" : wallpaper.kind;
  const strength = wallpaper.kind === "default" ? 22 : wallpaper.strength;
  const color = wallpaper.kind === "gradient" || wallpaper.kind === "solid" ? wallpaper.color : "#668c7e";

  function apply(next: Wallpaper) {
    setFeedback(setWallpaper(user.id, next) ? "" : t("v3.appearance.storageUnavailable"));
  }
  function selectKind(next: typeof kind) {
    generation.current += 1;
    setLoading(false);
    setShowUpload(next === "image");
    if (next === "default") apply(defaultWallpaper);
    else if (next !== "image") apply({ kind: next, color, strength });
    else setFeedback("");
  }
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const attempt = ++generation.current;
    setLoading(true); setFeedback("");
    try {
      const image = await prepareWallpaper(file);
      if (generation.current !== attempt) return;
      apply({ kind: "image", image, strength });
    } catch (failure) {
      if (generation.current !== attempt) return;
      setFeedback(t(`v3.appearance.${failure instanceof Error ? failure.message : "wallpaperType"}`, { defaultValue: t("v3.appearance.wallpaperType") }));
    } finally { if (generation.current === attempt) setLoading(false); }
  }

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
    <section className="surface settings-card form-stack">
      <h3>{t("v3.appearance.wallpaper")}</h3>
      <div className="wallpaper-grid">
        <div className="form-stack">
          <div className="wallpaper-modes" role="group" aria-label={t("v3.appearance.wallpaper")}>
            {kinds.map(value => <button type="button" key={value} aria-pressed={kind === value}
              onClick={() => selectKind(value)}>{t(`v3.appearance.kinds.${value}`)}</button>)}
          </div>
          {wallpaper.kind !== "default" && <label className="wallpaper-strength">{t("v3.appearance.strength")} <span>{strength}%</span>
            <input type="range" min={0} max={35} step={1} value={strength} onChange={event => apply({ ...wallpaper, strength: Number(event.target.value) })} />
          </label>}
          {(kind === "solid" || kind === "gradient") && <label className="wallpaper-color">{t("v3.appearance.color")}
            <input type="color" value={color} onChange={event => apply({ kind, color: event.target.value, strength })} />
          </label>}
          {kind === "image" && <label className="wallpaper-upload"><span><ImagePlus size={16} />{t("v3.appearance.chooseImage")}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={loading} onChange={event => void upload(event)} />
          </label>}
          {feedback && <p className="notice error" role="alert">{feedback}</p>}
        </div>
        <figure className="wallpaper-example">
          <div className="wallpaper-preview" aria-hidden="true">
            {wallpaper.kind !== "default" && <div className="workspace-wallpaper" style={{ "--wallpaper": wallpaperImage(wallpaper),
              "--wallpaper-opacity": strength / 100 } as CSSProperties} />}
            <div className="wallpaper-mock"><span /><span /><i /></div>
          </div>
          <figcaption className="muted">{t("v3.appearance.preview")}</figcaption>
        </figure>
      </div>
      <SettingsHelp label={t("v3.appearance.localHelpTitle")}><p>{t("v3.appearance.localHelp")}</p></SettingsHelp>
    </section>
    <button type="button" className="self-start" disabled={active === "classic" && wallpaper.kind === "default"} onClick={() => {
      const attempt = ++generation.current;
      setLoading(false);
      void reset().then(ok => { if (ok && generation.current === attempt) { setShowUpload(false); apply(defaultWallpaper); } });
    }}>{t("v3.appearance.restore")}</button>
  </>;
}
