ALTER TABLE users ADD COLUMN admin_setup INTEGER NOT NULL DEFAULT 0 CHECK(admin_setup IN (0,1,2));
ALTER TABLE users ADD COLUMN initial_password TEXT;
