import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const path = mkdtempSync(join(tmpdir(), "transstack-v6-legacy-"));
const masterKey = join(path, "master");
writeFileSync(masterKey, randomBytes(32).toString("base64url"));
const project = `transstack-v6-upgrade-${randomBytes(3).toString("hex")}`;
const origin = "http://127.0.0.1:55754";
const gateway = "http://host.docker.internal:55753";
const baselineImage = { TRANSSTACK_IMAGE: "ghcr.io/atomic994/transstack", TRANSSTACK_VERSION: "0.5.2" };
const testVersion = process.env.TRANSLATOR_V6_IMAGE_TAG ?? "dev";
const latestMigration = [
  "import { DatabaseSync } from 'node:sqlite';",
  "const db = new DatabaseSync('/data/translator.sqlite');",
  "console.log(db.prepare('SELECT name FROM schema_migrations ORDER BY name DESC LIMIT 1').get().name);",
].join("\n");
const env = { ...process.env, PROVIDER_MASTER_KEY_PATH: masterKey, WEB_PORT: "55754", WEB_LISTEN: "127.0.0.1", PUBLIC_ORIGIN: origin,
  ADMIN_USERNAME: "upgrade-admin", ALLOWED_PRIVATE_UPSTREAMS: gateway, ...baselineImage };
