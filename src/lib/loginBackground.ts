import type { LoginPhoto } from "../../shared/loginBackground";

const localBase = "/login-cover/between-languages-";
export const localLoginSrc = `${localBase}960.webp`;
export const localLoginSrcSet = [960, 1440, 1920].map(width => `${localBase}${width}.webp ${width}w`).join(", ");

export function sizedLoginPhoto(photo: LoginPhoto, width: number) {
  const url = new URL(photo.imageUrl);
  url.searchParams.set("w", String(Math.min(width, photo.width)));
  return url.href;
}
