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
      root.dataset.palette = palette;
      root.classList.toggle("dark", mode === "dark" || (mode === "system" && system.matches));
    };
    apply();
    if (mode === "system") {
      system.addEventListener("change", apply);
      return () => system.removeEventListener("change", apply);
    }
  }, [palette]);
  return children;
}
