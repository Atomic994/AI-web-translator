CREATE TABLE extension_pairings (
  id TEXT PRIMARY KEY,
  origin TEXT NOT NULL,
  proof_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  redeemed_device TEXT UNIQUE
);
CREATE INDEX extension_pairings_expiry ON extension_pairings(expires_at);

CREATE TABLE extension_devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  origin TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX extension_devices_user ON extension_devices(user_id, expires_at);
CREATE INDEX extension_devices_expiry ON extension_devices(expires_at);
