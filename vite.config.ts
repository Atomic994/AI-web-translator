import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { ocrAssets } from "./scripts/ocr-assets";

export default defineConfig({
  plugins: [react(), tailwindcss(), ocrAssets()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  server: { proxy: { "/api": "http://127.0.0.1:8787" } },
});
