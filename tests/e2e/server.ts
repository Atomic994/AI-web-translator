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

const port = 5270;
const origin = "http://localhost:" + port;
const { db } = sqlite(":memory:");
const provider = crypto.randomUUID();
const model = crypto.randomUUID();
await bootstrap(db, "e2e-admin", password);
await db.batch([
  ["INSERT INTO providers(id,name,protocol,base_url,secret,enabled,timeout_ms) VALUES (?,?,?,?,?,1,5000)",
    provider, "Fixture gateway", "openai_completions", mockOrigin, await encryptSecret(masterKey, provider, key)],
  ["INSERT INTO models VALUES (?,?,?,?,1,1,0,10000,4096,?)", model, provider, "fixture", "Fixture Translator", JSON.stringify(capabilities)],
]);
serve({
  hostname: "127.0.0.1", port, createServer,
  fetch(request) {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/api/")) return api.fetch(request, { db, origin, masterKey, clientIp: () => "browser-fixture",
      validateUpstream(url) { if (url.origin !== mockOrigin) throw new Error("unapproved fixture"); },
      upstream: async (input, options) => {
        if (String(options?.body).includes("Markdown rendering fixture")) {
          const text = "# Preview\n\n<img src=\"https://unapproved.example/image.png\" />\n\n![Blocked](https://unapproved.example/image.png)\n\n[Unsafe](javascript:void(0))\n\n```js\nconst answer = 42;\n```";
          return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
            { headers: { "Content-Type": "text/event-stream" } });
        }
        return fixtureResponse(new URL(String(input)).pathname, options?.signal ?? undefined, 100);
      },
    });
    if (!/^\/assets\/[\w.-]+$/.test(path) && path.startsWith("/assets/")) return new Response(null, { status: 404 });
    const file = path.startsWith("/assets/") ? "dist" + path : "dist/index.html";
    const types: Record<string, string> = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html" };
    try { return new Response(readFileSync(file), { headers: { "Content-Type": types[extname(file)] ?? "application/octet-stream" } }); }
    catch { return new Response(null, { status: 404 }); }
  },
});
