-- Video provider usage, for the free-minute quota and automatic switching.
--
-- One row per provider per calendar month (UTC). Minutes are reported by the
-- apps when a call ends; the orchestrator skips a provider once its monthly
-- minutes reach the configured limit (default 10,000) and falls through to the
-- next enabled provider.

CREATE TABLE IF NOT EXISTS "video_provider_usage" (
    "id" SERIAL NOT NULL,
    "provider" VARCHAR(40) NOT NULL,
    "period" VARCHAR(7) NOT NULL,
    "minutes" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "meetings" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "video_provider_usage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_video_provider_usage_period"
    ON "video_provider_usage"("provider", "period");
