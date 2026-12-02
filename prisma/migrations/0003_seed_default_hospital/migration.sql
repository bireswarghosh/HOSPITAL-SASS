-- ============================================================
-- SEED: Default hospital + SaaS plans + assign existing data
-- Target: db_flinalords_new (PostgreSQL)
-- Runs once. Idempotent (checks existence).
-- ============================================================

DO $$
DECLARE
  v_hospital_id INTEGER;
  v_plan_id     INTEGER;
BEGIN

  -- 1) Default hospital (Lords Health Care, the legacy tenant's data owner)
  IF NOT EXISTS (SELECT 1 FROM hospital WHERE slug = 'lords-health-care') THEN
    INSERT INTO hospital (
      slug, hospital_name, hospital_email, hospital_type, phone, address, city, state, pin_code,
      status, is_verified, timezone
    ) VALUES (
      'lords-health-care',
      'LORDS HEALTH CARE (NURSING HOME)',
      'patientdesk@lordshealthcare.org',
      'private',
      '8272904444',
      '13/3, Circular 2nd Bye Lane, Kona Expressway, (Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.',
      'Howrah', 'West Bengal', '711102',
      'active', TRUE, 'Asia/Kolkata'
    ) RETURNING hospital_id INTO v_hospital_id;
    RAISE NOTICE 'Created default hospital id=%', v_hospital_id;
  ELSE
    SELECT hospital_id INTO v_hospital_id FROM hospital WHERE slug = 'lords-health-care';
    RAISE NOTICE 'Default hospital already exists id=%', v_hospital_id;
  END IF;

  -- 2) Default SaaS plans
  IF NOT EXISTS (SELECT 1 FROM plan WHERE code = 'starter') THEN
    INSERT INTO plan (name, code, description, price_monthly, price_yearly, currency, feature_json, limits_json, is_active)
    VALUES ('Starter', 'starter', 'Small clinic / nursing home', 4999, 49990, 'INR',
      '{"modules":["opd","diagnostic","masters"],"whatsapp":false,"ai":false,"ambulance":false,"app_booking":false}',
      '{"max_users":3,"max_beds":10,"max_doctors":5}', TRUE);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM plan WHERE code = 'growth') THEN
    INSERT INTO plan (name, code, description, price_monthly, price_yearly, currency, feature_json, limits_json, is_active)
    VALUES ('Growth', 'growth', 'Full hospital modules', 12999, 129990, 'INR',
      '{"modules":["opd","ipd","ot","diagnostic","masters","pharmacy"],"whatsapp":true,"ai":true,"ambulance":true,"app_booking":true}',
      '{"max_users":15,"max_beds":100,"max_doctors":30}', TRUE);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM plan WHERE code = 'enterprise') THEN
    INSERT INTO plan (name, code, description, price_monthly, price_yearly, currency, feature_json, limits_json, is_active)
    VALUES ('Enterprise', 'enterprise', 'Multi-branch / large hospital', 29999, 299990, 'INR',
      '{"modules":["opd","ipd","ot","diagnostic","masters","pharmacy","inventory","emr","ivf","diet"],"whatsapp":true,"ai":true,"ambulance":true,"app_booking":true,"dedicated":true}',
      '{"max_users":999,"max_beds":999,"max_doctors":999}', TRUE);
  END IF;

  -- 3) Active subscription for default hospital (Growth)
  SELECT plan_id INTO v_plan_id FROM plan WHERE code = 'growth';
  IF NOT EXISTS (SELECT 1 FROM subscription WHERE hospital_id = v_hospital_id AND plan_id = v_plan_id) THEN
    INSERT INTO subscription (hospital_id, plan_id, status, start_at, current_period_start, current_period_end, auto_renew)
    VALUES (v_hospital_id, v_plan_id, 'active', NOW(), NOW(), NOW() + INTERVAL '1 year', TRUE);
  END IF;

  -- 4) Assign ALL existing legacy rows to default hospital
  UPDATE patientregistration SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE case01            SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE casedtl01         SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE case_bill_dtl     SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE case_test_data    SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE caseservicedtl    SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE admition          SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE admitionbed       SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE admitionotherscharg SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE bedmaster         SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE bedoccustatus     SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE doctormaster      SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE doctorvisit       SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE doctorvisitdt     SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE doctorvisitrate   SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE otmaster          SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE otslot            SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE otitem            SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE otbill            SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE otbilldtl         SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE booking01         SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE bookingdtl01      SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE outdoorbillmst    SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE outdoorbilldtl    SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE outdoorothercharge SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE moneyreceipt01    SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE moneyreceipt      SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE opdmoneyreceipt   SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE indoormoneyreecipt SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE fb                SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE fbdtl             SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE finalbill         SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE finalbillalldtl   SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE finalbillbeddtl   SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE finalbilldisc     SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE finalbilldtl      SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE finalbillitmdtl   SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE patientvisit      SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE dpackage          SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE dpackageprofiletest SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE test              SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE testgroup         SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE testgroupdtl      SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE testparameter     SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE formula           SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE bloodformat       SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE lab               SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  UPDATE labno             SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  RAISE NOTICE 'Assigned all existing rows to hospital id=%', v_hospital_id;

  -- 5) Map legacy admin users to hospital_user
  INSERT INTO hospital_user (hospital_id, user_id, role, is_active)
  SELECT v_hospital_id, UserId, 'hospital_admin', TRUE
  FROM authentication
  WHERE UserId IS NOT NULL
  ON CONFLICT (hospital_id, user_id) DO NOTHING;

END $$;