import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { serve } from "@hono/node-server";
import { api } from "../../server/src/app.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { encryptSecret } from "../../server/src/security.ts";
import { capabilities } from "../../server/src/providers.ts";
import { fixtureResponse, key, masterKey, mockOrigin, password } from "../fixtures.ts";

const preview = process.argv.includes("--preview");
const port = preview ? 5271 : 5270;
const origin = "http://localhost:" + port;
const { db } = sqlite(":memory:");
const provider = crypto.randomUUID();
const model = crypto.randomUUID();
await bootstrap(db, "e2e-admin", password);
await db.batch([
  ["INSERT INTO providers(id,name,protocol,base_url,secret,enabled,timeout_ms) VALUES (?,?,?,?,?,1,5000)",
    provider, "Fixture gateway", "openai_completions", mockOrigin, await encryptSecret(masterKey, provider, key)],
  ["INSERT INTO models VALUES (?,?,?,?,1,1,0,10000,4096,?)", model, provider, "fixture", "Fixture Translator", JSON.stringify(capabilities)],
  ["INSERT INTO models VALUES (?,?,?,?,1,1,1,10000,4096,?)", crypto.randomUUID(), provider, "fixture-alt", "Fixture Translator B", JSON.stringify(capabilities)],
]);
const csp = readFileSync("dist/_headers", "utf8").match(/^\s*Content-Security-Policy: (.+)$/m)?.[1];
const types: Record<string, string> = {
  ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8",
  ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".txt": "text/plain",
};

function textFixture(text: string) {
  return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    { headers: { "Content-Type": "text/event-stream" } });
}

serve({
  hostname: "127.0.0.1", port, createServer,
  fetch(request) {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/api/")) return api.fetch(request, { db, origin, masterKey, clientIp: () => "browser-fixture",
      validateUpstream(url) { if (url.origin !== mockOrigin) throw new Error("unapproved fixture"); },
      upstream: async (input, options) => {
        const body = JSON.parse(String(options?.body ?? "{}"));
        const serialized = JSON.stringify(body);
        if (serialized.includes("Markdown rendering fixture")) {
          const text = "# Preview\n\n<img src=\"https://unapproved.example/image.png\" />\n\n![Blocked](https://unapproved.example/image.png)\n\n[Unsafe](javascript:void(0))\n\n```js\nconst answer = 42;\n```";
          return textFixture(text);
        }
        if (serialized.includes("LaTeX rendering fixture")) return textFixture("Energy:\n\n$$\nE=mc^2\n$$");
        if (serialized.includes("Write a short, natural story")) {
          return textFixture("## Sample practice story\n\nA translator kept a notebook of new words. Every morning, they practiced a sentence before work.");
        }
        if (body.model === "fixture-alt") return textFixture("您好，世界！");
        const delay = serialized.includes("Slow fixture") ? 400 : 100;
        return fixtureResponse(new URL(String(input)).pathname, options?.signal ?? undefined, delay);
      },
    });
    const asset = path.startsWith("/assets/");
    if (asset && !path.slice(8).split("/").every(part => /^[\w.-]+$/.test(part) && part !== "." && part !== "..")) {
      return new Response(null, { status: 404 });
    }
    const file = asset ? "dist" + path : "dist/index.html";
    const headers = new Headers({ "Content-Type": types[extname(file)] ?? "application/octet-stream", "X-Content-Type-Options": "nosniff" });
    if (csp) headers.set("Content-Security-Policy", csp);
    try { return new Response(readFileSync(file), { headers }); }
    catch { return new Response(null, { status: 404 }); }
  },
}, () => { if (preview) console.log(`Local translator preview: ${origin}`); });
