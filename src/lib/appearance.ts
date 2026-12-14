export type ThemeMode = "system" | "light" | "dark";

export const palettes = {
  classic: { mode: "light", colors: ["#fcfdff", "#ffffff", "#0842a0"] },
  system: { mode: "system", colors: ["#f8f6f2", "#ffffff", "#ad4106"] },
  lavender: { mode: "light", colors: ["#ebe9f7", "#fcfbfe", "#593aa1"] },
  dark: { mode: "dark", colors: ["#171513", "#211e1b", "#ffad72"] },
  sage: { mode: "light", colors: ["#eef4ed", "#fafdf8", "#286351"] },
  sand: { mode: "light", colors: ["#f7f1e8", "#fffbf5", "#895435"] },
  midnight: { mode: "dark", colors: ["#111c31", "#1a2843", "#85b8ff"] },
  rose: { mode: "light", colors: ["#fff5f7", "#fffbfc", "#a13760"] },
  ocean: { mode: "light", colors: ["#edf8f9", "#f8feff", "#126776"] },
} as const satisfies Record<string, { mode: ThemeMode; colors: readonly string[] }>;
export type Palette = keyof typeof palettes;
export const paletteIds = Object.keys(palettes) as Palette[];

const guestKey = "translator.appearance.guest";
const signInChoiceKey = "translator.appearance.sign-in";
const accountKey = (id: string) => `translator.appearance.${id}`;
const memory = new Map<string, string>();
let signInChoice: Palette | undefined;

function readStorage(key: string) {
  if (memory.has(key)) return memory.get(key);
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeStorage(key: string, value: string) {
  try { localStorage.setItem(key, value); memory.delete(key); }
  catch { memory.set(key, value); }
}

export function isPalette(value: unknown): value is Palette {
  return typeof value === "string" && Object.hasOwn(palettes, value);
}
export function matchingPalette(mode: ThemeMode, preferred?: Palette): Palette {
  if (preferred && palettes[preferred].mode === mode) return preferred;
  return mode === "light" ? "lavender" : mode;
}

export function readGuestPalette(): Palette {
  const saved = readStorage(guestKey);
  if (isPalette(saved)) return saved;
  switch (readStorage("theme-mode")) {
    case "light": return "lavender";
    case "dark": return "dark";
    case "system": return "system";
    default: return "classic";
  }
}
export const saveGuestPalette = (palette: Palette) => writeStorage(guestKey, palette);

export function rememberSignInPalette(palette: Palette) {
  signInChoice = palette;
  try { sessionStorage.setItem(signInChoiceKey, palette); } catch { /* Keep the choice in this page. */ }
}

export function takeSignInPalette(): Palette | undefined {
  let choice = signInChoice;
  signInChoice = undefined;
  try {
    const saved = sessionStorage.getItem(signInChoiceKey);
    if (!choice && isPalette(saved)) choice = saved;
    sessionStorage.removeItem(signInChoiceKey);
  } catch { /* Return the in-memory choice. */ }
  return choice;
}

export function saveSessionPalette(palette?: Palette) {
  try {
    if (palette) sessionStorage.setItem("translator.appearance.session", palette);
    else sessionStorage.removeItem("translator.appearance.session");
  } catch { /* The account preference still applies after sign-in. */ }
}

export function readAccountPalette(id: string): Palette | undefined {
  try {
    const saved = JSON.parse(readStorage(accountKey(id)) ?? "{}");
    return isPalette(saved?.palette) ? saved.palette : undefined;
  } catch { return undefined; }
}

export function saveAccountPalette(id: string, palette: Palette) {
  writeStorage(accountKey(id), JSON.stringify({ palette }));
}
