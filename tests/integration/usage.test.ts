import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../../server/src/app.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { DAY } from "../../server/src/common.ts";
import type { Database, Value } from "../../server/src/db/index.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { masterKey, origin, password } from "../fixtures.ts";

test("usage keeps UTC day and month totals and uses the date index", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  await bootstrap(db, "usage-owner", password);
  const actor = connection.prepare("SELECT id FROM users").get()?.id as string;
  const now = new Date();
  const today = Math.floor(+now / DAY);
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / DAY;
  const insert = connection.prepare(`INSERT INTO translation_requests (
    user_id,request_id,model_id,started_at,lease_until,day,status,input_chars,input_tokens,output_tokens,ttft_ms
  ) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  function add(day: number, status: string, chars: number, input: number | null, output: number | null, ttft: number | null) {
    insert.run(actor, crypto.randomUUID(), "fixture", day * DAY, day * DAY + 5000, day, status, chars, input, output, ttft);
  }
  add(monthStart - 1, "done", 1000, 99, 99, 99);
  add(today + 1, "done", 1000, 99, 99, 99);
  add(today, "done", 8, 4, 3, 200);
  add(today, "error", 12, null, null, null);
  add(today, "running", 4, null, null, null);
  if (monthStart < today) add(monthStart, "done", 7, 2, 1, 100);

  const plans: string[] = [];
  const inspected: Database = { ...db, all<T>(sql: string, ...values: Value[]) {
    if (sql.includes(" AS meanTtftMs")) {
      plans.push(...connection.prepare("EXPLAIN QUERY PLAN " + sql).all(...values).map(row => String(row.detail)));
    }
    return db.all<T>(sql, ...values);
  } };
  const env = { db: inspected, origin, masterKey, clientIp: () => "usage-fixture",
    validateUpstream() { assert.fail("No upstream is needed"); }, upstream: fetch };
  const login = await api.fetch(new Request(origin + "/api/auth/login", { method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ username: "usage-owner", password }),
  }), env);
  assert.equal(login.status, 200);
  const cookie = login.headers.get("Set-Cookie")!.split(";")[0];
  const response = await api.fetch(new Request(origin + "/api/admin/usage", { headers: { Cookie: cookie } }), env);
  assert.equal(response.status, 200);
  const totals = await response.json() as { today: Record<string, number>; month: Record<string, number> };
  assert.deepEqual(totals.today, { requests: 3, characters: 24, inputTokens: 4, outputTokens: 3,
    knownInputRequests: 1, knownOutputRequests: 1, failureRate: 0.5, meanTtftMs: 200 });
  assert.deepEqual(totals.month, monthStart < today ? { requests: 4, characters: 31, inputTokens: 6, outputTokens: 4,
    knownInputRequests: 2, knownOutputRequests: 2, failureRate: 1 / 3, meanTtftMs: 150 } : totals.today);
  assert.equal(plans.length, 2);
  for (const plan of plans) assert.match(plan, /SEARCH translation_requests USING INDEX requests_day/);
});
