import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../../server/src/app.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { workerEgress } from "../../server/src/providers.ts";
import { loadEnabledTrustedOrigins } from "../../server/src/trusted-origins.ts";
import { fixtureResponse, key, masterKey, origin, password } from "../fixtures.ts";

const cookie = (response: Response) => response.headers.get("Set-Cookie")?.split(";")[0] ?? "";

test("trusted origins are managed live by admins and protect built-in origins", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  await bootstrap(db, "trusted-owner", password);
  let calls = 0;
  const call = async (path: string, method = "GET", body?: unknown, session = "") => {
    const trusted = await loadEnabledTrustedOrigins(db).catch(() => []);
    return api.fetch(new Request(origin + "/api" + path, {
      method, headers: { Origin: origin, Cookie: session, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), {
      db, origin, masterKey, clientIp: () => "trusted-origin-fixture",
      validateUpstream: workerEgress("", trusted),
      upstream: async input => {
        calls++;
        return fixtureResponse(new URL(String(input)).pathname);
      },
    });
  };
  const login = await call("/auth/login", "POST", { username: "trusted-owner", password });
  assert.equal(login.status, 200);
  const admin = cookie(login);

  const initial = await call("/admin/trusted-origins", "GET", undefined, admin);
  assert.equal(initial.status, 200);
  const initialPayload = await initial.json() as {
    builtins: { id: string; origin: string; label: string; builtin: boolean; enabled: boolean }[];
    custom: unknown[];
  };
  assert.equal(initialPayload.custom.length, 0);
  assert.ok(initialPayload.builtins.every(item => item.builtin && item.enabled && item.id.startsWith("builtin:")));
  const expectedOcrOrigins = [
    "https://vision.googleapis.com", "https://aip.baidubce.com", "https://ocr.tencentcloudapi.com",
    "https://ocr-api.cn-hangzhou.aliyuncs.com", "https://api.textin.com", "https://api.mathpix.com",
    "https://api.ocr.space", "https://api.mistral.ai",
  ];
  for (const expected of expectedOcrOrigins) {
    assert.ok(initialPayload.builtins.some(item => item.origin === expected), expected);
  }

  const draft = (baseUrl: string) => ({
    name: "Trusted origin draft", protocol: "openai_completions", baseUrl,
    key, enabled: true, timeoutMs: 5000,
  });
  const deniedBefore = await call("/admin/providers/test", "POST", draft("https://custom.example/v1"), admin);
  assert.deepEqual(await deniedBefore.json(), { ok: false, statusCode: null, code: "upstream_origin_denied" });
  assert.equal(calls, 0);

  const created = await call("/admin/trusted-origins", "POST", { origin: "https://custom.example/v1" }, admin);
  assert.equal(created.status, 201);
  const createdBody = await created.json() as { id: string; origin: string; enabled: boolean };
  assert.equal(createdBody.origin, "https://custom.example");
  assert.equal(createdBody.enabled, true);
  assert.deepEqual(await loadEnabledTrustedOrigins(db), ["https://custom.example"]);
  const allowed = await call("/admin/providers/test", "POST", draft("https://custom.example/v1"), admin);
  assert.deepEqual(await allowed.json(), {
    ok: true, statusCode: 200, code: "ok", modelCount: 1, models: ["fixture-model"],
  });
  assert.equal(calls, 1);

  assert.equal((await call("/admin/trusted-origins/" + createdBody.id, "PATCH", { enabled: false }, admin)).status, 204);
  assert.deepEqual(await loadEnabledTrustedOrigins(db), []);
  assert.deepEqual(await (await call("/admin/providers/test", "POST", draft("https://custom.example/v1"), admin)).json(),
    { ok: false, statusCode: null, code: "upstream_origin_denied" });
  assert.equal(calls, 1);

  assert.equal((await call("/admin/trusted-origins/" + createdBody.id, "PATCH",
    { origin: "https://moved.example/v1", enabled: true }, admin)).status, 204);
  assert.deepEqual(await loadEnabledTrustedOrigins(db), ["https://moved.example"]);
  assert.deepEqual(await (await call("/admin/providers/test", "POST", draft("https://custom.example/v1"), admin)).json(),
    { ok: false, statusCode: null, code: "upstream_origin_denied" });
  assert.equal((await call("/admin/providers/test", "POST", draft("https://moved.example/v1"), admin)).status, 200);
  assert.equal(calls, 2);

  assert.equal((await call("/admin/trusted-origins", "POST", { origin: "https://moved.example" }, admin)).status, 409);
  for (const originValue of ["https://api.openai.com", "https://vision.googleapis.com"]) {
    const duplicateBuiltin = await call("/admin/trusted-origins", "POST", { origin: originValue }, admin);
    assert.equal(duplicateBuiltin.status, 409);
    assert.equal((await duplicateBuiltin.json() as { error: { code: string } }).error.code, "builtin_origin");
  }
  for (const invalid of ["http://moved.example", "https://127.0.0.1", "https://moved.example:8443",
    "https://localhost", "https://*.moved.example", "https://moved.example/?x=1", "not-a-url"]) {
    const response = await call("/admin/trusted-origins", "POST", { origin: invalid }, admin);
    assert.equal(response.status, 400, invalid);
    assert.equal((await response.json() as { error: { code: string } }).error.code, "invalid_trusted_origin");
  }
  const builtinId = initialPayload.builtins.find(item => item.origin === "https://api.openai.com")!.id;
  const encodedBuiltinId = encodeURIComponent(builtinId);
  assert.equal((await call("/admin/trusted-origins/" + encodedBuiltinId, "PATCH", { enabled: false }, admin)).status, 409);
  assert.equal((await call("/admin/trusted-origins/" + encodedBuiltinId, "DELETE", undefined, admin)).status, 409);
  assert.equal((await call("/admin/trusted-origins/missing", "DELETE", undefined, admin)).status, 404);
  assert.equal((await call("/admin/trusted-origins/" + createdBody.id, "DELETE", undefined, admin)).status, 204);
  assert.deepEqual(await loadEnabledTrustedOrigins(db), []);
  assert.deepEqual(await (await call("/admin/providers/test", "POST", draft("https://moved.example/v1"), admin)).json(),
    { ok: false, statusCode: null, code: "upstream_origin_denied" });
  const auditEvents = await db.all<{ event: string }>(
    "SELECT event FROM audit WHERE event LIKE 'trusted_origin_%' ORDER BY event");
  assert.deepEqual(auditEvents.map(item => item.event), [
    "trusted_origin_created", "trusted_origin_deleted", "trusted_origin_updated", "trusted_origin_updated",
  ]);
});

test("trusted origin reads fail closed when the migration is missing", async () => {
  const { db, connection } = sqlite(":memory:");
  connection.exec("DROP TABLE trusted_origins");
  const trusted = await loadEnabledTrustedOrigins(db).catch(() => []);
  connection.close();
  const validate = workerEgress("", trusted);
  assert.doesNotThrow(() => validate(new URL("https://api.openai.com/v1/models")));
  assert.throws(() => validate(new URL("https://custom.example/v1/models")));
});
