import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { localLoginCovers, localLoginSrc, sizedLoginPhoto } from "@/lib/loginBackground";
import type { LoginPhoto } from "../../../shared/loginBackground";

const desktop = "(min-width: 768px)";
const panelWidth = "min(60vw, calc(100vw - 340px))";
const rotationKey = "translator.login-cover.next";
const photoRotationKey = "translator.login-photo.next";
const isDesktop = () => window.matchMedia(desktop).matches;
function subscribe(callback: () => void) {
  const media = window.matchMedia(desktop);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
function saveRotation(next: number) {
  try {
    sessionStorage.setItem(rotationKey, String(next));
    return true;
  } catch {
    return false;
  }
}

export function PhotoCredit({ photo }: { photo: LoginPhoto }) {
  const { t } = useTranslation();
  if (!photo.photographer || !photo.photographerUrl || !photo.unsplashUrl) return null;
  return <span className="photo-credit">{t("v3.auth.photoBy")} <a href={photo.photographerUrl} target="_blank" rel="noopener noreferrer">{photo.photographer}</a>
    {" "}{t("v3.auth.photoOn")} <a href={photo.unsplashUrl} target="_blank" rel="noopener noreferrer">Unsplash</a></span>;
}

function LocalLoginImage({ advance = true }: { advance?: boolean }) {
  const [start, setStart] = useState<number>();
  const [attempt, setAttempt] = useState(0);
  const committed = useRef(advance);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const count = localLoginCovers.length;
      try {
        const next = Number(sessionStorage.getItem(rotationKey));
        const index = Number.isInteger(next) && next >= 0 && next < count ? next : 0;
        setStart(index);
        if (committed.current) saveRotation((index + 1) % count);
      } catch {
        setStart(Math.floor(Math.random() * count));
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!advance || committed.current || start === undefined) return;
    committed.current = true;
    saveRotation((start + 1) % localLoginCovers.length);
  }, [advance, start]);
  if (start === undefined || attempt >= localLoginCovers.length) return null;
  const cover = localLoginCovers[(start + attempt) % localLoginCovers.length];
  return <img key={cover} className="auth-image" alt="" decoding="async"
    src={localLoginSrc(cover)}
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
  const cached = photo.imageUrl.startsWith("/api/login-background/images/");
  const widths = [...new Set([960, 1440, 1920].map(width => Math.min(width, photo.width)))];
  const sizes = `max(${panelWidth}, ${100 * photo.width / photo.height}vh)`;
  return <>
    <img className="auth-image" alt="" decoding="async"
      {...(cached ? { src: photo.imageUrl } : { referrerPolicy: "no-referrer" as const, crossOrigin: "anonymous" as const,
        sizes, srcSet: widths.map(width => `${sizedLoginPhoto(photo, width)} ${width}w`).join(", ") })}
      onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
    {loaded && <PhotoCredit photo={photo} />}
  </>;
}

function nextPhoto(photos: LoginPhoto[]) {
  if (!photos.length) return;
  const signature = photos.map(photo => photo.cacheId ?? photo.imageUrl).join("|");
  try {
    const stored = JSON.parse(sessionStorage.getItem(photoRotationKey) ?? "null") as { signature?: string; next?: number } | null;
    const next = stored?.signature === signature && Number.isInteger(stored.next)
      && stored.next! >= 0 && stored.next! < photos.length ? stored.next! : 0;
    sessionStorage.setItem(photoRotationKey, JSON.stringify({ signature, next: (next + 1) % photos.length }));
    return photos[next];
  } catch {
    return photos[0];
  }
}

function SelectedLoginImage({ photos }: { photos: LoginPhoto[] }) {
  const [photo] = useState(() => nextPhoto(photos));
  return <LoginImage key={photo?.imageUrl ?? "local"} photo={photo} />;
}

export default function LoginBackdrop({ photos, loadImage }: { photos?: LoginPhoto[]; loadImage?: boolean }) {
  const showImage = useSyncExternalStore(subscribe, isDesktop, () => false);
  const signature = photos?.map(item => item.cacheId ?? item.imageUrl).join("|") ?? "";
  const local = photos === undefined || photos.length === 0;
  return <div className="auth-backdrop">{showImage && loadImage && (local
    ? <LocalLoginImage key="local" advance={photos !== undefined} />
    : <SelectedLoginImage key={signature} photos={photos} />)}</div>;
}
