-- Backfill legacy Booking App rows that predate tenancy.
--
-- Before `hospital_id` existed, every booking belonged to the original tenant
-- (LORDS, hospital_id = 2). Leaving them NULL meant a strict tenant filter hid
-- them from LORDS, while an "OR NULL" filter leaked them to every other tenant.
-- They are now assigned to the default hospital once, so both sides are correct.

UPDATE "appointment_booking_app_ambulance_pickup" SET "hospital_id" = 2 WHERE "hospital_id" IS NULL;
UPDATE "appointment_booking_app_nursing_bookings"  SET "hospital_id" = 2 WHERE "hospital_id" IS NULL;
UPDATE "appointment_booking_app_appointments"      SET "hospital_id" = 2 WHERE "hospital_id" IS NULL;
UPDATE "appointment_booking_app_package_purchases" SET "hospital_id" = 2 WHERE "hospital_id" IS NULL;
UPDATE "notifications"                             SET "hospital_id" = 2 WHERE "hospital_id" IS NULL;
UPDATE "appointment_booking_app_prescription_delivery" d
   SET "hospital_id" = COALESCE(p."hospital_id", 2)
  FROM "appointment_booking_app_patient" p
 WHERE p.id = d."patient_id" AND d."hospital_id" IS NULL;
