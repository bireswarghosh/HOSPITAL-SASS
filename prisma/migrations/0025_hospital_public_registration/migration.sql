-- ============================================================
-- Public hospital registration (shareable /hospital-registration link)
--
-- New hospitals requested through the public form land in `hospital`
-- with status='pending', so they show up directly in the super-admin
-- registry at /saas-admin/hospitals for Approve / Suspend.
--
-- New nullable columns keep the registrant's own contact separate from
-- the hospital's official email/phone, plus where the row came from.
--
-- Idempotent (every step checks existence first).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital' AND column_name = 'contact_name') THEN
    ALTER TABLE hospital ADD COLUMN contact_name VARCHAR(255);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital' AND column_name = 'contact_email') THEN
    ALTER TABLE hospital ADD COLUMN contact_email VARCHAR(255);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital' AND column_name = 'contact_phone') THEN
    ALTER TABLE hospital ADD COLUMN contact_phone VARCHAR(20);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital' AND column_name = 'registration_notes') THEN
    ALTER TABLE hospital ADD COLUMN registration_notes VARCHAR(1000);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital' AND column_name = 'registration_source') THEN
    ALTER TABLE hospital ADD COLUMN registration_source VARCHAR(30) NOT NULL DEFAULT 'console';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'idx_hospital_registration_source') THEN
    CREATE INDEX idx_hospital_registration_source ON hospital(registration_source, status);
  END IF;
END
$$;
