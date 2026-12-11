import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Crop as CropIcon, RotateCw, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { decodePhoto, drawPhoto, wholePhoto, type Crop } from "./photo";
import { ocrLanguages } from "../../../shared/fileLimits";

type Point = { x: number; y: number };
const bound = (value: number) => Math.round(Math.min(Math.max(value, 0), 100));

export default function PhotoReview({ file, busy, phase, onRead, onRemove, onStop }: {
  file: File; busy: boolean; phase: string;
  onRead: (canvas: HTMLCanvasElement, language: string) => void;
  onRemove: () => void;
  onStop?: () => void;
}) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const anchor = useRef<Point | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap>();
  const [error, setError] = useState("");
  const [turns, setTurns] = useState(0);
  const [cropping, setCropping] = useState(false);
  const [crop, setCrop] = useState(wholePhoto);
  const [language, setLanguage] = useState<string>(ocrLanguages[0].id);
  const label = (key: string) => t(`v4.camera.${key}`);
  useEffect(() => {
    let active = true;
    let decoded: ImageBitmap | undefined;
    const timeout = window.setTimeout(() => { active = false; setError("open_timeout"); }, 20_000);
    void decodePhoto(file).then(value => {
      if (!active) { value.close(); return; }
      decoded = value;
      setBitmap(value);
    }).catch(error => {
      if (active) setError(error instanceof Error ? error.message : "invalid_image");
    }).finally(() => window.clearTimeout(timeout));
    return () => { active = false; window.clearTimeout(timeout); decoded?.close(); };
  }, [file]);
  useEffect(() => {
    const preview = canvas.current;
    if (!preview || !bitmap) return;
    try {
      drawPhoto(preview, bitmap, turns, wholePhoto, 960);
    } catch {
      queueMicrotask(() => {
        if (canvas.current === preview) setError("preview_failed");
      });
    }
    return () => { preview.width = preview.height = 0; };
  }, [bitmap, turns]);

  function point(event: PointerEvent<HTMLDivElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: bound((event.clientX - rect.left) / rect.width * 100), y: bound((event.clientY - rect.top) / rect.height * 100) };
  }
  function drag(event: PointerEvent<HTMLDivElement>) {
    if (!anchor.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const start = anchor.current;
    const end = point(event);
    if (Math.abs(end.x - start.x) < 2 || Math.abs(end.y - start.y) < 2) return;
    setCrop({ left: Math.min(start.x, end.x), right: 100 - Math.max(start.x, end.x),
      top: Math.min(start.y, end.y), bottom: 100 - Math.max(start.y, end.y) });
  }
  function recognize() {
    if (!bitmap || busy) return;
    const pixels = document.createElement("canvas");
    try {
      drawPhoto(pixels, bitmap, turns, crop);
      setError("");
      onRead(pixels, language);
    } catch {
      pixels.width = pixels.height = 0;
      setError("photo_prepare_failed");
    }
  }
  const opposite = { left: "right", right: "left", top: "bottom", bottom: "top" } satisfies Record<keyof Crop, keyof Crop>;
  return <section className="surface settings-card photo-review" aria-label={label("preview")}>
    <div className="photo-review-title">
      <h2>{label("preview")}</h2>
      <button type="button" className="quiet" onClick={onRemove}><X size={17} aria-hidden="true" />{label("remove")}</button>
    </div>
    {error && <p role="alert">{t(`v4.camera.errors.${error}`, { defaultValue: label("errors.invalid_image") })}</p>}
    {!bitmap && !error && <p role="status">{label("decoding")}</p>}
    {bitmap && error !== "preview_failed" && <>
      <div className="photo-stage" data-cropping={cropping && !busy} onPointerDown={event => {
        if (!cropping || busy || event.button !== 0 || !event.isPrimary) return;
        anchor.current = point(event);
        event.currentTarget.setPointerCapture(event.pointerId);
      }} onPointerMove={drag} onPointerUp={event => { drag(event); anchor.current = null; }}
        onLostPointerCapture={() => { anchor.current = null; }}>
        <canvas ref={canvas} role="img" aria-label={label("preview")} />
        <div className="photo-crop-box" aria-hidden="true" style={{
          inset: `${crop.top}% ${crop.right}% ${crop.bottom}% ${crop.left}%`,
        }} />
      </div>
      <div className="control-row">
        <button type="button" disabled={busy} onClick={() => { setTurns(value => (value + 1) % 4); setCrop(wholePhoto); }}>
          <RotateCw size={16} aria-hidden="true" />{label("rotate")}
        </button>
        <button type="button" disabled={busy} aria-pressed={cropping} onClick={() => setCropping(value => !value)}>
          <CropIcon size={16} aria-hidden="true" />{label("crop")}
        </button>
        {crop !== wholePhoto && <button type="button" disabled={busy} onClick={() => setCrop(wholePhoto)}>{label("reset")}</button>}
      </div>
      {cropping && <fieldset className="photo-crop-adjust" disabled={busy}>
        <legend>{label("adjust")}</legend>
        {(Object.keys(wholePhoto) as (keyof Crop)[]).map(side => <label key={side}>{label(side)}
          <input type="range" min={0} max={98 - crop[opposite[side]]} value={crop[side]}
            onChange={event => setCrop({ ...crop, [side]: event.target.valueAsNumber })} />
        </label>)}
      </fieldset>}
      <div className="control-row">
        <label>{label("language")}<select disabled={busy} value={language} onChange={event => setLanguage(event.target.value)}>
          {ocrLanguages.map(option => <option value={option.id} key={option.id}>{option.name}</option>)}
        </select></label>
        <button type="button" className="primary" disabled={busy} onClick={recognize}>{label("read")}</button>
      </div>
      {phase && <p role="status">{phase}</p>}
      {onStop && <button type="button" onClick={onStop}>{label("stop")}</button>}
    </>}
  </section>;
}
