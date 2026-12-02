-- Short operator-facing hospital id (see hospital.hospital_code).
-- Backfilled as the first 5 alphanumeric characters of the name, uppercased
-- (e.g. "Lords Health Care" -> "LORDS"), with a numeric suffix on collision.
-- New hospitals get theirs in the POST /api/saas-admin/hospitals handler.
ALTER TABLE "hospital" ADD COLUMN IF NOT EXISTS "hospital_code" VARCHAR(10);

WITH base AS (
  SELECT
    hospital_id,
    UPPER(SUBSTRING(REGEXP_REPLACE(hospital_name, '[^A-Za-z0-9]', '', 'g') FROM 1 FOR 5)) AS code
  FROM "hospital"
  WHERE hospital_code IS NULL
),
ranked AS (
  SELECT hospital_id, code, ROW_NUMBER() OVER (PARTITION BY code ORDER BY hospital_id) AS rn
  FROM base
)
UPDATE "hospital" h
SET hospital_code = CASE
  WHEN r.rn = 1 THEN NULLIF(r.code, '')
  ELSE SUBSTRING(NULLIF(r.code, '') FROM 1 FOR 4) || (r.rn - 1)::text
END
FROM ranked r
WHERE h.hospital_id = r.hospital_id;

CREATE UNIQUE INDEX IF NOT EXISTS "hospital_hospital_code_key" ON "hospital"("hospital_code");
