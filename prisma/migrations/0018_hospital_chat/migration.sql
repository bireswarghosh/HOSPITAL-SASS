-- ============================================================
-- Hospital staff chat (hospital_chat_message)
--
-- The legacy Vite /chat screen was static mock data with no backend, so
-- employees had no real messaging. This table backs the Next.js /chat
-- board: 1:1 threads between active members of the same hospital, with
-- full history and read receipts for unread badges.
--
-- No foreign keys to authentication (same convention as the other ported
-- masters): sender/receiver are `authentication."UserId"` values plus a
-- sender name snapshot, so deleting a user never cascades into history.
-- Delivery is poll-based (see the /chat page): this deployment runs stock
-- `next start` with no socket server, so there is no socket table to keep.
--
-- Idempotent (every step checks existence first).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'hospital_chat_message') THEN
    CREATE TABLE hospital_chat_message (
      id          SERIAL PRIMARY KEY,
      hospital_id INTEGER NOT NULL REFERENCES hospital(hospital_id),
      sender_id   INTEGER NOT NULL,
      sender_name VARCHAR(120),
      receiver_id INTEGER NOT NULL,
      body        TEXT NOT NULL,
      read_at     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_chat_message' AND column_name = 'hospital_id') THEN
    ALTER TABLE hospital_chat_message ADD COLUMN hospital_id INTEGER NOT NULL REFERENCES hospital(hospital_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_chat_message' AND column_name = 'sender_id') THEN
    ALTER TABLE hospital_chat_message ADD COLUMN sender_id INTEGER NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_chat_message' AND column_name = 'sender_name') THEN
    ALTER TABLE hospital_chat_message ADD COLUMN sender_name VARCHAR(120);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_chat_message' AND column_name = 'receiver_id') THEN
    ALTER TABLE hospital_chat_message ADD COLUMN receiver_id INTEGER NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_chat_message' AND column_name = 'body') THEN
    ALTER TABLE hospital_chat_message ADD COLUMN body TEXT NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_chat_message' AND column_name = 'read_at') THEN
    ALTER TABLE hospital_chat_message ADD COLUMN read_at TIMESTAMPTZ;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_chat_message' AND column_name = 'created_at') THEN
    ALTER TABLE hospital_chat_message ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS hospital_chat_message_thread_idx
  ON hospital_chat_message (hospital_id, sender_id, receiver_id, id DESC);
CREATE INDEX IF NOT EXISTS hospital_chat_message_unread_idx
  ON hospital_chat_message (hospital_id, receiver_id, read_at) WHERE read_at IS NULL;
