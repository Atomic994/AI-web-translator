import { Hono } from "hono";
import { z } from "zod";
import {
  LOGIN_BACKGROUND_STANDARDS,
  type LoginBackgroundMode,
  type LoginBackgroundSettings,
  type LoginPhoto,
  type LoginPhotoCandidate,
} from "../../shared/loginBackground.ts";
import { limit } from "./auth.ts";
import { DAY, Fault, json, type App, type Ctx } from "./common.ts";
import { first, type Database } from "./db/index.ts";
import { decryptSecret, encryptSecret } from "./security.ts";

const apiOrigin = "https://api.unsplash.com";
const cdnOrigin = "https://images.unsplash.com";
const creditOrigin = "https://unsplash.com";
const secretScope = "translator:login-background:unsplash:v1";
const perPage = 30;
const maxCatalogPhotos = 300;
const maxResponse = 768 * 1024;
const grantLifetime = 30 * 60_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const identifier = z.string().trim().regex(/^[A-Za-z0-9_-]{1,80}$/);
const keyInput = z.string().trim().regex(/^[A-Za-z0-9_-]{0,180}$/).optional();
const testInput = z.strictObject({ collectionId: identifier, accessKey: keyInput });
const cacheInput = z.strictObject({ token: z.string().min(20).max(12_000), accessKey: keyInput });
const customInput = z.strictObject({
  revision: z.number().int().nonnegative(),
  data: z.string().min(1).max(Math.ceil(LOGIN_BACKGROUND_STANDARDS.maxCachedBytes / 3) * 4),
});
const saveInput = z.strictObject({
  revision: z.number().int().nonnegative(),
  collectionId: z.union([z.literal(""), identifier]),
  enabled: z.boolean(),
  accessKey: keyInput,
  clearKey: z.boolean().optional(),
  photoId: identifier.optional(),
  photoIds: z.array(identifier).min(1).max(maxCatalogPhotos).optional(),
  attemptId: z.string().uuid().optional(),
});
const upstreamPhoto = z.object({
  id: identifier,
  width: z.number().int().positive().max(100_000),
  height: z.number().int().positive().max(100_000),
  urls: z.object({ raw: z.string().max(1500) }),
  user: z.object({ name: z.string().trim().min(1).max(140), links: z.object({ html: z.string().max(500) }) }),
  links: z.object({ download_location: z.string().max(1500) }).optional(),
});
const snapshotPhoto = z.object({
  id: identifier,
  imageUrl: z.string().max(1500).optional(),
  cacheId: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  source: z.enum(["custom", "unsplash"]).optional(),
  width: z.number().int().positive().max(100_000),
  height: z.number().int().positive().max(100_000),
  photographer: z.string().trim().min(1).max(140).optional(),
  photographerUrl: z.string().max(600).optional(),
  unsplashUrl: z.string().max(600).optional(),
});
const grantPhoto = z.object({
  id: identifier,
  width: z.number().int().positive().max(100_000),
  height: z.number().int().positive().max(100_000),
  imageUrl: z.string().max(1500),
  photographer: z.string().trim().min(1).max(140),
  photographerUrl: z.string().max(600),
  unsplashUrl: z.string().max(600),
});
const cacheGrant = z.object({
  version: z.literal(1),
  expiresAt: z.number().int().positive(),
  collectionId: identifier,
  photo: grantPhoto,
  download: z.string().max(1500),
});

type Mode = LoginBackgroundMode;
type Row = {
  revision: number;
  enabled: number;
  collection_id: string;
  secret: string | null;
  photo: string | null;
  photos: string | null;
  mode: Mode;
};
type CachedPhotoRow = {
  collection_id: string;
  photo_id: string;
  image_id: string;
  width: number;
  height: number;
  photographer: string;
  photographer_url: string;
  unsplash_url: string;
};
type Grant = z.infer<typeof cacheGrant>;
type Upstream = { photo: LoginPhoto; download: URL };

