import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../../server/src/app.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { dedicatedOcrProviders } from "../../shared/dedicatedOcr.ts";
import { masterKey, origin, password } from "../fixtures.ts";

const picture = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z7ZkAAAAASUVORK5CYII=";
const googleOrigin = "https://vision.googleapis.com";
const paddleOrigin = "https://paddle.fixture.test";

test("unified OCR providers share one active service, enforce quotas and scope, and send image-only requests", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  await bootstrap(db, "dedicated-owner", password);
  let googleCalls = 0, paddleCalls = 0;
  let lastGoogleBody: Record<string, unknown> = {};
  let lastGoogleUrl = "";
  let lastPaddleBody: Record<string, unknown> = {};
  let lastPaddleAuth = "";
  const runtime = {
    db, origin, masterKey, clientIp: () => "dedicated-fixture",
    validateUpstream: (url: URL) => {
      if (![googleOrigin, paddleOrigin].includes(url.origin)) throw new Error(`unexpected upstream ${url.origin}`);
    },
    upstream: async (input: RequestInfo | URL, options?: RequestInit) => {
      const url = new URL(String(input));
      if (url.origin === googleOrigin) {
        googleCalls++;
        lastGoogleUrl = url.href;
        lastGoogleBody = JSON.parse(String(options?.body ?? "{}")) as Record<string, unknown>;
        return Response.json({
          responses: [{
            fullTextAnnotation: {
              pages: [{
                blocks: [{
                  paragraphs: [{
                    boundingBox: { vertices: [{ x: 10, y: 20 }, { x: 210, y: 20 }, { x: 210, y: 50 }] },
                    words: [
                      { confidence: 0.98, symbols: [{ text: "GEFAHR" }] },
                      { confidence: 0.96, symbols: [{ text: "230" }, { text: "V" }] },
                    ],
                  }],
                }],
              }],
            },
          }],
        });
      }
      if (url.origin === paddleOrigin) {
        paddleCalls++;
        lastPaddleBody = JSON.parse(String(options?.body ?? "{}")) as Record<string, unknown>;
        lastPaddleAuth = new Headers(options?.headers).get("Authorization") ?? "";
        return Response.json({
          result: {
            ocrResults: [{
              prunedResult: {
                rec_texts: ["PADDLE 230 V"], rec_scores: [0.93],
                rec_boxes: [[10, 20, 210, 50]],
              },
            }],
          },
        });
      }
      throw new Error(`unexpected upstream ${url.href}`);
    },
  };
  const call = (path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) =>
    api.fetch(new Request(origin + "/api" + path, {
      method, headers: { "Content-Type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), runtime);
  const login = async (username: string) => {
    const response = await call("/auth/login", "POST", { username, password }, { Origin: origin });
    assert.equal(response.status, 200);
    return { Cookie: response.headers.get("Set-Cookie")!.split(";")[0], Origin: origin };
  };
  const errorCode = async (response: Response) => (await response.json() as { error: { code: string } }).error.code;
  const admin = await login("dedicated-owner");
  const invite = (await (await call("/admin/invites", "POST", {}, admin)).json())[0];
  const readerName = "dedicated-reader";
  assert.equal((await call("/auth/register", "POST", {
    username: readerName, password, confirmPassword: password, inviteCode: invite.code,
  }, { Origin: origin })).status, 201);
  const reader = await login(readerName);
  const image = { pageNumber: 1, dataUrl: `data:image/png;base64,${picture}` };

  const initial = await (await call("/ocr/capabilities", "GET", undefined, reader)).json();
  assert.deepEqual(initial.providers.map((item: { id: string }) => item.id), [...dedicatedOcrProviders]);
  assert.deepEqual(initial.dedicated.map((item: { id: string }) => item.id), [...dedicatedOcrProviders]);
  assert.equal(initial.baidu.id, "baidu");
  assert.deepEqual(initial.providers.map((item: { id: string; available: boolean; reason: string; active: boolean }) =>
    [item.id, item.available, item.reason, item.active]), dedicatedOcrProviders.map(id =>
    [id, false, "ocr_disabled", false]));
  assert.equal(initial.active, null);
  assert.equal(initial.strategy, null);

  const googleSettings = { enabled: true, userScope: "all", batchPages: 2, dailyPages: 5, key: "google-fixture-key" };
  assert.equal((await call("/admin/ocr/google", "PATCH", googleSettings, admin)).status, 200);
  const storedGoogle = await db.all<{ secret: string }>("SELECT secret FROM ocr_services WHERE id='google'");
  assert.ok(storedGoogle[0].secret);
  assert.doesNotMatch(storedGoogle[0].secret, /google-fixture-key/);
  const googleAdminView = await (await call("/admin/ocr/google", "GET", undefined, admin)).json();
  assert.equal(googleAdminView.hasKey, true);
  assert.equal(googleAdminView.active, true);
  assert.equal(JSON.stringify(googleAdminView).includes("google-fixture-key"), false);

  const adminConfig = await (await call("/admin/ocr/config", "GET", undefined, admin)).json();
  assert.equal(adminConfig.activeId, "google");
  assert.equal(adminConfig.providers.length, 6);
  assert.equal(JSON.stringify(adminConfig).includes("google-fixture-key"), false);

  const googleTest = await call("/admin/ocr/google/test", "POST", undefined, admin);
  assert.equal(googleTest.status, 200);
  assert.ok((await googleTest.json()).characters > 0);
  assert.equal(new URL(lastGoogleUrl).origin, googleOrigin);
  assert.equal(new URL(lastGoogleUrl).pathname, "/v1/images:annotate");
  assert.equal(new URL(lastGoogleUrl).searchParams.get("key"), "google-fixture-key");
  assert.equal(JSON.stringify(lastGoogleBody).includes("data:image"), false);
  assert.equal(JSON.stringify(lastGoogleBody).includes("pdf"), false);

  const configured = await (await call("/ocr/capabilities", "GET", undefined, reader)).json();
  assert.equal(configured.active.id, "google");
  assert.equal(configured.active.provider, "Google Cloud Vision");
  assert.equal(configured.active.available, true);
  assert.equal(configured.active.remaining, 5);
  assert.equal(configured.strategy, "fallback");

  const googleRequest = {
    requestId: crypto.randomUUID(), providerId: "google", language: "deu", images: [image],
  };
  const googleResult = await call("/ocr/recognize", "POST", googleRequest, reader);
  assert.equal(googleResult.status, 200);
  const recognized = await googleResult.json();
  assert.equal(recognized.providerId, "google");
  assert.equal(recognized.provider, "Google Cloud Vision");
  assert.equal(recognized.results[0].pageNumber, 1);
  assert.equal(recognized.results[0].paragraphs[0].text, "GEFAHR 230V");
  assert.deepEqual(recognized.results[0].paragraphs[0].bbox, { x: 10, y: 20, width: 200, height: 30 });
  assert.equal(new URL(lastGoogleUrl).searchParams.get("key"), "google-fixture-key");
  const visionRequest = (lastGoogleBody.requests as { image: { content: string }; imageContext?: { languageHints: string[] } }[])[0];
  assert.equal(visionRequest.image.content, picture);
  assert.deepEqual(visionRequest.imageContext?.languageHints, ["de"]);
  const callsAfterGoogle = googleCalls;
  assert.equal((await call("/ocr/recognize", "POST", googleRequest, reader)).status, 409);
  assert.equal(googleCalls, callsAfterGoogle);

  const changed = await call("/ocr/recognize", "POST", {
    requestId: crypto.randomUUID(), providerId: "paddle", language: "deu", images: [image],
  }, reader);
  assert.equal(changed.status, 409);
  assert.equal(await errorCode(changed), "ocr_provider_changed");
  assert.equal(googleCalls, callsAfterGoogle);

  const paddleSettings = {
    enabled: true, userScope: "all", batchPages: 2, dailyPages: 5,
    endpoint: paddleOrigin + "/ocr", key: "paddle-fixture-key",
  };
  assert.equal((await call("/admin/ocr/paddle", "PATCH", paddleSettings, admin)).status, 200);
  assert.equal((await call("/admin/ocr/paddle", "PATCH", {
    ...paddleSettings, endpoint: "http://127.0.0.1:9000/ocr",
  }, admin)).status, 400);

  const switched = await (await call("/ocr/capabilities", "GET", undefined, reader)).json();
  assert.equal(switched.active.id, "paddle");
  assert.equal(switched.active.provider, "PaddleOCR (self-hosted)");
  assert.equal(switched.providers.find((item: { id: string }) => item.id === "google").enabled, false);
  assert.equal(switched.providers.find((item: { id: string }) => item.id === "google").active, false);
  assert.equal(switched.providers.find((item: { id: string }) => item.id === "google").available, false);
  const disabledGoogle = await call("/ocr/google", "POST", {
    requestId: crypto.randomUUID(), language: "eng", images: [image],
  }, reader);
  assert.equal(disabledGoogle.status, 403);
  assert.equal(await errorCode(disabledGoogle), "ocr_disabled");
  assert.equal(googleCalls, callsAfterGoogle);

  const paddleTest = await call("/admin/ocr/paddle/test", "POST", undefined, admin);
  assert.equal(paddleTest.status, 200);
  assert.ok((await paddleTest.json()).characters > 0);
  assert.equal(paddleCalls, 1);
  assert.equal(lastPaddleAuth, "Bearer paddle-fixture-key");
  assert.ok(typeof lastPaddleBody.file === "string" && lastPaddleBody.file.length > 20);
  assert.equal(lastPaddleBody.visualize, false);

  const paddleRequest = {
    requestId: crypto.randomUUID(), providerId: "paddle", language: "fra", images: [image],
  };
  const paddleResult = await call("/ocr/recognize", "POST", paddleRequest, reader);
  assert.equal(paddleResult.status, 200);
  const paddleJson = await paddleResult.json();
  assert.equal(paddleJson.providerId, "paddle");
  assert.equal(paddleJson.provider, "PaddleOCR (self-hosted)");
  assert.equal(paddleJson.results[0].paragraphs[0].text, "PADDLE 230 V");
  assert.equal(paddleJson.results[0].paragraphs[0].bbox.width, 200);
  assert.equal(lastPaddleBody.file, picture);

  assert.equal((await call("/admin/ocr/paddle", "PATCH", {
    ...paddleSettings, userScope: "admin",
  }, admin)).status, 200);
  const restricted = await call("/ocr/recognize", "POST", {
    requestId: crypto.randomUUID(), providerId: "paddle", language: "eng", images: [image],
  }, reader);
  assert.equal(restricted.status, 403);
  assert.equal(await errorCode(restricted), "ocr_forbidden");
  const restrictedCapabilities = await (await call("/ocr/capabilities", "GET", undefined, reader)).json();
  assert.equal(restrictedCapabilities.active.reason, "ocr_forbidden");
  assert.equal(restrictedCapabilities.active.available, false);
  assert.equal((await call("/ocr/recognize", "POST", {
    requestId: crypto.randomUUID(), providerId: "paddle", language: "eng", images: [image],
  }, admin)).status, 200);

  assert.equal((await call("/admin/ocr/paddle", "PATCH", {
    ...paddleSettings, userScope: "all", dailyPages: 1,
  }, admin)).status, 200);
  const callsBeforeLimit = paddleCalls;
  const limited = await call("/ocr/recognize", "POST", {
    requestId: crypto.randomUUID(), providerId: "paddle", language: "eng", images: [image],
  }, reader);
  assert.equal(limited.status, 429);
  assert.equal(await errorCode(limited), "ocr_daily_limit");
  assert.equal(paddleCalls, callsBeforeLimit);

  assert.equal((await call("/admin/ocr/paddle", "PATCH", {
    ...paddleSettings, key: undefined, enabled: false, clearKey: true,
  }, admin)).status, 200);
  const callsBeforeDisabled = paddleCalls;
  const disabledCapabilities = await (await call("/ocr/capabilities", "GET", undefined, reader)).json();
  assert.equal(disabledCapabilities.active, null);
  const unconfigured = await call("/ocr/recognize", "POST", {
    requestId: crypto.randomUUID(), providerId: "paddle", language: "eng", images: [image],
  }, reader);
  assert.equal(unconfigured.status, 403);
  assert.equal(await errorCode(unconfigured), "ocr_not_configured");
  const disabledPaddle = await call("/ocr/paddle", "POST", {
    requestId: crypto.randomUUID(), language: "eng", images: [image],
  }, reader);
  assert.equal(disabledPaddle.status, 403);
  assert.equal(await errorCode(disabledPaddle), "ocr_disabled");
  assert.equal(paddleCalls, callsBeforeDisabled);

  const records = await db.all<Record<string, unknown>>("SELECT * FROM ocr_requests ORDER BY started_at");
  assert.ok(records.some(row => row.provider === "google"));
  assert.ok(records.some(row => row.provider === "paddle"));
  assert.equal(JSON.stringify(records).includes(picture), false);
  assert.equal(JSON.stringify(records).includes("GEFAHR"), false);
});
