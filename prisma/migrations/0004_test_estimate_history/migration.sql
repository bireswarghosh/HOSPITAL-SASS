-- ============================================================
-- Test Estimate History (Phase 4)
-- Target: db_flinalords_new (PostgreSQL)
-- A saved "copy" of an estimate: the header keeps who it was for
-- (patient name + WhatsApp number) and the lines keep a snapshot
-- of the test name, reason and rate at the moment of saving, so a
-- later rate change in the test master does not rewrite history.
-- Legacy tables are NOT touched here.
-- ============================================================

BEGIN;

-- Estimate header: one row per estimate the user chose to save.
CREATE TABLE IF NOT EXISTS "test_estimate" (
    "estimate_id"     SERIAL PRIMARY KEY,
    "estimate_no"     VARCHAR(50)  NOT NULL,
    "patient_name"    VARCHAR(150) NOT NULL,
    "patient_phone"   VARCHAR(20)  NOT NULL,
    "total_amount"    NUMERIC(12,2) NOT NULL DEFAULT 0,
    "line_count"      INTEGER      NOT NULL DEFAULT 0,
    "status"          VARCHAR(20)  NOT NULL DEFAULT 'saved',
    "hospital_id"     INTEGER,
    "created_by"      INTEGER,
    "created_at"      TIMESTAMP    NOT NULL DEFAULT NOW(),
    "updated_at"      TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT "test_estimate_hospital_fkey"
        FOREIGN KEY ("hospital_id") REFERENCES "hospital"("hospital_id")
        ON DELETE NO ACTION ON UPDATE NO ACTION
);

-- The human-facing number is unique per hospital, not globally.
CREATE UNIQUE INDEX IF NOT EXISTS "test_estimate_hospital_estimate_no_key"
    ON "test_estimate" ("hospital_id", "estimate_no");

-- History list is always "newest first for this hospital".
CREATE INDEX IF NOT EXISTS "test_estimate_hospital_created_idx"
    ON "test_estimate" ("hospital_id", "created_at" DESC);

-- Name/phone search in the History tab.
CREATE INDEX IF NOT EXISTS "test_estimate_patient_idx"
    ON "test_estimate" ("hospital_id", "patient_name");

-- Estimate lines: snapshot of each added test.
CREATE TABLE IF NOT EXISTS "test_estimate_line" (
    "line_id"     SERIAL PRIMARY KEY,
    "estimate_id" INTEGER      NOT NULL,
    "sl_no"       INTEGER      NOT NULL DEFAULT 0,
    "test_id"     INTEGER,
    "test_name"   VARCHAR(150) NOT NULL,
    "why_reason"  VARCHAR(255),
    "rate"        NUMERIC(12,2),
    "hospital_id" INTEGER,
    "created_at"  TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT "test_estimate_line_estimate_fkey"
        FOREIGN KEY ("estimate_id") REFERENCES "test_estimate"("estimate_id")
        ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE INDEX IF NOT EXISTS "test_estimate_line_estimate_id_idx"
    ON "test_estimate_line" ("estimate_id");

COMMIT;
