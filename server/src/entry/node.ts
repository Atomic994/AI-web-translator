import { readFileSync } from "node:fs";
import { isIP } from "node:net";
import { serve } from "@hono/node-server";
import { api } from "../app.ts";
import { initializeAdmin } from "../admin-bootstrap.ts";
import { cleanup, type Runtime } from "../common.ts";
import { sqlite } from "../db/sqlite.ts";
import { nodeMasterKey } from "./node-config.ts";
import { nodeEgress } from "./node-egress.ts";
import { nodeSite } from "./node-site.ts";

const { db, connection } = sqlite(process.env.DATABASE_PATH ?? "data/translator.sqlite");
const port = Number(process.env.API_PORT ?? 8787);
const origin = new URL(process.env.PUBLIC_ORIGIN ?? `http://localhost:${port}`).origin;
if (!origin.startsWith("https:") && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)) {
  throw new Error("PUBLIC_ORIGIN must use HTTPS outside loopback");
}
const key = nodeMasterKey();
if (process.env.ADMIN_BOOTSTRAP === "1") {
  const file = process.env.ADMIN_PASSWORD_FILE;
  await initializeAdmin(db, process.env.ADMIN_USERNAME ?? "admin", () =>
    file ? { password: readFileSync(file, "utf8").replace(/\r?\n$/, "") } : { masterKey: key });
}
const egress = nodeEgress(process.env.ALLOWED_PRIVATE_UPSTREAMS);
function normalizeIp(value: string | null | undefined) {
  const raw = value?.trim();
  if (!raw || raw.includes(",")) return undefined;
  const mapped = raw.startsWith("::ffff:") && isIP(raw.slice(7)) === 4 ? raw.slice(7) : raw;
  return isIP(mapped) ? mapped : undefined;
}
const trustedProxy = normalizeIp(process.env.TRUST_PROXY_IP);
const assets = process.env.STATIC_ROOT;
const app = assets ? nodeSite(assets) : api;
const server = serve({
  fetch: (request, node) => {
    const address = node.incoming.socket.remoteAddress ?? "local";
    const peer = normalizeIp(address) ?? address;
    const runtime: Runtime = { db, origin, masterKey: key, ...egress,
      clientIp: () => trustedProxy && peer === trustedProxy
        ? normalizeIp(request.headers.get("X-Real-IP")) ?? peer : peer };
    return app.fetch(request, runtime);
  },
  port,
  hostname: process.env.API_HOST ?? "127.0.0.1",
}, () => console.info(`TransStack listening on ${port}`));
void cleanup(db).catch(() => console.warn("Database cleanup failed"));
const interval = setInterval(() => void cleanup(db).catch(() => console.warn("Database cleanup failed")), 600_000);
for (const event of ["SIGINT", "SIGTERM"] as const) {
  process.on(event, () => {
    clearInterval(interval);
    server.close(() => connection.close());
  });
}
