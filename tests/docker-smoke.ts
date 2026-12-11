import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { fixtureProgram, frames, key, mockText, password } from "./fixtures.ts";
import { readSSE } from "../shared/sse.ts";

const project = process.env.TRANSLATOR_TEST_PROJECT ?? "aiwebtranslator-v2";
const origin = process.env.TRANSLATOR_TEST_ORIGIN ?? "http://localhost:5280";
const gateway = new URL(process.env.TRANSLATOR_TEST_GATEWAY ?? "http://host.docker.internal:5281");
const upstream = createServer((request, response) => {
  request.resume();
  request.on("end", () => {
    if (request.headers.authorization !== "Bearer " + key) { response.writeHead(401).end(); return; }
    if (request.url?.endsWith("/models")) {
      response.writeHead(200, { "Content-Type": "application/json" }).end('{"data":[{"id":"fixture"}]}');
      return;
    }
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    response.flushHeaders();
    const chunks = frames(fixtureProgram(request.url ?? ""));
    let index = 0;
    const timer = setInterval(() => {
      if (index === chunks.length) { clearInterval(timer); response.end(); }
      else response.write(chunks[index++]);
    }, 100);
    response.on("close", () => clearInterval(timer));
  });
});
upstream.listen(Number(gateway.port), "0.0.0.0");
await once(upstream, "listening");
const run = (args: string[], input?: string) => execFileSync("docker", ["compose", "-p", project, ...args], {
  encoding: "utf8", input, stdio: [input ? "pipe" : "ignore", "pipe", "pipe"],
});
const call = (path: string, method = "GET", body?: unknown, cookie = "") => fetch(origin + "/api" + path, {
  method, body: body === undefined ? undefined : JSON.stringify(body), headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie },
});
async function checked(response: Response, status: number) {
  if (response.status !== status) {
    const safe = await response.json().catch(() => null);
    assert.fail(`Expected ${status}, received ${response.status} ${safe?.error?.code ?? ""}`);
  }
  return response;
}
const session = (response: Response) => response.headers.get("set-cookie")?.split(";")[0] ?? "";

try {
  await checked(await call("/health/ready"), 200);
  for (const path of ["/login", "/register", "/reset-password", "/settings", "/admin"]) {
    const response = await fetch(origin + path, { redirect: "manual" });
    assert.equal(response.status, 200, path);
    assert.match(await response.text(), /TransStack/);
    assert.match(response.headers.get("Content-Security-Policy") ?? "", /img-src 'self' data: https:\/\/images\.unsplash\.com/);
  }
  const theme = await fetch(origin + "/theme-init.js", { redirect: "manual" });
  assert.equal(theme.status, 200);
  assert.match(theme.headers.get("Content-Type") ?? "", /javascript/);
  const cover = await fetch(origin + "/login-cover/between-languages-960.webp", { redirect: "manual" });
  assert.equal(cover.status, 200);
  assert.match(cover.headers.get("Content-Type") ?? "", /image\/webp/);
  run(["exec", "-T", "api", "npm", "run", "admin:create", "--", "docker-owner"], password + "\n");
  const admin = session(await checked(await call("/auth/login", "POST", { username: "docker-owner", password }), 200));
  assert.ok(admin);
  await checked(await call("/absent", "GET", undefined, admin), 404);
  const data = await (await checked(await call("/admin/providers", "POST", { name: "Docker fixture", protocol: "openai_completions",
    baseUrl: gateway.origin + "/newapi/v1", key, enabled: true, timeoutMs: 5000 }, admin), 201)).json();
  const fixture = await (await checked(await call("/admin/providers/" + data.id + "/refresh-models", "POST", undefined, admin), 200)).json();
  assert.deepEqual(fixture.models, ["fixture"]);
  const model = await (await checked(await call("/admin/models", "POST", { providerId: data.id, upstreamModel: "fixture",
    displayName: "Docker fixture", enabled: true, public: true, order: 0, maxInput: 1000, maxOutput: 1000 }, admin), 201)).json();
  const [invite] = await (await checked(await call("/admin/invites", "POST", { maxUses: 2 }, admin), 201)).json();
  const tag = crypto.randomUUID().slice(0, 8);
  for (const name of ["docker-a-", "docker-b-"].map(name => name + tag)) {
    const cookie = session(await checked(await call("/auth/register", "POST", { username: name, password,
      confirmPassword: password, inviteCode: invite.code }, admin), 201));
    assert.ok(cookie);
    const config = await (await call("/models", "GET", undefined, cookie)).json();
    assert.ok(config.models.some((item: { id: string }) => item.id === model.id));
    const start = performance.now();
    const stream = await checked(await call("/translate", "POST", { requestId: crypto.randomUUID(), modelId: model.id,
      text: "Docker streaming fixture", sourceLanguage: "en", targetLanguage: "zh-CN" }, cookie), 200);
    const deltas = [];
    for await (const event of readSSE(stream.body!)) {
      if (event.event === "delta") deltas.push({ text: JSON.parse(event.data).text, ms: performance.now() - start });
    }
    assert.equal(deltas.map(delta => delta.text).join(""), mockText);
    assert.ok(deltas[1].ms - deltas[0].ms >= 35);
    console.info(`Docker/Nginx: first delta ${Math.round(deltas[0].ms)} ms, following delta +${Math.round(deltas[1].ms - deltas[0].ms)} ms`);
    await checked(await call("/auth/logout", "POST", undefined, cookie), 204);
    await checked(await call("/auth/me", "GET", undefined, cookie), 401);
  }
  run(["exec", "-T", "api", "npm", "run", "backup", "--", "/data/smoke-" + tag + ".sqlite"]);
  console.info("Docker account flow, Nginx incremental SSE and verified online SQLite backup passed.");
} finally {
  upstream.closeAllConnections();
  upstream.close();
}
