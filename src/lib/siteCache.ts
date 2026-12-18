import type { PublicSite } from "../../shared/loginBackground";

export const SITE_CACHE_KEY = "translator.public-site.v1";
const MAX_AGE_MS = 5 * 60_000;

function publicSite(site: PublicSite): PublicSite {
  return {
    name: site.name,
    registration: site.registration,
    ...(site.loginPhoto ? { loginPhoto: site.loginPhoto } : {}),
    ...(site.loginPhotos ? { loginPhotos: site.loginPhotos } : {}),
  };
}

export function readCachedSite(now = Date.now()): PublicSite | undefined {
  try {
    const raw = sessionStorage.getItem(SITE_CACHE_KEY);
    if (!raw) return;
    const cached = JSON.parse(raw) as { savedAt?: unknown; site?: Partial<PublicSite> };
    if (typeof cached.savedAt !== "number" || now - cached.savedAt > MAX_AGE_MS ||
      !cached.site || typeof cached.site.name !== "string" || typeof cached.site.registration !== "boolean") return;
    return cached.site as PublicSite;
  } catch {
    return;
  }
}

export function writeCachedSite(site: PublicSite, now = Date.now()) {
  try {
    sessionStorage.setItem(SITE_CACHE_KEY, JSON.stringify({ savedAt: now, site: publicSite(site) }));
  } catch {
    // Storage may be unavailable or full; the public site still loads from the API.
  }
}
