-- Template keys are unique per hospital, not globally.
-- Two hospitals syncing the same Meta template name must not collide, and one
-- hospital's hand-edited body must never leak into another's sends. All 64
-- existing rows have distinct keys (verified), so the swap is safe.
-- NULL-hospital legacy rows never conflict with each other or anyone else.
ALTER TABLE "whatsapp_templates" DROP CONSTRAINT IF EXISTS "whatsapp_templates_template_key_key";
ALTER TABLE "whatsapp_templates" DROP CONSTRAINT IF EXISTS "whatsapp_templates_template_key";
DROP INDEX IF EXISTS "whatsapp_templates_template_key";
CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_templates_hospital_key"
  ON "whatsapp_templates"("hospital_id", "template_key");
