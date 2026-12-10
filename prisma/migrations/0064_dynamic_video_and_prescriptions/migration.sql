-- Dynamic Video Consultation System (Jitsi, 100ms, ZEGOCLOUD), FCM Devices & Structured Prescriptions

CREATE TABLE IF NOT EXISTS "video_settings" (
  "id" SERIAL PRIMARY KEY,
  "hospital_id" INTEGER NOT NULL UNIQUE,
  "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "default_provider" VARCHAR(40) NOT NULL DEFAULT 'jitsi',
  "fallback_provider" VARCHAR(40),
  "max_call_duration_minutes" INTEGER NOT NULL DEFAULT 30,
  "join_before_minutes" INTEGER NOT NULL DEFAULT 5,
  "waiting_timeout_seconds" INTEGER NOT NULL DEFAULT 120,
  "recording_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "video_sessions" (
  "id" SERIAL PRIMARY KEY,
  "session_id" VARCHAR(64) NOT NULL UNIQUE,
  "appointment_id" INTEGER NOT NULL,
  "hospital_id" INTEGER NOT NULL,
  "doctor_id" INTEGER NOT NULL,
  "patient_id" INTEGER NOT NULL,
  "provider" VARCHAR(40) NOT NULL,
  "room_id" VARCHAR(200) NOT NULL,
  "status" VARCHAR(32) NOT NULL DEFAULT 'scheduled',
  "doctor_joined" BOOLEAN NOT NULL DEFAULT FALSE,
  "patient_joined" BOOLEAN NOT NULL DEFAULT FALSE,
  "started_at" TIMESTAMP(0),
  "connected_at" TIMESTAMP(0),
  "ended_at" TIMESTAMP(0),
  "duration_seconds" INTEGER NOT NULL DEFAULT 0,
  "end_reason" VARCHAR(100),
  "connection_meta" JSONB,
  "created_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_video_sessions_hospital_created"
  ON "video_sessions" ("hospital_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_video_sessions_appointment"
  ON "video_sessions" ("hospital_id", "appointment_id");
CREATE INDEX IF NOT EXISTS "idx_video_sessions_doctor"
  ON "video_sessions" ("hospital_id", "doctor_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_video_sessions_patient"
  ON "video_sessions" ("hospital_id", "patient_id", "created_at" DESC);

-- Prevent duplicate active video sessions for the same appointment
CREATE UNIQUE INDEX IF NOT EXISTS "uq_video_sessions_active_appt"
  ON "video_sessions" ("appointment_id")
  WHERE "status" IN ('scheduled', 'waiting', 'ringing', 'accepted', 'started', 'ongoing', 'disconnected', 'reconnecting');

CREATE TABLE IF NOT EXISTS "video_participants" (
  "id" SERIAL PRIMARY KEY,
  "session_id" VARCHAR(64) NOT NULL,
  "hospital_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "role" VARCHAR(20) NOT NULL,
  "joined_at" TIMESTAMP(0),
  "left_at" TIMESTAMP(0),
  "connection_status" VARCHAR(32) NOT NULL DEFAULT 'invited',
  "created_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_video_participants_session_role"
  ON "video_participants" ("session_id", "role", "user_id");

CREATE TABLE IF NOT EXISTS "video_call_logs" (
  "id" SERIAL PRIMARY KEY,
  "session_id" VARCHAR(64),
  "hospital_id" INTEGER NOT NULL,
  "appointment_id" INTEGER,
  "event_type" VARCHAR(64) NOT NULL,
  "user_id" INTEGER,
  "role" VARCHAR(20),
  "provider" VARCHAR(40),
  "event_data" JSONB,
  "created_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_video_call_logs_hospital_created"
  ON "video_call_logs" ("hospital_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_video_call_logs_session"
  ON "video_call_logs" ("session_id", "created_at" ASC);

CREATE TABLE IF NOT EXISTS "device_tokens" (
  "id" SERIAL PRIMARY KEY,
  "hospital_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "user_role" VARCHAR(20) NOT NULL,
  "device_id" VARCHAR(120) NOT NULL,
  "fcm_token" VARCHAR(512) NOT NULL,
  "platform" VARCHAR(20),
  "app_version" VARCHAR(32),
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_device_tokens_user_device"
  ON "device_tokens" ("user_role", "user_id", "device_id");
CREATE INDEX IF NOT EXISTS "idx_device_tokens_hospital_user"
  ON "device_tokens" ("hospital_id", "user_role", "user_id");

CREATE TABLE IF NOT EXISTS "doctor_prescriptions" (
  "id" SERIAL PRIMARY KEY,
  "appointment_id" INTEGER NOT NULL UNIQUE,
  "hospital_id" INTEGER NOT NULL,
  "doctor_id" INTEGER NOT NULL,
  "patient_id" INTEGER NOT NULL,
  "diagnosis" TEXT,
  "consultation_notes" TEXT,
  "follow_up_date" DATE,
  "medicines" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "advice" TEXT,
  "pdf_url" VARCHAR(500),
  "created_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_doctor_prescriptions_hospital_created"
  ON "doctor_prescriptions" ("hospital_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_doctor_prescriptions_patient"
  ON "doctor_prescriptions" ("hospital_id", "patient_id", "created_at" DESC);
