CREATE TABLE trusted_origins (
  id TEXT PRIMARY KEY,
  origin TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX trusted_origins_enabled ON trusted_origins(enabled,origin);
