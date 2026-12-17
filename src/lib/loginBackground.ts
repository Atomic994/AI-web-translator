import type { LoginPhoto } from "../../shared/loginBackground";

export const localLoginCovers = [
  "between-languages", "reading-desk", "coastal-lines", "night-train", "field-notes",
  "paper-bridges", "city-letters", "slow-tide", "red-thread", "morning-index",
] as const;
export type LocalLoginCover = typeof localLoginCovers[number];

export function localLoginSrc(cover: LocalLoginCover) {
  return `/login-cover/${cover}.svg`;
}

export function sizedLoginPhoto(photo: LoginPhoto, width: number) {
  if (photo.imageUrl.startsWith("/api/login-background/images/")) return photo.imageUrl;
  const url = new URL(photo.imageUrl, window.location.origin);
  url.searchParams.set("w", String(Math.min(width, photo.width)));
  return url.href;
}
