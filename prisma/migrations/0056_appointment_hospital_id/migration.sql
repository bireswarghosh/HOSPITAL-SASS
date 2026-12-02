-- Home hospital on patient appointment bookings. The other booking tables
-- already carry hospital_id (migrations 0047/0048); this one was missed, so
-- every portal booking landed unattributed. NULL = created before attribution.
ALTER TABLE "appointment_booking_app_appointments" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;

CREATE INDEX IF NOT EXISTS "idx_app_appointments_hospital_id" ON "appointment_booking_app_appointments"("hospital_id");
