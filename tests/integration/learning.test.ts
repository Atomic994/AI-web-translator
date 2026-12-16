import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../../server/src/app.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { capabilities } from "../../server/src/providers.ts";
import { encryptSecret } from "../../server/src/security.ts";
import { readSSE } from "../../shared/sse.ts";
import { builtinPromptRoles } from "../../shared/learning.ts";
import { fixtureResponse, key, masterKey, mockOrigin, origin, password } from "../fixtures.ts";

test("P1 account boundaries, action model overrides, glossary prompts, vocabulary and CSV", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  let upstreamRequest: { model: string; messages: { role: string; content: string }[] } | undefined;
  const call = (path: string, method = "GET", body?: unknown, session = "") => api.fetch(new Request(origin + "/api" + path, {
    method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { Cookie: session, Origin: origin, "Content-Type": "application/json" },
  }), { db, origin, masterKey, clientIp: () => "learning-test", validateUpstream: () => {},
    upstream: async (url, options) => {
      upstreamRequest = JSON.parse(String(options?.body));
      return fixtureResponse(new URL(String(url)).pathname);
    },
  });
  await bootstrap(db, "owner", password);
  const cookie = (response: Response) => response.headers.get("Set-Cookie")?.split(";")[0] ?? "";
  const admin = cookie(await call("/auth/login", "POST", { username: "owner", password }));
  const [{ code }] = await (await call("/admin/invites", "POST", { maxUses: 2 }, admin)).json() as { code: string }[];
  const register = (username: string) => call("/auth/register", "POST", { username, password, confirmPassword: password, inviteCode: code }).then(cookie);
  const a = await register("learner-a");
  const b = await register("learner-b");
  assert.ok(a && b);
  const provider = crypto.randomUUID();
  const selected = crypto.randomUUID();
  const override = crypto.randomUUID();
  await db.batch([
    ["INSERT INTO providers(id,name,protocol,base_url,secret,enabled,timeout_ms) VALUES (?,?,?,?,?,1,5000)",
      provider, "Fixture", "openai_completions", mockOrigin, await encryptSecret(masterKey, provider, key)],
    ["INSERT INTO models VALUES (?,?,?,?,1,1,0,10000,4096,?)", selected, provider, "default-model", "Default", JSON.stringify(capabilities)],
    ["INSERT INTO models VALUES (?,?,?,?,1,1,1,10000,4096,?)", override, provider, "override-model", "Override", JSON.stringify(capabilities)],
  ]);

  const custom = { name: "Custom", instruction: "Explain {{text}} in {{targetLanguage}}.", modelId: override, format: "markdown", order: 1, pinned: true };
  const created = await call("/actions", "POST", custom, a);
  assert.equal(created.status, 201);
  const { id } = await created.json() as { id: string };
  assert.equal((await call("/actions/" + id, "PATCH", custom, b)).status, 404);
  assert.equal((await call("/actions/" + id, "DELETE", undefined, admin)).status, 404);
  assert.deepEqual(await (await call("/actions", "GET", undefined, b)).json(), []);
  const input = { text: "My private source data", sourceLanguage: "en", targetLanguage: "zh-CN", modelId: selected };
  assert.equal((await call("/translate", "POST", { ...input, requestId: crypto.randomUUID(), actionId: id }, b)).status, 404);
  await call("/me/preferences", "PATCH", { historyEnabled: true }, a);
  for (const actionId of [id, "builtin-polish", "builtin-summarize", "builtin-explain", "builtin-code", "builtin-dictionary"]) {
    const asked = await call("/translate", "POST", { ...input, requestId: crypto.randomUUID(), actionId }, a);
    assert.equal(asked.status, 200);
    const events = await Array.fromAsync(readSSE(asked.body!));
    assert.equal(events.at(-1)?.event, "done");
    assert.equal(upstreamRequest?.model, actionId === id ? "override-model" : "default-model");
    assert.ok(!upstreamRequest?.messages[0].content.includes(input.text));
    assert.equal(upstreamRequest?.messages[1].content, input.text);
    const role = builtinPromptRoles[actionId as keyof typeof builtinPromptRoles];
    if (role) assert.ok(upstreamRequest?.messages[0].content.startsWith(role + "\n"));
  }
  const history = await (await call("/history?action=" + id, "GET", undefined, a)).json() as { format: string }[];
  assert.equal(history[0].format, "markdown");

  const bound = await call("/me/preferences", "PATCH", { templateModels: { "builtin-polish": override } }, a);
  assert.equal(bound.status, 200);
  assert.equal((await bound.json() as { templateModels: Record<string, string | null> }).templateModels["builtin-polish"], override);
  assert.equal((await call("/me/preferences", "PATCH", { templateModels: { "not-a-template": override } }, a)).status, 400);
  for (const [session, expectedModel] of [[a, "override-model"], [b, "default-model"]] as const) {
    const response = await call("/translate", "POST", { ...input, requestId: crypto.randomUUID(), actionId: "builtin-polish" }, session);
    assert.equal(response.status, 200);
    const events = await Array.fromAsync(readSSE(response.body!));
    assert.equal(events.at(-1)?.event, "done");
    assert.equal(upstreamRequest?.model, expectedModel);
  }
  assert.equal((await call("/me/preferences", "PATCH", { templateModels: { "builtin-polish": null } }, a)).status, 200);
  const cleared = await call("/translate", "POST", { ...input, requestId: crypto.randomUUID(), actionId: "builtin-polish" }, a);
  assert.equal(cleared.status, 200);
  assert.equal((await Array.fromAsync(readSSE(cleared.body!))).at(-1)?.event, "done");
  assert.equal(upstreamRequest?.model, "default-model");

  assert.equal((await call("/glossary/import", "POST", { csv: "source_lang,target_lang,source_term,target_term,case_sensitive\r\nen,zh-CN,private source,专用术语,0" }, a)).status, 200);
  const [term] = await (await call("/glossary", "GET", undefined, a)).json() as { id: string }[];
  assert.equal((await call("/glossary/" + term.id, "DELETE", undefined, b)).status, 404);
  for (const [session, expectsTerm] of [[a, true], [b, false]] as const) {
    const response = await call("/translate", "POST", { ...input, requestId: crypto.randomUUID() }, session);
    const result = await Array.fromAsync(readSSE(response.body!));
    assert.equal(result.at(-1)?.event, "done");
    assert.equal(upstreamRequest?.messages[0].content.includes("专用术语"), expectsTerm);
    assert.ok(upstreamRequest?.messages[0].content.startsWith(builtinPromptRoles["builtin-translate"] + "\n"));
  }
  const first = await call("/vocabulary", "POST", { word: "Term", sourceLanguage: "en", meaningLanguage: "zh-CN", definition: "=fixture()" }, a);
  assert.equal(first.status, 201);
  const word = await first.json() as { id: string };
  const second = await call("/vocabulary", "POST", { word: "term", sourceLanguage: "en", meaningLanguage: "zh-CN", definition: "@fixture" }, a);
  assert.equal((await second.json() as { id: string }).id, word.id);
  assert.equal((await call("/vocabulary/" + word.id + "/review", "POST", undefined, b)).status, 404);
  assert.equal((await call("/vocabulary/" + word.id + "/review", "POST", undefined, a)).status, 204);
  assert.equal((await (await call("/vocabulary/random", "GET", undefined, a)).json() as { review_count: number }).review_count, 1);
  const csv = await (await call("/vocabulary/export", "GET", undefined, a)).text();
  assert.ok(csv.includes(`"'@fixture"`));
  assert.ok(!(await (await call("/vocabulary/export", "GET", undefined, b)).text()).includes("@fixture"));
});
