-- Surrogate primary keys for the five biggest keyless legacy tables, plus
-- targeted composite indexes for their hot lookup paths.
--
-- Why: 5 of the 10 largest tables had no PK and no unique index (they are
-- @@ignore in Prisma for exactly this reason), so nothing prevented silent
-- double-inserts and the tables could never be addressed row-wise. The PKs
-- also unblock future Prisma mapping. No data changes: BIGSERIAL backfills
-- existing rows with fresh values.
--
-- Index choice follows the app's actual access paths: every reader filters by
-- hospital_id first (tenant rule), then by the parent/line id
-- (bill/issue/stock lines by their header or item; commissions per agent;
-- case lines per test for analytics).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'agentcommission' AND column_name = 'id') THEN
    ALTER TABLE "agentcommission" ADD COLUMN "id" BIGSERIAL PRIMARY KEY;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'casedtl01' AND column_name = 'id') THEN
    ALTER TABLE "casedtl01" ADD COLUMN "id" BIGSERIAL PRIMARY KEY;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'billdtl01' AND column_name = 'id') THEN
    ALTER TABLE "billdtl01" ADD COLUMN "id" BIGSERIAL PRIMARY KEY;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'issuemeddtl' AND column_name = 'id') THEN
    ALTER TABLE "issuemeddtl" ADD COLUMN "id" BIGSERIAL PRIMARY KEY;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'medstock' AND column_name = 'id') THEN
    ALTER TABLE "medstock" ADD COLUMN "id" BIGSERIAL PRIMARY KEY;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS "billdtl01_hospital_bill_idx" ON "billdtl01"("hospital_id", "BIllId");
CREATE INDEX IF NOT EXISTS "issuemeddtl_hospital_issue_idx" ON "issuemeddtl"("hospital_id", "IssueMedId");
CREATE INDEX IF NOT EXISTS "medstock_hospital_item_idx" ON "medstock"("hospital_id", "ItemId");
CREATE INDEX IF NOT EXISTS "agentcommission_hospital_agent_idx" ON "agentcommission"("hospital_id", "AgentId");
CREATE INDEX IF NOT EXISTS "casedtl01_hospital_test_idx" ON "casedtl01"("hospital_id", "TestId");
