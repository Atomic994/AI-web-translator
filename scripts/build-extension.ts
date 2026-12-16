import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from "@zip.js/zip.js";
import { LANGUAGES } from "../src/constants/languages.ts";

const metadata = JSON.parse(await readFile(new URL("../extension/version.json", import.meta.url), "utf8")) as { version: string };
if (!/^\d+\.\d+\.\d+$/.test(metadata.version)) throw new Error("extension/version.json must contain a semantic version");
const version = metadata.version;
const development = process.argv.includes("--dev");
const root = new URL("../", import.meta.url);
const serverVersion = (JSON.parse(await readFile(new URL("package.json", root), "utf8")) as { version: string }).version;
const source = new URL("extension/", root);
const output = new URL(development ? "dist-extensions/dev/" : "dist-extensions/", root);
const paths = (await readdir(source, { withFileTypes: true }))
  .filter(file => file.isFile() && /\.(html|js|css)$/.test(file.name)).map(file => file.name).sort();
const text = (value: string) => new TextEncoder().encode(value);
const shared = new Map<string, Uint8Array<ArrayBufferLike>>();
for (const path of paths) shared.set(path, text((await readFile(new URL(path, source), "utf8")).replace(/\r\n/g, "\n")));
shared.set("languages.js", text(`export const LANGUAGES = ${JSON.stringify(LANGUAGES.filter(item => !item.code.startsWith("x-"))
  .map(({ code, nativeName }) => ({ code, nativeName })))};\n`));
shared.set("build-flags.js", text(`export const development = ${development};\nexport const version = ${JSON.stringify(version)};\n`));
shared.set("icon.svg", await readFile(new URL("public/favicon.svg", root)));
shared.set("icon-32.png", await readFile(new URL("public/favicon-32.png", root)));
shared.set("icon-180.png", await readFile(new URL("public/apple-touch-icon.png", root)));

type Summary = {
  browser: string; store?: string; version: string; development: boolean; file: string; sha256: string;
};
const summaries: Summary[] = [];
const archives = new Map<string, Uint8Array>();
const manifests = new Map<string, Record<string, unknown>>();
const outputDirectory = output;
await mkdir(outputDirectory, { recursive: true });
for (const target of ["chromium", "firefox"]) {
  const firefox = target === "firefox";
  const files = new Map(shared);
  const manifest = {
    manifest_version: 3,
    name: "译桌网页翻译 · TransStack",
    version,
    description: "Translate selected text and articles, with an explicit PDF workbench entry for a paired TransStack server.",
    icons: { 32: "icon-32.png", 180: "icon-180.png" },
    permissions: ["activeTab", "scripting", "contextMenus"],
    host_permissions: [],
    optional_host_permissions: ["https://*/*", ...(development ? ["http://localhost/*", "http://127.0.0.1/*"] : [])],
    background: firefox ? { scripts: ["background.js"], type: "module" } : { service_worker: "background.js", type: "module" },
    action: { default_popup: "popup.html", default_icon: { 32: "icon-32.png" } },
    options_ui: { page: "options.html", open_in_tab: true },
    commands: {
      "translate-selection": {
        suggested_key: { default: "Alt+Shift+T", mac: "Alt+Shift+T" },
        description: "翻译选区 / Translate selection",
      },
      "toggle-article": {
        suggested_key: { default: "Alt+Shift+A", mac: "Alt+Shift+A" },
        description: "正文模式或恢复原文 / Article mode or restore original",
      },
    },
    content_security_policy: { extension_pages: "script-src 'self'; object-src 'none'" },
    ...(firefox ? { browser_specific_settings: { gecko: {
      id: "web-translation@transstack.local", strict_min_version: "140.0",
      data_collection_permissions: { required: ["websiteContent", "authenticationInfo"] },
    } } } : { minimum_chrome_version: "116" }),
  };
  files.set("manifest.json", text(JSON.stringify(manifest, null, 2) + "\n"));
  manifests.set(target, manifest);
  const directory = new URL(`${target}/`, outputDirectory);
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
  archives.set(target, archive);
  const file = `transstack-${version}-${target}${development ? "-dev" : ""}.zip`;
  await writeFile(new URL(file, outputDirectory), archive);
  summaries.push({ browser: target, version, development, file, sha256: createHash("sha256").update(archive).digest("hex") });
}

