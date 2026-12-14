-- Заменяем ограничение поля из 012, сохраняя исходные ответы и NULL.
ALTER TABLE registrations ADD COLUMN referral_source_expanded TEXT
  CHECK (referral_source_expanded IS NULL OR length(trim(referral_source_expanded)) BETWEEN 1 AND 200);
UPDATE registrations SET referral_source_expanded = referral_source WHERE referral_source IS NOT NULL;
ALTER TABLE registrations DROP COLUMN referral_source;
ALTER TABLE registrations RENAME COLUMN referral_source_expanded TO referral_source;

ALTER TABLE registrations ADD COLUMN ticket_key TEXT;
ALTER TABLE registrations ADD COLUMN event_title_snapshot TEXT;
ALTER TABLE registrations ADD COLUMN event_date_snapshot TEXT;
ALTER TABLE registrations ADD COLUMN start_time_snapshot TEXT;
ALTER TABLE registrations ADD COLUMN end_date_snapshot TEXT;
ALTER TABLE registrations ADD COLUMN end_time_snapshot TEXT;

UPDATE registrations SET ticket_key = lower(hex(randomblob(24))) WHERE ticket_key IS NULL;
CREATE UNIQUE INDEX registrations_ticket_key_idx ON registrations(ticket_key);

-- Старые сборки могут записывать регистрации после отката.
CREATE TRIGGER registrations_assign_ticket_key AFTER INSERT ON registrations
WHEN NEW.ticket_key IS NULL
BEGIN
  UPDATE registrations SET ticket_key = lower(hex(randomblob(24))) WHERE id = NEW.id;
END;
