ALTER TABLE registrations ADD COLUMN referral_source TEXT
  CHECK (referral_source IS NULL OR length(trim(referral_source)) BETWEEN 1 AND 160);
