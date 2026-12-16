CREATE TABLE ocr_services_next (
  id TEXT PRIMARY KEY CHECK(id IN (
    'google','baidu','paddle','tencent','aliyun','textin','mathpix','azure','ocrspace','mistral','custom'
  )),
  secret TEXT,
  secret_secondary TEXT,
  endpoint TEXT,
  model TEXT,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
  user_scope TEXT NOT NULL DEFAULT 'all' CHECK(user_scope IN ('all','admin')),
  batch_pages INTEGER NOT NULL DEFAULT 2 CHECK(batch_pages BETWEEN 1 AND 4),
  daily_pages INTEGER NOT NULL DEFAULT 20 CHECK(daily_pages BETWEEN 1 AND 1000),
  ai_batch_pages INTEGER NOT NULL DEFAULT 2 CHECK(ai_batch_pages BETWEEN 1 AND 4),
  ai_daily_pages INTEGER NOT NULL DEFAULT 100 CHECK(ai_daily_pages BETWEEN 1 AND 1000),
  strategy TEXT NOT NULL DEFAULT 'fallback' CHECK(strategy IN ('api_only','fallback','collab')),
  last_test_at INTEGER,
  last_test_ok INTEGER,
  updated_at INTEGER NOT NULL
);
INSERT INTO ocr_services_next
  (id,secret,secret_secondary,endpoint,model,enabled,active,user_scope,batch_pages,daily_pages,
    ai_batch_pages,ai_daily_pages,strategy,last_test_at,last_test_ok,updated_at)
SELECT id,secret,NULL,endpoint,NULL,enabled,active,user_scope,batch_pages,daily_pages,
    ai_batch_pages,ai_daily_pages,strategy,last_test_at,last_test_ok,updated_at
FROM ocr_services;
INSERT OR IGNORE INTO ocr_services_next(id,updated_at) VALUES
  ('tencent',0),('aliyun',0),('textin',0),('mathpix',0),('custom',0);
DROP TABLE ocr_services;
ALTER TABLE ocr_services_next RENAME TO ocr_services;

CREATE TABLE ocr_requests_next (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN (
    'baidu','google','paddle','tencent','aliyun','textin','mathpix','azure','ocrspace','mistral','custom','ai'
  )),
  model_id TEXT,
  day INTEGER NOT NULL,
  pages INTEGER NOT NULL CHECK(pages BETWEEN 1 AND 4),
  status TEXT NOT NULL CHECK(status IN ('running','done','partial','error')),
  started_at INTEGER NOT NULL,
  completed_at INTEGER
);
INSERT INTO ocr_requests_next
  (id,user_id,provider,model_id,day,pages,status,started_at,completed_at)
SELECT id,user_id,provider,model_id,day,pages,status,started_at,completed_at
FROM ocr_requests;
DROP TABLE ocr_requests;
ALTER TABLE ocr_requests_next RENAME TO ocr_requests;
CREATE INDEX ocr_requests_user_day ON ocr_requests(user_id,day,provider);
CREATE INDEX ocr_requests_started ON ocr_requests(started_at);