async function getRow(db: Database): Promise<Row> {
  const row = await first<Row>(db, "SELECT revision,enabled,collection_id,secret,photo,photos,mode FROM login_background WHERE id=1");
  if (!row) throw new Fault(503, "configuration_missing");
  return row;
}
function exactUrl(value: string, origin: string) {
  try {
    const url = new URL(value);
    if (url.origin === origin && !url.username && !url.password && !url.hash) return url;
  } catch { /* Treat invalid URLs as invalid photo metadata. */ }
}
function attribution(url: URL) {
  url.searchParams.set("utm_source", "ai-web-translator");
  url.searchParams.set("utm_medium", "referral");
  return url.href;
}
function suitable(width: number, height: number) {
  const ratio = width / height;
  return width >= LOGIN_BACKGROUND_STANDARDS.minWidth && height >= LOGIN_BACKGROUND_STANDARDS.minHeight
    && ratio >= LOGIN_BACKGROUND_STANDARDS.minRatio && ratio <= LOGIN_BACKGROUND_STANDARDS.maxRatio;
}
function cachedImageUrl(cacheId: string) {
  return `/api/login-background/images/${cacheId}.webp`;
}
function readLegacyPhoto(raw: string | null): LoginPhoto | undefined {
  if (!raw) return undefined;
  try {
    const parsed = snapshotPhoto.parse(JSON.parse(raw));
    const image = exactUrl(parsed.imageUrl ?? "", cdnOrigin);
    const photographer = exactUrl(parsed.photographerUrl ?? "", creditOrigin);
    const unsplash = exactUrl(parsed.unsplashUrl ?? "", creditOrigin);
    if (!image || !photographer || !unsplash || !parsed.photographer) return;
    return { id: parsed.id, imageUrl: image.href, width: parsed.width, height: parsed.height,
      photographer: parsed.photographer, photographerUrl: photographer.href, unsplashUrl: unsplash.href };
  } catch { return undefined; }
}
function validSnapshotPhoto(value: unknown): LoginPhoto | undefined {
  const parsed = snapshotPhoto.safeParse(value);
  if (!parsed.success) return;
  const photo = parsed.data;
  if (!suitable(photo.width, photo.height)) return;
  if (photo.source === "custom") {
    if (!photo.cacheId || photo.photographer || photo.photographerUrl || photo.unsplashUrl) return;
    return { id: photo.id, source: "custom", cacheId: photo.cacheId, imageUrl: cachedImageUrl(photo.cacheId),
      width: photo.width, height: photo.height };
  }
  if (photo.source !== "unsplash" || !photo.cacheId || !photo.photographer) return;
  const photographer = exactUrl(photo.photographerUrl ?? "", creditOrigin);
  const unsplash = exactUrl(photo.unsplashUrl ?? "", creditOrigin);
  if (!photographer || !unsplash) return;
  return { id: photo.id, source: "unsplash", cacheId: photo.cacheId, imageUrl: cachedImageUrl(photo.cacheId),
    width: photo.width, height: photo.height, photographer: photo.photographer,
    photographerUrl: photographer.href, unsplashUrl: unsplash.href };
}
function readSnapshot(row: Pick<Row, "photo" | "photos">): LoginPhoto[] {
  if (row.photos) {
    try {
      const raw = JSON.parse(row.photos);
      if (!Array.isArray(raw)) return [];
      const photos = raw.flatMap(value => {
        const photo = validSnapshotPhoto(value);
        return photo ? [photo] : [];
      });
      return photos.length === raw.length ? photos : [];
    } catch { return []; }
  }
  const legacy = readLegacyPhoto(row.photo);
  return legacy ? [legacy] : [];
}
function settings(row: Row): LoginBackgroundSettings {
  const photos = readSnapshot(row);
  return { revision: row.revision, configured: !!row.secret, enabled: row.mode === "unsplash", collectionId: row.collection_id,
    mode: row.mode, ...(photos[0] ? { photo: photos[0], photos } : {}) };
}
function rowCachedPhoto(row: CachedPhotoRow): LoginPhoto {
  return { id: row.photo_id, source: "unsplash", cacheId: row.image_id, imageUrl: cachedImageUrl(row.image_id),
    width: row.width, height: row.height, photographer: row.photographer,
    photographerUrl: row.photographer_url, unsplashUrl: row.unsplash_url };
}
async function cachedCollection(db: Database, collectionId: string) {
  const rows = await db.all<CachedPhotoRow>(`SELECT collection_id,photo_id,image_id,width,height,photographer,
    photographer_url,unsplash_url FROM login_background_collection_photos WHERE collection_id=?`, collectionId);
  return new Map(rows.map(row => [row.photo_id, rowCachedPhoto(row)]));
}
export async function publishedLoginPhotos(db: Database): Promise<LoginPhoto[]> {
  const row = await first<Pick<Row, "mode" | "photo" | "photos">>(db, "SELECT mode,photo,photos FROM login_background WHERE id=1");
  return row && row.mode !== "local" ? readSnapshot(row) : [];
}
export async function publishedLoginPhoto(db: Database) {
  return (await publishedLoginPhotos(db))[0];
}

