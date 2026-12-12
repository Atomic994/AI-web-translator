import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { localLoginCovers, localLoginSrc, localLoginSrcSet, sizedLoginPhoto } from "@/lib/loginBackground";
import type { LoginPhoto } from "../../../shared/loginBackground";

const desktop = "(min-width: 768px)";
const panelWidth = "min(60vw, calc(100vw - 340px))";
const localSizes = `max(${panelWidth}, 80vh)`;
const rotationKey = "translator.login-cover.next";
const isDesktop = () => window.matchMedia(desktop).matches;
function subscribe(callback: () => void) {
  const media = window.matchMedia(desktop);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

export function PhotoCredit({ photo }: { photo: LoginPhoto }) {
  const { t } = useTranslation();
  return <span className="photo-credit">{t("v3.auth.photoBy")} <a href={photo.photographerUrl} target="_blank" rel="noopener noreferrer">{photo.photographer}</a>
    {" "}{t("v3.auth.photoOn")} <a href={photo.unsplashUrl} target="_blank" rel="noopener noreferrer">Unsplash</a></span>;
}

function LocalLoginImage() {
  const [start, setStart] = useState<number>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const count = localLoginCovers.length;
      try {
        const next = Number(sessionStorage.getItem(rotationKey));
        const index = Number.isInteger(next) && next >= 0 && next < count ? next : 0;
        setStart(index);
        sessionStorage.setItem(rotationKey, String((index + 1) % count));
      } catch {
        setStart(Math.floor(Math.random() * count));
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  if (start === undefined || attempt >= localLoginCovers.length) return null;
  const cover = localLoginCovers[(start + attempt) % localLoginCovers.length];
  return <img key={cover} className="auth-image" alt="" decoding="async"
    sizes={localSizes} srcSet={localLoginSrcSet(cover)} src={localLoginSrc(cover)}
    onError={() => setAttempt(index => index + 1)} />;
}

function LoginImage({ photo }: { photo?: LoginPhoto }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!photo || failed || loaded) return;
    const timeout = window.setTimeout(() => setFailed(true), 3500);
    return () => window.clearTimeout(timeout);
  }, [loaded, failed, photo]);
  if (!photo || failed) return <LocalLoginImage />;
  const widths = [...new Set([960, 1440, 1920].map(width => Math.min(width, photo.width)))];
  const sizes = `max(${panelWidth}, ${100 * photo.width / photo.height}vh)`;
  return <>
    <img className="auth-image" alt="" decoding="async" referrerPolicy="no-referrer" crossOrigin="anonymous"
      sizes={sizes} srcSet={widths.map(width => `${sizedLoginPhoto(photo, width)} ${width}w`).join(", ")}
      onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
    {loaded && <PhotoCredit photo={photo} />}
  </>;
}

export default function LoginBackdrop({ photo, loadImage }: { photo?: LoginPhoto; loadImage?: boolean }) {
  const showImage = useSyncExternalStore(subscribe, isDesktop, () => false);
  return <div className="auth-backdrop">{showImage && loadImage && <LoginImage key={photo?.imageUrl ?? "local"} photo={photo} />}</div>;
}
