-- Inbox support on `whatsapp_logs` (see model comment).
-- `direction` separates hospital sends ('out', the pre-existing rows) from
-- webhook-received patient messages ('in'); `sender_number` holds the patient
-- number on inbound rows. Existing rows keep the 'out' default.
ALTER TABLE "whatsapp_logs" ADD COLUMN IF NOT EXISTS "direction" VARCHAR(10) NOT NULL DEFAULT 'out';
ALTER TABLE "whatsapp_logs" ADD COLUMN IF NOT EXISTS "sender_number" VARCHAR(50);

CREATE INDEX IF NOT EXISTS "whatsapp_logs_direction_idx" ON "whatsapp_logs"("direction");
