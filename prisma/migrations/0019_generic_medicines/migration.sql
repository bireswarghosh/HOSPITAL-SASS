-- ============================================================
-- Generic medicines master (generic_medicines)
--
-- The legacy Vite GenericMedicineManagement screen reads/writes this table
-- (`create_generic_medicines_table.sql` in the legacy backend), which was
-- never ported to PostgreSQL, so the Next.js screen had no backend. The
-- column shapes mirror the legacy MySQL definition.
--
-- Platform-wide master (no hospital_id), like the other booking-app
-- masters: every hospital team manages the same medicine list.
--
-- Idempotent (every step checks existence first).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'generic_medicines') THEN
    CREATE TABLE generic_medicines (
      id            SERIAL PRIMARY KEY,
      name          VARCHAR(255) NOT NULL,
      generic_name  VARCHAR(255) NOT NULL,
      manufacturer  VARCHAR(255),
      strength      VARCHAR(100),
      dosage_form   VARCHAR(100),
      price         DECIMAL(10, 2) DEFAULT 0.00,
      description   TEXT,
      is_active     BOOLEAN DEFAULT TRUE,
      created_at    TIMESTAMPTZ DEFAULT now(),
      updated_at    TIMESTAMPTZ DEFAULT now()
    );
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS generic_medicines_name_idx ON generic_medicines (name);
CREATE INDEX IF NOT EXISTS generic_medicines_generic_name_idx ON generic_medicines (generic_name);
CREATE INDEX IF NOT EXISTS generic_medicines_manufacturer_idx ON generic_medicines (manufacturer);
