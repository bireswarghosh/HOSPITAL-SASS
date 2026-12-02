-- Singleton platform WhatsApp SaaS config (see saas_whatsapp_config).
-- One row, id = 1: the shared Meta App hospitals connect through, plus the
-- connection-method allow-list (manual / embedded signup / legacy QR gateway).
CREATE TABLE "saas_whatsapp_config" (
    "id" SERIAL NOT NULL,
    "meta_app_id" VARCHAR(64),
    "meta_app_secret_encrypted" TEXT,
    "meta_app_secret_masked" VARCHAR(16) NOT NULL DEFAULT '',
    "meta_configuration_id" VARCHAR(64),
    "whatsapp_api_version" VARCHAR(16) NOT NULL DEFAULT 'v25.0',
    "webhook_verify_token_encrypted" TEXT,
    "allow_manual" BOOLEAN NOT NULL DEFAULT true,
    "allow_embedded" BOOLEAN NOT NULL DEFAULT true,
    "allow_qr_legacy" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_by" INTEGER,
    "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saas_whatsapp_config_pkey" PRIMARY KEY ("id")
);

INSERT INTO "saas_whatsapp_config" ("id")
VALUES (1)
ON CONFLICT ("id") DO NOTHING;
