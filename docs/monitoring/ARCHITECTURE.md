# Monitoring Architecture (§41)

How the HMS is built, how `hospital_id` tenancy works, and where the AI
Technical Monitoring & Diagnosis System plugs in. Read with
`MONITORING-DESIGN.md` (collection/diagnosis), `DATABASE-MODEL.md` (schema),
`SECURITY.md` (threat model), `AI-DIAGNOSIS.md` (diagnosis contract) and
`PROVISIONING.md` (manual setup steps).

## 1. Current architecture (discovered, not replaced)

- **App:** Next.js 16 (App Router) + React 19, `src/proxy.ts` (Next 16 proxy)
  as the edge gate. ORM: Prisma 5 over a **single shared PostgreSQL database**
  (local dev: PG 18 `db_flinalords_new`; prod target: Neon). No RLS — tenancy
  is enforced in application code.
- **Two session scopes, two cookies, never mixed** (`src/lib/auth.ts`,
  `src/lib/superadmin.ts`, `src/proxy.ts`):
  - *Hospital scope* — JWT `session` cookie (`SESSION_SECRET`), claims
    `{ userId, userName, hospitalId, adminLevel }`. Tenant context resolved in
    `src/lib/tenant.ts` (`getTenant()` → `hospital_id`, default slug
    `lords-health-care`).
  - *Platform scope* — separate superadmin session (`SESSION_SCOPE_SUPERADMIN`,
    `saas_superadmin` table, bcrypt). The proxy gates everything under
    `/saas-admin` except `/saas-admin/login`; every page **and** every API
    handler re-checks via `getSuperAdminAccount()` / `requireSaasAccess()`.
    A hospital cookie is refused on platform routes and vice versa
    (`resolveUserHospitalId` never accepts a platform id).
- **Hospital registry:** `hospital` table (`hospital_id`, `hospital_name`,
  `status`, …). ~50 core tables carry `hospital_id`; every tenant query
  filters on it server-side. `saas_activity_log` records platform operator
  actions; `hospital_user` maps logins to tenants.
- **HMS API surface:** `/api/*` (tenant, hospital session) vs
  `/api/saas-admin/*` (platform, superadmin session) vs
  `/api/cron/*` (scheduler, bearer secret, no session). The proxy skips
  `/api` — each handler owns its auth, which is why `requireSaasAccess()`
  exists.

## 2. Single-database multi-tenancy model

```
                 SUPER ADMIN (platform scope)
                          |
                /saas-admin/monitoring
                          |
                 MONITORING SERVICE (this system)
                          |
               SINGLE POSTGRES (local PG18 / Neon)
                          |
     +-----------+--------+---------+-----------+
     |           |        |         |           |
 hospital_id=2  ...   hospital_id=N  scope='database' (shared, unattributed)
 Hospital A      Hospital N   connections, commits, deadlocks, slow queries
```

- One connection pool (`src/lib/prisma.ts`, singleton). Never a connection
  per hospital; the collector runs **one controlled pass** per cycle.
- `hospital_id` on every tenant monitoring row; `NULL hospital_id` +
  `scope='database'` for genuinely shared metrics. The dashboard never renders
  a database metric as a hospital's own (tenant snapshots mirror shared-DB
  status for display only; tenant *diagnosis* uses tenant signals only).
- No per-hospital connection strings anywhere. The only secrets are
  server-side env vars (`DATABASE_URL`, `SESSION_SECRET`, `JWT_SECRET`,
  `CRON_SECRET`, optional `MONITORING_LLM_*` fallback); none reach the browser.

## 3. Monitoring architecture (what was added)

```
pg_stat_database / pg_stat_activity / activity_log / pg_stat_statements
        |  (SELECT only, assertReadOnly-guarded, §21)
        v
runCollectionCycle() — src/lib/monitoring/collector.ts (Levels 1–3)
        |  snapshots + metrics (monitoring_*) · deterministic diagnosis
        v
upsertIncident() — fingerprint `hospital|category|signal`, partial unique
index keeps one OPEN row per fingerprint; repeats bump occurrence_count
        |  new incident + AI enabled + active provider?
        v  refineSummary() — src/lib/monitoring/llm.ts (Level 4, sanitized
           metrics only, 10s abort, null-on-failure → deterministic stands)
        v
monitoring_incident / monitoring_execution_log (§44 read model)
/saas-admin/monitoring → dashboard · hospitals/[id] · incidents/[id] · system
```

- **Data flow:** telemetry → differenced rates vs rolling baselines (last 12
  metric rows) → `monitoring_health_snapshot` + `monitoring_metric` (keyed by
  `cycle_id`) → deterministic `Diagnosis` per detector → deduplicated
  incidents → optional LLM refinement of `ai_summary` only.
- **Schedules:** monitoring is manual by default — the super-admin **Run
  collection** button on `/saas-admin/monitoring` (dashboard) and
  `/saas-admin/monitoring/system` calls `POST
  /api/saas-admin/monitoring/collect` (session + write permission). The
  scheduler entry point `GET /api/cron/monitoring-collect` is kept but is NOT
  registered in `vercel.json`; an external scheduler can call it with bearer
  `CRON_SECRET` (constant-time compare; 503 if unset). Both funnel into
  `runCollectionCycle({ trigger })`; cycles are idempotent per `cycle_id`.
- **Retention:** rolling purge at `retention_days` (default 90) for snapshots,
  metrics and query observations; incidents and execution logs are the long
  audit trail.

## 4. Tenant isolation / security model (summary; see SECURITY.md)

1. Platform vs hospital session scopes, enforced at proxy + page + API.
2. `requireSaasAccess({ write })` — `readonly` operators get 403 on mutations.
3. Tenant filtering server-side in every monitoring read (`getHospitalDetail`,
   `listIncidents`, action breakdown); browser `hospital_id` never trusted.
4. `assertReadOnly()` on all raw SQL (§21, unit-tested); monitoring writes go
   to `monitoring_*` via Prisma only.
5. Sanitization: `sanitizeQueryText` (literals/numbers → `?`), sha256 shape
   hashes, LLM payload = metrics + labels (no SQL, PHI, credentials).
6. Failure semantics (§33): collection failure → execution `failed` + health
   `unknown`; never reported as hospital-unhealthy.

## 5. Vercel / Neon considerations

- Serverless-safe: no `while(true)`; cron-triggered, short, idempotent cycles.
- Connection discipline: one pooled client, sequential cheap reads, one
  grouped `COUNT(*)` per tenant signal; `LIMIT` on trends (120), incidents
  (50/25), query observations (top 10).
- Neon: cumulative-counter differencing survives counter resets
  (`max(0, …)`); pooled connection; no per-tenant fan-out.

## 6. Cost / usage protection

Sampling (5-min basic / 15-min detailed intervals, configurable), aggregation
(per-min rates, rolling baselines), retention purge, incident fingerprint
dedup + `incident_cooldown_min`, AI cooldown (`ai_cooldown_min`, at most one
refinement per new incident, deterministic fallback), 10s LLM abort.

## 7. Tenant-isolation test strategy (§43, implemented)

`npm test` (vitest, hermetic — DB stubbed): severity math, detector
thresholds/escalation, tenant-only attribution, honesty contract, `unknown`
API status, fingerprint isolation, status allowlist, read-only blocklist vs
the exact collector SQL, PHI redaction, settings coercion, LLM null-safety.
`npm run test:live` (gated on `TEST_LIVE_BASE_URL`): 401s for unauthenticated
reads/collect/cron, hospital-session refusal on platform routes.
