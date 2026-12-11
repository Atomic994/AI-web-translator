import { createReadStream, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const prefix = "assets/ocr-v7/";
const core = ["tesseract-core-lstm", "tesseract-core-simd-lstm", "tesseract-core-relaxedsimd-lstm"];
const assets = {
  "worker.min.js": "tesseract.js/dist/worker.min.js",
  ...Object.fromEntries(core.map(name => [name + ".wasm.js", "tesseract.js-core/" + name + ".wasm.js"])),
  ...Object.fromEntries(["eng", "chi_sim", "chi_tra", "jpn", "deu", "fra"].map(language =>
    [language + ".traineddata.gz", `@tesseract.js-data/${language}/4.0.0_best_int/${language}.traineddata.gz`])),
};
const files = new Map(Object.entries(assets).map(([name, path]) =>
  [prefix + name, fileURLToPath(new URL("../node_modules/" + path, import.meta.url))]));
const maps = new URL("../node_modules/pdfjs-dist/cmaps/", import.meta.url);
for (const name of readdirSync(maps)) {
  files.set("assets/pdf-v6/cmaps/" + name, fileURLToPath(new URL(name, maps)));
}
for (const [name, license] of [
  ["tesseract.js", "LICENSE.md"], ["tesseract.js-core", "LICENSE"], ["pdfjs-dist", "LICENSE"],
  ["katex", "LICENSE"], ["@zip.js/zip.js", "LICENSE"],
]) {
  files.set("assets/licenses/" + name.split("/").at(-1) + ".txt",
    fileURLToPath(new URL(`../node_modules/${name}/${license}`, import.meta.url)));
}
files.set("assets/licenses/tessdata.txt", fileURLToPath(new URL("../docs/TESSDATA-LICENSE.txt", import.meta.url)));

export function ocrAssets(): Plugin {
  return {
    name: "local-file-processing-assets",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = request.url?.split("?")[0].slice(1);
        const file = pathname && files.get(pathname);
        if (!file) return next();
        response.setHeader("Content-Type", file.endsWith(".js") ? "text/javascript" : "application/octet-stream");
        createReadStream(file).on("error", next).pipe(response);
      });
    },
    generateBundle() {
      for (const [fileName, path] of files) this.emitFile({ type: "asset", fileName, source: readFileSync(path) });
    },
  };
}
