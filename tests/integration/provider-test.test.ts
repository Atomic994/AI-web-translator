import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../../server/src/app.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { Fault } from "../../server/src/common.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { fixtureResponse, key, masterKey, mockOrigin, origin, password } from "../fixtures.ts";

const cookie = (response: Response) => response.headers.get("Set-Cookie")?.split(";")[0] ?? "";
const draft = (overrides: Record<string, unknown> = {}) => ({
  name: "NewAPI", protocol: "openai_completions", baseUrl: mockOrigin + "/v1",
  key, enabled: true, timeoutMs: 5000, ...overrides,
});

test("provider draft test probes /models, reports status codes and never leaks keys", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  await bootstrap(db, "provider-owner", password);
  let calls = 0;
  let lastRequest: { url: string; method?: string; headers: Headers; redirect?: RequestRedirect } | undefined;
  let nextResponse = () => fixtureResponse("/v1/models");
  let thrown: unknown;
  const runtime = {
    db, origin, masterKey, clientIp: () => "provider-fixture",
    validateUpstream(url: URL) {
      if (url.origin !== mockOrigin) throw new Fault(400, "upstream_origin_denied");
    },
    upstream: async (input: RequestInfo | URL, init?: RequestInit) => {
      calls++;
      lastRequest = { url: String(input), method: init?.method, headers: new Headers(init?.headers),
        redirect: init?.redirect as RequestRedirect | undefined };
      if (thrown) throw thrown;
      return nextResponse();
    },
  };
  const call = (path: string, method = "GET", body?: unknown, session = "") =>
    api.fetch(new Request(origin + "/api" + path, {
      method, headers: { Origin: origin, Cookie: session, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), runtime);
  const login = await call("/auth/login", "POST", { username: "provider-owner", password });
  assert.equal(login.status, 200);
  const admin = cookie(login);

  const passed = await call("/admin/providers/test", "POST", draft(), admin);
  assert.equal(passed.status, 200);
  assert.deepEqual(await passed.json(), { ok: true, statusCode: 200, code: "ok", modelCount: 1, models: ["fixture-model"] });
  assert.equal(lastRequest?.url, mockOrigin + "/v1/models");
  assert.equal(lastRequest?.method, "GET");
  assert.equal(lastRequest?.headers.get("authorization"), `Bearer ${key}`);
  assert.equal(lastRequest?.headers.get("accept"), "application/json");
  assert.equal(lastRequest?.redirect, "manual");
  assert.equal((await db.all("SELECT id FROM providers")).length, 0);

  nextResponse = () => Response.json({ error: { message: `invalid key ${key}` } }, { status: 401 });
  const rejected = await call("/admin/providers/test", "POST", draft(), admin);
  assert.equal(rejected.status, 200);
  const rejectedBody = await rejected.json() as { ok: boolean; statusCode: number; code: string; detail: string };
  assert.equal(rejectedBody.ok, false);
  assert.equal(rejectedBody.statusCode, 401);
  assert.equal(rejectedBody.code, "upstream_auth_failed");
  assert.equal(rejectedBody.detail, "invalid key [redacted]");
  assert.ok(!JSON.stringify(rejectedBody).includes(key));

  const blockedCalls = calls;
  const blocked = await call("/admin/providers/test", "POST", draft({ baseUrl: "https://blocked.example/v1" }), admin);
  assert.equal(blocked.status, 200);
  assert.deepEqual(await blocked.json(), { ok: false, statusCode: null, code: "upstream_origin_denied" });
  assert.equal(calls, blockedCalls);

  const invalid = await call("/admin/providers/test", "POST", draft({ baseUrl: "not-a-url" }), admin);
  assert.equal(invalid.status, 200);
  assert.deepEqual(await invalid.json(), { ok: false, statusCode: null, code: "invalid_upstream" });

  nextResponse = () => Response.json({ unexpected: true });
  const invalidList = await call("/admin/providers/test", "POST", draft(), admin);
  assert.equal(invalidList.status, 200);
  assert.equal((await invalidList.json() as { code: string }).code, "upstream_model_list_invalid");

  thrown = new DOMException("Timed out", "TimeoutError");
  const timedOut = await call("/admin/providers/test", "POST", draft(), admin);
  assert.equal(timedOut.status, 200);
  assert.deepEqual(await timedOut.json(), { ok: false, statusCode: null, code: "upstream_timeout" });

  thrown = new TypeError("fetch failed");
  const unreachable = await call("/admin/providers/test", "POST", draft(), admin);
  assert.equal(unreachable.status, 200);
  assert.deepEqual(await unreachable.json(), { ok: false, statusCode: null, code: "upstream_unreachable", detail: "fetch failed" });
});

test("provider tests reuse stored keys only for the same destination", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  await bootstrap(db, "provider-key-owner", password);
  let calls = 0;
  let lastAuth = "";
  let status = 200;
  const runtime = {
    db, origin, masterKey, clientIp: () => "provider-key-fixture",
    validateUpstream(url: URL) { assert.equal(url.origin, mockOrigin); },
    upstream: async (input: RequestInfo | URL, init?: RequestInit) => {
      calls++;
      lastAuth = new Headers(init?.headers).get("authorization") ?? "";
      if (status !== 200) return Response.json({ error: { message: "upstream fixture failure" } }, { status });
      return fixtureResponse(new URL(String(input)).pathname);
    },
  };
  const call = (path: string, method = "GET", body?: unknown, session = "") =>
    api.fetch(new Request(origin + "/api" + path, {
      method, headers: { Origin: origin, Cookie: session, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), runtime);
  const login = await call("/auth/login", "POST", { username: "provider-key-owner", password });
  assert.equal(login.status, 200);
  const admin = cookie(login);

  const created = await call("/admin/providers", "POST", draft(), admin);
  assert.equal(created.status, 201);
  const { id } = await created.json() as { id: string };

  const saved = await call("/admin/providers/" + id + "/test", "POST", undefined, admin);
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { ok: true, statusCode: 200, code: "ok", modelCount: 1, models: ["fixture-model"], count: 1 });
  assert.equal(lastAuth, `Bearer ${key}`);
  const stored = await db.all<{ last_test_at: number; last_test_ok: number }>(
    "SELECT last_test_at,last_test_ok FROM providers WHERE id=?", id);
  assert.ok(stored[0].last_test_at > 0);
  assert.equal(stored[0].last_test_ok, 1);

  const callsBeforeDraft = calls;
  const sameDestination = await call("/admin/providers/test", "POST", { ...draft(), id, key: "" }, admin);
  assert.equal(sameDestination.status, 200);
  assert.equal((await sameDestination.json() as { ok: boolean }).ok, true);
  assert.equal(calls, callsBeforeDraft + 1);
  assert.equal(lastAuth, `Bearer ${key}`);

  const callsBeforeChanged = calls;
  const changedDestination = await call("/admin/providers/test", "POST",
    { ...draft({ baseUrl: mockOrigin + "/other/v1" }), id, key: "" }, admin);
  assert.equal(changedDestination.status, 200);
  assert.deepEqual(await changedDestination.json(), { ok: false, statusCode: null, code: "provider_missing_or_key_required" });
  assert.equal(calls, callsBeforeChanged);

  const newKey = "replacement-key-fixture";
  const replacement = await call("/admin/providers/test", "POST",
    { ...draft({ baseUrl: mockOrigin + "/other/v1" }), id, key: newKey }, admin);
  assert.equal(replacement.status, 200);
  assert.equal((await replacement.json() as { ok: boolean }).ok, true);
  assert.equal(lastAuth, `Bearer ${newKey}`);

  const cleared = await call("/admin/providers/test", "POST", { ...draft(), id, key: "", clearKey: true }, admin);
  assert.equal(cleared.status, 200);
  assert.deepEqual(await cleared.json(), { ok: false, statusCode: null, code: "provider_key_missing" });

  status = 503;
  const failed = await call("/admin/providers/" + id + "/test", "POST", undefined, admin);
  assert.equal(failed.status, 200);
  assert.deepEqual(await failed.json(), { ok: false, statusCode: 503, code: "upstream_error",
    detail: "upstream fixture failure", count: 0 });
  const failedStored = await db.all<{ last_test_ok: number }>("SELECT last_test_ok FROM providers WHERE id=?", id);
  assert.equal(failedStored[0].last_test_ok, 0);
});
