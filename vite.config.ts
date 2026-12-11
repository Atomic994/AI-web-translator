import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { ocrAssets } from "./scripts/ocr-assets";
import { brand } from "./shared/brand";

export default defineConfig({
  plugins: [react(), tailwindcss(), ocrAssets(), {
    name: "site-brand",
    transformIndexHtml: html => html.replace("%BRAND_TITLE%", brand.chinese)
      .replace("%BRAND_DESCRIPTION%", `${brand.chineseSubtitle} · ${brand.englishSubtitle}`),
  }],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: { assetsInlineLimit: file => /\.(?:woff2?|ttf)$/i.test(file) ? false : undefined },
  server: { proxy: { "/api": "http://127.0.0.1:8787" } },
});
