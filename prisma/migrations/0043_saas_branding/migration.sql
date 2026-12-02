-- Platform-wide branding for the super-admin console and login pages.
CREATE TABLE IF NOT EXISTS saas_branding (
  id            integer PRIMARY KEY DEFAULT 1,
  app_name      varchar(120) NOT NULL DEFAULT 'Lords SaaS',
  primary_color varchar(7) NOT NULL DEFAULT '#ef4444',
  logo_path     varchar(500),
  updated_at    timestamp(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO saas_branding (id, app_name, primary_color)
VALUES (1, 'Lords SaaS', '#ef4444')
ON CONFLICT (id) DO NOTHING;
