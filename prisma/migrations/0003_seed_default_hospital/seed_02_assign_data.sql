-- Seed: assign ALL existing legacy rows to default hospital (dynamic id)
-- Runs inside DO block; any error rolls back internally (blocks run sequentially).

DO $$
DECLARE
  h_id INTEGER;
  t TEXT;
  core_tables TEXT[] := ARRAY[
    'patientregistration','case01','casedtl01','case_bill_dtl','case_test_data','caseservicedtl',
    'admition','admitionbed','admitionotherscharg',
    'bedmaster','bedoccustatus',
    'doctormaster','doctorvisit','doctorvisitdt','doctorvisitrate',
    'otmaster','otslot','otitem','otbill','otbilldtl',
    'booking01','bookingdtl01','outdoorbillmst','outdoorbilldtl','outdoorothercharge',
    'moneyreceipt01','moneyreceipt','opdmoneyreceipt','indoormoneyreecipt','fb','fbdtl',
    'finalbill','finalbillalldtl','finalbillbeddtl','finalbilldisc','finalbilldtl','finalbillitmdtl',
    'patientvisit','dpackage','dpackageprofiletest','test','testgroup','testgroupdtl',
    'testparameter','formula','bloodformat','lab','labno'
  ];
BEGIN
  SELECT hospital_id INTO h_id FROM hospital WHERE slug = 'lords-health-care';
  IF h_id IS NULL THEN
    RAISE EXCEPTION 'default hospital not found';
  END IF;

  FOREACH t IN ARRAY core_tables LOOP
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_schema='public' AND table_name=t AND column_name='hospital_id') THEN
      EXECUTE format('UPDATE %I SET hospital_id = %s WHERE hospital_id IS NULL', t, h_id);
    END IF;
  END LOOP;

  INSERT INTO hospital_user (hospital_id, user_id, role, is_active)
  SELECT h_id, "UserId", 'hospital_admin', TRUE FROM authentication
  WHERE "UserId" IS NOT NULL
  ON CONFLICT (hospital_id, user_id) DO NOTHING;

  RAISE NOTICE 'Assigned all rows to hospital id=%', h_id;
END $$;