function toPhoto(input: unknown): Upstream | undefined {
  const parsed = upstreamPhoto.safeParse(input);
  if (!parsed.success) return;
  const { id, width, height, urls, user, links } = parsed.data;
  if (!suitable(width, height)) return;
  const image = exactUrl(urls.raw, cdnOrigin);
  const photographer = exactUrl(user.links.html, creditOrigin);
  const download = links ? exactUrl(links.download_location, apiOrigin) : undefined;
  if (!image || !photographer || !/^\/@[\w.-]+\/?$/.test(photographer.pathname)
      || !download || download.pathname !== `/photos/${id}/download`) return;
  for (const key of [...image.searchParams.keys()]) {
    if (!["ixid", "ixlib", "auto", "fm", "fit", "q", "w", "h", "crop"].includes(key)) image.searchParams.delete(key);
  }
  photographer.search = "";
  return { photo: { id, width, height, imageUrl: image.href, source: "unsplash", photographer: user.name,
    photographerUrl: attribution(photographer), unsplashUrl: attribution(new URL(creditOrigin)) },
  download };
}

function base64url(value: Uint8Array) {
  let binary = "";
  for (let offset = 0; offset < value.length; offset += 16_384) {
    binary += String.fromCharCode(...value.subarray(offset, offset + 16_384));
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
function fromBase64url(value: string) {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) throw new Error("invalid_base64url");
  const binary = atob(value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - value.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
async function signingKey(masterKey: string, usage: KeyUsage[]) {
  const raw = fromBase64url(masterKey.trim());
  if (raw.length !== 32) throw new Error("invalid_master_key");
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, usage);
}
async function signGrant(key: CryptoKey, grant: Grant) {
  const payload = base64url(encoder.encode(JSON.stringify(grant)));
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return payload + "." + base64url(new Uint8Array(signature));
}
async function verifyGrant(masterKey: string, value: string): Promise<Grant> {
  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra) throw new Fault(400, "invalid_input");
  try {
    const valid = await crypto.subtle.verify("HMAC", await signingKey(masterKey, ["verify"]), fromBase64url(signature),
      encoder.encode(payload));
    if (!valid) throw new Error("invalid_signature");
    const grant = cacheGrant.parse(JSON.parse(decoder.decode(fromBase64url(payload))));
    if (grant.expiresAt < Date.now()) throw new Error("expired_grant");
    const image = exactUrl(grant.photo.imageUrl, cdnOrigin);
    const photographer = exactUrl(grant.photo.photographerUrl, creditOrigin);
    const unsplash = exactUrl(grant.photo.unsplashUrl, creditOrigin);
    const download = exactUrl(grant.download, apiOrigin);
    if (!image || !photographer || !unsplash || !download || download.pathname !== `/photos/${grant.photo.id}/download`
        || !suitable(grant.photo.width, grant.photo.height)) throw new Error("invalid_grant");
    return grant;
  } catch {
    throw new Fault(400, "unsplash_cache_expired");
  }
}

async function secret(c: Ctx, row: Row, replacement?: string) {
  if (replacement) return replacement;
  if (!row.secret) throw new Fault(400, "unsplash_key_required");
  try { return await decryptSecret(c.env.masterKey, secretScope, row.secret); }
  catch { throw new Fault(503, "unsplash_key_unavailable"); }
}
async function fetchUnsplash(c: Ctx, url: URL, key: string, download = false, timeout = 6500): Promise<unknown> {
  const signal = AbortSignal.timeout(timeout);
  try {
    (c.env.validateLoginPhotoUpstream ?? c.env.validateUpstream)(url);
    const response = await c.env.upstream(url, { redirect: "manual", signal,
      headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" } });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      if (response.status === 401 || response.status === 403) throw new Fault(502, "unsplash_key_rejected");
      if (response.status === 404) throw new Fault(404, "unsplash_not_found");
      if (response.status === 429) throw new Fault(429, "unsplash_rate_limited");
      throw new Fault(502, download ? "unsplash_download_failed" : "unsplash_unavailable");
    }
    if (download) { void response.body?.cancel().catch(() => {}); return; }
    const reader = response.body?.getReader();
    if (!reader) throw new Fault(502, "unsplash_invalid_photo");
    try {
      let total = 0, text = "";
      const textDecoder = new TextDecoder();
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        total += chunk.value.byteLength;
        if (total > maxResponse) throw new Fault(502, "unsplash_invalid_photo");
        text += textDecoder.decode(chunk.value, { stream: true });
      }
      return JSON.parse(text + textDecoder.decode());
    } finally { void reader.cancel().catch(() => {}); reader.releaseLock(); }
  } catch (error) {
    if (error instanceof Fault) throw error;
    if (signal.aborted) throw new Fault(502, "unsplash_timeout");
    if (error instanceof SyntaxError) throw new Fault(502, "unsplash_invalid_photo");
    throw new Fault(502, download ? "unsplash_download_failed" : "unsplash_unavailable");
  }
}

async function collection(c: Ctx, id: string, key: string) {
  const photos: Upstream[] = [];
  let scanned = 0, skipped = 0;
  for (let page = 1; ; page++) {
    const result = await fetchUnsplash(c, new URL(`/collections/${id}/photos?per_page=${perPage}&page=${page}`, apiOrigin), key);
    if (!Array.isArray(result)) throw new Fault(502, "unsplash_invalid_photo");
    if (scanned + result.length > maxCatalogPhotos) throw new Fault(413, "unsplash_collection_too_large");
    scanned += result.length;
    for (const item of result.slice(0, perPage)) {
      const photo = toPhoto(item);
      if (photo) photos.push(photo);
      else skipped++;
    }
    if (result.length < perPage) break;
  }
  const cached = await cachedCollection(c.env.db, id);
  const candidates: LoginPhotoCandidate[] = [];
  const now = Date.now();
  const signatureKey = await signingKey(c.env.masterKey, ["sign"]);
  for (const { photo, download } of photos) {
    const token = await signGrant(signatureKey, { version: 1, expiresAt: now + grantLifetime, collectionId: id,
      photo: { id: photo.id, width: photo.width, height: photo.height, imageUrl: photo.imageUrl,
        photographer: photo.photographer!, photographerUrl: photo.photographerUrl!, unsplashUrl: photo.unsplashUrl! },
      download: download.href });
    candidates.push({ ...photo, cacheToken: token, ...(cached.has(photo.id) ? { cached: cached.get(photo.id) } : {}) });
  }
  return { photos: candidates, empty: scanned ? "unsplash_no_suitable_photos" : "unsplash_empty_collection",
    total: scanned, skipped };
}

function webpDimensions(bytes: Uint8Array) {
  if (bytes.length < 30 || decoder.decode(bytes.subarray(0, 4)) !== "RIFF"
      || decoder.decode(bytes.subarray(8, 12)) !== "WEBP") return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const riffEnd = view.getUint32(4, true) + 8;
  if (riffEnd > bytes.length || riffEnd < 30) return;
  let offset = 12;
  while (offset + 8 <= riffEnd) {
    const kind = decoder.decode(bytes.subarray(offset, offset + 4));
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (body + size > riffEnd) return;
    if (kind === "VP8X" && size >= 10) {
      const width = 1 + bytes[body + 4]! + bytes[body + 5]! * 256 + bytes[body + 6]! * 65_536;
      const height = 1 + bytes[body + 7]! + bytes[body + 8]! * 256 + bytes[body + 9]! * 65_536;
      return { width, height };
    }
    if (kind === "VP8L" && size >= 5 && bytes[body] === 0x2f) {
      const bits = view.getUint32(body + 1, true);
      return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
    }
    if (kind === "VP8 " && size >= 10 && bytes[body + 3] === 0x9d && bytes[body + 4] === 0x01 && bytes[body + 5] === 0x2a) {
      return { width: view.getUint16(body + 6, true) & 0x3fff, height: view.getUint16(body + 8, true) & 0x3fff };
    }
    offset = body + size + (size % 2);
  }
}

async function upstreamImage(c: Ctx, url: URL): Promise<Uint8Array | undefined> {
  const signal = AbortSignal.timeout(15_000);
  try {
    (c.env.validateLoginPhotoUpstream ?? c.env.validateUpstream)(url);
    const response = await c.env.upstream(url, { redirect: "manual", signal, headers: { Accept: "image/webp" } });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw new Fault(502, "unsplash_image_failed");
    }
    if (!/^image\/webp(?:\s*;|$)/i.test(response.headers.get("Content-Type") ?? "")) {
      void response.body?.cancel().catch(() => {});
      throw new Fault(502, "unsplash_invalid_image");
    }
    const declared = Number(response.headers.get("Content-Length") ?? 0);
    if (declared > LOGIN_BACKGROUND_STANDARDS.maxCachedBytes) {
      void response.body?.cancel().catch(() => {});
      return;
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Fault(502, "unsplash_invalid_image");
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        total += chunk.value.byteLength;
        if (total > LOGIN_BACKGROUND_STANDARDS.maxCachedBytes) return;
        chunks.push(chunk.value);
      }
    } finally { void reader.cancel().catch(() => {}); reader.releaseLock(); }
    const result = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
    return result;
  } catch (error) {
    if (error instanceof Fault) throw error;
    if (signal.aborted) throw new Fault(502, "unsplash_timeout");
    throw new Fault(502, "unsplash_image_failed");
  }
}
async function downloadUnsplashImage(c: Ctx, photo: LoginPhoto) {
  const widths = [...new Set([
    Math.min(1920, photo.width), Math.min(1600, photo.width), Math.min(1440, photo.width), photo.width,
  ])].filter(width => width >= LOGIN_BACKGROUND_STANDARDS.minWidth);
  for (const width of widths) {
    const outputHeight = Math.round(photo.height * width / photo.width);
    if (outputHeight < LOGIN_BACKGROUND_STANDARDS.minHeight) continue;
    for (const quality of [82, 70, 58, 46]) {
      const url = new URL(photo.imageUrl!);
      url.searchParams.set("fm", "webp");
      url.searchParams.set("fit", "max");
      url.searchParams.set("w", String(width));
      url.searchParams.set("q", String(quality));
      const bytes = await upstreamImage(c, url);
      if (!bytes) continue;
      const dimensions = webpDimensions(bytes);
      if (!dimensions || !suitable(dimensions.width, dimensions.height)) throw new Fault(502, "unsplash_invalid_image");
      return { bytes, ...dimensions };
    }
  }
  throw new Fault(413, "unsplash_image_too_large");
}
async function storeUnsplashPhoto(c: Ctx, grant: Grant, key: string) {
  const image = await downloadUnsplashImage(c, grant.photo);
  await fetchUnsplash(c, new URL(grant.download), key, true);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(image.bytes)));
  const cacheId = [...hash].map(value => value.toString(16).padStart(2, "0")).join("");
  const photo: LoginPhoto = { id: grant.photo.id, source: "unsplash", cacheId, imageUrl: cachedImageUrl(cacheId),
    width: image.width, height: image.height, photographer: grant.photo.photographer,
    photographerUrl: grant.photo.photographerUrl, unsplashUrl: grant.photo.unsplashUrl };
  const now = Date.now();
  await c.env.db.batch([
    [`INSERT OR IGNORE INTO login_background_images(id,mime,width,height,bytes,created_at) VALUES (?,?,?,?,?,?)`,
      cacheId, "image/webp", image.width, image.height, image.bytes, now],
    [`INSERT INTO login_background_collection_photos(collection_id,photo_id,image_id,width,height,photographer,
      photographer_url,unsplash_url,cached_at) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(collection_id,photo_id) DO UPDATE SET image_id=excluded.image_id,width=excluded.width,height=excluded.height,
      photographer=excluded.photographer,photographer_url=excluded.photographer_url,unsplash_url=excluded.unsplash_url,
      cached_at=excluded.cached_at`, grant.collectionId, photo.id, cacheId, image.width, image.height,
      photo.photographer!, photo.photographerUrl!, photo.unsplashUrl!, now],
  ]);
  return photo;
}

