ALTER TABLE users ADD COLUMN last_login_ip TEXT;

CREATE TABLE login_attempts (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  ip TEXT NOT NULL,
  success INTEGER NOT NULL CHECK(success IN (0,1)),
  created_at INTEGER NOT NULL
);
CREATE INDEX login_attempts_time ON login_attempts(created_at DESC);
CREATE INDEX login_attempts_ip_time ON login_attempts(ip, created_at DESC);

CREATE TABLE login_locks (
  scope TEXT NOT NULL CHECK(scope IN ('ip','account')),
  subject TEXT NOT NULL,
  failures INTEGER NOT NULL,
  window_started_at INTEGER NOT NULL,
  locked_until INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(scope, subject)
);
CREATE INDEX login_locks_updated ON login_locks(updated_at);
