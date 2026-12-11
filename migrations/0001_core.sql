CREATE TABLE users (
  id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','user')),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  created_at INTEGER NOT NULL, last_login_at INTEGER,
  request_limit INTEGER, char_limit INTEGER, concurrent_limit INTEGER
);
CREATE TRIGGER protect_last_admin BEFORE UPDATE OF role, enabled ON users
WHEN OLD.role='admin' AND OLD.enabled=1 AND (NEW.role!='admin' OR NEW.enabled=0)
AND NOT EXISTS(SELECT 1 FROM users WHERE role='admin' AND enabled=1 AND id!=OLD.id)
BEGIN
  SELECT RAISE(ABORT,'last_admin');
END;
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE invites (
  id TEXT PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE, prefix TEXT NOT NULL,
  max_uses INTEGER NOT NULL CHECK(max_uses>0), used_count INTEGER NOT NULL DEFAULT 0 CHECK(used_count BETWEEN 0 AND max_uses),
  expires_at INTEGER NOT NULL, revoked_at INTEGER, created_by TEXT NOT NULL REFERENCES users(id),
  note TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE invite_redemptions (
  invite_id TEXT NOT NULL REFERENCES invites(id), user_id TEXT PRIMARY KEY REFERENCES users(id),
  redeemed_at INTEGER NOT NULL
);
CREATE INDEX redemptions_invite ON invite_redemptions(invite_id);
CREATE TRIGGER consume_invite BEFORE INSERT ON invite_redemptions
BEGIN
  UPDATE invites SET used_count=used_count+1
  WHERE id=NEW.invite_id AND expires_at>NEW.redeemed_at AND revoked_at IS NULL AND used_count<max_uses;
  SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'invite_unavailable') END;
END;
CREATE TABLE reset_tokens (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL, used_at INTEGER
);
CREATE TRIGGER consume_reset BEFORE UPDATE OF used_at ON reset_tokens
WHEN OLD.used_at IS NOT NULL OR NEW.used_at>=OLD.expires_at
BEGIN
  SELECT RAISE(ABORT,'reset_unavailable');
END;
CREATE TABLE rate_limits (
  bucket TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, count INTEGER NOT NULL
);
CREATE TABLE site_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, value TEXT NOT NULL
);
CREATE TABLE providers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, protocol TEXT NOT NULL CHECK(protocol IN
    ('openai_completions','openai_responses','anthropic_messages','google_gemini_content')),
  base_url TEXT NOT NULL, secret TEXT, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
  timeout_ms INTEGER NOT NULL CHECK(timeout_ms BETWEEN 1000 AND 180000), last_test_at INTEGER, last_test_ok INTEGER
);
CREATE TABLE models (
  id TEXT PRIMARY KEY, provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  upstream_model TEXT NOT NULL, display_name TEXT NOT NULL, enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
  is_public INTEGER NOT NULL CHECK(is_public IN (0,1)), sort_order INTEGER NOT NULL,
  max_input INTEGER NOT NULL CHECK(max_input>0), max_output INTEGER NOT NULL CHECK(max_output>0),
  capabilities TEXT NOT NULL, UNIQUE(provider_id,upstream_model)
);
CREATE TABLE translation_requests (
  user_id TEXT NOT NULL REFERENCES users(id), request_id TEXT NOT NULL,
  model_id TEXT NOT NULL, started_at INTEGER NOT NULL, lease_until INTEGER NOT NULL, day INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('running','done','error','cancelled','truncated')),
  input_chars INTEGER NOT NULL, output_chars INTEGER, input_tokens INTEGER, output_tokens INTEGER,
  ttft_ms INTEGER, elapsed_ms INTEGER, PRIMARY KEY(user_id,request_id)
);
CREATE INDEX requests_lease ON translation_requests(status,lease_until,user_id);
CREATE INDEX requests_day ON translation_requests(day);
CREATE INDEX requests_user_day ON translation_requests(user_id,day);
CREATE TABLE usage_daily (
  day INTEGER NOT NULL, scope TEXT NOT NULL, requests INTEGER NOT NULL, chars INTEGER NOT NULL,
  PRIMARY KEY(day,scope)
);
CREATE TABLE history (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, request_id TEXT NOT NULL,
  source_text TEXT NOT NULL, output_text TEXT NOT NULL, source_language TEXT NOT NULL,
  detected_language TEXT, target_language TEXT NOT NULL, model_id TEXT NOT NULL, model_name TEXT NOT NULL,
  action_id TEXT NOT NULL, domain_id TEXT NOT NULL, favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0,1)),
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  UNIQUE(user_id,request_id), FOREIGN KEY(user_id,request_id) REFERENCES translation_requests(user_id,request_id)
);
CREATE INDEX history_user_time ON history(user_id,created_at DESC,id DESC);
CREATE INDEX history_expiry ON history(favorite,expires_at);
CREATE TABLE audit (
  id TEXT PRIMARY KEY, actor_id TEXT REFERENCES users(id), event TEXT NOT NULL, target TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX audit_time ON audit(created_at DESC);
CREATE TABLE domains (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, instruction TEXT NOT NULL
);
INSERT INTO domains VALUES
  ('general','General','Use a natural register appropriate to the original.'),
  ('medical','Medical','Preserve clinical distinctions, doses, warnings and regulatory terminology.'),
  ('finance','Finance','Preserve figures, currencies, ratios and accounting terminology.'),
  ('education','Education','Use language appropriate to the original educational level and audience.'),
  ('legal','Legal','Preserve obligations, definitions, jurisdiction references and numbering.'),
  ('it','IT','Preserve code, placeholders, command names and technical identifiers.'),
  ('commerce','E-commerce','Localize naturally and preserve SKUs, brands, measurements and claims.');