function decodeBase64(value: string) {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw new Fault(400, "custom_invalid_image");
  try { return Uint8Array.from(atob(value), char => char.charCodeAt(0)); }
  catch { throw new Fault(400, "custom_invalid_image"); }
}
async function checkPhoto(c: Ctx, collectionId: string, photoId: string, key: string) {
  const result = await fetchUnsplash(c, new URL(`/collections/${collectionId}/photos?per_page=${perPage}`, apiOrigin), key);
  if (!Array.isArray(result)) throw new Fault(502, "unsplash_invalid_photo");
  const member = result.slice(0, perPage).map(item => toPhoto(item)).some(photo => photo?.photo.id === photoId);
  if (!member) throw new Fault(400, "unsplash_photo_unavailable");
  const raw = await fetchUnsplash(c, new URL(`/photos/${photoId}`, apiOrigin), key);
  const photo = toPhoto(raw);
  if (!photo || photo.photo.id !== photoId) throw new Fault(502, "unsplash_invalid_photo");
  return photo;
}

export async function publicLoginBackgroundImage(c: Ctx) {
  const match = /^([a-f0-9]{64})\.webp$/.exec(c.req.param("file") ?? "");
  if (!match) throw new Fault(404, "not_found");
  const cacheId = match[1]!;
  const etag = `"${cacheId}"`;
  const cacheHeaders = { "Cache-Control": "public, max-age=31536000, immutable", ETag: etag,
    "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" };
  if (c.req.header("If-None-Match") === etag) return new Response(null, { status: 304, headers: cacheHeaders });
  const row = await first<{ bytes: Uint8Array | number[] | ArrayBuffer }>(c.env.db,
    "SELECT bytes FROM login_background_images WHERE id=?", cacheId);
  if (!row) throw new Fault(404, "not_found");
  const bytes = row.bytes instanceof Uint8Array ? row.bytes
    : row.bytes instanceof ArrayBuffer ? new Uint8Array(row.bytes) : Uint8Array.from(row.bytes);
  return new Response(Uint8Array.from(bytes).buffer, { headers: { ...cacheHeaders, "Content-Length": String(bytes.byteLength) } });
}

