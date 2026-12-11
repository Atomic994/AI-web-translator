import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { localLoginSrc, localLoginSrcSet, sizedLoginPhoto } from "@/lib/loginBackground";
import type { LoginPhoto } from "../../../shared/loginBackground";

const desktop = "(min-width: 768px)";
const localSizes = "max(50vw, 80vh)";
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

function LoginImage({ photo }: { photo?: LoginPhoto }) {
  const [phase, setPhase] = useState(photo ? "remote" : "local");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (phase !== "remote" || loaded) return;
    const timeout = window.setTimeout(() => setPhase("local"), 3500);
    return () => window.clearTimeout(timeout);
  }, [loaded, phase]);
  if (phase === "plain") return null;
  if (phase === "remote" && photo) {
    const widths = [...new Set([960, 1440, 1920].map(width => Math.min(width, photo.width)))];
    const sizes = `max(50vw, ${100 * photo.width / photo.height}vh)`;
    return <>
      <img key="remote" className="auth-image" alt="" decoding="async" referrerPolicy="no-referrer" crossOrigin="anonymous"
        sizes={sizes} srcSet={widths.map(width => `${sizedLoginPhoto(photo, width)} ${width}w`).join(", ")}
        onLoad={() => setLoaded(true)} onError={() => setPhase("local")} />
      {loaded && <PhotoCredit photo={photo} />}
    </>;
  }
  return <img key="local" className="auth-image" alt="" decoding="async" sizes={localSizes} srcSet={localLoginSrcSet} src={localLoginSrc}
    onError={() => setPhase("plain")} />;
}

export default function LoginBackdrop({ photo, loadImage }: { photo?: LoginPhoto; loadImage?: boolean }) {
  const showImage = useSyncExternalStore(subscribe, isDesktop, () => false);
  return <div className="auth-backdrop">{showImage && loadImage && <LoginImage key={photo?.imageUrl ?? "local"} photo={photo} />}</div>;
}
