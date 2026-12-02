-- Booking App patient registration: capture the dialling country code
-- separately from the phone number (default India +91).
ALTER TABLE appointment_booking_app_patient
  ADD COLUMN IF NOT EXISTS "countryCode" varchar(10) DEFAULT '+91';
