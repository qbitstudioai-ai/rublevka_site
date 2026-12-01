ALTER TABLE events ADD COLUMN assistant_knowledge TEXT NOT NULL DEFAULT ''
  CHECK (length(assistant_knowledge) <= 20000);
