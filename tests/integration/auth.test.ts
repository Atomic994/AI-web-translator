import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../../server/src/app.ts";
import { initialAdminCredentials, initializeAdmin } from "../../server/src/admin-bootstrap.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { cleanup } from "../../server/src/common.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { hashPassword } from "../../server/src/security.ts";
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

test("first administrator setup is atomic and the temporary password cannot reach protected APIs", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  const runtime = { db, origin, masterKey, clientIp: () => "setup-fixture", validateUpstream: () => {}, upstream: fetch };
  const call = (path: string, method = "GET", body?: unknown, session = "") => api.fetch(new Request(origin + "/api" + path, {
    method, headers: { Cookie: session, Origin: origin, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), runtime);
  const login = (username: string, password: string) => call("/auth/login", "POST", { username, password });
  const cookie = (response: Response) => response.headers.get("Set-Cookie")?.split(";")[0] ?? "";

  await Promise.all([1, 2].map(() => initializeAdmin(db, "Admin", { masterKey })));
  const rows = await db.all<{ username: string; admin_setup: number }>("SELECT username,admin_setup FROM users");
  assert.deepEqual(rows.map(row => ({ ...row })), [{ username: "admin", admin_setup: 2 }]);
  const initial = await initialAdminCredentials(db, masterKey);
  assert.ok(initial);
  await initializeAdmin(db, "different", { password: "a different test password" });
  assert.deepEqual(await initialAdminCredentials(db, masterKey), initial);
  await db.run("INSERT INTO users(id,username,password_hash,role,created_at) VALUES (?,?,?,'user',?)",
    crypto.randomUUID(), "taken", await hashPassword(password), Date.now());

  const authenticated = await login(initial.username, initial.password);
  assert.equal(authenticated.status, 200);
  const { id, adminSetup } = await authenticated.json();
  assert.equal(adminSetup, "password");
  const session = cookie(authenticated);
  const other = cookie(await login(initial.username, initial.password));
  assert.equal((await call("/admin/invites", "GET", undefined, other)).status, 403);
  assert.equal((await call("/me/preferences", "GET", undefined, session)).status, 403);
  assert.equal((await call("/auth/admin-setup", "POST", { username: "renamed" }, session)).status, 400);
  assert.equal((await call("/auth/admin-setup", "POST",
    { username: "admin", password: initial.password, confirmPassword: initial.password }, session)).status, 400);
  assert.equal((await call("/auth/admin-setup", "POST",
    { username: "taken", password, confirmPassword: password }, session)).status, 409);
  assert.deepEqual(await initialAdminCredentials(db, masterKey), initial);

  const complete = await call("/auth/admin-setup", "POST", { username: "renamed", password, confirmPassword: password }, session);
  assert.equal(complete.status, 200);
  assert.deepEqual(await complete.json(), { signInAgain: true });
  assert.equal(await initialAdminCredentials(db, masterKey), undefined);
  for (const stale of [session, other]) assert.equal((await call("/auth/me", "GET", undefined, stale)).status, 401);
  assert.equal((await login(initial.username, initial.password)).status, 401);
  assert.equal((await login("renamed", initial.password)).status, 401);
  const updated = await login("renamed", password);
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), { id, username: "renamed", role: "admin" });
  assert.equal((await call("/admin/invites", "GET", undefined, cookie(updated))).status, 200);
});

test("failed sign-ins record source IPs and temporarily lock the IP and account", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  let ip = "203.0.113.10";
  const call = (path: string, method = "GET", body?: unknown, session = "") => api.fetch(new Request(origin + "/api" + path, {
    method, headers: { Cookie: session, Origin: origin, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), { db, origin, masterKey, clientIp: () => ip, validateUpstream: () => {}, upstream: fetch });
  const cookie = (response: Response) => response.headers.get("Set-Cookie")?.split(";")[0] ?? "";
  const login = (username: string, credential: string, prior?: string) =>
    call("/auth/login", "POST", { username, password: credential }, prior);
  await bootstrap(db, "admin", password);

  for (let index = 0; index < 4; index++) {
    assert.equal((await login(`ghost${index}`, "wrong password")).status, 401);
  }
  const blocked = await login("ghost4", "wrong password");
  assert.equal(blocked.status, 429);
  assert.equal((await blocked.json() as { error: { code: string } }).error.code, "login_locked");
  assert.ok(Number(blocked.headers.get("Retry-After")) > 0);
  assert.equal((await login("admin", password)).status, 429);

  const failures = await db.all<{ username: string; ip: string; success: number }>(
    "SELECT username,ip,success FROM login_attempts ORDER BY created_at,id");
  assert.equal(failures.length, 5);
  assert.ok(failures.every(row => row.ip === "203.0.113.10" && row.success === 0));

  ip = "203.0.113.11";
  const signedIn = await login("admin", password);
  assert.equal(signedIn.status, 200);
  const admin = cookie(signedIn);
  assert.equal((await db.all<{ last_login_ip: string }>("SELECT last_login_ip FROM users WHERE username='admin'"))[0].last_login_ip, ip);
  const successful = await db.all<{ username: string; ip: string; success: number }>(
    "SELECT username,ip,success FROM login_attempts WHERE success=1");
  assert.deepEqual(successful.map(row => ({ ...row })), [{ username: "admin", ip, success: 1 }]);
  const recent = await (await call("/admin/login-attempts", "GET", undefined, admin)).json() as { username: string; ip: string; success: number }[];
  assert.equal(recent.length, 6);
  assert.deepEqual({ username: recent[0].username, ip: recent[0].ip, success: recent[0].success }, { username: "admin", ip, success: 1 });

  for (let index = 0; index < 4; index++) {
    ip = `198.51.100.${index + 1}`;
    assert.equal((await login("admin", "wrong password")).status, 401);
  }
  ip = "198.51.100.50";
  assert.equal((await login("admin", "wrong password")).status, 429);
  ip = "198.51.100.51";
  assert.equal((await login("admin", password)).status, 429);

  await db.run("UPDATE login_locks SET locked_until=?", Date.now() - 1);
  ip = "198.51.100.52";
  assert.equal((await login("admin", password)).status, 200);

  await db.run("UPDATE login_attempts SET created_at=?", Date.now() - 31 * 86_400_000);
  await db.run("UPDATE login_locks SET locked_until=?,updated_at=?", Date.now() - 1, Date.now() - 3 * 86_400_000);
  await cleanup(db);
  assert.equal((await db.all("SELECT id FROM login_attempts")).length, 0);
  assert.equal((await db.all("SELECT scope FROM login_locks")).length, 0);
});
