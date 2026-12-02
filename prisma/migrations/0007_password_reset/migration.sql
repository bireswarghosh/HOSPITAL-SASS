-- ============================================================
-- 0007: self-service password reset (email + single-use tokens)
-- Target: db_flinalords_new (PostgreSQL)
--
-- The login screen had no way to recover a forgotten password: the only route
-- was an administrator resetting it from User Management. Two things were
-- missing to support it.
--
-- 1) `authentication.email`. The table has no address of any kind, so a reset
--    request could not even identify whose password to change. Nullable, because
--    every existing row predates it. The unique index is PARTIAL and case-
--    insensitive: it must not reject the thousands of NULLs, and "Lords@x.com"
--    and "lords@x.com" have to be the same account or a reset link could be sent
--    to the wrong person.
--
-- 2) `passwordresettoken`. Only the SHA-256 hash of the token is stored, so a
--    database leak does not hand out working reset links. `usedAt` makes each
--    token single-use, and the expiry index keeps the table cheap to sweep.
--
-- Idempotent (every step checks existence first).
-- ============================================================

-- 1) email column
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='authentication' AND column_name='email'
  ) THEN
    ALTER TABLE authentication ADD COLUMN email VARCHAR(255);
    RAISE NOTICE 'Added email to authentication';
  ELSE
    RAISE NOTICE 'email already present on authentication';
  END IF;
END $$;

-- 2) reset token table
CREATE TABLE IF NOT EXISTS passwordresettoken (
  id          SERIAL PRIMARY KEY,
  "userId"    INTEGER NOT NULL REFERENCES authentication("UserId") ON DELETE CASCADE,
  "tokenHash" TEXT    NOT NULL,
  "expiresAt" TIMESTAMP(0) NOT NULL,
  "usedAt"    TIMESTAMP(0),
  "ipAddress" VARCHAR(50),
  "createdAt" TIMESTAMP(0) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_passwordresettoken_hash
  ON passwordresettoken("tokenHash");
CREATE INDEX IF NOT EXISTS idx_passwordresettoken_user
  ON passwordresettoken("userId");
-- Supports the "drop everything already spent" sweep on each new request.
CREATE INDEX IF NOT EXISTS idx_passwordresettoken_expires
  ON passwordresettoken("expiresAt");

-- 3) case-insensitive uniqueness, NULLs excluded
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
     WHERE schemaname='public' AND indexname='authentication_email_lower_key'
  ) THEN
    CREATE UNIQUE INDEX authentication_email_lower_key
      ON authentication (lower(email))
      WHERE email IS NOT NULL AND email <> '';
    RAISE NOTICE 'Created partial unique index on lower(authentication.email)';
  ELSE
    RAISE NOTICE 'authentication_email_lower_key already present';
  END IF;
END $$;
