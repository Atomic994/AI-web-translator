import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../../server/src/app.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { capabilities } from "../../server/src/providers.ts";
import { encryptSecret } from "../../server/src/security.ts";
import { key, masterKey, mockOrigin, origin, password } from "../fixtures.ts";

const picture = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z7ZkAAAAASUVORK5CYII=";
const baiduOrigin = "https://aip.baidubce.com";
const visionCapabilities = { ...capabilities, vision: true };

function sse(text: string) {
  return new Response(
    `data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    { headers: { "Content-Type": "text/event-stream" } },
  );
}

test("OCR settings stay server-side and Baidu and vision routes enforce confirmation, scope, quota and routes", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  await bootstrap(db, "ocr-owner", password);
  const providerId = crypto.randomUUID(), modelId = crypto.randomUUID(), textOnlyModel = crypto.randomUUID();
  await db.batch([
    ["INSERT INTO providers(id,name,protocol,base_url,secret,enabled,timeout_ms) VALUES (?,?,?,?,?,1,5000)",
      providerId, "Synthetic OCR gateway", "openai_completions", mockOrigin, await encryptSecret(masterKey, providerId, key)],
    ["INSERT INTO models VALUES (?,?,?,?,1,1,0,10000,4096,?)", modelId, providerId, "fixture-vision", "Fixture Vision", JSON.stringify(visionCapabilities)],
    ["INSERT INTO models VALUES (?,?,?,?,1,1,0,10000,4096,?)", textOnlyModel, providerId, "fixture-text", "Fixture Text", JSON.stringify(capabilities)],
  ]);
  let calls = 0;
  let baiduMode: "success" | "auth" | "empty" = "success";
  let lastBaidu = "";
  let lastVision: Record<string, unknown> | undefined;
  const runtime = {
    db, origin, masterKey, clientIp: () => "ocr-fixture",
    validateUpstream: (url: URL) => {
      assert.ok([mockOrigin, baiduOrigin].includes(url.origin), `unexpected upstream ${url.origin}`);
    },
    upstream: async (input: RequestInfo | URL, options?: RequestInit) => {
      calls++;
      const url = new URL(String(input));
      if (url.origin === baiduOrigin) {
        assert.equal(url.pathname, "/rest/2.0/ocr/v1/accurate");
        assert.equal(options?.method, "POST");
        assert.equal(new Headers(options?.headers).get("Authorization"), "Bearer baidu-fixture-key");
        lastBaidu = String(options?.body ?? "");
        if (baiduMode === "auth") return Response.json({ error_code: 110, error_msg: "invalid token" }, { status: 401 });
        if (baiduMode === "empty") return Response.json({ words_result: [], words_result_num: 0 });
        return Response.json({
          words_result: [
            { words: "GEFAHR 230 V", probability: { average: 0.96 }, location: { left: 20, top: 30, width: 180, height: 24 } },
            { words: "Nur Fachpersonal", probability: { average: 0.91 }, location: { left: 20, top: 110, width: 210, height: 24 } },
          ],
          words_result_num: 2,
        });
      }
      const body = JSON.parse(String(options?.body ?? "{}")) as Record<string, unknown>;
      lastVision = body;
      const output = JSON.stringify({ paragraphs: [
        { text: "Bonjour 48 €", uncertain: false },
        { text: "Contrôle [unclear]", uncertain: true },
      ] });
      return sse(output);
    },
  };
  const call = (path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) =>
    api.fetch(new Request(origin + "/api" + path, {
      method, headers: { "Content-Type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), runtime);
  const errorCode = async (response: Response) => (await response.json() as { error: { code: string } }).error.code;

  const adminLogin = await call("/auth/login", "POST", { username: "ocr-owner", password }, { Origin: origin });
  assert.equal(adminLogin.status, 200);
  const admin = { Cookie: adminLogin.headers.get("Set-Cookie")!.split(";")[0], Origin: origin };
  const invite = (await (await call("/admin/invites", "POST", {}, admin)).json())[0];
  const username = "ocr-reader";
  assert.equal((await call("/auth/register", "POST", {
    username, password, confirmPassword: password, inviteCode: invite.code,
  }, { Origin: origin })).status, 201);
  const userLogin = await call("/auth/login", "POST", { username, password }, { Origin: origin });
  const reader = { Cookie: userLogin.headers.get("Set-Cookie")!.split(";")[0], Origin: origin };
  const image = { pageNumber: 1, dataUrl: `data:image/png;base64,${picture}` };
  const baiduRequest = (id: string) => ({ requestId: id, language: "deu", images: [image] });

  const disabled = await (await call("/ocr/capabilities", "GET", undefined, reader)).json();
  assert.equal(disabled.baidu.available, false);
  assert.equal(disabled.baidu.reason, "ocr_disabled");
  assert.equal((await call("/ocr/baidu", "POST", baiduRequest(crypto.randomUUID()), reader)).status, 403);
  assert.equal(calls, 0);

  const settings = { enabled: true, key: "baidu-fixture-key", userScope: "admin", batchPages: 2, dailyPages: 8,
    aiBatchPages: 2, aiDailyPages: 8 };
  assert.equal((await call("/admin/ocr/baidu", "PATCH", settings, admin)).status, 200);
  const stored = await db.all<{ secret: string }>("SELECT secret FROM ocr_services WHERE id='baidu'");
  assert.ok(stored[0].secret);
  assert.doesNotMatch(stored[0].secret, /baidu-fixture-key/);
  const adminView = await (await call("/admin/ocr/baidu", "GET", undefined, admin)).json();
  assert.equal(adminView.hasKey, true);
  assert.equal(JSON.stringify(adminView).includes("baidu-fixture-key"), false);
  const scoped = await (await call("/ocr/capabilities", "GET", undefined, reader)).json();
  assert.equal(scoped.baidu.reason, "ocr_forbidden");
  assert.equal((await call("/ocr/baidu", "POST", baiduRequest(crypto.randomUUID()), reader)).status, 403);
  assert.equal(calls, 0);

  assert.equal((await call("/admin/ocr/baidu/test", "POST", undefined, admin)).status, 200);
  assert.equal(calls, 1);
  assert.equal(new URLSearchParams(lastBaidu).get("language_type"), "ENG");

  assert.equal((await call("/admin/ocr/baidu", "PATCH", { ...settings, userScope: "all", dailyPages: 4 }, admin)).status, 200);
  const available = await (await call("/ocr/capabilities", "GET", undefined, reader)).json();
  assert.equal(available.baidu.available, true);
  assert.equal(available.ai.available, true);
  assert.deepEqual(available.ai.models.map(model => model.id), [modelId]);

  baiduMode = "auth";
  const denied = await call("/ocr/baidu", "POST", baiduRequest(crypto.randomUUID()), reader);
  assert.equal(denied.status, 200);
  assert.equal((await denied.json()).errors[0].code, "ocr_auth_failed");
  assert.equal(new URLSearchParams(lastBaidu).get("language_type"), "GER");

  baiduMode = "success";
  const requestId = crypto.randomUUID();
  const recognized = await call("/ocr/baidu", "POST", baiduRequest(requestId), reader);
  assert.equal(recognized.status, 200);
  const result = await recognized.json();
  assert.equal(result.status, "done");
  assert.deepEqual(result.results[0].paragraphs.map(paragraph => paragraph.text), ["GEFAHR 230 V", "Nur Fachpersonal"]);
  assert.equal(result.results[0].paragraphs[0].confidence, 0.96);
  assert.deepEqual(result.results[0].paragraphs[0].bbox, { x: 20, y: 30, width: 180, height: 24 });
  const callsAfterSuccess = calls;
  assert.equal((await call("/ocr/baidu", "POST", baiduRequest(requestId), reader)).status, 409);
  assert.equal(calls, callsAfterSuccess);

  baiduMode = "empty";
  const emptyId = crypto.randomUUID();
  const empty = await call("/ocr/baidu", "POST", { ...baiduRequest(emptyId), language: "fra" }, reader);
  assert.equal(empty.status, 200);
  assert.equal((await empty.json()).errors[0].code, "ocr_empty");
  assert.equal(new URLSearchParams(lastBaidu).get("language_type"), "FRE");
  const used = await db.all<{ pages: number; status: string }>("SELECT pages,status FROM ocr_requests WHERE provider='baidu' ORDER BY started_at");
  assert.deepEqual(used.map(row => row.status), ["error", "done", "error"]);
  assert.equal(used.reduce((sum, row) => sum + row.pages, 0), 3);

  assert.equal((await call("/admin/ocr/baidu", "PATCH", { ...settings, userScope: "all", dailyPages: 3 }, admin)).status, 200);
  const callsBeforeLimit = calls;
  const limited = await call("/ocr/baidu", "POST", baiduRequest(crypto.randomUUID()), reader);
  assert.equal(limited.status, 429);
  assert.equal(await errorCode(limited), "ocr_daily_limit");
  assert.equal(calls, callsBeforeLimit);

  const visionId = crypto.randomUUID();
  const vision = await call("/ocr/ai", "POST", {
    requestId: visionId, modelId, language: "fra", images: [{ pageNumber: 1, dataUrl: image.dataUrl }],
  }, reader);
  assert.equal(vision.status, 200);
  const visionResult = await vision.json();
  assert.equal(visionResult.results[0].paragraphs[0].text, "Bonjour 48 €");
  assert.equal(visionResult.results[0].paragraphs[1].uncertain, true);
  assert.equal(visionResult.results[0].paragraphs[0].confidence, null);
  assert.equal(JSON.stringify(lastVision).includes("data:image/png;base64,"), true);
  assert.equal(Object.hasOwn(lastVision ?? {}, "tools"), false);
  const callsAfterVision = calls;
  const textOnly = await call("/ocr/ai", "POST", {
    requestId: crypto.randomUUID(), modelId: textOnlyModel, language: "eng", images: [image],
  }, reader);
  assert.equal(textOnly.status, 400);
  assert.equal(await errorCode(textOnly), "vision_model_required");
  assert.equal(calls, callsAfterVision);

  const metadata = await db.all<Record<string, unknown>>("SELECT * FROM ocr_requests");
  assert.equal(JSON.stringify(metadata).includes(picture), false);
  assert.equal(JSON.stringify(metadata).includes("GEFAHR"), false);
  assert.deepEqual(await db.all<{ name: string }>("PRAGMA table_info(ocr_requests)").then(rows => rows.map(row => row.name)), [
    "id", "user_id", "provider", "model_id", "day", "pages", "status", "started_at", "completed_at",
  ]);

  assert.equal((await call("/admin/ocr/baidu", "PATCH", { ...settings, key: undefined, enabled: false, clearKey: true }, admin)).status, 200);
  const callsBeforeMissing = calls;
  assert.equal((await call("/ocr/baidu", "POST", baiduRequest(crypto.randomUUID()), reader)).status, 403);
  assert.equal((await call("/admin/ocr/baidu/test", "POST", undefined, admin)).status, 503);
  assert.equal(calls, callsBeforeMissing);
});
