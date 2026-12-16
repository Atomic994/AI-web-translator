CREATE TABLE ocr_services (
  id TEXT PRIMARY KEY CHECK(id IN ('baidu')),
  secret TEXT,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  user_scope TEXT NOT NULL DEFAULT 'all' CHECK(user_scope IN ('all','admin')),
  batch_pages INTEGER NOT NULL DEFAULT 2 CHECK(batch_pages BETWEEN 1 AND 4),
  daily_pages INTEGER NOT NULL DEFAULT 20 CHECK(daily_pages BETWEEN 1 AND 1000),
  ai_batch_pages INTEGER NOT NULL DEFAULT 2 CHECK(ai_batch_pages BETWEEN 1 AND 4),
  ai_daily_pages INTEGER NOT NULL DEFAULT 100 CHECK(ai_daily_pages BETWEEN 1 AND 1000),
  last_test_at INTEGER,
  last_test_ok INTEGER,
  updated_at INTEGER NOT NULL
);
INSERT INTO ocr_services(id,updated_at) VALUES ('baidu',0);

CREATE TABLE ocr_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('baidu','ai')),
  model_id TEXT,
  day INTEGER NOT NULL,
  pages INTEGER NOT NULL CHECK(pages BETWEEN 1 AND 4),
  status TEXT NOT NULL CHECK(status IN ('running','done','partial','error')),
  started_at INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE INDEX ocr_requests_user_day ON ocr_requests(user_id,day,provider);
CREATE INDEX ocr_requests_started ON ocr_requests(started_at);
