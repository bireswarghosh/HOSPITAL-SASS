# Manual provisioning (Super Admin actions)

The system is read-only by construction. The following are the **only**
out-of-band database / deploy actions, and they are intentionally manual —
automation never creates grants or extensions.

## 1. Read-only telemetry role (recommended hardening)

**Status in this version:** telemetry reads always go through the app's single
Prisma connection. That connection is SELECT-only *by construction* over the
telemetry used here — the collector issues only `SELECT`/aggregates against
`pg_stat_*` and `activity_log`, and its only writes anywhere are to the
`monitoring_*` tables under the app role. The `hms_monitor` role below is the
documented hardening for a future dual-pool collector (a second connection that
is *technically* write-less), but it is **not yet wired into the app** — a
`pg` package and a second pool would need to be added first. Enforcing it
today is optional; design the app connection as the effective boundary.

To prepare the role for that future build, run once as the DB owner /
superuser:

```sql
-- one-time: a role that can read telemetry + catalogs but cannot write
CREATE ROLE hms_monitor LOGIN PASSWORD '<random>';
GRANT CONNECT ON DATABASE db_flinalords_new TO hms_monitor;
GRANT USAGE ON SCHEMA public TO hms_monitor;
-- telemetry views (cumulative counters, activity, connections)
GRANT SELECT ON pg_stat_database, pg_stat_activity, pg_stat_statements TO hms_monitor;
-- read-only on monitoring tables is deliberately NOT granted: the collector
-- writes monitoring_* using the normal application role.
```

If and when the dual pool is added, set the future connection string here:

```
DATABASE_URL_MONITOR=postgresql://hms_monitor:<random>@127.0.0.1:5432/db_flinalords_new?sslmode=prefer
```

## 2. Slow-query telemetry (pg_stat_statements)

Optional. Without it, query telemetry shows `unknown`/disabled and reporting
continues with the DB-wide plus tenant-activity signals. To enable, run once
as superuser:

```sql
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
```

(`GRANT` above covers the view once the extension exists.)

## 3. Scheduling (manual by default)

Monitoring is **manual-only** by default. `vercel.json` does not register
`/api/cron/monitoring-collect`; super admins run a cycle with the
**Run collection** button on `/saas-admin/monitoring` (dashboard) or
`/saas-admin/monitoring/system`, which calls the session-protected
`POST /api/saas-admin/monitoring/collect` and is audited in
`saas_activity_log`.

The cron route is kept intact for anyone who wants periodic collection later:

- `GET|POST /api/cron/monitoring-collect` is idempotent (cycle-id based) and
  authenticates with `Authorization: Bearer <CRON_SECRET>`.
- With `CRON_SECRET` unset it refuses to run (`503`) — no unauthenticated
  collection ever happens.
- The cron route has no operator to audit in `saas_activity_log`; its audit
  record is the `monitoring_execution_log` row with `trigger='cron'`.
- The cron secret alone cannot reach settings/status/AI-provider endpoints
  (those still require a session via `requireSaasAccess`).

To re-enable periodic collection, add the path back to `vercel.json` (or point
any external scheduler at it) with the same bearer header. Vercel Hobby has a
6-hourly minimum cron cadence; Pro+ supports tighter intervals.

## 4. AI providers (Settings screen)

Configured from the Platform **Settings → AI providers** page — no deployment
step required. It lists the free-tier OpenAI-compatible connectors (Gemini,
Groq, Mistral, OpenRouter, Ollama, Hugging Face, Cerebras, Together), saves
API keys (AES-256-GCM encrypted at rest via `JWT_SECRET`; only the last four
characters are ever recalled), and tests each via read-only `GET /models`.
The collector then uses the most recently updated *enabled* provider with a
usable key when `monitoring_settings.ai_analysis_enabled` is on.

Legacy env fallback (kept working, no settings entry needed):

```
MONITORING_LLM_API_KEY=...
MONITORING_LLM_BASE_URL=https://api.openai.com/v1
MONITORING_LLM_MODEL=gpt-4o-mini
```

The hook is additionally gated by `monitoring_settings.ai_analysis_enabled`.