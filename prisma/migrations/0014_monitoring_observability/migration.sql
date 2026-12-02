-- §44 observability: track LLM refinement usage per collection cycle so the
-- Monitoring System Health panel can report AI analysis counts and failures,
-- alongside the successful/failed check counts already derivable from result.

ALTER TABLE monitoring_execution_log
  ADD COLUMN IF NOT EXISTS ai_calls  INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ai_failed INTEGER NOT NULL DEFAULT 0;