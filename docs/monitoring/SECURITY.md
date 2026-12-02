# Security model

## Boundaries

- **Platform only.** Every `/saas-admin/monitoring` page re-checks the platform
  identity (`getSuperAdminAccount`), matching the `(portal)` layout guard.
  Every `/api/saas-admin/monitoring/*` handler calls
  `requireSaasAccess`; a hospital session never passes it.
- **Read-only enforcement.** The collector writes **only** to `monitoring_*`
  tables. It never issues `INSERT/UPDATE/DELETE` against hospital/tenant
  tables. In this version telemetry reads always go through the app's single
  Prisma connection, kept `SELECT`-only by construction (only `SELECT`/
  aggregates over `pg_stat_*` and `activity_log`); a technically write-less
  `hms_monitor` role for a future dual-pool collector is documented in
  `PROVISIONING.md` (manual Super Admin step, not yet wired).
- **AI provider keys.** Stored only in `ai_provider.api_key_encrypted`,
  AES-256-GCM encrypted at rest (key derived from `JWT_SECRET`). No API
  returns a key — reads expose `hasKey` and the last four characters only,
  and the Settings UI renders a password field. The connection test sends the
  key only to the saved provider base URL over TLS.
- **No browser DB access.** No DNS, connection string, credentials or env
  values ever reach the frontend.
- **PHI.** Activity is aggregated as `COUNT(*)`. Snapshot/detail contents from
  `activity_log` are never stored or sent to any analysis step. Sanitization is
  in `src/lib/monitoring/db.ts`; the AI hook sees numeric metrics only.

## Tenant isolation (single shared DB)

- Every tenant-scoped monitoring row stores `hospital_id`.
- Database-wide metrics use `scope='database'` with `hospital_id = NULL`
  (the schema, not the UI, is the guarantee — a metric row has one scope).
- Cross-tenant reads are impossible because there is nothing tenant-scoped to
  cross: the collector's per-hospital aggregate is produced by one
  `GROUP BY hospital_id` query and stored per hospital id; reads filter by
  that id.
- Hospital admins have no route, page or API that touches monitoring.

## API surface (self-guarded)

`GET dashboard | hospitals/[id] | incidents | incidents/[id] | logs | settings | health`,
`POST settings`, `POST collect`, `POST incidents/[id]/status`, and
`GET/POST /api/saas-admin/settings/ai` (AI providers). All verify
`requireSaasAccess`. Status, settings and AI-provider writes require a
writable operator and are recorded in `saas_activity_log` (the operator audit
trail). The collect route also requires a writable operator.

The **scheduled** path is `/api/cron/monitoring-collect` (`GET|POST`, see
`vercel.json`): it deliberately requires **no user session** because a
scheduler does not have one — instead it authenticates the shared
`CRON_SECRET` supplied as `Authorization: Bearer <CRON_SECRET>` (constant-time
compare). Without the header, on a mismatch, or when `CRON_SECRET` is unset,
it returns 401/503 and never runs. Its audit record is the
`monitoring_execution_log` row with `trigger='cron'`; no operator session
exists to write `saas_activity_log`, and the cycle itself only writes
`monitoring_*` rows. The one thing the bearer secret does **not** grant is the
session-protected settings/status/AI-provider surface — the cron secret alone
cannot change thresholds, incident status, or provider keys (verified by the
separate `requireSaasAccess` guards).

## Automation never changes state outside monitoring

The diagnosis engine and collector only create/update `monitoring_*` rows.
Incident `status` is the operator's decision; the collector merely dedupes.
Every incident UI carries:

> **AI recommendation — manual action required.** No changes were made.