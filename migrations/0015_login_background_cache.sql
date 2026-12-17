ALTER TABLE login_background ADD COLUMN mode TEXT NOT NULL DEFAULT 'local'
  CHECK(mode IN ('local','custom','unsplash'));
ALTER TABLE login_background ADD COLUMN photos TEXT;
UPDATE login_background SET mode=CASE WHEN enabled=1 THEN 'unsplash' ELSE 'local' END;

CREATE TABLE login_background_images (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL CHECK(mime='image/webp'),
  width INTEGER NOT NULL CHECK(width BETWEEN 1200 AND 100000),
  height INTEGER NOT NULL CHECK(height BETWEEN 1440 AND 100000),
  bytes BLOB NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE login_background_collection_photos (
  collection_id TEXT NOT NULL,
  photo_id TEXT NOT NULL,
  image_id TEXT NOT NULL REFERENCES login_background_images(id) ON DELETE CASCADE,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  photographer TEXT NOT NULL,
  photographer_url TEXT NOT NULL,
  unsplash_url TEXT NOT NULL,
  cached_at INTEGER NOT NULL,
  PRIMARY KEY(collection_id,photo_id)
);

CREATE INDEX login_background_collection_images ON login_background_collection_photos(image_id);
