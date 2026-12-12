import { password, username } from "./common.ts";
import { first, type Database } from "./db/index.ts";
import { decryptSecret, encryptSecret, hashPassword, token } from "./security.ts";

type InitialCredential = { password: string } | { masterKey: string };

export async function initializeAdmin(db: Database, name: string, credential: InitialCredential | (() => InitialCredential)) {
  if (await first(db, "SELECT 1 FROM users LIMIT 1")) return;
  const adminName = username.safeParse(name);
  if (!adminName.success) throw new Error("ADMIN_USERNAME must contain 3–32 letters, numbers, dots, hyphens or underscores");
  const input = typeof credential === "function" ? credential() : credential;
  const id = crypto.randomUUID();
  const temporary = "masterKey" in input;
  const parsed = password.safeParse(temporary ? token() : input.password);
  if (!parsed.success) throw new Error("The initial administrator password must contain 12–128 characters");
  const secret = temporary ? await encryptSecret(input.masterKey, `initial-admin:${id}`, parsed.data) : null;
  await db.run(`INSERT INTO users(id,username,password_hash,role,created_at,admin_setup,initial_password)
    SELECT ?,?,?,'admin',?,?,? WHERE NOT EXISTS(SELECT 1 FROM users)`,
    id, adminName.data, await hashPassword(parsed.data), Date.now(), temporary ? 2 : 1, secret);
}

export async function initialAdminCredentials(db: Database, masterKey: string) {
  const row = await first<{ id: string; username: string; initial_password: string }>(db, `SELECT id,username,initial_password
    FROM users WHERE role='admin' AND enabled=1 AND admin_setup=2 AND initial_password IS NOT NULL`);
  if (!row) return;
  return { username: row.username, password: await decryptSecret(masterKey, `initial-admin:${row.id}`, row.initial_password) };
}
