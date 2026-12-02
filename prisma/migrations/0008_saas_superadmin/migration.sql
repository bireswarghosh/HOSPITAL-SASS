-- ============================================================
-- 0008: platform (SaaS) super-admin identities
-- Target: db_flinalords_new (PostgreSQL)
--
-- The super-admin portal (docs/04 section 7/8, docs/02 phase 2.4) needs its own
-- front door, and until now the only thing that marked a super-admin was
-- `authentication."Admin" = 1`. That column means "bypass the permission checks
-- inside ONE hospital's dashboard", which is a different and much weaker
-- statement than "runs the platform". Inferring platform access from it would
-- also silently promote every legacy Admin=1 row: this database has 10 of them,
-- including throwaway accounts like `smoketest2` and `r`.
--
-- So platform staff get their own table with their own credentials. Deliberate
-- design choices:
--
-- 1. No `user_id` FK to `authentication`. A platform operator is not a hospital
--    user and must never be reachable through a hospital's user list, and a
--    hospital user deletion must not cascade into the platform.
-- 2. `passwordHash` only, never a plaintext fallback. `authenticateUser` still
--    upgrades legacy plaintext rows on first sign-in; there is nothing to
--    upgrade here, so the column is bcrypt from day one.
-- 3. `allowedIp` reuses the legacy comma-separated allowlist semantics (with `*`
--    meaning "any") so the privileged door can be pinned to the office/VPN.
-- 4. Optional TOTP columns so this door gets the same second factor as hospital
--    accounts instead of being the weakest account in the system.
-- 5. `status` instead of a boolean, so an account can be disabled while its
--    audit trail is preserved.
--
-- Idempotent (every step checks existence first), matching 0007.
-- ============================================================

CREATE TABLE IF NOT EXISTS saas_superadmin (
  id                  SERIAL PRIMARY KEY,
  username            VARCHAR(50)  NOT NULL,
  "passwordHash"      VARCHAR(255) NOT NULL,
  email               VARCHAR(255),
  "fullName"          VARCHAR(120),
  role                VARCHAR(30)  NOT NULL DEFAULT 'superadmin', -- superadmin|support|readonly
  status              VARCHAR(20)  NOT NULL DEFAULT 'active',      -- active|disabled
  "allowedIp"         VARCHAR(255),                               -- comma list, or '*' for any
  "twoFactorSecret"   VARCHAR(255),
  "twoFactorEnabled"  VARCHAR(1)   NOT NULL DEFAULT 'N',
  "lastLoginAt"       TIMESTAMP(0),
  "lastLoginIp"       VARCHAR(50),
  "createdAt"         TIMESTAMP(0)  NOT NULL DEFAULT now(),
  "updatedAt"         TIMESTAMP(0)  NOT NULL DEFAULT now()
);

-- Case-insensitive uniqueness, NULLs excluded. Same reasoning as
-- `authentication_email_lower_key`: "Lords" and "lords" must not be two
-- platform accounts, or the second one shadows the first at sign-in.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
      WHERE schemaname='public' AND indexname='saas_superadmin_username_lower_key'
  ) THEN
    CREATE UNIQUE INDEX saas_superadmin_username_lower_key
      ON saas_superadmin (lower(username));
    RAISE NOTICE 'Created partial unique index on lower(saas_superadmin.username)';
  ELSE
    RAISE NOTICE 'saas_superadmin_username_lower_key already present';
  END IF;
END $$;

-- Used by the "show me every platform account" screen and by the disable sweep.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
      WHERE schemaname='public' AND indexname='idx_saas_superadmin_status'
  ) THEN
    CREATE INDEX idx_saas_superadmin_status ON saas_superadmin(status);
    RAISE NOTICE 'Created index on saas_superadmin.status';
  ELSE
    RAISE NOTICE 'idx_saas_superadmin_status already present';
  END IF;
END $$;
