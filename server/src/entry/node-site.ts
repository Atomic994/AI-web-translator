import { readFileSync } from "node:fs";
import { join } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { api } from "../app.ts";
import type { App, Ctx } from "../common.ts";

export function nodeSite(root: string) {
  // Use the same global security headers as the Worker Static Assets deployment.
  const globalRule = readFileSync(join(root, "_headers"), "utf8").split(/\r?\n(?=\/)/)[0];
  const headers = [...globalRule.matchAll(/^[ \t]+([\w-]+):[ \t]+(.+)$/gm)];
  const site = new Hono<App>();
  site.use("*", async (c, next) => {
    for (const [, name, value] of headers) c.header(name, value);
    await next();
  });

  const handleApi = (c: Ctx) => api.fetch(c.req.raw, c.env);
  site.all("/api", handleApi);
  site.all("/api/*", handleApi);
  const files = serveStatic({
    root,
    onFound: (_path, c) => c.header("Cache-Control", c.req.path.startsWith("/assets/")
      ? "public, max-age=31536000, immutable" : "no-cache"),
  });
  const index = serveStatic({
    root, path: "index.html", onFound: (_path, c) => c.header("Cache-Control", "no-cache"),
  });
  site.use("*", async (c, next) => c.req.path === "/_headers" ? c.notFound() : files(c, next));
  site.use("*", async (c, next) => /^(?:\/assets|\/login-cover)(?:\/|$)|\.[^/]+$/.test(c.req.path)
    ? c.notFound() : index(c, next));
  return site;
}
