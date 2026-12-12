import { create } from "zustand";
import { defaultWallpaper, isPalette, matchingPalette, readAccountAppearance, readGuestPalette, saveAccountAppearance,
  saveGuestPalette, saveSessionPalette, type Palette, type ThemeMode, type Wallpaper } from "@/lib/appearance";

interface ThemeState {
  account: string | null;
  palette: Palette;
  wallpaper: Wallpaper;
  selectGuest: (palette: Palette) => void;
  activate: (id: string, mode: ThemeMode, preview?: Palette, explicit?: boolean) => void;
  leave: () => void;
  setWallpaper: (id: string, wallpaper: Wallpaper) => boolean;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  account: null,
  palette: (() => {
    const initial = document.documentElement.dataset.palette;
    return isPalette(initial) ? initial : readGuestPalette();
  })(),
  wallpaper: defaultWallpaper,
  selectGuest(palette) {
    if (get().account !== null) return;
    saveGuestPalette(palette);
    set({ palette });
  },
  activate(id, mode, preview, explicit = true) {
    const { palette, wallpaper } = readAccountAppearance(id);
    const chosen = preview ?? (explicit ? matchingPalette(mode, palette) : "classic");
    if (!preview) saveSessionPalette(chosen);
    set({ account: id, palette: chosen, wallpaper });
  },
  leave() {
    saveSessionPalette();
    set({ account: null, palette: readGuestPalette(), wallpaper: defaultWallpaper });
  },
  setWallpaper(id, wallpaper) {
    if (get().account !== id) return false;
    const saved = saveAccountAppearance(id, { wallpaper });
    set({ wallpaper });
    return saved;
  },
}));
