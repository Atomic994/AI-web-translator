ALTER TABLE history ADD COLUMN saved_automatically INTEGER NOT NULL DEFAULT 1 CHECK(saved_automatically IN (0,1));

CREATE TRIGGER registration_switch BEFORE INSERT ON invite_redemptions
WHEN (SELECT json_extract(value,'$.registration') FROM site_settings WHERE key='site')=0
BEGIN
  SELECT RAISE(ABORT,'registration_paused');
END;
