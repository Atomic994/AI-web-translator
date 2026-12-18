import { api } from "../app.ts";
import { cleanup } from "../common.ts";
import { d1, type D1Binding } from "../db/index.ts";
import { workerEgress } from "../providers.ts";
import { loadEnabledTrustedOrigins } from "../trusted-origins.ts";

interface Env {
  DB: D1Binding;
  ASSETS: { fetch(request: Request): Promise<Response> };
  PUBLIC_ORIGIN?: string;
  PROVIDER_MASTER_KEY?: string;
  UPSTREAM_ORIGINS?: string;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD?: string;
}
export default {
  async fetch(request: Request, env: Env, context: { waitUntil(promise: Promise<unknown>): void }) {
    const url = new URL(request.url);
    if (url.pathname !== "/api" && !url.pathname.startsWith("/api/")) {
      const response = await env.ASSETS.fetch(request);
      const type = response.headers.get("Content-Type") ?? "";
      if (!url.pathname.startsWith("/assets/") && type.toLowerCase().includes("text/html")) {
        const headers = new Headers(response.headers);
        headers.set("Cache-Control", "no-cache");
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      }
      return response;
    }
    const origin = env.PUBLIC_ORIGIN || (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ? url.origin : "");
    const db = d1(env.DB);
    const trustedOrigins = await loadEnabledTrustedOrigins(db).catch(() => []);
    return api.fetch(request, {
      db, origin, masterKey: env.PROVIDER_MASTER_KEY ?? "",
      initialAdmin: env.ADMIN_PASSWORD === undefined ? undefined : { username: env.ADMIN_USERNAME ?? "admin", password: env.ADMIN_PASSWORD },
      upstream: (input, init) => fetch(input, init),
      validateUpstream: workerEgress(env.UPSTREAM_ORIGINS, trustedOrigins),
      validateLoginPhotoUpstream: workerEgress("https://api.unsplash.com,https://images.unsplash.com", [], { includeBuiltins: false }),
      clientIp: () => request.headers.get("CF-Connecting-IP") ?? "local",
      waitUntil: promise => context.waitUntil(promise),
    });
  },
  scheduled(_event: unknown, env: Env, context: { waitUntil(promise: Promise<unknown>): void }) {
    context.waitUntil(cleanup(d1(env.DB)));
  },
};
