-- Multitenancy repair for Booking App sections.
--
-- 1. Prescription deliveries had `hospital_id` in schema.prisma but not in the
--    database, so every Prisma query that selected `*` (and the list endpoint)
--    failed and the table could not be tenant-scoped. Backfill from the patient.
-- 2. `notifications.is_read` is a SMALLINT in the database, not a boolean; the
--    schema is aligned to it so counts/filters stop failing with 08P01.

ALTER TABLE "appointment_booking_app_prescription_delivery"
    ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;

UPDATE "appointment_booking_app_prescription_delivery" d
   SET "hospital_id" = p."hospital_id"
  FROM "appointment_booking_app_patient" p
 WHERE p.id = d."patient_id"
   AND d."hospital_id" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_app_prescription_delivery_hospital_id"
    ON "appointment_booking_app_prescription_delivery"("hospital_id");
