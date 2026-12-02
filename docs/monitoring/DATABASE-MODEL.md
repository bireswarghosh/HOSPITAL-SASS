# Monitoring data model

All tables live in the shared `db_flinalords_new` database and are created by
`prisma/migrations/0012_monitoring/migration.sql` (applied with `node --env-file=.env scripts/apply-migration.mjs`),
plus `0013_ai_providers` (`ai_provider` rows) and `0014_monitoring_observability`
(`ai_calls`/`ai_failed` on `monitoring_execution_log`). Column names are lower
snake_case, quoted identifiers are unnecessary here (no mixed case).

## `monitoring_settings`

Singleton (id = 1, enforced by `CHECK (id = 1)`), configurable via the
Monitoring Settings UI / API. Fields:

- `enabled` — master switch for the collector
- `basic_check_interval_sec`, `detailed_check_interval_sec` — Levels 1/2 cadence
- `slow_query_threshold_ms`, `error_rate_threshold_pct`, `db_activity_spike_pct`,
  `connection_threshold`, `api_latency_threshold_ms`
- `incident_cooldown_min` — how long an open incident suppresses re-alerts
- `ai_analysis_enabled`, `ai_cooldown_min`
- `retention_days` — snapshots/metrics/query rows older than this are purged

## `monitoring_health_snapshot`

`cycle_id` + one row per hospital (`scope='tenant'`, `hospital_id` set) and one
shared-DB row (`scope='database'`, `hospital_id` NULL). Never in this table is
a database-wide number stamped with a hospital id. Holds `db_status`,
`app_status`, `api_status`, `activity_level`, `activity_count`, `error_count`,
`error_rate`, `connection_count`, `response_time_ms`, `activity_pct`.

## `monitoring_metric`

Time-series used for baselines and trends: `hospital_id` (NULL allowed),
`scope` (`tenant|database|application|monitoring`), `metric_name`,
`metric_value`, `baseline`, `threshold`, `unit`, `recorded_at`. A database
metric like `db.commits_per_min` has `scope='database'` and no hospital id.

## `monitoring_incident`

- `fingerprint` = `hospital_id | category | metric | detector` — unique while
  open via a **partial** unique index
  (`WHERE status NOT IN ('resolved','ignored')`), so repeats update
  `last_seen`/`occurrence_count` instead of creating rows (dedup, §29).
- `severity` info/low/medium/high/critical; `category`
  database/query/api/application/connection/vercel/unknown.
- `status` new/investigating/acknowledged/resolved/ignored — transitions are an
  **admin-only** mutation; the engine never changes status after creation.
- `ai_summary`, `ai_confidence`, `ai_payload` (JSONB, the §16 diagnosis shape).

## `monitoring_query_observation`

Sanitized query fingerprints only: `query_hash`, `query_summary` (stripped
literal values / identifiers), `calls`, `avg_ms`, `max_ms`, `p95_ms`,
`observed_at`. No raw SQL text, no PHI.

## `monitoring_execution_log`

One row per collection cycle: `cycle_id`, `started_at`, `finished_at`,
`trigger` (`cron|manual|class`), `result` (`running|success|partial|failed`),
`hospital_count`, `snapshot_count`, `incident_created`, `incident_updated`,
`duration_ms`, `ai_calls`, `ai_failed` (LLM refinement attempts/failures per
cycle, §44), `details` (JSON). This drives the Monitoring System Health panel
(§44) and the audit record for collection. Health is derived in
`getSystemHealth()` (queries.ts): last cycle, last successful execution,
success/failed check counts over 24h, average + last latency, AI analysis
counts (24h + lifetime), monitoring-generate DB row counts, running-cycle
backlog, and scheduler status (`cron` if any cycle in 24h was cron-triggered,
else `manual`).

## Prisma

Models are appended to `prisma/schema.prisma` (lowercase model names map
directly to the tables above). No `prisma migrate` — SQL only via
`apply-migration.mjs`. The partial unique index is intentionally not modelled
in Prisma (it is not a plain uniqueness constraint).