import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../../server/src/app.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { hashPassword } from "../../server/src/security.ts";
import { personalBundle, personalBundleSchema, personalMaxBytes } from "../../shared/personalData.ts";
import { masterKey, origin, password } from "../fixtures.ts";

test("personal export covers all visible rows and merge is guarded, immutable and atomic", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  await bootstrap(db, "personal-owner", password);
  const secondId = crypto.randomUUID();
  await db.run("INSERT INTO users(id,username,password_hash,role,created_at) VALUES(?,?,?,'user',?)",
    secondId, "destination", await hashPassword(password), Date.now());
  const runtime = { db, origin, masterKey, upstream: fetch, validateUpstream() {}, clientIp: () => "personal-test" };
  const browser = async (name: string) => {
    let cookie = "", owner = "";
    const call = (path: string, body?: unknown, intended = owner) => api.fetch(new Request(`${origin}/api${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie, "X-Translator-Account": intended },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), runtime);
    const login = await call("/auth/login", { username: name, password });
    assert.equal(login.status, 200);
    owner = (await login.json()).id;
    cookie = login.headers.get("set-cookie")!.split(";")[0];
    return { call, owner };
  };
  const source = await browser("personal-owner");
  const destination = await browser("destination");
  const now = Date.now();
  const old = 60_000 + now - 120 * 86_400_000;
  const seeded = Array.from({ length: 117 }, (_, i) => ({
    source_text: `Example ${i}`, output_text: i === 0 ? "<script>unsafe()</script>" : `Translation ${i}`,
    source_language: "en", detected_language: "en", target_language: "de", model_name: "Uninstalled fixture",
    action_id: "imported", action_name: "Old action", domain_id: "general", format: "markdown" as const,
    favorite: i === 0 ? 1 as const : 0 as const, saved_automatically: 1 as const, created_at: i === 0 ? old : now - i - 1000,
  }));
  const data = personalBundle({
    history: [...seeded, { ...seeded[1], created_at: old, source_text: "Out of retention" }],
    vocabulary: [{ word: "apple", source_lang: "en", meaning_lang: "de", definition: "Apfel", phonetic: "", examples: "",
      context: "", review_count: 3, created_at: now, updated_at: now }],
    glossary: [{ source_lang: "en", target_lang: "de", source_term: "green", target_term: "grün", case_sensitive: 0 }],
    preferences: { theme: "dark", themeExplicit: true },
  });
  const envelope = { bundle: data, includePreferences: false };
  const endpoint = "/me/personal-data";
  const preview = await source.call(endpoint + "/preview", envelope);
  assert.equal(preview.status, 200);
  const check = await preview.json();
  assert.deepEqual(check.summary, { added: 119, skipped: 0, conflicts: 0, unavailable: 1, expired: 1 });
  assert.equal((await (await source.call(endpoint)).json()).history.length, 0);
  assert.equal((await source.call(endpoint + "/import", envelope)).status, 409);
  assert.equal((await destination.call(endpoint + "/import", { ...envelope, receipt: check.receipt }, source.owner)).status, 409);
  assert.equal((await destination.call(endpoint + "/import", { ...envelope, receipt: check.receipt })).status, 409);

  const importResponse = await source.call(endpoint + "/import", { ...envelope, receipt: check.receipt });
  assert.equal(importResponse.status, 200, await importResponse.clone().text());
  assert.equal((await importResponse.json()).summary.added, 119);
  const backup = await (await source.call(endpoint)).json();
  assert.ok(personalBundleSchema.safeParse(backup).success);
  assert.equal(backup.history.length, 117);
  assert.equal(backup.history[0].created_at, old);
  assert.equal(backup.history[0].favorite, 1);
  assert.equal(backup.history[0].output_text, "<script>unsafe()</script>");
  assert.equal(backup.history[0].model_name, "Uninstalled fixture");
  assert.equal(backup.history[0].action_name, "Old action");
  assert.equal(backup.vocabulary[0].review_count, 3);
  assert.equal(backup.preferences.theme, "system");
  assert.doesNotMatch(JSON.stringify(backup), /password|apiKey|token|model_id|request_id/);
  assert.equal(await db.all("SELECT * FROM translation_requests").then(rows => rows.length), 0);
  assert.equal(await db.all("SELECT * FROM usage_daily").then(rows => rows.length), 0);
  assert.equal((await (await source.call(endpoint + "/import", { ...envelope, receipt: check.receipt })).json()).summary.skipped, 119);

  const forward = { bundle: backup, includePreferences: true };
  const forDestination = await (await destination.call(endpoint + "/preview", forward)).json();
  await db.run(`CREATE TRIGGER personal_test_failure BEFORE INSERT ON glossary
    WHEN NEW.user_id='${secondId}' BEGIN SELECT RAISE(ABORT,'test personal write rollback'); END`);
  const rejected = await destination.call(endpoint + "/import", { ...forward, receipt: forDestination.receipt });
  assert.equal(rejected.status, 503);
  assert.equal((await (await destination.call(endpoint)).json()).history.length, 0);
  await db.run("DROP TRIGGER personal_test_failure");
  const committed = await destination.call(endpoint + "/import", { ...forward, receipt: forDestination.receipt });
  assert.equal(committed.status, 200, await committed.clone().text());
  const transferred = await (await destination.call(endpoint)).json();
  assert.deepEqual(transferred.history, backup.history);
  assert.deepEqual(transferred.vocabulary, backup.vocabulary);
  assert.deepEqual(transferred.glossary, backup.glossary);
  assert.equal((await source.call(endpoint + "/preview", { ...envelope, bundle: { ...data, schemaVersion: 2 } })).status, 400);
  assert.equal((await source.call(endpoint + "/preview", { ...envelope, bundle: { ...data, password: "excluded" } })).status, 400);
  assert.equal((await source.call(endpoint + "/preview", { ...envelope, oversized: "x".repeat(personalMaxBytes + 1000) })).status, 413);
});
