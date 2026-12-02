-- Booking App patient active/inactive flag for the `/Patient-list` admin popup.
-- Existing rows backfill to ACTIVE so current app logins keep working.
ALTER TABLE appointment_booking_app_patient
  ADD COLUMN IF NOT EXISTS status varchar(10) DEFAULT 'ACTIVE';

UPDATE appointment_booking_app_patient
SET status = 'ACTIVE'
WHERE status IS NULL;
