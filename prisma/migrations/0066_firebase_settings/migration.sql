-- Per-hospital Firebase Admin service-account credentials. The legacy app
-- stored these in a JSON file on disk; the SaaS build stores the same document
-- in PostgreSQL so the screen works on read-only/serverless deployments.
CREATE TABLE IF NOT EXISTS firebase_settings (
  id                   SERIAL PRIMARY KEY,
  hospital_id          INTEGER,
  project_id           VARCHAR(255) NOT NULL,
  client_email         VARCHAR(255) NOT NULL,
  database_url         VARCHAR(255),
  service_account_json TEXT NOT NULL,
  is_active            SMALLINT DEFAULT 1,
  created_at           TIMESTAMP(0) DEFAULT now(),
  updated_at           TIMESTAMP(0) DEFAULT now()
);

CREATE INDEX IF NOT EXISTS firebase_settings_hospital_id_idx
  ON firebase_settings (hospital_id);
