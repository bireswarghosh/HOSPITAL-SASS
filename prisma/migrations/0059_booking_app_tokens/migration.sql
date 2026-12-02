-- Flutter Booking App token infrastructure.
--
-- 1. Rotating refresh tokens (hashed at rest) so the app can renew a short
--    access token without asking the patient to sign in again.
-- 2. Per-device rows holding a stable device id + FCM push token, so a patient
--    signed in on several phones can be targeted individually.

CREATE TABLE IF NOT EXISTS "appointment_booking_app_patient_refresh_token" (
    "id" SERIAL NOT NULL,
    "patientId" INTEGER NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "expiresAt" TIMESTAMP(0) NOT NULL,
    "revokedAt" TIMESTAMP(0),
    "replacedByHash" VARCHAR(64),
    "deviceId" VARCHAR(120),
    "ipAddress" VARCHAR(50),
    "hospital_id" INTEGER,
    "createdAt" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_booking_app_patient_refresh_token_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fk_appt_patient_refresh_patient" FOREIGN KEY ("patientId")
        REFERENCES "appointment_booking_app_patient"("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_appt_patient_refresh_hash"
    ON "appointment_booking_app_patient_refresh_token"("tokenHash");
CREATE INDEX IF NOT EXISTS "idx_appt_patient_refresh_patient"
    ON "appointment_booking_app_patient_refresh_token"("patientId");
CREATE INDEX IF NOT EXISTS "idx_appt_patient_refresh_expires"
    ON "appointment_booking_app_patient_refresh_token"("expiresAt");

CREATE TABLE IF NOT EXISTS "appointment_booking_app_patient_device" (
    "id" SERIAL NOT NULL,
    "patientId" INTEGER NOT NULL,
    "hospital_id" INTEGER,
    "deviceId" VARCHAR(120) NOT NULL,
    "platform" VARCHAR(20),
    "appVersion" VARCHAR(30),
    "fcmToken" VARCHAR(500),
    "createdAt" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_booking_app_patient_device_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fk_appt_patient_device_patient" FOREIGN KEY ("patientId")
        REFERENCES "appointment_booking_app_patient"("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_appt_patient_device"
    ON "appointment_booking_app_patient_device"("patientId", "deviceId");
CREATE INDEX IF NOT EXISTS "idx_appt_patient_device_fcm"
    ON "appointment_booking_app_patient_device"("fcmToken");
