ALTER TABLE events ADD COLUMN hero_gallery TEXT NOT NULL DEFAULT '[]'
  CHECK (json_valid(hero_gallery) AND json_type(hero_gallery) = 'array');
