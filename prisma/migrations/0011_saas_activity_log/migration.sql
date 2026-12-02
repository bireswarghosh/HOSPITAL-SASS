-- Platform-level audit trail, separate from the hospital-owned activity_log.
--
-- Why this exists: migration 0010 made activity_log tenant-owned and added
-- CHECK (hospital_id IS NOT NULL), which correctly refuses a platform write --
-- a platform operator is not a member of any hospital. The three /api/saas/*
-- routes were logging into activity_log, which had two consequences:
--
--   1. They broke outright once the check landed.
--   2. Even before that, hospital admins could read every platform operator's
--      username and sign-in attempts through the activity log UI, because
--      platform rows were not filtered by tenant.
--
-- So platform audit gets its own table, mirroring the columns those routes
-- already write, and the hospital activity log stays strictly hospital-owned.
-- NOTE: every mixed-case identifier is quoted on purpose. An unquoted
-- `userId` in PostgreSQL folds to `userid`, and Prisma then fails at runtime
-- with P2022 "column does not exist" while the schema and the table look
-- identical. The existing activity_log table was created with quoted names for
-- the same reason.
DROP TABLE IF EXISTS saas_activity_log;

CREATE TABLE IF NOT EXISTS saas_activity_log (
  "id"         SERIAL PRIMARY KEY,
  "userId"     INTEGER,
  "username"   VARCHAR(100),
  "action"     VARCHAR(100),
  "page"       VARCHAR(255),
  "details"    TEXT,
  "ipAddress"  VARCHAR(50),
  "userAgent"  TEXT,
  "createdAt"  TIMESTAMP(0) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS saas_activity_log_created_at_idx
  ON saas_activity_log ("createdAt" DESC);
CREATE INDEX IF NOT EXISTS saas_activity_log_action_idx
  ON saas_activity_log ("action");
CREATE INDEX IF NOT EXISTS saas_activity_log_username_idx
  ON saas_activity_log ("username");

COMMENT ON TABLE saas_activity_log IS
  'Platform operator audit trail. Deliberately has no hospital_id: platform identities are not hospital tenants, and these rows must not be visible to hospital admins.';