const providerKey = "fixture-v6-legacy-provider";
const unsplashKey = "fixture-v6-legacy-unsplash-key";
const adminPassword = randomBytes(24).toString("base64url");
const mock = createServer((request, response) => {
  if (request.headers.authorization !== `Bearer ${providerKey}`) { response.writeHead(401).end(); return; }
  if (request.url?.endsWith("/models")) {
    response.writeHead(200, { "Content-Type": "application/json" }).end('{"data":[{"id":"fixture"}]}');
    return;
  }
  response.writeHead(200, { "Content-Type": "text/event-stream" })
    .end('data: {"choices":[{"delta":{"content":"Existing fixture translation"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
}).listen(55753, "0.0.0.0");
await once(mock, "listening");

function compose(name: string, variables: NodeJS.ProcessEnv, ...args: string[]) {
  return execFileSync("docker", ["compose", "-p", name, ...args], { env: variables, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}
function docker(...args: string[]) {
  return compose(project, env, ...args);
}
function dockerLocal(...args: string[]) {
  return compose(`${project}-local`, { ...env, LOCAL_WEB_PORT: "55754", LOCAL_WEB_LISTEN: "127.0.0.1",
    TRANSSTACK_LOCAL_IMAGE: process.env.TRANSLATOR_V6_LOCAL_IMAGE ?? "transstack-local-v6-validation",
    TRANSSTACK_LOCAL_VERSION: testVersion }, "-f", "docker-compose.local.yml", ...args);
}
async function call(route: string, expected: number, method = "GET", data?: object, cookie = "", id = "") {
  const result = await fetch(origin + "/api" + route, { method, headers: {
    "Content-Type": "application/json", Origin: origin, Cookie: cookie, "X-Translator-Account": id, Connection: "close",
  }, body: data ? JSON.stringify(data) : undefined }).catch(error => { throw new Error(`Could not reach ${route}`, { cause: error }); });
  if (result.status !== expected) throw new Error(`${method} ${route}: expected ${expected}, got ${result.status} ${await result.text()}`);
  return result;
}
async function ready() {
  for (let attempt = 0; attempt < 40; attempt++) {
    if (await call("/health/ready", 200).then(() => true).catch(() => false)) return;
    await delay(350);
  }
  throw new Error("The container health endpoint is unreachable from the host");
}
const cookie = (response: Response) => response.headers.get("set-cookie")!.split(";")[0];

try {
  docker("up", "-d", "--no-build", "--wait", "--wait-timeout", "75");
  await ready();
  const temporary = docker("exec", "-T", "transstack", "npm", "--silent", "run", "admin:initial-password")
    .match(/Temporary password: ([\w-]{43})/)?.[1];
  assert.ok(temporary);
  const initial = await call("/auth/login", 200, "POST", { username: "upgrade-admin", password: temporary });
  await call("/auth/admin-setup", 200, "POST", { username: "upgrade-admin", password: adminPassword,
    confirmPassword: adminPassword }, cookie(initial));
  const login = await call("/auth/login", 200, "POST", { username: "upgrade-admin", password: adminPassword });
  const admin = cookie(login);
  const { id } = await login.json();
  const provider = await (await call("/admin/providers", 201, "POST", { name: "legacy fixture", protocol: "openai_completions",
    baseUrl: gateway + "/v1", key: providerKey, enabled: true, timeoutMs: 5000 }, admin)).json();
  const model = await (await call("/admin/models", 201, "POST", { providerId: provider.id, upstreamModel: "fixture",
    displayName: "Legacy fixture", enabled: true, public: true, order: 0, maxInput: 1000, maxOutput: 1000 }, admin)).json();
  const [invite] = await (await call("/admin/invites", 201, "POST", { maxUses: 2 }, admin)).json();
  const background = await (await call("/admin/login-background", 200, "PATCH", {
    revision: 0, enabled: false, collectionId: "fixture-legacy", accessKey: unsplashKey,
  }, admin)).json();
  assert.equal(background.configured, true);
  await call("/me/preferences", 200, "PATCH", { theme: "dark", historyEnabled: true }, admin, id);
  const stream = await call("/translate", 200, "POST", { requestId: randomUUID(), modelId: model.id, text: "Legacy fixture phrase",
    sourceLanguage: "en", targetLanguage: "de", saveHistory: true }, admin);
  assert.match(await stream.text(), /Existing fixture translation/);
  const histories = await (await call("/history", 200, "GET", undefined, admin)).json();
  assert.equal(histories.length, 1);
  await call("/history/" + histories[0].id, 204, "PATCH", { favorite: true }, admin);
  docker("exec", "-T", "transstack", "npm", "run", "backup", "--", "/data/before-v6.sqlite");
  console.log("Seeded a published 0.5.2 instance and took a backup of its SQLite data.");

  docker("down");
  env.TRANSSTACK_IMAGE = process.env.TRANSLATOR_V6_SERVER_IMAGE ?? "transstack-server-v6-validation";
  env.TRANSSTACK_VERSION = testVersion;
  docker("up", "-d", "--no-build", "--wait", "--wait-timeout", "75");
  await ready();
  const existing = await (await call("/auth/me", 200, "GET", undefined, admin)).json();
  assert.equal(existing.id, id);
  const retained = await (await call("/me/preferences", 200, "GET", undefined, admin, id)).json();
  assert.equal(retained.theme, "dark");
  assert.equal(retained.historyEnabled, true);
  const listed = await (await call("/history?favorite=1", 200, "GET", undefined, admin)).json();
  assert.equal(listed[0].id, histories[0].id);
  const backup = await (await call("/me/personal-data", 200, "GET", undefined, admin, id)).json();
  assert.equal(backup.history[0].source_text, "Legacy fixture phrase");
  assert.equal(backup.history[0].favorite, 1);
  assert.deepEqual(await (await call("/admin/login-background", 200, "GET", undefined, admin)).json(), background);
  const refreshed = await (await call("/admin/providers/" + provider.id + "/refresh-models", 200, "POST", undefined, admin)).json();
  assert.deepEqual(refreshed.models, ["fixture"]);
  await call("/auth/register", 201, "POST", { username: "upgraded-invited", password: adminPassword,
    confirmPassword: adminPassword, inviteCode: invite.code });
  assert.equal(docker("exec", "-T", "transstack", "node", "--input-type=module", "-e", latestMigration).trim(),
    "0009_personal_data.sql");
  console.log("The V6 migration kept the existing session, administrator, invitation, theme, history, favorite, model secret and Unsplash configuration.");

  docker("stop");
  try {
    dockerLocal("up", "-d", "--no-build", "--wait", "--wait-timeout", "75");
    assert.equal((await fetch(origin + "/healthz")).status, 200);
    assert.equal((await fetch(origin + "/history")).status, 200);
    assert.equal((await fetch(origin + "/api/auth/me", { headers: { Cookie: admin } })).status, 404);
  } finally {
    dockerLocal("down");
  }
  docker("up", "-d", "--no-build", "--wait", "--wait-timeout", "75");
  await ready();
  const restored = await (await call("/auth/me", 200, "GET", undefined, admin)).json();
  assert.equal(restored.id, id);
  const restoredData = await (await call("/me/personal-data", 200, "GET", undefined, admin, id)).json();
  assert.deepEqual(restoredData.history, backup.history);
  const restoredModels = await (await call("/admin/providers/" + provider.id + "/refresh-models", 200, "POST", undefined, admin)).json();
  assert.deepEqual(restoredModels.models, ["fixture"]);
  console.log("Switched the same origin to Local, then restored Server with its existing volume, credentials and history.");

  const snapshot = join(path, "before-v6.sqlite");
  const rollback = (...args: string[]) => compose(`${project}-rollback`, { ...env, ...baselineImage }, ...args);
  try {
    docker("cp", "transstack:/data/before-v6.sqlite", snapshot);
    docker("stop");
    rollback("run", "--rm", "--no-deps", "--user", "root", "-v", `${path}:/snapshot:ro`, "transstack", "sh", "-ec",
      "test ! -e /data/translator.sqlite; cp /snapshot/before-v6.sqlite /data/translator.sqlite; chown 1000:1000 /data/translator.sqlite");
    rollback("up", "-d", "--no-build", "--wait", "--wait-timeout", "75");
    await ready();
    const oldLogin = await call("/auth/login", 200, "POST", { username: "upgrade-admin", password: adminPassword });
    assert.equal((await oldLogin.json()).id, id);
    const oldSession = cookie(oldLogin);
    const oldHistory = await (await call("/history?favorite=1", 200, "GET", undefined, oldSession)).json();
    assert.equal(oldHistory[0].id, histories[0].id);
    assert.equal(oldHistory[0].source_text, "Legacy fixture phrase");
    const oldPrefs = await (await call("/me/preferences", 200, "GET", undefined, oldSession, id)).json();
    assert.equal(oldPrefs.theme, "dark");
    assert.deepEqual(await (await call("/admin/login-background", 200, "GET", undefined, oldSession)).json(), background);
    const oldModels = await (await call("/admin/providers/" + provider.id + "/refresh-models", 200, "POST", undefined, oldSession)).json();
    assert.deepEqual(oldModels.models, ["fixture"]);
    assert.equal(rollback("exec", "-T", "transstack", "node", "--input-type=module", "-e", latestMigration).trim(),
      "0008_admin_setup.sql");
    await call("/auth/login", 401, "POST", { username: "upgraded-invited", password: adminPassword });
    console.log("Restored the pre-upgrade snapshot in a new volume and verified 0.5.2 account, history, theme, Unsplash configuration and model decryption.");
  } finally {
    try { rollback("down"); }
    finally { rmSync(snapshot, { force: true }); }
  }
  docker("up", "-d", "--no-build", "--wait", "--wait-timeout", "75");
  await ready();
  const keptUpgrade = await call("/auth/login", 200, "POST", { username: "upgraded-invited", password: adminPassword });
  assert.equal((await keptUpgrade.json()).role, "user");
  assert.equal((await (await call("/auth/me", 200, "GET", undefined, admin)).json()).id, id);
  console.log("The upgraded volume still contains the post-upgrade account after the isolated rollback test.");
} finally {
  docker("down");
  mock.closeAllConnections();
  mock.close();
  unlinkSync(masterKey);
  rmdirSync(path);
}
