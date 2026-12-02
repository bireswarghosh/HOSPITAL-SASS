-- ============================================================
-- Hospital Taskboard (hospital_task)
--
-- The legacy Vite /task screen was static mock data with no backend, so
-- hospital staff had no real task list. This table backs the Next.js
-- /task Taskboard: every hospital user manages their own tasks and sees
-- pending work, and hospital admins assign tasks to team members.
--
-- No foreign keys, matching the rest of the ported masters: assignee and
-- creator are `authentication."UserId"` values resolved to names with a
-- LEFT JOIN at read time, so deleting a user never cascades into the
-- task list (the row keeps its stored name snapshot instead).
--
-- Idempotent (every step checks existence first).
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'hospital_task') THEN
    CREATE TABLE hospital_task (
      id              SERIAL PRIMARY KEY,
      hospital_id     INTEGER NOT NULL REFERENCES hospital(hospital_id),
      title           VARCHAR(200) NOT NULL,
      description     TEXT,
      status          VARCHAR(20) NOT NULL DEFAULT 'pending',
      priority        VARCHAR(10) NOT NULL DEFAULT 'medium',
      assigned_to     INTEGER,
      assigned_name   VARCHAR(120),
      created_by      INTEGER,
      created_by_name VARCHAR(120),
      start_date      DATE,
      due_date        DATE,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'hospital_id') THEN
    ALTER TABLE hospital_task ADD COLUMN hospital_id INTEGER NOT NULL REFERENCES hospital(hospital_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'title') THEN
    ALTER TABLE hospital_task ADD COLUMN title VARCHAR(200) NOT NULL DEFAULT '';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'description') THEN
    ALTER TABLE hospital_task ADD COLUMN description TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'status') THEN
    ALTER TABLE hospital_task ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'pending';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'priority') THEN
    ALTER TABLE hospital_task ADD COLUMN priority VARCHAR(10) NOT NULL DEFAULT 'medium';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'assigned_to') THEN
    ALTER TABLE hospital_task ADD COLUMN assigned_to INTEGER;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'assigned_name') THEN
    ALTER TABLE hospital_task ADD COLUMN assigned_name VARCHAR(120);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'created_by') THEN
    ALTER TABLE hospital_task ADD COLUMN created_by INTEGER;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'created_by_name') THEN
    ALTER TABLE hospital_task ADD COLUMN created_by_name VARCHAR(120);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'start_date') THEN
    ALTER TABLE hospital_task ADD COLUMN start_date DATE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'due_date') THEN
    ALTER TABLE hospital_task ADD COLUMN due_date DATE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'created_at') THEN
    ALTER TABLE hospital_task ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'hospital_task' AND column_name = 'updated_at') THEN
    ALTER TABLE hospital_task ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS hospital_task_hospital_id_idx ON hospital_task (hospital_id);
CREATE INDEX IF NOT EXISTS hospital_task_assigned_to_idx ON hospital_task (hospital_id, assigned_to);
CREATE INDEX IF NOT EXISTS hospital_task_status_idx ON hospital_task (hospital_id, status);
