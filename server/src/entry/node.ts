import { readFileSync } from "node:fs";
import { serve } from "@hono/node-server";
import { api } from "../app.ts";
import { cleanup, type Runtime } from "../common.ts";
import { sqlite } from "../db/sqlite.ts";
import { nodeEgress } from "./node-egress.ts";

const { db, connection } = sqlite(process.env.DATABASE_PATH ?? "data/translator.sqlite");
const port = Number(process.env.API_PORT ?? 8787);
const origin = new URL(process.env.PUBLIC_ORIGIN ?? `http://localhost:${port}`).origin;
if (!origin.startsWith("https:") && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)) {
  throw new Error("PUBLIC_ORIGIN must use HTTPS outside loopback");
}
const key = process.env.PROVIDER_MASTER_KEY_FILE
  ? readFileSync(process.env.PROVIDER_MASTER_KEY_FILE, "utf8").trim()
  : process.env.PROVIDER_MASTER_KEY?.trim() ?? "";
if (!/^[A-Za-z0-9_-]{43}$/.test(key)) throw new Error("Configure a 32-byte base64url PROVIDER_MASTER_KEY");
const egress = nodeEgress(process.env.ALLOWED_PRIVATE_UPSTREAMS);
const app = api;
const server = serve({
  fetch: (request, node) => {
    const address = node.incoming.socket.remoteAddress ?? "local";
    const trustedProxy = process.env.TRUST_PROXY_IP;
    const runtime: Runtime = { db, origin, masterKey: key, ...egress,
      clientIp: () => trustedProxy && address === trustedProxy ? request.headers.get("X-Real-IP") ?? address : address };
    return app.fetch(request, runtime);
  },
  port,
  hostname: process.env.API_HOST ?? "127.0.0.1",
}, () => console.info(`Translator API listening on ${port}`));
void cleanup(db).catch(() => console.warn("Database cleanup failed"));
const interval = setInterval(() => void cleanup(db).catch(() => console.warn("Database cleanup failed")), 600_000);
for (const event of ["SIGINT", "SIGTERM"] as const) {
  process.on(event, () => {
    clearInterval(interval);
    server.close(() => connection.close());
  });
}
