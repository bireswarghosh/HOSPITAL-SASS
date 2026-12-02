-- Booking App medicine reminders.
--
-- A patient schedules medicines in the Flutter app (name, dosage, times,
-- frequency, date range); staff read the same rows on the Booking App sidebar
-- "Medicine Reminders" screen and on the patient profile tab.
--
-- `times` is a JSON array of local "HH:mm" strings. `frequency` is
-- daily | weekly | custom; weekly uses `days` ("mon,tue,...").

CREATE TABLE IF NOT EXISTS "appointment_booking_app_medicine_reminder" (
    "id" SERIAL NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "hospital_id" INTEGER,
    "medicine_name" VARCHAR(150) NOT NULL,
    "dosage" VARCHAR(100),
    "frequency" VARCHAR(20) NOT NULL DEFAULT 'daily',
    "days" VARCHAR(50),
    "times" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "start_date" DATE,
    "end_date" DATE,
    "notes" VARCHAR(300),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" VARCHAR(20) NOT NULL DEFAULT 'patient',
    "createdAt" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_booking_app_medicine_reminder_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fk_appt_med_reminder_patient" FOREIGN KEY ("patient_id")
        REFERENCES "appointment_booking_app_patient"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_appt_med_reminder_patient"
    ON "appointment_booking_app_medicine_reminder"("patient_id");
CREATE INDEX IF NOT EXISTS "idx_appt_med_reminder_hospital"
    ON "appointment_booking_app_medicine_reminder"("hospital_id");
CREATE INDEX IF NOT EXISTS "idx_appt_med_reminder_active"
    ON "appointment_booking_app_medicine_reminder"("active");

CREATE TABLE IF NOT EXISTS "appointment_booking_app_medicine_reminder_log" (
    "id" SERIAL NOT NULL,
    "reminder_id" INTEGER NOT NULL,
    "scheduled_for" TIMESTAMP(0),
    "status" VARCHAR(10) NOT NULL DEFAULT 'taken',
    "taken_at" TIMESTAMP(0) DEFAULT CURRENT_TIMESTAMP,
    "note" VARCHAR(200),
    "created_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_booking_app_medicine_reminder_log_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fk_appt_med_log_reminder" FOREIGN KEY ("reminder_id")
        REFERENCES "appointment_booking_app_medicine_reminder"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "idx_appt_med_log_reminder"
    ON "appointment_booking_app_medicine_reminder_log"("reminder_id");
CREATE INDEX IF NOT EXISTS "idx_appt_med_log_scheduled"
    ON "appointment_booking_app_medicine_reminder_log"("scheduled_for");
