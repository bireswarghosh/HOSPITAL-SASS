-- Sidebar and topbar surface colour for the super-admin console.
ALTER TABLE saas_branding
  ADD COLUMN IF NOT EXISTS nav_color varchar(7) NOT NULL DEFAULT '#070a16';