const candidates = [
  { store: "chrome-web-store", browser: "chromium", minimum: { chrome: "116" } },
  { store: "microsoft-edge", browser: "chromium", minimum: { edgeChromium: "116" } },
  { store: "firefox-amo", browser: "firefox", minimum: { firefox: "140.0" } },
] as const;
const storeMaterials = await readFile(new URL("../docs/STORE_SUBMISSION.md", import.meta.url), "utf8");
const candidateDirectory = new URL("candidates/", outputDirectory);
for (const candidate of candidates) {
  const archive = archives.get(candidate.browser)!;
  const manifest = manifests.get(candidate.browser)!;
  const directory = new URL(`${candidate.store}/`, candidateDirectory);
  const extensionDirectory = new URL("extension/", directory);
  await mkdir(extensionDirectory, { recursive: true });
  for (const [path, bytes] of shared) await writeFile(new URL(path, extensionDirectory), bytes);
  await writeFile(new URL("manifest.json", extensionDirectory), text(JSON.stringify(manifest, null, 2) + "\n"));
  const file = `transstack-${version}-${candidate.store}${development ? "-dev" : ""}.zip`;
  await writeFile(new URL(file, directory), archive);
  const sha256 = createHash("sha256").update(archive).digest("hex");
  const metadata = {
    store: candidate.store, browser: candidate.browser, version, development,
    package: file, unpackedDirectory: "extension", sha256,
    minimum: candidate.minimum,
    status: "candidate-only-not-submitted",
    productionHttpsOnly: !development,
  };
  await writeFile(new URL("submission.json", directory), JSON.stringify(metadata, null, 2) + "\n");
  await writeFile(new URL("RELEASE_NOTES.md", directory), releaseNotes(version, candidate.store));
  await writeFile(new URL("STORE_SUBMISSION.md", directory), storeMaterials);
  summaries.push({ browser: candidate.browser, store: candidate.store, version, development, file, sha256 });
}

function manifestChecks(target: string) {
  const manifest = manifests.get(target)!;
  const optional = manifest.optional_host_permissions as string[];
  const firefox = target === "firefox";
  return {
    target,
    manifestVersion: manifest.manifest_version,
    permissions: manifest.permissions,
    hostPermissions: manifest.host_permissions,
    optionalHostPermissions: optional,
    noAlwaysOnPageAccess: Array.isArray(manifest.permissions) && !manifest.permissions.some(item => ["tabs", "history", "webRequest", "downloads"].includes(item)),
    noContentScripts: !manifest.content_scripts,
    noRemoteCode: /script-src 'self'/.test(JSON.stringify(manifest.content_security_policy)) &&
      !manifest.externally_connectable && !manifest.web_accessible_resources,
    productionHttpsOnly: development || !optional.some(item => item.startsWith("http:")),
    stableGeckoId: firefox ? (manifest.browser_specific_settings as { gecko: { id: string } }).gecko.id === "web-translation@transstack.local" : null,
    minimum: firefox ? (manifest.browser_specific_settings as { gecko: { strict_min_version: string } }).gecko.strict_min_version
      : manifest.minimum_chrome_version,
    explicitCommands: Object.keys(manifest.commands as object).sort(),
    passed: true,
  };
}
const checks = ["chromium", "firefox"].map(manifestChecks).map(check => ({
  ...check,
  passed: check.noAlwaysOnPageAccess && check.noContentScripts && check.noRemoteCode && check.productionHttpsOnly &&
    (check.stableGeckoId === null || check.stableGeckoId) && check.explicitCommands.length === 2,
}));
if (checks.some(check => !check.passed)) throw new Error("Extension manifest check failed");
const checksums = new URL("checksums.json", outputDirectory);
const compatibility = new URL("version-compatibility.json", outputDirectory);
const checksPath = new URL("manifest-checks.json", outputDirectory);
await writeFile(checksums, JSON.stringify(summaries, null, 2) + "\n");
await writeFile(checksPath, JSON.stringify(checks, null, 2) + "\n");
await writeFile(compatibility, JSON.stringify({
  extensionVersion: version,
  serverSuggestedVersion: serverVersion,
  protocol: { name: "TransStack extension API", version: 1 },
  core: {
    minimumServerVersion: "0.6.0",
    methods: ["/status", "/models", "/pairings", "/translate", "/batch", "/cancel", "/disconnect"],
    browsers: { chrome: "116+", edge: "116+", firefoxDesktop: "140+" },
    notes: "Manual input, selection translation, context-menu translation and article translation remain compatible with earlier server releases.",
  },
  capabilities: {
    detection: "The extension reads the capabilities object returned by GET /api/extension/v1/models. Older servers omit it and are treated as basic-translation-only.",
    dictionary: `Requires server ${serverVersion} or newer; old servers return a clear update-required message before any dictionary request.`,
    dictionaryContext: "Explicit opt-in per lookup; old servers keep the checkbox hidden.",
    saveVocabulary: "Scoped POST /api/extension/v1/vocabulary; the device bearer token never becomes a website session or general API token.",
    glossary: "Server-side account-scoped matching only when the user enabled it; full glossary contents never enter extension or page messages.",
  },
  storage: {
    deviceAuthorization: "Extension-origin IndexedDB; never sent to content scripts",
    sitePreferences: "Only normalized origin plus targetLanguage/displayMode/disableSelection; no path, title, time or content",
    quickJobAndTranslations: "Memory only; never persisted",
  },
}, null, 2) + "\n");
await writeFile(new URL("RELEASE_NOTES.md", outputDirectory), releaseNotes(version, "all"));
console.table(summaries);

function releaseNotes(release: string, store: string) {
  return `# TransStack extension ${release} — ${store}\n\n` +
    `Build channel: ${development ? "development (HTTPS plus HTTP loopback)" : "production candidate (HTTPS only)"}.\n\n` +
    "- Manual translation, selection tools, customizable shortcuts and per-site preferences.\n" +
    "- Paragraph-by-paragraph article translation with original, bilingual and translated views.\n" +
    "- Term lookup, vocabulary saving and a direct entry to the paired server's PDF workbench.\n" +
    "- Candidate package only; not submitted to any browser store.\n";
}
