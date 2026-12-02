-- Booking App patient self-service password reset. Only the SHA-256 hash of a
-- reset token is stored; the raw token lives only in the emailed link.
CREATE TABLE IF NOT EXISTS appointment_booking_app_patient_reset_token (
  id        SERIAL PRIMARY KEY,
  "patientId" integer NOT NULL,
  "tokenHash" text NOT NULL,
  "expiresAt" timestamp(0) NOT NULL,
  "usedAt"  timestamp(0),
  "ipAddress" varchar(50),
  "createdAt" timestamp(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fk_appt_patient_reset_token_patient"
    FOREIGN KEY ("patientId") REFERENCES appointment_booking_app_patient(id)
    ON DELETE CASCADE ON UPDATE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_appt_patient_reset_token_hash
  ON appointment_booking_app_patient_reset_token ("tokenHash");
CREATE INDEX IF NOT EXISTS idx_appt_patient_reset_token_patient
  ON appointment_booking_app_patient_reset_token ("patientId");
CREATE INDEX IF NOT EXISTS idx_appt_patient_reset_token_expires
  ON appointment_booking_app_patient_reset_token ("expiresAt");
