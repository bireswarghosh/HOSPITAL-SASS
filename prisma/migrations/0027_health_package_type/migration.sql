-- The legacy MySQL health-package table has packageType/isDiagnostic, but the
-- PostgreSQL mirror never received those columns. PackageManagement needs them
-- for the Normal vs Diagnostic filters, dashboard breakdowns and reports.
ALTER TABLE appointment_booking_app_health_packages
  ADD COLUMN IF NOT EXISTS "packageType" character varying(20);

ALTER TABLE appointment_booking_app_health_packages
  ADD COLUMN IF NOT EXISTS "isDiagnostic" smallint;

-- Every package in the legacy source is currently diagnostic. Preserve those
-- values for rows that predate the columns; new packages default to normal.
UPDATE appointment_booking_app_health_packages
SET "packageType" = 'diagnostic', "isDiagnostic" = 1
WHERE "packageType" IS NULL AND "isDiagnostic" IS NULL;

ALTER TABLE appointment_booking_app_health_packages
  ALTER COLUMN "packageType" SET DEFAULT 'normal';

ALTER TABLE appointment_booking_app_health_packages
  ALTER COLUMN "isDiagnostic" SET DEFAULT 0;
