import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { verifyPassword } from "../../server/src/security.ts";
import { password } from "../fixtures.ts";

test("SQLite online backup and portable SQL both restore persisted data", async t => {
  const root = mkdtempSync(join(tmpdir(), "translator-ops-"));
  const source = join(root, "source.sqlite");
  const snapshot = join(root, "snapshot.sqlite");
  const exported = join(root, "portable.sql");
  const { db, connection } = sqlite(source);
  t.after(() => {
    connection.close();
    for (const file of [source, source + "-wal", source + "-shm", snapshot, snapshot + "-wal", snapshot + "-shm", exported]) {
      try { unlinkSync(file); } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
    rmdirSync(root);
  });
  await bootstrap(db, "backup-owner", password);
  const env = { ...process.env, DATABASE_PATH: source };
  for (const [script, destination] of [["backup", snapshot], ["export-portable", exported]]) {
    execFileSync(process.execPath, ["--experimental-transform-types", "scripts/" + script + ".ts", destination], { env, stdio: "pipe" });
  }
  const restoredSqlite = new DatabaseSync(snapshot);
  const restoredPortable = new DatabaseSync(":memory:");
  try {
    restoredPortable.exec(readFileSync(exported, "utf8"));
    for (const restored of [restoredSqlite, restoredPortable]) {
      assert.equal(restored.prepare("PRAGMA quick_check").get()?.quick_check, "ok");
      assert.equal(restored.prepare("PRAGMA foreign_key_check").get(), undefined);
      const row = restored.prepare("SELECT password_hash FROM users WHERE username='backup-owner'").get();
      assert.ok(row);
      assert.equal(await verifyPassword(password, String(row.password_hash)), true);
    }
  } finally {
    restoredSqlite.close();
    restoredPortable.close();
  }
});
