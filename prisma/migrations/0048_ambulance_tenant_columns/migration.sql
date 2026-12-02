-- Tenant isolation for ambulance fleet tables.
ALTER TABLE "appointment_booking_app_ambulance" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;
ALTER TABLE "appointment_booking_app_ambulance_drivers" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;

CREATE INDEX IF NOT EXISTS "idx_app_ambulance_hospital_id" ON "appointment_booking_app_ambulance" ("hospital_id");
CREATE INDEX IF NOT EXISTS "idx_app_ambulance_drivers_hospital_id" ON "appointment_booking_app_ambulance_drivers" ("hospital_id");