export const loginBackground = new Hono<App>();
loginBackground.get("/", async c => c.json(settings(await getRow(c.env.db))));
loginBackground.post("/test", async c => {
  await limit(c, [[`unsplash-test:${c.get("user").id}`, 18], ["unsplash-test:site", 45]]);
  const input = await json(c, testInput, 4096);
  const key = await secret(c, await getRow(c.env.db), input.accessKey);
  return c.json(await collection(c, input.collectionId, key));
});
loginBackground.post("/cache", async c => {
  await limit(c, [[`unsplash-cache:${c.get("user").id}`, 360], ["unsplash-cache:site", 600]]);
  const input = await json(c, cacheInput, 16_000);
  const row = await getRow(c.env.db);
  const key = await secret(c, row, input.accessKey);
  const grant = await verifyGrant(c.env.masterKey, input.token);
  return c.json({ photo: await storeUnsplashPhoto(c, grant, key) });
});
loginBackground.post("/custom", async c => {
  await limit(c, [[`login-background-upload:${c.get("user").id}`, 12], ["login-background-upload:site", 30]]);
  const { db } = c.env;
  const input = await json(c, customInput, 1_000_000);
  const row = await getRow(db);
  if (input.revision !== row.revision) throw new Fault(409, "login_background_revision_changed");
  const bytes = decodeBase64(input.data);
  if (bytes.byteLength > LOGIN_BACKGROUND_STANDARDS.maxCachedBytes) throw new Fault(413, "custom_image_too_large");
  const dimensions = webpDimensions(bytes);
  if (!dimensions || !suitable(dimensions.width, dimensions.height)
      || Math.max(dimensions.width, dimensions.height) > LOGIN_BACKGROUND_STANDARDS.maxSavedEdge) {
    throw new Fault(400, "custom_image_dimensions");
  }
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes)));
  const cacheId = [...hash].map(value => value.toString(16).padStart(2, "0")).join("");
  const photo: LoginPhoto = { id: `custom-${cacheId.slice(0, 24)}`, source: "custom", cacheId,
    imageUrl: cachedImageUrl(cacheId), width: dimensions.width, height: dimensions.height };
  const actor = c.get("user").id;
  const now = Date.now();
  const publishedRevision = input.revision + 1;
  const changes = await db.batch([
    [`INSERT OR IGNORE INTO login_background_images(id,mime,width,height,bytes,created_at) VALUES (?,?,?,?,?,?)`,
      cacheId, "image/webp", photo.width, photo.height, bytes, now],
    [`UPDATE login_background SET revision=revision+1,mode='custom',enabled=0,photo=?,photos=?,claim=NULL,claim_until=0
      WHERE id=1 AND revision=?`, JSON.stringify(photo), JSON.stringify([photo]), input.revision],
    [`INSERT INTO audit SELECT ?,?,?,?,? WHERE changes()=1`, crypto.randomUUID(), actor,
      "login_background_custom_applied", cacheId, now],
    [`DELETE FROM login_background_images WHERE id<>?
      AND EXISTS(SELECT 1 FROM login_background WHERE id=1 AND revision=? AND mode='custom')
      AND NOT EXISTS(SELECT 1 FROM login_background_collection_photos p WHERE p.image_id=login_background_images.id)`,
      cacheId, publishedRevision],
  ]);
  if (!changes[1]) throw new Fault(409, "login_background_revision_changed");
  const updated = await getRow(db);
  return c.json(settings(updated));
});
loginBackground.patch("/", async c => {
  const { db, masterKey } = c.env;
  const input = await json(c, saveInput, 64_000);
  const row = await getRow(db);
  if (input.revision !== row.revision) throw new Fault(409, "unsplash_revision_changed");
  if (input.clearKey && (input.accessKey || input.enabled)) throw new Fault(400, "invalid_input");
  const actor = c.get("user").id;
  const encrypted = input.clearKey ? null : input.accessKey ? await encryptSecret(masterKey, secretScope, input.accessKey) : row.secret;
  if (!input.enabled) {
    const publishedRevision = input.revision + 1;
    const clearCache = input.clearKey ? 1 : 0;
    const [changed] = await db.batch([
      [`UPDATE login_background SET revision=revision+1,mode='local',enabled=0,collection_id=?,secret=?,photo=?,photos=?,
        claim=NULL,claim_until=0 WHERE id=1 AND revision=?`, input.clearKey ? "" : input.collectionId, encrypted,
      input.clearKey ? null : row.photo, input.clearKey ? null : row.photos, input.revision],
      [`INSERT INTO audit SELECT ?,?,?,?,? WHERE changes()=1`, crypto.randomUUID(), actor,
        input.clearKey ? "login_background_key_removed" : "login_background_disabled", "login-background", Date.now()],
      [`DELETE FROM login_background_collection_photos WHERE ?=1
        AND EXISTS(SELECT 1 FROM login_background WHERE id=1 AND revision=? AND mode='local' AND collection_id='')`,
        clearCache, publishedRevision],
      [`DELETE FROM login_background_images WHERE ?=1
        AND EXISTS(SELECT 1 FROM login_background WHERE id=1 AND revision=? AND mode='local' AND collection_id='')
        AND NOT EXISTS(SELECT 1 FROM login_background_collection_photos p WHERE p.image_id=login_background_images.id)`,
        clearCache, publishedRevision],
    ]);
    if (!changed) throw new Fault(409, "unsplash_revision_changed");
    return c.json(settings(await getRow(db)));
  }

  if (input.photoIds) {
    const photoId = input.photoId ?? input.photoIds[0];
    if (!input.collectionId || !photoId || new Set(input.photoIds).size !== input.photoIds.length
        || !input.photoIds.includes(photoId)) throw new Fault(400, "unsplash_cache_selection_required");
    const cached = await cachedCollection(db, input.collectionId);
    if (input.photoIds.some(id => !cached.has(id))) throw new Fault(409, "unsplash_collection_not_cached");
    const ordered = [photoId, ...input.photoIds.filter(id => id !== photoId)].map(id => cached.get(id)!);
    const [photo] = ordered;
    const publishedRevision = input.revision + 1;
    const [changed] = await db.batch([
      [`UPDATE login_background SET revision=revision+1,mode='unsplash',enabled=1,collection_id=?,secret=?,photo=?,photos=?,
        claim=NULL,claim_until=0 WHERE id=1 AND revision=?`, input.collectionId, encrypted, JSON.stringify(photo),
      JSON.stringify(ordered), input.revision],
      [`INSERT INTO audit SELECT ?,?,?,?,? WHERE changes()=1`, crypto.randomUUID(), actor,
        "login_background_applied", photo!.id, Date.now()],
      [`DELETE FROM login_background_collection_photos WHERE collection_id<>?
        AND EXISTS(SELECT 1 FROM login_background WHERE id=1 AND revision=? AND collection_id=? AND mode='unsplash')`,
        input.collectionId, publishedRevision, input.collectionId],
      [`DELETE FROM login_background_images
        WHERE EXISTS(SELECT 1 FROM login_background WHERE id=1 AND revision=? AND collection_id=? AND mode='unsplash')
        AND NOT EXISTS(SELECT 1 FROM login_background_collection_photos p WHERE p.image_id=login_background_images.id)`,
        publishedRevision, input.collectionId],
    ]);
    if (!changed) throw new Fault(409, "unsplash_revision_changed");
    return c.json(settings(await getRow(db)));
  }

  if (!input.collectionId || !input.photoId || !input.attemptId) throw new Fault(400, "unsplash_selection_required");
  const key = await secret(c, row, input.accessKey);
  await limit(c, [[`unsplash-publish:${actor}`, 8], ["unsplash-publish:site", 18]]);
  const { photo, download } = await checkPhoto(c, input.collectionId, input.photoId, key);
  const samePhoto = row.enabled && readLegacyPhoto(row.photo)?.id === photo.id && row.collection_id === input.collectionId;
  const claim = crypto.randomUUID();
  const now = Date.now();
  const [claimed] = await db.batch([
    [`UPDATE login_background SET claim=?,claim_until=? WHERE id=1 AND revision=? AND (claim IS NULL OR claim_until<=?)
      AND NOT EXISTS(SELECT 1 FROM login_background_attempts WHERE id=?)`, claim, now + 30_000, input.revision, now, input.attemptId],
    [`INSERT INTO login_background_attempts SELECT ?,? WHERE changes()=1`, input.attemptId, now],
    ["DELETE FROM login_background_attempts WHERE created_at<?", now - DAY],
  ]);
  if (!claimed) throw new Fault(409, "unsplash_revision_changed");
  try {
    if (!samePhoto) await fetchUnsplash(c, download, key, true);
    const publishedRevision = input.revision + 1;
    const [changed] = await db.batch([
      [`UPDATE login_background SET revision=revision+1,mode='unsplash',enabled=1,collection_id=?,secret=?,photo=?,photos=NULL,
        claim=NULL,claim_until=0 WHERE id=1 AND revision=? AND claim=?`, input.collectionId, encrypted, JSON.stringify(photo),
      input.revision, claim],
      [`INSERT INTO audit SELECT ?,?,?,?,? WHERE changes()=1`, crypto.randomUUID(), actor,
        "login_background_applied", photo.id, Date.now()],
      [`DELETE FROM login_background_collection_photos WHERE collection_id<>?
        AND EXISTS(SELECT 1 FROM login_background WHERE id=1 AND revision=? AND collection_id=? AND mode='unsplash' AND photos IS NULL)`,
        input.collectionId, publishedRevision, input.collectionId],
      [`DELETE FROM login_background_images
        WHERE EXISTS(SELECT 1 FROM login_background WHERE id=1 AND revision=? AND collection_id=? AND mode='unsplash' AND photos IS NULL)
        AND NOT EXISTS(SELECT 1 FROM login_background_collection_photos p WHERE p.image_id=login_background_images.id)`,
        publishedRevision, input.collectionId],
    ]);
    if (!changed) throw new Fault(409, "unsplash_revision_changed");
    return c.json(settings(await getRow(db)));
  } finally { await db.run("UPDATE login_background SET claim=NULL,claim_until=0 WHERE id=1 AND claim=?", claim); }
});
