import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { initializeAdmin } from "./admin-bootstrap.ts";
import { audit, Fault, json, password, publicIdentity, settings, text, username, type App, type Ctx, type User } from "./common.ts";
import { first, type Database, type Query } from "./db/index.ts";
import { digest, hashPassword, token, verifyPassword } from "./security.ts";

const hour = 3_600_000;
const minute = 60_000;
const windowMs = 15 * 60_000;
const sessionCookie = (c: Ctx) => c.env.origin.startsWith("https:") ? "__Host-translator" : "translator";
const cookieOptions = (c: Ctx) => ({ path: "/", httpOnly: true, sameSite: "Lax" as const, secure: c.env.origin.startsWith("https:") });

function requestIp(c: Ctx) {
  const raw = c.env.clientIp(c.req.raw).trim();
  const normalized = raw.startsWith("::ffff:") ? raw.slice(7) : raw;
  return normalized.slice(0, 64) || "unknown";
}

async function activeLoginLock(c: Ctx, ip: string, account: string, now: number) {
  return first<{ locked_until: number }>(c.env.db, `SELECT locked_until FROM login_locks
    WHERE locked_until>? AND ((scope='ip' AND subject=?) OR (scope='account' AND subject=?))
    ORDER BY locked_until DESC LIMIT 1`, now, ip, account);
}

async function recordLoginFailure(c: Ctx, scope: "ip" | "account", subject: string, config: Awaited<ReturnType<typeof settings>>, now: number) {
  const cutoff = now - config.loginFailureWindowMinutes * minute;
  const row = await first<{ locked_until: number }>(c.env.db, `
    INSERT INTO login_locks(scope,subject,failures,window_started_at,locked_until,updated_at)
    VALUES (?,?,1,?,0,?)
    ON CONFLICT(scope,subject) DO UPDATE SET
      failures=CASE WHEN window_started_at<=? THEN 1 ELSE failures+1 END,
      window_started_at=CASE WHEN window_started_at<=? THEN excluded.window_started_at ELSE window_started_at END,
      locked_until=CASE WHEN (CASE WHEN window_started_at<=? THEN 1 ELSE failures+1 END)>=? THEN ? ELSE 0 END,
      updated_at=excluded.updated_at
    RETURNING locked_until`, scope, subject, now, now, cutoff, cutoff, cutoff,
  config.loginFailureLimit, now + config.loginBlockMinutes * minute);
  return row?.locked_until ?? 0;
}

export async function limit(c: Ctx, buckets: [string, number][]) {
  const now = Date.now();
  for (const [scope, maximum] of buckets) {
    const key = await digest(scope);
    const result = await first<{ count: number; expires_at: number }>(c.env.db, `
      INSERT INTO rate_limits VALUES (?,?,1)
      ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN expires_at<=? THEN 1 ELSE min(count+1,?) END,
        expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END
      RETURNING count,expires_at`, key, now + windowMs, now, maximum + 1, now);
    if (result && result.count > maximum) {
      c.header("Retry-After", String(Math.ceil((result.expires_at - now) / 1000)));
      throw new Fault(429, "rate_limited");
    }
  }
}

async function sessionHash(c: Ctx) {
  const raw = getCookie(c, sessionCookie(c));
  return raw && /^[\w-]{43}$/.test(raw) ? digest(raw) : undefined;
}

async function startSession(c: Ctx, user: IdentityWithHash, recordLogin = false) {
  const config = await settings(c.env.db);
  const now = Date.now();
  const ip = requestIp(c);
  const prior = await sessionHash(c);
  const raw = token();
  const hash = await digest(raw);
  const db = c.env.db;
  const operations: Query[] = [
    ["DELETE FROM sessions WHERE token_hash=?", prior ?? ""],
    [`INSERT INTO sessions SELECT ?,id,?,?,? FROM users WHERE id=? AND enabled=1 AND password_hash=? AND username=?`,
      hash, now, now, now + config.absoluteHours * hour, user.id, user.password_hash, user.username],
    ["UPDATE users SET last_login_at=?,last_login_ip=? WHERE id=? AND EXISTS(SELECT 1 FROM sessions WHERE token_hash=?)",
      now, ip, user.id, hash],
  ];
  if (recordLogin) operations.push(
    ["INSERT INTO login_attempts(id,username,ip,success,created_at) VALUES (?,?,?,?,?)",
      crypto.randomUUID(), user.username, ip, 1, now],
  );
  const changes = await db.batch(operations);
  if (!changes[1]) throw new Fault(401, "invalid_credentials");
  setCookie(c, sessionCookie(c), raw, { ...cookieOptions(c), maxAge: config.absoluteHours * 3600 });
}

