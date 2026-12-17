import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../../server/src/app.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { origin, masterKey, password } from "../fixtures.ts";
import { fixturePhoto, unsplashCollection, unsplashId, unsplashKey, unsplashOrigin } from "../unsplash-fixture.ts";

test("login background isolates credentials and changes the public photo only after a tracked application", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  let requests = 0;
  let downloads = 0;
  let photoId = unsplashId;
  let rejectDownload = false;
  let invalidDownload = false;
  const newKey = "fixture-replacement-key";
  const settingsPath = "/admin/login-background";
  const call = (path: string, method = "GET", body?: unknown, session = "", requestOrigin = origin) =>
    api.fetch(new Request(origin + "/api" + path, { method,
      headers: { Origin: requestOrigin, Cookie: session, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), {
      db, origin, masterKey, clientIp: () => "unsplash-fixture",
      validateUpstream() { assert.fail("Unsplash should use its own upstream policy"); },
      validateLoginPhotoUpstream(url) { assert.equal(url.origin, unsplashOrigin); },
      async upstream(input, init) {
        const url = new URL(String(input));
        const headers = new Headers(init?.headers);
        requests++;
        assert.equal(init?.redirect, "manual");
        assert.ok(init?.signal);
        assert.equal(headers.get("Accept-Version"), "v1");
        if (![unsplashKey, newKey].some(key => headers.get("Authorization") === "Client-ID " + key)) {
          return new Response("private upstream body", { status: 401 });
        }
        if (url.pathname.startsWith("/collections/")) {
          assert.equal(url.searchParams.get("per_page"), "30");
          if (url.pathname.includes("/empty/")) return Response.json([]);
          if (url.pathname.includes("/quota/")) return new Response(null, { status: 429 });
          if (url.pathname.includes("/redirect/")) return Response.redirect("https://unapproved.example");
          if (url.pathname.includes("/offline/")) throw new TypeError("private upstream body");
          if (url.pathname.includes("/slow/")) {
            return new Promise<Response>((_, reject) => {
              const timeout = setTimeout(() => reject(new Error("Fixture exceeded its deadline")), 10_000);
              init?.signal?.addEventListener("abort", () => {
                clearTimeout(timeout);
                reject(init.signal?.reason);
              }, { once: true });
            });
          }
          if (url.pathname.includes("/missing/")) return new Response(null, { status: 404 });
          if (url.pathname.includes("/invalid/")) {
            return Response.json([{ ...fixturePhoto(), urls: { raw: "https://unapproved.example/image" } }]);
          }
          return Response.json([fixturePhoto(photoId)]);
        }
        if (url.pathname === `/photos/${photoId}`) {
          return Response.json(invalidDownload
            ? { ...fixturePhoto(photoId), links: { download_location: `${unsplashOrigin}/photos/wrong/download` } }
            : fixturePhoto(photoId));
        }
        assert.equal(url.pathname, `/photos/${photoId}/download`);
        assert.equal(url.searchParams.get("ixid"), "fixture-tracking");
        downloads++;
        return new Response(null, { status: rejectDownload ? 500 : 204 });
      },
    });
  const session = (response: Response) => response.headers.get("Set-Cookie")?.split(";")[0] ?? "";
  await bootstrap(db, "owner", password);
  const admin = session(await call("/auth/login", "POST", { username: "owner", password }));
  assert.ok(admin);
  const [invite] = await (await call("/admin/invites", "POST", { maxUses: 1 }, admin)).json();
  const member = session(await call("/auth/register", "POST", { username: "member", password, confirmPassword: password, inviteCode: invite.code }));
  assert.ok(member);
  const fresh = () => call(settingsPath, "GET", undefined, admin).then(response => response.json());
  const site = () => call("/site").then(response => response.json());
  const probe = (collectionId: string, accessKey?: string) => call(`${settingsPath}/test`, "POST", { collectionId, accessKey }, admin);
  const save = (body: Record<string, unknown>) => call(settingsPath, "PATCH", body, admin);
  async function error(response: Response, status: number, code: string) {
    assert.equal(response.status, status, await response.clone().text());
    const result = await response.json();
    assert.equal(result.error.code, code);
    assert.doesNotMatch(JSON.stringify(result), /private upstream body|fixture-unsplash-access-key/);
  }

  assert.equal((await call(settingsPath)).status, 401);
  for (const [endpoint, method] of [[settingsPath, "GET"], [settingsPath, "PATCH"], [`${settingsPath}/test`, "POST"]]) {
    assert.equal((await call(endpoint, method, method === "GET" ? undefined : {}, member)).status, 403);
  }
  assert.equal((await call(settingsPath, "PATCH", {}, admin, "https://unapproved.example")).status, 403);
  const initial = await fresh();
  assert.deepEqual(initial, { revision: 0, configured: false, enabled: false, collectionId: "", mode: "local" });
  assert.equal((await site()).loginPhoto, undefined);
  await error(await probe(unsplashCollection), 400, "unsplash_key_required");
  await error(await probe("https://unapproved.example", unsplashKey), 400, "invalid_input");
  await error(await probe(unsplashCollection, "bad-key"), 502, "unsplash_key_rejected");
  await error(await probe("quota", unsplashKey), 429, "unsplash_rate_limited");
  await error(await probe("missing", unsplashKey), 404, "unsplash_not_found");
  await error(await probe("redirect", unsplashKey), 502, "unsplash_unavailable");
  await error(await probe("offline", unsplashKey), 502, "unsplash_unavailable");
  await error(await probe("slow", unsplashKey), 502, "unsplash_timeout");
  assert.deepEqual(await (await probe("empty", unsplashKey)).json(),
    { photos: [], empty: "unsplash_empty_collection", total: 0, skipped: 0 });
  assert.deepEqual(await (await probe("invalid", unsplashKey)).json(),
    { photos: [], empty: "unsplash_no_suitable_photos", total: 1, skipped: 1 });
  const preview = await (await probe(unsplashCollection, unsplashKey)).json();
  assert.equal(preview.photos[0].id, unsplashId);
  assert.match(preview.photos[0].imageUrl, /^https:\/\/images\.unsplash\.com\/.+ixid=fixture-tracking/);
  assert.match(preview.photos[0].photographerUrl, /utm_source=ai-web-translator/);
  assert.match(preview.photos[0].unsplashUrl, /utm_medium=referral/);
  assert.deepEqual(await fresh(), initial);
  assert.equal(downloads, 0);

  const apply = { revision: 0, enabled: true, collectionId: unsplashCollection, photoId, attemptId: crypto.randomUUID(), accessKey: unsplashKey };
  const attempts = await Promise.all([save(apply), save(apply)]);
  assert.deepEqual(attempts.map(response => response.status).sort(), [200, 409]);
  assert.equal(downloads, 1);
  assert.equal((await fresh()).configured, true);
  const publicStart = requests;
  const published = (await site()).loginPhoto;
  assert.equal((await site()).loginPhoto.id, unsplashId);
  assert.deepEqual(Object.keys(published).sort(), ["height", "id", "imageUrl", "photographer", "photographerUrl", "unsplashUrl", "width"]);
  assert.equal(requests, publicStart);
  const [{ secret }] = await db.all<{ secret: string }>("SELECT secret FROM login_background");
  assert.match(secret, /^v1\./);
  assert.ok(!JSON.stringify(await fresh()).includes(secret));

  assert.equal((await save({ ...apply, revision: 1, accessKey: newKey, attemptId: crypto.randomUUID() })).status, 200);
  const [{ secret: replacement }] = await db.all<{ secret: string }>("SELECT secret FROM login_background");
  assert.notEqual(replacement, secret);
  assert.equal(downloads, 1);
  photoId = "new-fixture-cover";
  const change = { ...apply, revision: 2, photoId, accessKey: "", attemptId: crypto.randomUUID() };
  invalidDownload = true;
  await error(await save(change), 502, "unsplash_invalid_photo");
  assert.equal(downloads, 1);
  invalidDownload = false;
  rejectDownload = true;
  await error(await save(change), 502, "unsplash_download_failed");
  await error(await save(change), 409, "unsplash_revision_changed");
  assert.equal(downloads, 2);
  assert.deepEqual((await site()).loginPhoto, published);
  rejectDownload = false;
  assert.equal((await save({ ...change, attemptId: crypto.randomUUID() })).status, 200);
  assert.equal(downloads, 3);
  assert.equal((await site()).loginPhoto.id, photoId);

  assert.equal((await save({ revision: 3, enabled: false, collectionId: unsplashCollection })).status, 200);
  assert.equal((await fresh()).configured, true);
  assert.equal((await site()).loginPhoto, undefined);
  assert.equal((await save({ revision: 4, enabled: false, collectionId: "", clearKey: true })).status, 200);
  assert.deepEqual(await fresh(), { revision: 5, enabled: false, configured: false, collectionId: "", mode: "local" });
  const audit = JSON.stringify(await db.all("SELECT * FROM audit WHERE event LIKE 'login_background%'"));
  assert.doesNotMatch(audit, /fixture-unsplash-access-key|fixture-replacement-key|download_location/);
  assert.match(audit, /login_background_key_removed/);
});
