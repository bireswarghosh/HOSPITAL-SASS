# AI Technical Monitoring & Diagnosis System — Design

Scope: a **read-only** monitoring and diagnosis platform for the Super Admin,
living under `/saas-admin/monitoring`. The existing `/saas-admin` business
console (hospital registry, plans, subscriptions, operators, and the
separately-requested revenue reports) is untouched.

## Principles (from `UPDATED_MASTER_OPENCODE_PROMPT_SINGLE_DB_MULTITENANCY.md`)

- **Read-only.** The system observes, analyzes, diagnoses, explains and
  recommends. It never modifies hospital data, schema, configuration or
  infrastructure. The UI always says "AI recommendation – manual action
  required"; the real Super Admin takes every action.
- **One shared database.** This deployment uses a single PostgreSQL database
  (`db_flinalords_new`) with `hospital_id` logical tenancy. There is no
  separate database per hospital, no connection per hospital, and no extra
  connection storm. The collector runs in one controlled pass.
- **Tenant isolation.** Tenant metrics carry `hospital_id`; database-wide
  metrics (connections, commit/rollback rates, deadlocks) are marked
  `scope='database'` and are never attributed to a hospital. Only platform
  operators can see any of it.
- **Layered collection.** Level 1 cheap health check → Level 2 metric analysis
  on threshold breach → Level 3 targeted evidence → Level 4 diagnosis. Never
  page-scan patient tables; the per-tenant signal is an aggregate `COUNT(*)`
  group over `activity_log` in a window, which costs one indexed pass.
- **Cost control.** Baselines are rolling averages computed from stored
  metrics; incidents are deduplicated by fingerprint (a partial unique index);
  AI runs at most once per incident within a cooldown window, on sanitized
  metrics only, and only when a provider key is configured.

## Signals

| Signal | Source | Scope | Honest limits |
| --- | --- | --- | --- |
| Commit / rollback / deadlock / temp-file rate | `pg_stat_database` cumulative counters, differenced between cycles | `database` | Counter reset-safe deltas only |
| Connections | `pg_stat_database.numbackends` | `database` | Shared DB total |
| Active queries | `pg_stat_activity` count, `state='active'` | `database` | Shared DB total |
| Tenant activity & error rate | `COUNT(*)` over `activity_log` grouped by `hospital_id` in the window; errors = actions `ILIKE '%fail%'` | `tenant` | `page_visit` dominates; this is a real app-activity proxy |
| Slow / heavy queries | `pg_stat_statements` when the extension is available | `database` (cannot reliably attribute to a tenant) | Query telemetry is `unknown`/disabled until the extension is provisioned |

## Collection cycle (idempotent)

1. Read cumulative DB counters, `numbackends`, active queries.
2. Aggregate per-hospital `activity_log` deltas for the window.
3. Optionally read top `pg_stat_statements`.
4. Difference vs. the previous stored counter baseline; write
   `monitoring_health_snapshot` + `monitoring_metric` rows for this
   `cycle_id`.
5. Run the deterministic diagnosis engine; create or update incidents by
   fingerprint.
6. Write one `monitoring_execution_log` row per cycle.

A retry with the same `cycle_id` replaces that cycle's snapshots (delete +
insert inside one transaction), so scheduled runs are safe to re-trigger.

## Diagnosis engine

Deterministic first: baseline (±% change), absolute thresholds, signal
correlation, severity (info … critical), ranked possible causes by evidence
strength, a confidence label, and recommended manual investigations. Never
presents speculation as fact; if evidence is insufficient the verdict is
"insufficient telemetry". A structured result is stored on the incident
(`ai_payload`). An optional LLM refines `ai_summary` when a key is configured —
it receives **only** sanitized numeric metrics, never credentials or PHI.

## Deployment notes

- Manual-only by default: the session-protected
  `/api/saas-admin/monitoring/collect` route backs the **Run collection**
  button on the dashboard and System page. `GET /api/cron/monitoring-collect`
  remains available for an external scheduler (idempotent, bearer
  `CRON_SECRET`) but is not registered in `vercel.json`.
- Provisioning (manual Super Admin steps) is documented in `PROVISIONING.md`.