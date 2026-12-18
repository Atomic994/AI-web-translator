import { BUILTIN_UPSTREAM_ORIGINS, BUILTIN_UPSTREAM_ORIGIN_SET, isPublicHttpsOrigin } from "../../shared/upstreamOrigins.ts";
import { Fault } from "./common.ts";
import type { Database } from "./db/index.ts";

export interface TrustedOriginRow {
  id: string;
  origin: string;
  enabled: number;
  created_at: number;
  updated_at: number;
}

export function normalizeTrustedOrigin(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Fault(400, "invalid_trusted_origin");
  }
  if (!isPublicHttpsOrigin(url)) throw new Fault(400, "invalid_trusted_origin");
  return url.origin;
}

export function builtinTrustedOrigins() {
  return BUILTIN_UPSTREAM_ORIGINS.map(item => ({
    id: `builtin:${item.origin}`,
    origin: item.origin,
    label: item.label,
    enabled: true,
    builtin: true,
  }));
}

export function isBuiltinTrustedOrigin(origin: string) {
  return BUILTIN_UPSTREAM_ORIGIN_SET.has(origin);
}

export async function loadEnabledTrustedOrigins(db: Database) {
  const rows = await db.all<{ origin: string }>(
    "SELECT origin FROM trusted_origins WHERE enabled=1 ORDER BY origin,id LIMIT 1000",
  );
  const origins: string[] = [];
  for (const row of rows) {
    try {
      const url = new URL(row.origin);
      if (isPublicHttpsOrigin(url) && !origins.includes(url.origin)) origins.push(url.origin);
    } catch {
      // A malformed legacy row should not break all outbound requests.
    }
  }
  return origins;
}

export async function trustedOriginRows(db: Database) {
  return db.all<TrustedOriginRow>(
    "SELECT id,origin,enabled,created_at,updated_at FROM trusted_origins ORDER BY origin,id LIMIT 500",
  );
}
