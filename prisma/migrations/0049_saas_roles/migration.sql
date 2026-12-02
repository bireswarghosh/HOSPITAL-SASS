-- Named platform roles for /saas-admin/operators (live bundles, see saas_role).
CREATE TABLE "saas_role" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "permissions" TEXT NOT NULL DEFAULT '[]',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saas_role_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "saas_role_name_key" ON "saas_role"("name");
CREATE INDEX "idx_saas_role_active" ON "saas_role"("is_active");

-- Seed the historic trio with full-section bundles so existing operators
-- (NULL permissions = all sections) see zero behavior change.
INSERT INTO "saas_role" ("name", "permissions") VALUES
  ('superadmin', '["overview","hospitals","plans","subscriptions","operators","reports","monitoring","system-health","backup-center","storage","cron","help","settings"]'),
  ('support', '["overview","hospitals","plans","subscriptions","operators","reports","monitoring","system-health","backup-center","storage","cron","help","settings"]'),
  ('readonly', '["overview","hospitals","plans","subscriptions","operators","reports","monitoring","system-health","backup-center","storage","cron","help","settings"]')
ON CONFLICT ("name") DO NOTHING;
