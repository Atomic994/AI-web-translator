import { Hono } from "hono";
import { z } from "zod";
import type { LoginBackgroundSettings, LoginPhoto } from "../../shared/loginBackground.ts";
import { limit } from "./auth.ts";
import { DAY, Fault, json, type App, type Ctx } from "./common.ts";
import { first, type Database } from "./db/index.ts";
import { decryptSecret, encryptSecret } from "./security.ts";

const apiOrigin = "https://api.unsplash.com";
const cdnOrigin = "https://images.unsplash.com";
const creditOrigin = "https://unsplash.com";
const secretScope = "translator:login-background:unsplash:v1";
const perPage = 12;
const maxResponse = 768 * 1024;
const identifier = z.string().trim().regex(/^[A-Za-z0-9_-]{1,80}$/);
const keyInput = z.string().trim().regex(/^[A-Za-z0-9_-]{0,180}$/).optional();
const testInput = z.strictObject({ collectionId: identifier, accessKey: keyInput });
const saveInput = z.strictObject({ revision: z.number().int().nonnegative(), collectionId: z.union([z.literal(""), identifier]),
  enabled: z.boolean(), accessKey: keyInput, clearKey: z.boolean().optional(), photoId: identifier.optional(), attemptId: z.string().uuid().optional() });
const upstreamPhoto = z.object({ id: identifier, width: z.number().int().positive().max(100_000), height: z.number().int().positive().max(100_000),
  urls: z.object({ raw: z.string().max(1500) }),
  user: z.object({ name: z.string().trim().min(1).max(140), links: z.object({ html: z.string().max(500) }) }),
  links: z.object({ download_location: z.string().max(1500) }).optional() });
const publicPhoto = z.object({ id: identifier, imageUrl: z.string().max(1500), width: z.number().int().positive(),
  height: z.number().int().positive(), photographer: z.string().min(1).max(140), photographerUrl: z.string().max(600), unsplashUrl: z.string().max(600) });

type Row = { revision: number; enabled: number; collection_id: string; secret: string | null; photo: string | null };
async function getRow(db: Database): Promise<Row> {
  const row = await first<Row>(db, "SELECT revision,enabled,collection_id,secret,photo FROM login_background WHERE id=1");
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
function readPhoto(raw: string | null) {
  if (!raw) return undefined;
  try {
    const parsed = publicPhoto.parse(JSON.parse(raw));
    return exactUrl(parsed.imageUrl, cdnOrigin) && exactUrl(parsed.photographerUrl, creditOrigin)
      && exactUrl(parsed.unsplashUrl, creditOrigin) ? parsed : undefined;
  } catch { return undefined; }
}
function settings(row: Row): LoginBackgroundSettings {
  return { revision: row.revision, configured: !!row.secret, enabled: Boolean(row.enabled), collectionId: row.collection_id, photo: readPhoto(row.photo) };
}
export async function publishedLoginPhoto(db: Database): Promise<LoginPhoto | undefined> {
  const row = await first<{ photo: string | null }>(db, "SELECT photo FROM login_background WHERE id=1 AND enabled=1");
  return readPhoto(row?.photo ?? null);
}

function toPhoto(input: unknown) {
  const parsed = upstreamPhoto.safeParse(input);
  if (!parsed.success) return;
  const { id, width, height, urls, user } = parsed.data;
  const image = exactUrl(urls.raw, cdnOrigin);
  const photographer = exactUrl(user.links.html, creditOrigin);
  if (!image || !photographer || !/^\/@[\w.-]+\/?$/.test(photographer.pathname)) return;
  const ratio = width / height;
  if (width < 1200 || height < 1440 || ratio < 0.55 || ratio > 1.3) return;
  // The raw CDN endpoint stays hosted by Unsplash. Keep their tracking fields.
  for (const key of [...image.searchParams.keys()]) if (!['ixid', 'ixlib', 'auto', 'fm', 'fit', 'q'].includes(key)) image.searchParams.delete(key);
  photographer.search = "";
  return { id, width, height, imageUrl: image.href, photographer: user.name,
    photographerUrl: attribution(photographer), unsplashUrl: attribution(new URL(creditOrigin)) };
}

async function secret(c: Ctx, row: Row, replacement?: string) {
  if (replacement) return replacement;
  if (!row.secret) throw new Fault(400, "unsplash_key_required");
  try { return await decryptSecret(c.env.masterKey, secretScope, row.secret); }
  catch { throw new Fault(503, "unsplash_key_unavailable"); }
}

async function fetchUnsplash(c: Ctx, url: URL, key: string, download = false): Promise<unknown> {
  const signal = AbortSignal.timeout(6500);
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
      const decoder = new TextDecoder();
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        total += chunk.value.byteLength;
        if (total > maxResponse) throw new Fault(502, "unsplash_invalid_photo");
        text += decoder.decode(chunk.value, { stream: true });
      }
      return JSON.parse(text + decoder.decode());
    } finally { void reader.cancel().catch(() => {}); reader.releaseLock(); }
  } catch (error) {
    if (error instanceof Fault) throw error;
    if (signal.aborted) throw new Fault(502, "unsplash_timeout");
    if (error instanceof SyntaxError) throw new Fault(502, "unsplash_invalid_photo");
    throw new Fault(502, download ? "unsplash_download_failed" : "unsplash_unavailable");
  }
}

