-- Seed: default hospital + plans (plain statements so each commits independently)

-- 1) Default hospital
INSERT INTO hospital (slug, hospital_name, hospital_email, hospital_type, phone, address, city, state, pin_code, status, is_verified, timezone)
SELECT 'lords-health-care', 'LORDS HEALTH CARE (NURSING HOME)', 'patientdesk@lordshealthcare.org', 'private',
       '8272904444', '13/3, Circular 2nd Bye Lane, Kona Expressway, (Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.',
       'Howrah', 'West Bengal', '711102', 'active', TRUE, 'Asia/Kolkata'
WHERE NOT EXISTS (SELECT 1 FROM hospital WHERE slug = 'lords-health-care');

-- 2) Plans
INSERT INTO plan (name, code, description, price_monthly, price_yearly, currency, feature_json, limits_json, is_active)
SELECT 'Starter', 'starter', 'Small clinic / nursing home', 4999, 49990, 'INR',
       '{"modules":["opd","diagnostic","masters"],"whatsapp":false,"ai":false,"ambulance":false,"app_booking":false}',
       '{"max_users":3,"max_beds":10,"max_doctors":5}', TRUE
WHERE NOT EXISTS (SELECT 1 FROM plan WHERE code = 'starter');

INSERT INTO plan (name, code, description, price_monthly, price_yearly, currency, feature_json, limits_json, is_active)
SELECT 'Growth', 'growth', 'Full hospital modules', 12999, 129990, 'INR',
       '{"modules":["opd","ipd","ot","diagnostic","masters","pharmacy"],"whatsapp":true,"ai":true,"ambulance":true,"app_booking":true}',
       '{"max_users":15,"max_beds":100,"max_doctors":30}', TRUE
WHERE NOT EXISTS (SELECT 1 FROM plan WHERE code = 'growth');

INSERT INTO plan (name, code, description, price_monthly, price_yearly, currency, feature_json, limits_json, is_active)
SELECT 'Enterprise', 'enterprise', 'Multi-branch / large hospital', 29999, 299990, 'INR',
       '{"modules":["opd","ipd","ot","diagnostic","masters","pharmacy","inventory","emr","ivf","diet"],"whatsapp":true,"ai":true,"ambulance":true,"app_booking":true,"dedicated":true}',
       '{"max_users":999,"max_beds":999,"max_doctors":999}', TRUE
WHERE NOT EXISTS (SELECT 1 FROM plan WHERE code = 'enterprise');

-- 3) Active subscription (Growth)
INSERT INTO subscription (hospital_id, plan_id, status, start_at, current_period_start, current_period_end, auto_renew)
SELECT h.hospital_id, p.plan_id, 'active', NOW(), NOW(), NOW() + INTERVAL '1 year', TRUE
FROM hospital h, plan p
WHERE h.slug = 'lords-health-care' AND p.code = 'growth'
  AND NOT EXISTS (SELECT 1 FROM subscription s WHERE s.hospital_id = h.hospital_id AND s.plan_id = p.plan_id);