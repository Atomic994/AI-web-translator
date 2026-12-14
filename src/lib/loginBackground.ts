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
  const url = new URL(photo.imageUrl);
  url.searchParams.set("w", String(Math.min(width, photo.width)));
  return url.href;
}