async function collection(c: Ctx, id: string, key: string) {
  const result = await fetchUnsplash(c, new URL(`/collections/${id}/photos?per_page=${perPage}`, apiOrigin), key);
  if (!Array.isArray(result)) throw new Fault(502, "unsplash_invalid_photo");
  const photos = result.slice(0, perPage).flatMap(item => {
    const photo = toPhoto(item);
    return photo ? [photo] : [];
  });
  return { photos, empty: result.length ? "unsplash_no_suitable_photos" : "unsplash_empty_collection" };
}

async function checkPhoto(c: Ctx, collectionId: string, photoId: string, key: string) {
  const { photos } = await collection(c, collectionId, key);
  if (!photos.some(photo => photo.id === photoId)) throw new Fault(400, "unsplash_photo_unavailable");
  const raw = await fetchUnsplash(c, new URL(`/photos/${photoId}`, apiOrigin), key);
  const parsed = upstreamPhoto.safeParse(raw);
  const photo = toPhoto(raw);
  const download = parsed.success && parsed.data.links && exactUrl(parsed.data.links.download_location, apiOrigin);
  if (!photo || photo.id !== photoId || !download || download.pathname !== `/photos/${photoId}/download`) {
    throw new Fault(502, "unsplash_invalid_photo");
  }
  return { photo, download };
}

export const loginBackground = new Hono<App>();
loginBackground.get("/", async c => c.json(settings(await getRow(c.env.db))));
loginBackground.post("/test", async c => {
  await limit(c, [[`unsplash-test:${c.get("user").id}`, 12], ["unsplash-test:site", 30]]);
  const input = await json(c, testInput, 4096);
  const key = await secret(c, await getRow(c.env.db), input.accessKey);
  return c.json(await collection(c, input.collectionId, key));
});
loginBackground.patch("/", async c => {
  const { db, masterKey } = c.env;
  const input = await json(c, saveInput, 4096);
  const row = await getRow(db);
  if (input.revision !== row.revision) throw new Fault(409, "unsplash_revision_changed");
  if (input.clearKey && (input.accessKey || input.enabled)) throw new Fault(400, "invalid_input");
  const actor = c.get("user").id;
  const encrypted = input.clearKey ? null : input.accessKey ? await encryptSecret(masterKey, secretScope, input.accessKey) : row.secret;
  if (!input.enabled) {
    const [changed] = await db.batch([
      [`UPDATE login_background SET revision=revision+1,enabled=0,collection_id=?,secret=?,photo=?,claim=NULL,claim_until=0
        WHERE id=1 AND revision=?`, input.collectionId, encrypted, input.clearKey || input.collectionId !== row.collection_id ? null : row.photo, input.revision],
      [`INSERT INTO audit SELECT ?,?,?,?,? WHERE changes()=1`, crypto.randomUUID(), actor,
        input.clearKey ? "login_background_key_removed" : "login_background_disabled", "login-background", Date.now()],
    ]);
    if (!changed) throw new Fault(409, "unsplash_revision_changed");
    return c.json(settings(await getRow(db)));
  }
  if (!input.collectionId || !input.photoId || !input.attemptId) throw new Fault(400, "unsplash_selection_required");
  const key = await secret(c, row, input.accessKey);
  await limit(c, [[`unsplash-publish:${actor}`, 8], ["unsplash-publish:site", 18]]);
  const { photo, download } = await checkPhoto(c, input.collectionId, input.photoId, key);
  const samePhoto = row.enabled && readPhoto(row.photo)?.id === photo.id && row.collection_id === input.collectionId;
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
    const [changed] = await db.batch([
      [`UPDATE login_background SET revision=revision+1,enabled=1,collection_id=?,secret=?,photo=?,claim=NULL,claim_until=0
        WHERE id=1 AND revision=? AND claim=?`, input.collectionId, encrypted, JSON.stringify(photo), input.revision, claim],
      [`INSERT INTO audit SELECT ?,?,?,?,? WHERE changes()=1`, crypto.randomUUID(), actor,
        "login_background_applied", photo.id, Date.now()],
    ]);
    if (!changed) throw new Fault(409, "unsplash_revision_changed");
    return c.json(settings(await getRow(db)));
  } finally { await db.run("UPDATE login_background SET claim=NULL,claim_until=0 WHERE id=1 AND claim=?", claim); }
});
