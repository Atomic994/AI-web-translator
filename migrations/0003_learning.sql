CREATE TABLE actions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  instruction TEXT NOT NULL,
  format TEXT NOT NULL CHECK(format IN ('text','markdown')),
  model_id TEXT REFERENCES models(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL,
  pinned INTEGER NOT NULL CHECK(pinned IN (0,1)),
  version INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);
CREATE INDEX actions_user ON actions(user_id,pinned,sort_order,name);
CREATE TABLE vocabulary (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  word_normalized TEXT NOT NULL,
  word TEXT NOT NULL,
  source_lang TEXT NOT NULL,
  meaning_lang TEXT NOT NULL,
  definition TEXT NOT NULL,
  phonetic TEXT NOT NULL,
  examples TEXT NOT NULL,
  context TEXT NOT NULL,
  review_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id,word_normalized,source_lang)
);
CREATE INDEX vocabulary_user ON vocabulary(user_id,updated_at DESC);
CREATE TABLE glossary (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_lang TEXT NOT NULL,
  target_lang TEXT NOT NULL,
  source_term TEXT NOT NULL,
  normalized_term TEXT NOT NULL,
  target_term TEXT NOT NULL,
  case_sensitive INTEGER NOT NULL CHECK(case_sensitive IN (0,1)),
  UNIQUE(user_id,source_lang,target_lang,normalized_term,case_sensitive)
);
CREATE INDEX glossary_pair ON glossary(user_id,source_lang,target_lang);
ALTER TABLE domains ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE history ADD COLUMN action_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE history ADD COLUMN domain_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE history ADD COLUMN format TEXT NOT NULL DEFAULT 'text' CHECK(format IN ('text','markdown'));
