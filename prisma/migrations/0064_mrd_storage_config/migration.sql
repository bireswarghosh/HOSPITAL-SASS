-- MRD document storage settings.
--
-- Every hospital connects its own storage: Cloudflare R2 (default), Amazon S3
-- or the server-local private disk. Exactly one row per hospital is flagged
-- active and new uploads are written there; existing files keep the provider
-- they were written to and are migrated by the "Sync now" action.
--
-- Secret keys are stored AES-256-GCM encrypted (`v1:iv:tag:ciphertext`) and are
-- never exposed by the API.

CREATE TABLE IF NOT EXISTS "mrd_storage_config" (
    "id" SERIAL NOT NULL,
    "hospital_id" INTEGER NOT NULL,
    "provider" VARCHAR(20) NOT NULL,
    "bucket" VARCHAR(255),
    "region" VARCHAR(64),
    "endpoint" VARCHAR(500),
    "access_key_id" VARCHAR(255),
    "secret_access_key" TEXT,
    "public_base_url" VARCHAR(500),
    "path_prefix" VARCHAR(160),
    "force_path_style" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "last_tested_at" TIMESTAMP(6),
    "last_test_ok" BOOLEAN,
    "last_test_message" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mrd_storage_config_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "mrd_storage_config_hospital_provider_key"
    ON "mrd_storage_config"("hospital_id", "provider");
CREATE INDEX IF NOT EXISTS "mrd_storage_config_hospital_active_idx"
    ON "mrd_storage_config"("hospital_id", "is_active");

-- Track where each stored object lives so reads/deletes target the right
-- provider even after a hospital switches its active storage.
ALTER TABLE "mrd_document_file"
    ADD COLUMN IF NOT EXISTS "storage_provider" VARCHAR(20) NOT NULL DEFAULT 'local';

ALTER TABLE "mrd_request_upload"
    ADD COLUMN IF NOT EXISTS "storage_provider" VARCHAR(20) NOT NULL DEFAULT 'local';
