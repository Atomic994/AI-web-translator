import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { verifyDockerAdmin, verifyDockerSite } from "./docker-admin-smoke.ts";
import { fixtureProgram, frames, key, mockText, password } from "./fixtures.ts";
import { readSSE } from "../shared/sse.ts";
import { digest, token } from "../server/src/security.ts";

const project = process.env.TRANSLATOR_TEST_PROJECT ?? "aiwebtranslator-v2";
const origin = process.env.TRANSLATOR_TEST_ORIGIN ?? "http://localhost:5280";
const gateway = new URL(process.env.TRANSLATOR_TEST_GATEWAY ?? "http://host.docker.internal:5281");
const upstream = createServer((request, response) => {
  const body: Buffer[] = [];
  request.on("data", chunk => body.push(chunk));
  request.on("end", () => {
    if (request.headers.authorization !== "Bearer " + key) { response.writeHead(401).end(); return; }
    if (request.url?.endsWith("/models")) {
      response.writeHead(200, { "Content-Type": "application/json" }).end('{"data":[{"id":"fixture"}]}');
      return;
    }
    const payload = Buffer.concat(body).toString();
    if (payload.includes("Transcribe page image") && payload.includes("data:image/png;base64,")) {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({
          paragraphs: [{ text: "Docker OCR Größe 3000 K", uncertain: false }],
        }) }, finish_reason: "stop" }],
      }));
      return;
    }
    response.writeHead(200, { "Content-Type": "text/event-stream" });
    response.flushHeaders();
    if (payload.includes("Output only a JSON array")) {
      const { messages } = JSON.parse(payload);
      const segments = JSON.parse(messages.at(-1).content) as { id: string }[];
      const content = JSON.stringify(segments.map(({ id }) => ({ id, text: `译文 ${id}` })));
      response.end(`data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`);
      return;
    }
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
const run = (args: string[]) => execFileSync("docker", ["compose", "-p", project, ...args], {
  encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
});
const call = (path: string, method = "GET", body?: unknown, cookie = "", bearer?: string) => fetch(origin + "/api" + path, {
  method, body: body === undefined ? undefined : JSON.stringify(body), headers: {
    Origin: origin, "Content-Type": "application/json", Cookie: cookie, ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
  },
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
  await verifyDockerSite(origin);
  const admin = await verifyDockerAdmin(origin, ["-p", project]);
  assert.ok(admin);
  await checked(await call("/absent", "GET", undefined, admin), 404);
  const data = await (await checked(await call("/admin/providers", "POST", { name: "Docker fixture", protocol: "openai_completions",
    baseUrl: gateway.origin + "/newapi/v1", key, enabled: true, timeoutMs: 5000 }, admin), 201)).json();
  const fixture = await (await checked(await call("/admin/providers/" + data.id + "/refresh-models", "POST", undefined, admin), 200)).json();
  assert.deepEqual(fixture.models, ["fixture"]);
  const model = await (await checked(await call("/admin/models", "POST", { providerId: data.id, upstreamModel: "fixture",
    displayName: "Docker fixture", enabled: true, public: true, order: 0, maxInput: 1000, maxOutput: 1000 }, admin), 201)).json();
  const visionModel = await (await checked(await call("/admin/models", "POST", { providerId: data.id, upstreamModel: "fixture-vision",
    displayName: "Docker vision fixture", enabled: true, public: true, order: 1, maxInput: 1000, maxOutput: 1000,
    capabilities: { streaming: false, systemInstruction: true, supportsUsage: false, vision: true, reasoningControl: false } },
  admin), 201)).json();
  const ocrCapabilities = await (await checked(await call("/ocr/capabilities", "GET", undefined, admin), 200)).json();
  assert.equal(ocrCapabilities.ai.available, true);
  assert.equal(ocrCapabilities.ai.models.some((item: { id: string }) => item.id === visionModel.id), true);
  assert.equal(ocrCapabilities.baidu.available, false);
  const ocrPicture = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z7ZkAAAAASUVORK5CYII=";
  const ocr = await (await checked(await call("/ocr/ai", "POST", {
    requestId: crypto.randomUUID(), modelId: visionModel.id, language: "deu",
    images: [{ pageNumber: 3, dataUrl: `data:image/png;base64,${ocrPicture}` }],
  }, admin), 200)).json();
  assert.deepEqual(ocr.errors, []);
  assert.equal(ocr.results[0].pageNumber, 3);
  assert.equal(ocr.results[0].paragraphs[0].text, "Docker OCR Größe 3000 K");
  const disabledBaidu = await call("/ocr/baidu", "POST", {
    requestId: crypto.randomUUID(), language: "deu",
    images: [{ pageNumber: 3, dataUrl: `data:image/png;base64,${ocrPicture}` }],
  }, admin);
  assert.equal(disabledBaidu.status, 403);
  const [invite] = await (await checked(await call("/admin/invites", "POST", { maxUses: 2 }, admin), 201)).json();
  const tag = crypto.randomUUID().slice(0, 8);
  for (const name of ["docker-a-", "docker-b-"].map(name => name + tag)) {
    const cookie = session(await checked(await call("/auth/register", "POST", { username: name, password,
      confirmPassword: password, inviteCode: invite.code }), 201));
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
    console.info(`Docker: first delta ${Math.round(deltas[0].ms)} ms, following delta +${Math.round(deltas[1].ms - deltas[0].ms)} ms`);
    await checked(await call("/auth/logout", "POST", undefined, cookie), 204);
    await checked(await call("/auth/me", "GET", undefined, cookie), 401);
  }
  const endpoint = "/extension/v1";
  const verifier = token();
  const { id: pairId } = await (await checked(await call(endpoint + "/pairings", "POST",
    { challenge: await digest(verifier) }), 201)).json();
  await checked(await call(`/extension-devices/pairings/${pairId}`, "POST", undefined, admin), 204);
  const paired = await (await checked(await call(`${endpoint}/pairings/${pairId}/redeem`, "POST", { verifier }), 200)).json();
  await checked(await call(endpoint + "/models", "GET", undefined, "", paired.token), 200);
  const batch = await checked(await call(endpoint + "/batch", "POST", {
    requestId: crypto.randomUUID(), modelId: model.id, sourceLanguage: "de", targetLanguage: "zh-CN",
    segments: [{ id: "docker", text: "Testseite" }],
  }, "", paired.token), 200);
  assert.match(await batch.text(), /"segments":\[\{"id":"docker","text":"译文 docker"\}\]/);
  await checked(await call("/extension-devices/" + paired.deviceId, "DELETE", undefined, admin), 204);
  await checked(await call(endpoint + "/models", "GET", undefined, "", paired.token), 401);
  run(["exec", "-T", "transstack", "npm", "run", "backup", "--", "/data/smoke-" + tag + ".sqlite"]);
  console.info("Docker accounts, incremental SSE, extension pairing/batch/revocation, and SQLite backup passed.");
} finally {
  upstream.closeAllConnections();
  upstream.close();
}
