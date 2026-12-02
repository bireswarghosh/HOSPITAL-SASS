-- Per-operator sidebar/workspace access for the super-admin console. NULL means
-- all sections (existing accounts keep their current access).
ALTER TABLE saas_superadmin
  ADD COLUMN IF NOT EXISTS permissions text;
