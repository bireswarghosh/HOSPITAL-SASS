-- ============================================================
-- Hospital admin self-service profile fields
--
-- The /profile screen (ported from the legacy Vite /profile) needs a
-- profile picture plus the standard editable identity fields, but
-- `authentication` only had UserName/Password/email. This adds:
--   display_name  - friendly name shown on the profile and shell
--   phone         - contact number shown on the profile
--   bio           - short "about" text shown on the profile
--   avatar_path   - stored *filename* only (same contract as the IVF
--                   photos in 0006); the bytes live in
--                   private-uploads/avatars/ so they are never a static
--                   asset and never end up in the repository.
--
-- Idempotent (every step checks existence first).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='authentication' AND column_name='display_name'
  ) THEN
    ALTER TABLE authentication ADD COLUMN display_name VARCHAR(120);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='authentication' AND column_name='phone'
  ) THEN
    ALTER TABLE authentication ADD COLUMN phone VARCHAR(30);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='authentication' AND column_name='bio'
  ) THEN
    ALTER TABLE authentication ADD COLUMN bio TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='authentication' AND column_name='avatar_path'
  ) THEN
    ALTER TABLE authentication ADD COLUMN avatar_path VARCHAR(255);
  END IF;
END
$$;
