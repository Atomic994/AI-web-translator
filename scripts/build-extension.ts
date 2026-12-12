import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from "@zip.js/zip.js";
import { LANGUAGES } from "../src/constants/languages.ts";

const version = "0.5.0";
const development = process.argv.includes("--dev");
const root = new URL("../", import.meta.url);
const source = new URL("extension/", root);
const output = new URL(development ? "dist-extensions/dev/" : "dist-extensions/", root);
const paths = (await readdir(source, { withFileTypes: true }))
  .filter(file => file.isFile() && /\.(html|js|css)$/.test(file.name)).map(file => file.name).sort();
const text = (value: string) => new TextEncoder().encode(value);
const shared = new Map<string, Uint8Array<ArrayBufferLike>>();
for (const path of paths) shared.set(path, text((await readFile(new URL(path, source), "utf8")).replace(/\r\n/g, "\n")));
shared.set("languages.js", text(`export const LANGUAGES = ${JSON.stringify(LANGUAGES.filter(item => !item.code.startsWith("x-"))
  .map(({ code, nativeName }) => ({ code, nativeName })))};\n`));
shared.set("build-flags.js", text(`export const development = ${development};\n`));
shared.set("icon.svg", await readFile(new URL("public/favicon.svg", root)));
shared.set("icon-32.png", await readFile(new URL("public/favicon-32.png", root)));
shared.set("icon-180.png", await readFile(new URL("public/apple-touch-icon.png", root)));

const summaries: { browser: string; version: string; development: boolean; file: string; sha256: string }[] = [];
await mkdir(output, { recursive: true });
for (const target of ["chromium", "firefox"]) {
  const firefox = target === "firefox";
  const files = new Map(shared);
  const manifest = {
    manifest_version: 3,
    name: "译桌网页翻译 · TransStack",
    version,
    description: "Translate selected text and articles using an authorized TransStack instance.",
    icons: { 32: "icon-32.png", 180: "icon-180.png" },
    permissions: ["activeTab", "scripting", "contextMenus"],
    optional_host_permissions: ["https://*/*", ...(development ? ["http://localhost/*", "http://127.0.0.1/*"] : [])],
    background: firefox ? { scripts: ["background.js"], type: "module" } : { service_worker: "background.js", type: "module" },
    action: { default_popup: "popup.html", default_icon: { 32: "icon-32.png" } },
    options_ui: { page: "options.html", open_in_tab: true },
    content_security_policy: { extension_pages: "script-src 'self'; object-src 'none'" },
    ...(firefox ? { browser_specific_settings: { gecko: {
      id: "web-translation@transstack.local", strict_min_version: "140.0",
      data_collection_permissions: { required: ["websiteContent", "authenticationInfo"] },
    } } } : { minimum_chrome_version: "116" }),
  };
  files.set("manifest.json", text(JSON.stringify(manifest, null, 2) + "\n"));
  const directory = new URL(`${target}/`, output);
  await mkdir(directory, { recursive: true });
  const zip = new ZipWriter(new Uint8ArrayWriter());
  for (const path of [...files.keys()].sort()) {
    const bytes = files.get(path)!;
    await writeFile(new URL(path, directory), bytes);
    await zip.add(path, new Uint8ArrayReader(bytes), {
      level: 0, extendedTimestamp: false, lastModDate: new Date(2020, 0, 1),
    });
  }
  const archive = await zip.close();
  const file = `transstack-${version}-${target}${development ? "-dev" : ""}.zip`;
  await writeFile(new URL(file, output), archive);
  summaries.push({ browser: target, version, development, file, sha256: createHash("sha256").update(archive).digest("hex") });
}
await writeFile(new URL("checksums.json", output), JSON.stringify(summaries, null, 2) + "\n");
console.table(summaries);