type IdentityWithHash = Pick<User, "id" | "password_hash" | "username">;
export async function authenticate(c: Ctx, allowSetup = false) {
  const hash = await sessionHash(c);
  if (!hash) throw new Fault(401, "login_required");
  const now = Date.now();
  const config = await settings(c.env.db);
  const user = await first<User & { last_seen_at: number }>(c.env.db, `
    SELECT u.*,s.last_seen_at FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>? AND s.last_seen_at>? AND u.enabled=1`, hash, now, now - config.idleHours * hour);
  if (!user) throw new Fault(401, "login_required");
  if (user.admin_setup && !allowSetup) throw new Fault(403, "admin_setup_required");
  if (now - user.last_seen_at > 60_000) await c.env.db.run("UPDATE sessions SET last_seen_at=? WHERE token_hash=?", now, hash);
  c.set("user", user);
  c.set("session", hash);
}

export const bootstrapSQL = `INSERT INTO users(id,username,password_hash,role,created_at)
  SELECT ?,?,?,'admin',? WHERE NOT EXISTS(SELECT 1 FROM users WHERE role='admin')`;
export async function bootstrap(db: Database, name: string, rawPassword: string) {
  return db.run(bootstrapSQL, crypto.randomUUID(), username.parse(name), await hashPassword(password.parse(rawPassword)), Date.now());
}

const credentials = z.strictObject({ username, password: z.string().min(1).max(128) });
export const auth = new Hono<App>();

auth.post("/register", async c => {
  const input = await json(c, credentials.extend({ password, confirmPassword: password, inviteCode: text(100) }));
  if (input.password !== input.confirmPassword) throw new Fault(400, "password_mismatch");
  const { db } = c.env;
  if (!(await settings(db)).registration) throw new Fault(403, "registration_paused");
  await limit(c, [[`register:${c.env.clientIp(c.req.raw)}`, 30]]);
  const invite = await first<{ id: string }>(db, `SELECT id FROM invites
    WHERE code_hash=? AND revoked_at IS NULL AND expires_at>? AND used_count<max_uses`, await digest(input.inviteCode), Date.now());
  if (!invite) throw new Fault(400, "invite_unavailable");
  const user = { id: crypto.randomUUID(), username: input.username, password_hash: await hashPassword(input.password) };
  const now = Date.now();
  try {
    await db.batch([
      ["INSERT INTO users(id,username,password_hash,role,created_at) VALUES (?,?,?,'user',?)", user.id, input.username, user.password_hash, now],
      ["INSERT INTO invite_redemptions VALUES (?,?,?)", invite.id, user.id, now],
    ]);
  } catch (error) {
    if (/registration_paused/.test(String(error))) throw new Fault(403, "registration_paused");
    if (/invite_unavailable/.test(String(error))) throw new Fault(400, "invite_unavailable");
    if (/UNIQUE constraint failed: users.username/i.test(String(error))) throw new Fault(409, "username_unavailable");
    throw error;
  }
  await startSession(c, user);
  return c.json({ id: user.id, username: input.username, role: "user" }, 201);
});

auth.post("/login", async c => {
  const input = await json(c, credentials);
  const ip = requestIp(c);
  const now = Date.now();
  const locked = await activeLoginLock(c, ip, input.username, now);
  if (locked) {
    c.header("Retry-After", String(Math.max(1, Math.ceil((locked.locked_until - now) / 1000))));
    throw new Fault(429, "login_locked");
  }
  await limit(c, [[`login-ip:${ip}`, 100]]);
  if (c.env.initialAdmin) await initializeAdmin(c.env.db, c.env.initialAdmin.username, c.env.initialAdmin);
  const user = await first<User>(c.env.db, "SELECT * FROM users WHERE username=?", input.username);
  if (!(await verifyPassword(input.password, user?.password_hash)) || !user?.enabled) {
    const config = await settings(c.env.db);
    const ipLockedUntil = await recordLoginFailure(c, "ip", ip, config, now);
    const accountLockedUntil = await recordLoginFailure(c, "account", input.username, config, now);
    await c.env.db.batch([
      audit(null, "login_failed"),
      ["INSERT INTO login_attempts(id,username,ip,success,created_at) VALUES (?,?,?,?,?)",
        crypto.randomUUID(), input.username, ip, 0, now],
    ]);
    const lockedUntil = Math.max(ipLockedUntil, accountLockedUntil);
    if (lockedUntil > now) {
      c.header("Retry-After", String(Math.max(1, Math.ceil((lockedUntil - now) / 1000))));
      throw new Fault(429, "login_locked");
    }
    throw new Fault(401, "invalid_credentials");
  }
  await startSession(c, user, true);
  await c.env.db.run("DELETE FROM login_locks WHERE scope='account' AND subject=?", input.username);
  return c.json(publicIdentity(user));
});

