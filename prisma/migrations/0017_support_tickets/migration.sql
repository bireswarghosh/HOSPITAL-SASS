-- Help & Support: hospital ↔ platform-admin ticket system + contact config.
--
-- support_ticket: one row per ticket, tenant-scoped (hospital_id). Status flow:
--   open → in_progress → resolved (a hospital follow-up on a resolved ticket
--   reopens it to in_progress). Priority and category are validated in app code.
-- support_ticket_message: thread entries from either side (author_scope
--   'hospital' | 'platform'). Bodies are plain text, truncated in app code.
-- platform_support_config: single row (id = 1) with the contact details shown
--   on the hospital /Help page (WhatsApp/call/email/hours) plus feature
--   toggles. Empty strings mean "not configured yet" — the UI says so instead
--   of inventing contact details.

CREATE TABLE IF NOT EXISTS support_ticket (
  id              SERIAL PRIMARY KEY,
  hospital_id     INTEGER       NOT NULL REFERENCES hospital (hospital_id) ON DELETE CASCADE,
  subject         VARCHAR(200)  NOT NULL,
  category        VARCHAR(40)   NOT NULL DEFAULT 'general',
  priority        VARCHAR(20)   NOT NULL DEFAULT 'normal',
  status          VARCHAR(20)   NOT NULL DEFAULT 'open',
  created_by      INTEGER,
  created_by_name VARCHAR(120)  NOT NULL DEFAULT '',
  created_at      TIMESTAMP(0)  NOT NULL DEFAULT now(),
  updated_at      TIMESTAMP(0)  NOT NULL DEFAULT now(),
  closed_at       TIMESTAMP(0)
);

CREATE INDEX IF NOT EXISTS support_ticket_hospital_idx
  ON support_ticket (hospital_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS support_ticket_status_idx
  ON support_ticket (status, updated_at DESC);

CREATE TABLE IF NOT EXISTS support_ticket_message (
  id            SERIAL PRIMARY KEY,
  ticket_id     INTEGER       NOT NULL REFERENCES support_ticket (id) ON DELETE CASCADE,
  author_scope  VARCHAR(20)   NOT NULL,
  author_name   VARCHAR(120)  NOT NULL DEFAULT '',
  body          TEXT          NOT NULL,
  created_at    TIMESTAMP(0)  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS support_ticket_message_ticket_idx
  ON support_ticket_message (ticket_id, created_at ASC);

CREATE TABLE IF NOT EXISTS platform_support_config (
  id               INTEGER       PRIMARY KEY CHECK (id = 1),
  whatsapp_number  VARCHAR(30)   NOT NULL DEFAULT '',
  phone_number     VARCHAR(30)   NOT NULL DEFAULT '',
  email            VARCHAR(160)  NOT NULL DEFAULT '',
  support_hours    VARCHAR(160)  NOT NULL DEFAULT '',
  whatsapp_enabled BOOLEAN       NOT NULL DEFAULT TRUE,
  tickets_enabled  BOOLEAN       NOT NULL DEFAULT TRUE,
  updated_by       INTEGER,
  updated_at       TIMESTAMP(0)  NOT NULL DEFAULT now()
);

INSERT INTO platform_support_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
