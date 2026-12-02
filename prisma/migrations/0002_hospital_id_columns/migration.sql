-- ============================================================
-- Add hospital_id tenancy columns to CORE business tables (Phase 1)
-- Target: db_flinalords_new (PostgreSQL)
-- So those are nullable first so existing data is seeded to default hospital
-- ============================================================

DO $$
DECLARE
  t TEXT;
  core_tables TEXT[] := ARRAY[
    'patientregistration',
    'case01', 'casedtl01', 'case_bill_dtl', 'case_test_data', 'caseservicedtl',
    'admition', 'admitionbed', 'admitionotherscharg',
    'bedmaster', 'bedoccustatus',
    'doctormaster', 'doctorvisit', 'doctorvisitdt', 'doctorvisitrate',
    'otmaster', 'otslot', 'otitem', 'otbill', 'otbilldtl',
    'booking01', 'bookingdtl01', 'outdoorbillmst', 'outdoorbilldtl', 'outdoorothercharge',
    'moneyreceipt01', 'moneyreceipt', 'opdmoneyreceipt', 'indoormoneyreecipt', 'fb', 'fbdtl',
    'finalbill', 'finalbillalldtl', 'finalbillbeddtl', 'finalbilldisc', 'finalbilldtl', 'finalbillitmdtl',
    'patientvisit', 'dpackage', 'dpackageprofiletest', 'test', 'testgroup', 'testgroupdtl',
    'testparameter', 'formula', 'bloodformat', 'lab', 'labno'
  ];
BEGIN
  FOREACH t IN ARRAY core_tables LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name=t) THEN
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=t AND column_name='hospital_id') THEN
        EXECUTE format('ALTER TABLE %I ADD COLUMN hospital_id INTEGER REFERENCES hospital(hospital_id)', t);
        RAISE NOTICE 'Added hospital_id to %', t;
      ELSE
        RAISE NOTICE 'hospital_id already present in %', t;
      END IF;
    ELSE
      RAISE NOTICE 'TABLE SKIPPED (not found): %', t;
    END IF;
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS idx_patientregistration_hospital ON patientregistration(hospital_id);
CREATE INDEX IF NOT EXISTS idx_case01_hospital ON case01(hospital_id);
CREATE INDEX IF NOT EXISTS idx_casedtl01_hospital ON casedtl01(hospital_id);
CREATE INDEX IF NOT EXISTS idx_admition_hospital ON admition(hospital_id);
CREATE INDEX IF NOT EXISTS idx_moneyreceipt01_hospital ON moneyreceipt01(hospital_id);
CREATE INDEX IF NOT EXISTS idx_fb_hospital ON fb(hospital_id);