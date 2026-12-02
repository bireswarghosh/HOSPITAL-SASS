-- ============================================================
-- Tenant-scope the two install-wide integration config tables
-- Target: db_flinalords_new (PostgreSQL)
--
-- `google_oauth_config` and `whatsapp_settings` were both missed by 0002, so
-- neither had a hospital_id. Each holds a single global row read by every
-- tenant, which is a cross-tenant credential leak rather than a cosmetic gap:
--
--   * GOOGLE_TOKENS is one row. Tenant A connecting their Google account made
--     tenant A's Drive reachable by tenant B, because the Docs read/write path
--     builds its OAuth client from that one stored token.
--   * whatsapp_settings holds the gateway API key and the Meta WABA access
--     token. Every tenant's OT bills, test estimates and case alerts were sent
--     from one shared WhatsApp number, and each tenant could read the others'
--     credentials through the settings screen.
--
-- The split here is deliberate and asymmetric:
--
--   * `google_oauth_config` gets hospital_id = 0 for install-wide rows and a
--     real hospital_id for tokens. The OAuth *client* (client id, client
--     secret, redirect URI, Drive folder) belongs to one Google Cloud project
--     operated by the platform, so those four keys stay global. Only the
--     per-tenant token is scoped. 0 is a sentinel, so this table gets no
--     foreign key.
--   * `whatsapp_settings` is per-tenant in full - a business phone number is not
--     a platform asset - so every row has a real hospital_id and a real FK.
--
-- Idempotent (every step checks existence first).
-- ============================================================

DO $$
DECLARE
  v_hospital_id INTEGER;
BEGIN
  SELECT hospital_id INTO v_hospital_id FROM hospital WHERE slug = 'lords-health-care';

  IF v_hospital_id IS NULL THEN
    RAISE EXCEPTION 'Default hospital lords-health-care not found - run 0003 first';
  END IF;

  -- ---------------------------------------------------------------
  -- google_oauth_config: 0 = install-wide, hospital_id = per-tenant
  -- ---------------------------------------------------------------
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='google_oauth_config' AND column_name='hospital_id'
  ) THEN
    ALTER TABLE google_oauth_config ADD COLUMN hospital_id INTEGER NOT NULL DEFAULT 0;
    RAISE NOTICE 'Added hospital_id to google_oauth_config';
  ELSE
    RAISE NOTICE 'hospital_id already present on google_oauth_config';
  END IF;

  -- cfg_key is currently the PRIMARY KEY, which structurally forbids a second
  -- tenant from storing its own GOOGLE_TOKENS. Swap it for the composite so the
  -- table can hold one token per tenant.
  IF EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'google_oauth_config'::regclass AND contype = 'p'
  ) THEN
    ALTER TABLE google_oauth_config DROP CONSTRAINT google_oauth_config_pkey;
    RAISE NOTICE 'Dropped single-column primary key on google_oauth_config';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'google_oauth_config'::regclass AND contype = 'p'
  ) THEN
    ALTER TABLE google_oauth_config
      ADD CONSTRAINT google_oauth_config_pkey PRIMARY KEY (cfg_key, hospital_id);
    RAISE NOTICE 'Added composite primary key (cfg_key, hospital_id)';
  END IF;

  -- The pre-existing GOOGLE_TOKENS row is left at hospital_id = 0 on purpose.
  -- Assigning it to the default tenant would silently make one hospital's Drive
  -- the first tenant's Drive. An operator re-connecting is the safe path: the
  -- row is simply ignored until a real tenant writes its own.

  -- ---------------------------------------------------------------
  -- whatsapp_settings: one row per tenant
  -- ---------------------------------------------------------------
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='whatsapp_settings' AND column_name='hospital_id'
  ) THEN
    ALTER TABLE whatsapp_settings ADD COLUMN hospital_id INTEGER;
    RAISE NOTICE 'Added hospital_id to whatsapp_settings';
  ELSE
    RAISE NOTICE 'hospital_id already present on whatsapp_settings';
  END IF;

  -- The one legacy row predates tenancy, so it belonged to the default tenant.
  UPDATE whatsapp_settings SET hospital_id = v_hospital_id WHERE hospital_id IS NULL;
  RAISE NOTICE 'Assigned pre-existing whatsapp_settings row to hospital id=%', v_hospital_id;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema='public' AND table_name='whatsapp_settings' AND column_name='hospital_id'
  ) THEN
    ALTER TABLE whatsapp_settings ALTER COLUMN hospital_id SET NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'whatsapp_settings_hospital_id_fkey'
  ) THEN
    ALTER TABLE whatsapp_settings
      ADD CONSTRAINT whatsapp_settings_hospital_id_fkey
      FOREIGN KEY (hospital_id) REFERENCES hospital(hospital_id) ON DELETE CASCADE;
    RAISE NOTICE 'Added FK whatsapp_settings.hospital_id -> hospital.hospital_id';
  END IF;

END $$;

-- One settings row per tenant. Without this a second INSERT for the same tenant
-- would silently create a competing row and `findFirst` would pick arbitrarily.
CREATE UNIQUE INDEX IF NOT EXISTS idx_whatsapp_settings_hospital
  ON whatsapp_settings(hospital_id);

-- The send path looks rows up by tenant on every message.
CREATE INDEX IF NOT EXISTS idx_google_oauth_config_hospital
  ON google_oauth_config(hospital_id);

-- ------------------------------------------------------------------
-- Sanity check: fail loudly rather than ship a half-applied migration.
-- ------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM google_oauth_config WHERE hospital_id = 0) THEN
    RAISE EXCEPTION 'Expected the install-wide google_oauth_config rows at hospital_id=0';
  END IF;
  IF EXISTS (SELECT 1 FROM whatsapp_settings WHERE hospital_id IS NULL) THEN
    RAISE EXCEPTION 'whatsapp_settings still has unassigned rows';
  END IF;
END $$;
