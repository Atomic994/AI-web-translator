CREATE TABLE login_background (
  id INTEGER PRIMARY KEY CHECK(id=1),
  revision INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  collection_id TEXT NOT NULL DEFAULT '',
  secret TEXT,
  photo TEXT,
  claim TEXT,
  claim_until INTEGER NOT NULL DEFAULT 0
);
INSERT INTO login_background (id) VALUES (1);

CREATE TABLE login_background_attempts (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
