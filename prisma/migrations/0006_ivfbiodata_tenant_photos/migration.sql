-- ============================================================
-- IVF Biodata Master: tenancy column + photo columns
-- Target: db_flinalords_new (PostgreSQL)
--
-- `ivfbiodata` was missed by 0002/0003, so unlike every other master it had no
-- hospital_id. Nothing could be filtered per tenant, which meant one shared
-- row set across the whole instance. The legacy page also collects a husband
-- and a wife photo, but the table never had a column to put them in, so both
-- uploads were silently discarded.
--
-- Idempotent (every step checks existence first).
-- ============================================================

DO $$
DECLARE
  v_hospital_id INTEGER;
  t             TEXT;
BEGIN
  SELECT hospital_id INTO v_hospital_id FROM hospital WHERE slug = 'lords-health-care';

  IF v_hospital_id IS NULL THEN
    RAISE EXCEPTION 'Default hospital lords-health-care not found - run 0003 first';
  END IF;

  -- 1) hospital_id, same shape as 0002
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='ivfbiodata' AND column_name='hospital_id'
  ) THEN
    ALTER TABLE ivfbiodata ADD COLUMN hospital_id INTEGER REFERENCES hospital(hospital_id);
    RAISE NOTICE 'Added hospital_id to ivfbiodata';
  ELSE
    RAISE NOTICE 'hospital_id already present on ivfbiodata';
  END IF;

  -- 2) Photo columns. TEXT: these hold the stored filename, not the image
  --    bytes, so the size is bounded by the filesystem rather than the row.
  FOREACH t IN ARRAY ARRAY['HusbandPhoto','WifePhoto'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema='public' AND table_name='ivfbiodata' AND column_name=t
    ) THEN
      EXECUTE format('ALTER TABLE ivfbiodata ADD COLUMN %I TEXT', t);
      RAISE NOTICE 'Added % to ivfbiodata', t;
    ELSE
      RAISE NOTICE '% already present on ivfbiodata', t;
    END IF;
  END LOOP;

  -- 3) Assign pre-existing rows to the default tenant
  UPDATE ivfbiodata SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  RAISE NOTICE 'Assigned existing ivfbiodata rows to hospital id=%', v_hospital_id;

END $$;

CREATE INDEX IF NOT EXISTS idx_ivfbiodata_hospital ON ivfbiodata(hospital_id);
-- IVFNo is the operator-facing "Registration No" and is what the list shows and
-- what the advanced search filters on. Deliberately NOT unique: the one
-- pre-existing row stores an empty string, so a unique index would fail on it.
-- Uniqueness per tenant is enforced in the API instead, which can report the
-- clash to the user.
CREATE INDEX IF NOT EXISTS idx_ivfbiodata_ivfno ON ivfbiodata(hospital_id, "IVFNo");

-- Internal key generator. The legacy router built IVFId as `IVF${Date.now()}`,
-- which can collide inside a single millisecond and leaves the ids unordered.
-- The API now composes IVF<YY><6-digit sequence><4 hex> - human-readable,
-- chronological, and unique. VarChar(20) has room to spare.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_sequences WHERE schemaname='public' AND sequencename='ivfbiodata_ivfid_seq') THEN
    CREATE SEQUENCE ivfbiodata_ivfid_seq START 1;
    RAISE NOTICE 'Created sequence ivfbiodata_ivfid_seq';
  END IF;
END $$;

