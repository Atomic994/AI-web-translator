import { useLayoutEffect, type ReactNode } from "react";
import { palettes } from "@/lib/appearance";
import { useThemeStore } from "@/stores/theme.store";

export default function ThemeProvider({ children }: { children: ReactNode }) {
  const palette = useThemeStore(state => state.palette);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const mode = palettes[palette].mode;
    const apply = () => {
      const dark = mode === "dark" || (mode === "system" && system.matches);
      root.dataset.palette = palette;
      root.classList.toggle("dark", dark);
      const icon = palette === "system" && dark ? "dark" : palette;
      for (const link of document.querySelectorAll<HTMLLinkElement>("link[data-palette-icon]")) {
        const href = new URL(`favicon-${icon}.${link.dataset.paletteIcon}`, link.href).href;
        if (link.href !== href) link.href = href;
      }
    };
    apply();
    if (mode === "system") {
      system.addEventListener("change", apply);
      return () => system.removeEventListener("change", apply);
    }
  }, [palette]);
  return children;
}
