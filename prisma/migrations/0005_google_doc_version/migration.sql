-- ============================================================
-- Google Doc version tracking
-- Target: db_flinalords_new (PostgreSQL)
-- Report templates are edited in Google Docs, not in this app.
-- To pull those edits back we need to know which Drive version the
-- database already holds, so a cheap files.get can tell us whether
-- anything changed before we export the whole document again.
-- "version" is Drive's own monotonically increasing counter, stored
-- as text because it is far larger than a 32-bit integer.
-- Legacy tables are NOT touched here.
-- ============================================================

BEGIN;

ALTER TABLE "test"
    ADD COLUMN IF NOT EXISTS "google_doc_version" VARCHAR(64);

-- Row (1,2) is confirmed to exist, so the NOT VALID + VALIDATE dance
-- below is only a formality; it keeps the lock short on large tables.
ALTER TABLE "test"
    ADD CONSTRAINT "test_google_doc_version_check"
    CHECK ("google_doc_version" IS NULL OR LENGTH("google_doc_version") <= 64) NOT VALID;

ALTER TABLE "test"
    VALIDATE CONSTRAINT "test_google_doc_version_check";

COMMIT;
