-- Tenant isolation for booking-app operational tables + notifications.
-- All columns are nullable: pre-existing rows keep working and are hidden
-- from strict hospital filters until stamped by their own hospital.
ALTER TABLE "appointment_booking_app_ambulance_pickup" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;
ALTER TABLE "appointment_booking_app_nursing_bookings" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;
ALTER TABLE "appointment_booking_app_nursing_category" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;
ALTER TABLE "appointment_booking_app_nursing_packages" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;
ALTER TABLE "appointment_booking_app_banners" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;
ALTER TABLE "appointment_booking_app_health_packages" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;
ALTER TABLE "appointment_booking_app_package_purchases" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;
ALTER TABLE "appointment_booking_app_nurses" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "hospital_id" INTEGER;

CREATE INDEX IF NOT EXISTS "idx_app_ambulance_pickup_hospital_id" ON "appointment_booking_app_ambulance_pickup" ("hospital_id");
CREATE INDEX IF NOT EXISTS "idx_app_nursing_bookings_hospital_id" ON "appointment_booking_app_nursing_bookings" ("hospital_id");
CREATE INDEX IF NOT EXISTS "idx_app_nursing_category_hospital_id" ON "appointment_booking_app_nursing_category" ("hospital_id");
CREATE INDEX IF NOT EXISTS "idx_app_nursing_packages_hospital_id" ON "appointment_booking_app_nursing_packages" ("hospital_id");
CREATE INDEX IF NOT EXISTS "idx_app_banners_hospital_id" ON "appointment_booking_app_banners" ("hospital_id");
CREATE INDEX IF NOT EXISTS "idx_app_health_packages_hospital_id" ON "appointment_booking_app_health_packages" ("hospital_id");
CREATE INDEX IF NOT EXISTS "idx_app_package_purchases_hospital_id" ON "appointment_booking_app_package_purchases" ("hospital_id");
CREATE INDEX IF NOT EXISTS "idx_app_nurses_hospital_id" ON "appointment_booking_app_nurses" ("hospital_id");
CREATE INDEX IF NOT EXISTS "idx_notifications_hospital_id" ON "notifications" ("hospital_id");
