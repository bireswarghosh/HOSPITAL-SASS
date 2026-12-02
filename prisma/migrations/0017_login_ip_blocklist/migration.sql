-- ============================================================
-- Login IP blocklist (authentication.BlockedIP)
--
-- The allowlist (`AllowedIP`: blank = Any, otherwise only listed addresses)
-- had no way to refuse a single address while leaving everything else open.
-- This adds a comma-separated blocklist: a blocked address is refused even
-- when the allowlist would pass it. Block always wins, in `authenticateUser`
-- (sign-in), the 2FA completion step, and the per-request `getCurrentUser`
-- gate, so existing sessions from a newly blocked address die on their next
-- server request.
--
-- Idempotent (checks existence first).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='authentication' AND column_name='BlockedIP'
  ) THEN
    ALTER TABLE authentication ADD COLUMN "BlockedIP" VARCHAR(255);
  END IF;
END
$$;
