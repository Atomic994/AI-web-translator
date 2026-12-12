import { imageInfo, MAX_IMAGE_BYTES } from "../../shared/fileLimits";

export type ThemeMode = "system" | "light" | "dark";

export const palettes = {
  classic: { mode: "light", colors: ["#fcfdff", "#ffffff", "#0842a0"] },
  system: { mode: "system", colors: ["#f8f6f2", "#ffffff", "#ad4106"] },
  lavender: { mode: "light", colors: ["#ebe9f7", "#fcfbfe", "#593aa1"] },
  dark: { mode: "dark", colors: ["#171513", "#211e1b", "#ffad72"] },
  sage: { mode: "light", colors: ["#eef4ed", "#fafdf8", "#286351"] },
  sand: { mode: "light", colors: ["#f7f1e8", "#fffbf5", "#895435"] },
  midnight: { mode: "dark", colors: ["#111c31", "#1a2843", "#85b8ff"] },
} as const satisfies Record<string, {mode: ThemeMode; colors: readonly string[]} >;
export type Palette = keyof typeof palettes;
export const paletteIds = Object.keys(palettes) as Palette[];

export type Wallpaper = { kind: "default" } | { kind: "solid" | "gradient"; color: string; strength: number }
  | { kind: "image"; image: string; strength: number };
export const defaultWallpaper: Wallpaper = { kind: "default" };
const maxEncodedImage = 650_000;
const imagePattern = /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/;
const guestKey = "translator.appearance.guest";
const accountKey = (id: string) => `translator.appearance.${id}`;
const memory = new Map<string, string>();

function readStorage(key: string) {
  if (memory.has(key)) return memory.get(key);
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeStorage(key: string, value: string) {
  try { localStorage.setItem(key, value); memory.delete(key); return true; }
  catch { memory.set(key, value); return false; }
}

export function isPalette(value: unknown): value is Palette {
  return typeof value === "string" && Object.hasOwn(palettes, value);
}
export function normalizeMode(value: unknown): ThemeMode {
  return value === "light" || value === "dark" ? value : "system";
}
export function matchingPalette(mode: ThemeMode, preferred?: Palette): Palette {
  if (preferred && palettes[preferred].mode === mode) return preferred;
  return mode === "light" ? "lavender" : mode;
}

export function readGuestPalette(): Palette {
  const saved = readStorage(guestKey);
  return isPalette(saved) ? saved : matchingPalette(normalizeMode(readStorage("theme-mode")));
}
export const saveGuestPalette = (palette: Palette) => writeStorage(guestKey, palette);

export function saveSessionPalette(palette?: Palette) {
  try {
    if (palette) sessionStorage.setItem("translator.appearance.session", palette);
    else sessionStorage.removeItem("translator.appearance.session");
  } catch { /* The account preference still applies after sign-in. */ }
}

function validWallpaper(value: unknown): Wallpaper {
  if (!value || typeof value !== "object" || !("kind" in value) || !("strength" in value)
      || typeof value.strength !== "number" || !Number.isFinite(value.strength)) return defaultWallpaper;
  const strength = Math.max(0, Math.min(35, value.strength));
  if ((value.kind === "solid" || value.kind === "gradient") && "color" in value
      && typeof value.color === "string" && /^#[\da-f]{6}$/i.test(value.color)) return { kind: value.kind, color: value.color, strength };
  if (value.kind === "image" && "image" in value && typeof value.image === "string"
      && value.image.length <= maxEncodedImage && imagePattern.test(value.image)) return { kind: "image", image: value.image, strength };
  return defaultWallpaper;
}
export function readAccountAppearance(id: string): { palette?: Palette; wallpaper: Wallpaper } {
  try {
    const saved = JSON.parse(readStorage(accountKey(id)) ?? "{}");
    return { palette: isPalette(saved?.palette) ? saved.palette : undefined, wallpaper: validWallpaper(saved?.wallpaper) };
  } catch { return { wallpaper: defaultWallpaper }; }
}
export function saveAccountAppearance(id: string, update: Partial<ReturnType<typeof readAccountAppearance>>) {
  return writeStorage(accountKey(id), JSON.stringify({ ...readAccountAppearance(id), ...update }));
}
export function wallpaperImage(wallpaper: Wallpaper) {
  if (wallpaper.kind === "solid") return `linear-gradient(${wallpaper.color}, ${wallpaper.color})`;
  if (wallpaper.kind === "gradient") return `linear-gradient(125deg, ${wallpaper.color}, var(--primary) 65%, var(--background))`;
  if (wallpaper.kind === "image") return `url(${wallpaper.image})`;
  return undefined;
}

export async function prepareWallpaper(file: File) {
  if (!file.size || file.size > MAX_IMAGE_BYTES) throw new Error("wallpaperSize");
  try {
    imageInfo(await file.arrayBuffer());
  } catch (error) {
    throw new Error(error instanceof Error && error.message === "image_dimensions" ? "wallpaperDimensions" : "wallpaperType");
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("wallpaperType"); });
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("wallpaperType");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const image = canvas.toDataURL("image/webp", 0.75);
    if (image.length > maxEncodedImage || !imagePattern.test(image)) throw new Error("wallpaperSize");
    return image;
  } finally { bitmap.close(); }
}
