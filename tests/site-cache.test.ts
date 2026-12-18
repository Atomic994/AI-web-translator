import assert from "node:assert/strict";
import { test } from "node:test";
import { readCachedSite, SITE_CACHE_KEY, writeCachedSite } from "../src/lib/siteCache.ts";
import type { PublicSite } from "../shared/loginBackground.ts";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    values,
    storage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    },
  };
}

test("public site cache stores only public fields and expires after five minutes", () => {
  const { values, storage } = memoryStorage();
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: storage });
  try {
    const site = {
      name: "Private-safe site",
      registration: true,
      loginPhotos: [{ id: "photo", imageUrl: "/photo.webp", width: 1200, height: 800 }],
      secret: "must not be stored",
    } as unknown as PublicSite;
    const savedAt = 1_000_000;
    writeCachedSite(site, savedAt);
    const raw = JSON.parse(values.get(SITE_CACHE_KEY)!);
    assert.equal(raw.savedAt, savedAt);
    assert.deepEqual(raw.site, {
      name: "Private-safe site",
      registration: true,
      loginPhotos: [{ id: "photo", imageUrl: "/photo.webp", width: 1200, height: 800 }],
    });
    assert.deepEqual(readCachedSite(savedAt + 299_000), {
      name: "Private-safe site",
      registration: true,
      loginPhotos: [{ id: "photo", imageUrl: "/photo.webp", width: 1200, height: 800 }],
    });
    assert.equal(readCachedSite(savedAt + 300_001), undefined);

    values.set(SITE_CACHE_KEY, "{");
    assert.equal(readCachedSite(savedAt), undefined);
    values.set(SITE_CACHE_KEY, JSON.stringify({ savedAt, site: { name: 42 } }));
    assert.equal(readCachedSite(savedAt), undefined);
  } finally {
    delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  }
});

test("public site cache ignores unavailable storage", () => {
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem() { throw new Error("blocked"); },
      setItem() { throw new Error("blocked"); },
    },
  });
  try {
    assert.doesNotThrow(() => writeCachedSite({ name: "Site", registration: false }));
    assert.equal(readCachedSite(), undefined);
  } finally {
    delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  }
});
