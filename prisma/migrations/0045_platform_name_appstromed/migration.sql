-- Platform name is Appstromed. Lords Health Care is a hospital tenant, not the platform.
ALTER TABLE saas_branding
  ALTER COLUMN app_name SET DEFAULT 'Appstromed';

UPDATE saas_branding
SET app_name = 'Appstromed', updated_at = CURRENT_TIMESTAMP
WHERE id = 1;
