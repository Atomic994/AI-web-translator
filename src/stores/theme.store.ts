import { create } from "zustand";
import { defaultWallpaper, matchingPalette, readAccountAppearance, readGuestPalette, saveAccountAppearance,
  saveGuestPalette, type Palette, type ThemeMode, type Wallpaper } from "@/lib/appearance";

interface ThemeState {
  account: string | null;
  palette: Palette;
  wallpaper: Wallpaper;
  selectGuest: (palette: Palette) => void;
  activate: (id: string, mode: ThemeMode, preview?: Palette) => void;
  leave: () => void;
  setWallpaper: (id: string, wallpaper: Wallpaper) => boolean;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  account: null,
  palette: readGuestPalette(),
  wallpaper: defaultWallpaper,
  selectGuest(palette) {
    if (get().account !== null) return;
    saveGuestPalette(palette);
    set({ palette });
  },
  activate(id, mode, preview) {
    const { palette, wallpaper } = readAccountAppearance(id);
    set({ account: id, palette: matchingPalette(mode, preview ?? palette), wallpaper });
  },
  leave() { set({ account: null, palette: readGuestPalette(), wallpaper: defaultWallpaper }); },
  setWallpaper(id, wallpaper) {
    if (get().account !== id) return false;
    const saved = saveAccountAppearance(id, { wallpaper });
    set({ wallpaper });
    return saved;
  },
}));
