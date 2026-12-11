import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../../server/src/app.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { masterKey, origin, password } from "../fixtures.ts";

test("password changes, one-time reset, disabled accounts and expired sessions", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  const call = (path: string, method = "GET", body?: unknown, session = "") => api.fetch(new Request(origin + "/api" + path, {
    method, headers: { Cookie: session, Origin: origin, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), { db, origin, masterKey, clientIp: () => "auth-fixture", validateUpstream: () => {}, upstream: fetch });
  const cookie = (response: Response) => response.headers.get("Set-Cookie")?.split(";")[0] ?? "";
  const login = (username: string, password: string, prior?: string) => call("/auth/login", "POST", { username, password }, prior);
  await bootstrap(db, "admin", password);
  const old = cookie(await login("admin", password));
  const admin = cookie(await login("admin", password, old));
  assert.notEqual(admin, old);
  assert.equal((await call("/auth/me", "GET", undefined, old)).status, 401);
  assert.equal((await login("admin", "bad password")).status, 401);
  const [{ code }] = await (await call("/admin/invites", "POST", {}, admin)).json() as { code: string }[];
  const account = await call("/auth/register", "POST", { username: "member", password, confirmPassword: password, inviteCode: code });
  const session = cookie(account);
  const { id } = await account.json() as { id: string };
  const changed = password + " changed";
  assert.equal((await call("/auth/change-password", "POST", { currentPassword: password, password: changed, confirmPassword: changed }, session)).status, 204);
  assert.equal((await call("/auth/me", "GET", undefined, session)).status, 401);
  assert.equal((await login("member", password)).status, 401);
  const fresh = cookie(await login("member", changed));
  assert.ok(fresh);
  const reset = await call("/admin/users/" + id + "/reset-password", "POST", undefined, admin);
  const { token } = await reset.json() as { token: string };
  assert.equal((await call("/auth/me", "GET", undefined, fresh)).status, 401);
  const replacement = password + " reset";
  const resetPayload = { token, password: replacement, confirmPassword: replacement };
  const outcomes = await Promise.all([1, 2].map(() => call("/auth/reset-password", "POST", resetPayload)));
  assert.deepEqual(outcomes.map(result => result.status).sort(), [204, 400]);
  assert.equal((await call("/auth/reset-password", "POST", resetPayload)).status, 400);
  const resetSession = cookie(await login("member", replacement));
  assert.ok(resetSession);
  await db.run("UPDATE sessions SET expires_at=? WHERE user_id=?", Date.now() - 1, id);
  assert.equal((await call("/auth/me", "GET", undefined, resetSession)).status, 401);
  const final = cookie(await login("member", replacement));
  const disable = { enabled: false, role: "user", confirmRole: false, requestLimit: null, charLimit: null, concurrentLimit: null };
  assert.equal((await call("/admin/users/" + id, "PATCH", disable, admin)).status, 204);
  assert.equal((await call("/auth/me", "GET", undefined, final)).status, 401);
  assert.equal((await login("member", replacement)).status, 401);
  const identity = await (await call("/auth/me", "GET", undefined, admin)).json() as { id: string };
  assert.equal((await call("/admin/users/" + identity.id, "PATCH", { ...disable, role: "admin" }, admin)).status, 409);
});
