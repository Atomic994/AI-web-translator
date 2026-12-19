import assert from "node:assert/strict";
import { test } from "node:test";
import { api } from "../../server/src/app.ts";
import { bootstrap } from "../../server/src/auth.ts";
import { cleanup, DAY } from "../../server/src/common.ts";
import { sqlite } from "../../server/src/db/sqlite.ts";
import { masterKey, origin, password } from "../fixtures.ts";
import {
  fixturePhoto,
  fixtureWebp,
  unsplashCdnOrigin,
  unsplashCollection,
  unsplashKey,
  unsplashOrigin,
} from "../unsplash-fixture.ts";

test("custom uploads and complete Unsplash collections are stored locally before publication", async t => {
  const { db, connection } = sqlite(":memory:");
  t.after(() => connection.close());
  const settingsPath = "/admin/login-background";
  const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
  let imageRequests = 0;
  let trackingRequests = 0;
  let failImage = false;
  const call = (path: string, method = "GET", body?: unknown, session = "", headers: HeadersInit = {}) =>
    api.fetch(new Request(origin + "/api" + path, { method, headers: { Origin: origin, Cookie: session,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body) }), {
      db, origin, masterKey, clientIp: () => "cache-fixture",
      validateUpstream() { assert.fail("background traffic should use its own egress policy"); },
      validateLoginPhotoUpstream(url) {
        assert.ok([unsplashOrigin, unsplashCdnOrigin].includes(url.origin));
      },
      async upstream(input, init) {
        const url = new URL(String(input));
        if (url.origin === unsplashCdnOrigin) {
          imageRequests++;
          assert.equal(init?.redirect, "manual");
          assert.equal(url.searchParams.get("fm"), "webp");
          assert.equal(new Headers(init?.headers).get("Authorization"), null);
          if (failImage) return new Response(null, { status: 500 });
          const [width, height] = url.pathname.includes("second-photo") ? [1600, 2000]
            : url.pathname.includes("replacement") ? [1400, 1800]
              : url.pathname.includes("failed-photo") ? [1500, 1900] : [1920, 2400];
          const bytes = fixtureWebp(width, height);
          return new Response(bytes, { headers: { "Content-Type": "image/webp", "Content-Length": String(bytes.length) } });
        }
        assert.equal(url.origin, unsplashOrigin);
        assert.equal(new Headers(init?.headers).get("Authorization"), `Client-ID ${unsplashKey}`);
        if (url.pathname === "/collections/pages/photos") {
          const page = Number(url.searchParams.get("page"));
          if (page === 1) return Response.json(Array.from({ length: 30 }, (_, index) => fixturePhoto(`page-${index}`)));
          if (page === 2) return Response.json([fixturePhoto("page-30")]);
          return Response.json([]);
        }
        if (url.pathname === `/collections/${unsplashCollection}/photos`) {
          assert.equal(url.searchParams.get("per_page"), "30");
          return Response.json([fixturePhoto("first-photo"), fixturePhoto("second-photo")]);
        }
        if (url.pathname === "/collections/replacement/photos") return Response.json([fixturePhoto("replacement")]);
        if (url.pathname === "/collections/failed/photos") return Response.json([fixturePhoto("failed-photo")]);
        if (url.pathname === "/collections/small/photos") {
          return Response.json([{ ...fixturePhoto("small-photo"), width: 800, height: 1000 }]);
        }
        const download = /^\/photos\/([^/]+)\/download$/.exec(url.pathname);
        if (download) {
          trackingRequests++;
          assert.match(download[1]!, /^(?:first-photo|second-photo|replacement|failed-photo|page-\d+)$/);
          return new Response(null, { status: 204 });
        }
        return new Response(null, { status: 404 });
      },
    });
  const session = (response: Response) => response.headers.get("Set-Cookie")?.split(";")[0] ?? "";
  await bootstrap(db, "owner", password);
  const admin = session(await call("/auth/login", "POST", { username: "owner", password }));
  assert.ok(admin);
  const fresh = () => call(settingsPath, "GET", undefined, admin).then(response => response.json());
  const site = () => call("/site").then(response => response.json());

  assert.equal((await fresh()).mode, "local");
  const custom = await call(`${settingsPath}/custom`, "POST", { revision: 0, data: base64(fixtureWebp(1440, 1920)) }, admin);
  assert.equal(custom.status, 200, await custom.clone().text());
  const uploaded = await custom.json();
  assert.equal(uploaded.mode, "custom");
  assert.equal(uploaded.photos[0].source, "custom");
  const customCacheId = uploaded.photo.cacheId;
  const customSite = await site();
  assert.equal(customSite.loginPhoto.id, uploaded.photo.id);
  assert.match(customSite.loginPhoto.imageUrl, /^\/api\/login-background\/images\/[a-f0-9]{64}\.webp$/);
  assert.deepEqual(customSite.loginPhotos, [customSite.loginPhoto]);
  const image = await call(customSite.loginPhoto.imageUrl.slice("/api".length));
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("Cache-Control"), "public, max-age=31536000, immutable");
  assert.deepEqual(new Uint8Array(await image.arrayBuffer()), fixtureWebp(1440, 1920));
  assert.equal((await call(customSite.loginPhoto.imageUrl.slice("/api".length), "GET", undefined, "", {
    "If-None-Match": image.headers.get("ETag")!, "Content-Type": "application/json",
  })).status, 304);
  const wrongSize = await call(`${settingsPath}/custom`, "POST", { revision: 1, data: base64(fixtureWebp(800, 1000)) }, admin);
  assert.equal(wrongSize.status, 400);
  assert.equal((await wrongSize.json()).error.code, "custom_image_dimensions");
  assert.equal((await site()).loginPhoto.id, customSite.loginPhoto.id);
  assert.equal((await call(`${settingsPath}/custom`, "POST", { revision: 0, data: base64(fixtureWebp()) }, admin)).status, 409);

  const preview = await call(`${settingsPath}/test`, "POST", { collectionId: unsplashCollection, accessKey: unsplashKey }, admin);
  assert.equal(preview.status, 200, await preview.clone().text());
  const candidates = await preview.json();
  assert.equal(candidates.photos.length, 2);
  assert.equal(imageRequests, 0);
  assert.equal(trackingRequests, 0);
  assert.equal((await site()).loginPhoto.id, customSite.loginPhoto.id);

  const cached = [];
  for (const candidate of candidates.photos) {
    const result = await call(`${settingsPath}/cache`, "POST", { token: candidate.cacheToken, accessKey: unsplashKey }, admin);
    assert.equal(result.status, 200, await result.clone().text());
    cached.push((await result.json()).photo);
  }
  assert.equal(imageRequests, 2);
  assert.equal(trackingRequests, 2);
  assert.notEqual(cached[0].cacheId, cached[1].cacheId);
  assert.equal((await site()).loginPhoto.id, customSite.loginPhoto.id);
  const [token, signature] = candidates.photos[0].cacheToken.split(".");
  const badSignature = (signature.startsWith("A") ? "B" : "A") + signature.slice(1);
  const tampered = await call(`${settingsPath}/cache`, "POST", { token: `${token}.${badSignature}`, accessKey: unsplashKey }, admin);
  assert.equal(tampered.status, 400);
  assert.equal((await tampered.json()).error.code, "unsplash_cache_expired");

  const apply = await call(settingsPath, "PATCH", { revision: 1, collectionId: unsplashCollection, enabled: true,
    accessKey: "", photoId: "second-photo", photoIds: ["first-photo", "second-photo"] }, admin);
  assert.equal(apply.status, 200, await apply.clone().text());
  const applied = await apply.json();
  assert.equal(applied.mode, "unsplash");
  assert.deepEqual(applied.photos.map((photo: { id: string }) => photo.id), ["second-photo", "first-photo"]);
  assert.ok(applied.photos.every((photo: { imageUrl: string }) => photo.imageUrl.startsWith("/api/login-background/images/")));
  assert.deepEqual(await db.all("SELECT id FROM login_background_images WHERE id=?", customCacheId), []);
  const publicPhotos = (await site()).loginPhotos;
  assert.deepEqual(publicPhotos, applied.photos);
  const upstreamBeforePublicRead = imageRequests + trackingRequests;
  assert.equal((await call(publicPhotos[0].imageUrl.slice("/api".length))).status, 200);
  assert.equal(imageRequests + trackingRequests, upstreamBeforePublicRead);

  const paged = await (await call(`${settingsPath}/test`, "POST", { collectionId: "pages", accessKey: unsplashKey }, admin)).json();
  assert.equal(paged.photos.length, 31);
  assert.equal(paged.total, 31);
  const small = await (await call(`${settingsPath}/test`, "POST", { collectionId: "small", accessKey: unsplashKey }, admin)).json();
  assert.equal(small.photos.length, 0);
  assert.equal(small.skipped, 1);
  assert.equal(small.empty, "unsplash_no_suitable_photos");

  const replacementPreview = await (await call(`${settingsPath}/test`, "POST",
    { collectionId: "replacement", accessKey: unsplashKey }, admin)).json();
  const replacement = (await (await call(`${settingsPath}/cache`, "POST",
    { token: replacementPreview.photos[0].cacheToken, accessKey: unsplashKey }, admin)).json()).photo;
  const notCached = await call(settingsPath, "PATCH", { revision: 2, collectionId: "failed", enabled: true,
    photoId: "failed-photo", photoIds: ["failed-photo"] }, admin);
  assert.equal(notCached.status, 409);
  assert.equal((await notCached.json()).error.code, "unsplash_collection_not_cached");
  failImage = true;
  const failedPreview = await (await call(`${settingsPath}/test`, "POST",
    { collectionId: "failed", accessKey: unsplashKey }, admin)).json();
  const failed = await call(`${settingsPath}/cache`, "POST",
    { token: failedPreview.photos[0].cacheToken, accessKey: unsplashKey }, admin);
  assert.equal(failed.status, 502);
  assert.equal((await failed.json()).error.code, "unsplash_image_failed");
  assert.deepEqual((await site()).loginPhotos, applied.photos);
  failImage = false;
  const replaced = await call(settingsPath, "PATCH", { revision: 2, collectionId: "replacement", enabled: true,
    photoId: "replacement", photoIds: ["replacement"] }, admin);
  assert.equal(replaced.status, 200, await replaced.clone().text());
  const current = await replaced.json();
  assert.equal(current.photos.length, 1);
  assert.equal(current.photos[0].id, replacement.id);
  assert.deepEqual((await site()).loginPhotos.map((photo: { id: string }) => photo.id), ["replacement"]);
  const oldRows = await db.all("SELECT * FROM login_background_collection_photos WHERE collection_id<>'replacement'");
  assert.deepEqual(oldRows, []);
  const oldImages = await db.all("SELECT id FROM login_background_images WHERE id IN (?,?)",
    cached[0].cacheId, cached[1].cacheId);
  assert.deepEqual(oldImages, []);
  assert.deepEqual((await db.all<{ id: string }>("SELECT id FROM login_background_images WHERE id=?", replacement.cacheId))
    .map(row => row.id), [replacement.cacheId]);

  const stagedPreview = await (await call(`${settingsPath}/test`, "POST",
    { collectionId: "failed", accessKey: unsplashKey }, admin)).json();
  const staged = (await (await call(`${settingsPath}/cache`, "POST",
    { token: stagedPreview.photos[0].cacheToken, accessKey: unsplashKey }, admin)).json()).photo;
  assert.equal((await db.all("SELECT photo_id FROM login_background_collection_photos WHERE collection_id='failed'")).length, 1);
  await cleanup(db, Date.now() + 2 * DAY);
  assert.deepEqual(await db.all("SELECT photo_id FROM login_background_collection_photos WHERE collection_id='failed'"), []);
  assert.deepEqual(await db.all("SELECT id FROM login_background_images WHERE id=?", staged.cacheId), []);
  assert.deepEqual((await db.all<{ photo_id: string }>(
    "SELECT photo_id FROM login_background_collection_photos WHERE collection_id='replacement'")).map(row => row.photo_id),
  ["replacement"]);
  assert.deepEqual((await db.all<{ id: string }>("SELECT id FROM login_background_images WHERE id=?", replacement.cacheId))
    .map(row => row.id), [replacement.cacheId]);
  assert.deepEqual((await site()).loginPhotos.map((photo: { id: string }) => photo.id), ["replacement"]);

  const cleared = await call(settingsPath, "PATCH",
    { revision: 3, enabled: false, collectionId: "", clearKey: true }, admin);
  assert.equal(cleared.status, 200, await cleared.clone().text());
  assert.deepEqual(await db.all("SELECT * FROM login_background_collection_photos"), []);
  assert.deepEqual(await db.all("SELECT id FROM login_background_images"), []);
  const audit = JSON.stringify(await db.all("SELECT * FROM audit WHERE event LIKE 'login_background%'"));
  assert.doesNotMatch(audit, new RegExp(unsplashKey));
});
