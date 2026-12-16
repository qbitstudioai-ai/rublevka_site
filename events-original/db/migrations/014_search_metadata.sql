ALTER TABLE events ADD COLUMN seo_title TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN seo_description TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN seo_indexable INTEGER NOT NULL DEFAULT 1 CHECK (seo_indexable IN (0, 1));

ALTER TABLE app_settings ADD COLUMN seo_title TEXT NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN seo_description TEXT NOT NULL DEFAULT '';
ALTER TABLE app_settings ADD COLUMN seo_indexable INTEGER NOT NULL DEFAULT 1 CHECK (seo_indexable IN (0, 1));
