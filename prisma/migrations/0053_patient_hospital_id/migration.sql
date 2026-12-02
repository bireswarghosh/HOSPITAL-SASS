-- Home hospital for Booking App logins (see hospital.hospital_code).
-- NULL = registered before hospital linking; reads treat those rows as the
-- default hospital. Set at signup from the typed Hospital ID.
ALTER TABLE "appointment_booking_app_patient" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;

CREATE INDEX IF NOT EXISTS "appointment_booking_app_patient_hospital_id_idx" ON "appointment_booking_app_patient"("hospital_id");
