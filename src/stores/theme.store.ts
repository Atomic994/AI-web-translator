import { create } from "zustand";
import { localEdition } from "@/deployment";
import { isPalette, matchingPalette, readAccountPalette, readGuestPalette, rememberSignInPalette,
  saveGuestPalette, saveSessionPalette, type Palette, type ThemeMode } from "@/lib/appearance";

interface ThemeState {
  account: string | null;
  palette: Palette;
  selectGuest: (palette: Palette) => void;
  activate: (id: string, mode: ThemeMode, preview?: Palette, explicit?: boolean) => void;
  leave: () => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  account: null,
  palette: (() => {
    const initial = document.documentElement.dataset.palette;
    return isPalette(initial) ? initial : readGuestPalette();
  })(),
  selectGuest(palette) {
    if (get().account !== null) return;
    saveGuestPalette(palette);
    rememberSignInPalette(palette);
    set({ palette });
  },
  activate(id, mode, preview, explicit = true) {
    const chosen = preview ?? (explicit ? matchingPalette(mode, readAccountPalette(id)) : "classic");
    if (!preview) {
      saveSessionPalette(chosen);
      if (!localEdition) saveGuestPalette(chosen);
    }
    set({ account: id, palette: chosen });
  },
  leave() {
    saveSessionPalette();
    set({ account: null, palette: readGuestPalette() });
  },
}));