auth.get("/me", async c => {
  await authenticate(c, true);
  return c.json(publicIdentity(c.get("user")));
});
auth.post("/logout", async c => {
  const hash = await sessionHash(c);
  if (hash) await c.env.db.run("DELETE FROM sessions WHERE token_hash=?", hash);
  deleteCookie(c, sessionCookie(c), cookieOptions(c));
  return c.body(null, 204);
});
auth.post("/admin-setup", async c => {
  await authenticate(c, true);
  const user = c.get("user");
  if (user.role !== "admin" || !user.admin_setup) throw new Fault(403, "admin_setup_unavailable");
  const input = await json(c, z.strictObject({ username, password: password.optional(), confirmPassword: password.optional() }));
  if (input.password !== input.confirmPassword) throw new Fault(400, "password_mismatch");
  if (user.admin_setup === 2 && !input.password) throw new Fault(400, "new_password_required");
  await limit(c, [[`admin-setup:${user.id}`, 12]]);
  if (input.password && await verifyPassword(input.password, user.password_hash)) throw new Fault(400, "password_unchanged");
  const replacement = input.password ? await hashPassword(input.password) : user.password_hash;
  const signInAgain = input.username !== user.username || replacement !== user.password_hash;
  const logId = crypto.randomUUID();
  const operations: Query[] = [
    ["UPDATE users SET username=?,password_hash=?,admin_setup=0,initial_password=NULL WHERE id=? AND admin_setup=? AND password_hash=? AND role='admin' AND enabled=1",
      input.username, replacement, user.id, user.admin_setup, user.password_hash],
    ["INSERT INTO audit SELECT ?,?,'administrator_setup_completed',?,? WHERE changes()=1", logId, user.id, user.id, Date.now()],
  ];
  if (signInAgain) operations.push(
    ["DELETE FROM sessions WHERE user_id=? AND EXISTS(SELECT 1 FROM audit WHERE id=?)", user.id, logId],
    ["DELETE FROM reset_tokens WHERE user_id=? AND EXISTS(SELECT 1 FROM audit WHERE id=?)", user.id, logId],
  );
  try {
    const [updated] = await c.env.db.batch(operations);
    if (!updated) throw new Fault(409, "admin_setup_unavailable");
  } catch (error) {
    if (/UNIQUE constraint failed: users.username/i.test(String(error))) throw new Fault(409, "username_unavailable");
    throw error;
  }
  if (signInAgain) deleteCookie(c, sessionCookie(c), cookieOptions(c));
  return c.json({ signInAgain });
});
auth.post("/change-password", async c => {
  await authenticate(c);
  const user = c.get("user");
  const input = await json(c, z.strictObject({ currentPassword: z.string().min(1).max(128), password, confirmPassword: password }));
  if (input.password !== input.confirmPassword) throw new Fault(400, "password_mismatch");
  await limit(c, [[`change:${user.id}`, 5]]);
  if (!await verifyPassword(input.currentPassword, user.password_hash)) throw new Fault(400, "invalid_credentials");
  const replacement = await hashPassword(input.password);
  const result = await c.env.db.batch([
    ["UPDATE users SET password_hash=? WHERE id=? AND password_hash=?", replacement, user.id, user.password_hash],
    ["DELETE FROM sessions WHERE user_id=? AND EXISTS(SELECT 1 FROM users WHERE id=? AND password_hash=?)", user.id, user.id, replacement],
    ["DELETE FROM reset_tokens WHERE user_id=? AND EXISTS(SELECT 1 FROM users WHERE id=? AND password_hash=?)", user.id, user.id, replacement],
    audit(user.id, "password_changed", user.id),
  ]);
  if (!result[0]) throw new Fault(409, "password_changed");
  deleteCookie(c, sessionCookie(c), cookieOptions(c));
  return c.body(null, 204);
});
auth.post("/reset-password", async c => {
  const input = await json(c, z.strictObject({ token: text(80), password, confirmPassword: password }));
  if (input.password !== input.confirmPassword) throw new Fault(400, "password_mismatch");
  await limit(c, [[`reset:${c.env.clientIp(c.req.raw)}`, 10]]);
  const hash = await digest(input.token);
  const row = await first<{ user_id: string }>(c.env.db,
    "SELECT user_id FROM reset_tokens WHERE token_hash=? AND used_at IS NULL AND expires_at>?", hash, Date.now());
  if (!row) throw new Fault(400, "reset_unavailable");
  const replacement = await hashPassword(input.password);
  const now = Date.now();
  try {
    const result = await c.env.db.batch([
      ["UPDATE reset_tokens SET used_at=? WHERE token_hash=?", now, hash],
      [`UPDATE users SET password_hash=?,initial_password=NULL,admin_setup=CASE WHEN admin_setup=2 THEN 1 ELSE admin_setup END
        WHERE id=? AND EXISTS(SELECT 1 FROM reset_tokens WHERE token_hash=? AND used_at=?)`,
        replacement, row.user_id, hash, now],
      ["DELETE FROM sessions WHERE user_id=? AND EXISTS(SELECT 1 FROM users WHERE id=? AND password_hash=?)", row.user_id, row.user_id, replacement],
      ["DELETE FROM reset_tokens WHERE user_id=? AND EXISTS(SELECT 1 FROM users WHERE id=? AND password_hash=?)", row.user_id, row.user_id, replacement],
      audit(row.user_id, "password_reset", row.user_id),
    ]);
    if (!result[0]) throw new Fault(400, "reset_unavailable");
  } catch (error) {
    if (/reset_unavailable/.test(String(error))) throw new Fault(400, "reset_unavailable");
    throw error;
  }
  deleteCookie(c, sessionCookie(c), cookieOptions(c));
  return c.body(null, 204);
});
