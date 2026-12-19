CREATE TABLE speech_services (
  id TEXT PRIMARY KEY,
  revision TEXT NOT NULL,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  model TEXT NOT NULL,
  destination TEXT NOT NULL,
  processor TEXT NOT NULL,
  options TEXT NOT NULL,
  secret TEXT,
  secret_secondary TEXT,
  tested_at INTEGER
);

CREATE TABLE speech_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  active_id TEXT REFERENCES speech_services(id),
  activation TEXT NOT NULL
);

INSERT INTO speech_settings (id, active_id, activation) VALUES (1, NULL, '');

CREATE TABLE speech_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL,
  lease_until INTEGER NOT NULL
);

CREATE INDEX speech_attempts_user_time ON speech_attempts (user_id, started_at);
CREATE INDEX speech_attempts_lease ON speech_attempts (lease_until);
CREATE INDEX speech_attempts_time ON speech_attempts (started_at);
