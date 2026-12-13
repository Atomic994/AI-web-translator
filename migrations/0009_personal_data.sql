ALTER TABLE history RENAME TO history_before_personal_data;
CREATE TABLE history (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), request_id TEXT NOT NULL,
  source_text TEXT NOT NULL, output_text TEXT NOT NULL, source_language TEXT NOT NULL,
  detected_language TEXT, target_language TEXT NOT NULL, model_id TEXT NOT NULL, model_name TEXT NOT NULL,
  action_id TEXT NOT NULL, domain_id TEXT NOT NULL, favorite INTEGER NOT NULL DEFAULT 0 CHECK(favorite IN (0,1)),
  created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
  action_version INTEGER NOT NULL DEFAULT 1, domain_version INTEGER NOT NULL DEFAULT 1,
  format TEXT NOT NULL DEFAULT 'text' CHECK(format IN ('text','markdown')),
  saved_automatically INTEGER NOT NULL DEFAULT 1 CHECK(saved_automatically IN (0,1)),
  action_name TEXT, import_hash TEXT,
  UNIQUE(user_id,request_id), UNIQUE(user_id,import_hash)
);
INSERT INTO history(id,user_id,request_id,source_text,output_text,source_language,detected_language,target_language,
  model_id,model_name,action_id,domain_id,favorite,created_at,expires_at,action_version,domain_version,format,saved_automatically)
SELECT id,user_id,request_id,source_text,output_text,source_language,detected_language,target_language,
  model_id,model_name,action_id,domain_id,favorite,created_at,expires_at,action_version,domain_version,format,saved_automatically
FROM history_before_personal_data;
DROP TABLE history_before_personal_data;
CREATE INDEX history_user_time ON history(user_id,created_at DESC,id DESC);
CREATE INDEX history_expiry ON history(favorite,expires_at);
