import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { palettes } from "../src/lib/appearance.ts";

const root = new URL("../public/", import.meta.url);
const brand = await readFile(new URL("favicon.svg", root), "utf8");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 32, height: 32 } });
  const touchPage = await browser.newPage({ viewport: { width: 180, height: 180 } });
  for (const [name, palette] of Object.entries(palettes)) {
    const svg = brand.replace("#7e4029", palette.colors[2])
      .replace('stroke="#fff"', palette.mode === "dark" ? 'stroke="#171513"' : 'stroke="#fff"');
    await writeFile(new URL(`favicon-${name}.svg`, root), svg);
    await page.setContent(`<style>body{margin:0}svg{display:block;width:32px;height:32px}</style>${svg}`);
    await writeFile(new URL(`favicon-${name}.png`, root), await page.screenshot({ omitBackground: true }));
    if (name === "classic") {
      await touchPage.setContent(`<style>body{margin:0}svg{display:block;width:180px;height:180px}</style>${svg}`);
      await writeFile(new URL("apple-touch-icon.png", root), await touchPage.screenshot({ omitBackground: true }));
    }
  }
} finally { await browser.close(); }
