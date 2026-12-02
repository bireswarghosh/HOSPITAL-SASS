# Final Deliverable — AI Technical Monitoring & Diagnosis System (§51)

Status: complete except the noted housekeeping items. The AI **observes,
analyzes, diagnoses, explains, recommends and reports. It never changes,
fixes, deploys, deletes, updates, restarts or alters anything** — enforced by
`assertReadOnly()` + session scopes, not just prompting.

## 1. Architecture summary

Read-only platform-scope monitoring under `/saas-admin/monitoring` on the
existing single-PostgreSQL multi-tenant HMS. One pooled Prisma client, one
controlled collection pass per cycle, layered telemetry (cheap checks →
threshold analysis → targeted evidence → diagnosis → optional LLM refinement
on sanitized metrics). Full design: `ARCHITECTURE.md`, `MONITORING-DESIGN.md`.

## 2. Files created

- `src/lib/monitoring/{types,settings,db,safety,collector,diagnosis,incidents,queries,llm}.ts` — engine + guards.
- `src/lib/ai/{providers,store}.ts` — 8 free-tier OpenAI-compatible providers,
  AES-256-GCM keys at rest (`JWT_SECRET`-derived), last-4 mask only.
- `src/lib/saas-access.ts` — platform guard (`requireSaasAccess`, write flag).
- API: `src/app/api/saas-admin/monitoring/{collect,dashboard,health,hospitals/[id],incidents,incidents/[id],incidents/[id]/status,logs,settings}/route.ts`,
  `src/app/api/cron/monitoring-collect/route.ts`.
- Pages: `src/app/saas-admin/(portal)/monitoring/{page,monitoring-dashboard,monitoring-health,hospitals/[id],incidents,incidents/[id],system}/…` +
  `src/components/saas-admin/monitoring.tsx`.
- Tests: `vitest.config.ts`, `tests/stubs/{server-only,prisma}.ts`,
  `tests/monitoring/{types,diagnosis,sanitize,incidents,safety,settings,llm,security-api}.test.ts`.
- Docs: `docs/monitoring/{ARCHITECTURE,MONITORING-DESIGN,SECURITY,DATABASE-MODEL,AI-DIAGNOSIS,PROVISIONING,HANDOFF-RESUME}.md` + this file.

## 3. Files modified (monitoring-relevant)

- `src/lib/monitoring/db.ts`, `queries.ts` — raw SQL routed through
  `assertReadOnly()` (no query text changed).
- `src/lib/monitoring/incidents.ts` — `fingerprintFor` exported (no logic change).
- `src/lib/monitoring/settings.ts` — `coerceSettingsPatch` extracted (logic unchanged).
- `package.json` — dev-only `vitest` + `vite`, `test` / `test:live` scripts.
- `vercel.json` — no Vercel crons (Hobby-compatible). Monitoring collection is
  manual by default; WhatsApp scheduled campaigns are driven by an external
  5-minute scheduler. Both `/api/cron/*` routes stay available and keep the
  bearer check.
- `src/proxy.ts` (pre-existing fix): matcher skips all `/_next` (HMR websocket
  was hitting the auth redirect).

## 4. Database migrations (apply with `node --env-file=.env scripts/apply-migration.mjs`; never `prisma migrate`)

- `0012_monitoring` — `monitoring_settings` (single row, id=1),
  `monitoring_health_snapshot`, `monitoring_metric`, `monitoring_incident`
  (fingerprint + partial unique open-per-fingerprint index), `monitoring_query_observation`,
  `monitoring_execution_log`, supporting indexes.
- `0013_ai_providers` — `ai_provider` (encrypted keys, active flags).
- `0014_monitoring_observability` — `ai_calls` / `ai_failed` on execution log.
- Earlier platform tables reused, not created here: `hospital`,
  `saas_superadmin`, `saas_activity_log`, `activity_log` (read-only source).

## 5. Environment variables required

| Var | Purpose |
|---|---|
| `DATABASE_URL` | Single shared Postgres (local PG18 / Neon) |
| `SESSION_SECRET` | Hospital JWT sessions |
| `JWT_SECRET` | Platform sessions + AI key encryption derivation |
| `CRON_SECRET` | Bearer for `/api/cron/monitoring-collect` (route 503s if unset — never runs open) |
| `MONITORING_LLM_BASE_URL` / `MONITORING_LLM_MODEL` / `MONITORING_LLM_API_KEY` | Optional env-fallback provider (Settings UI preferred) |
| `APP_URL` | Base URL (defaults to localhost:3000) |

## 6. Vercel configuration

`vercel.json` registers no crons, so the project deploys on Vercel Hobby.
Monitoring is manual-only (super-admin **Run collection** button). WhatsApp
campaigns are sent by an external 5-minute scheduler calling
`/api/cron/whatsapp-campaigns` with `Authorization: Bearer <CRON_SECRET>`;
see `docs/CRON-SCHEDULING.md`. No always-on process; cycles are short,
idempotent, safe to retry. Scheduler health is self-reported (§44: `manual` vs
`cron` by 24h trigger history).

## 7. Neon configuration

No per-tenant databases or connections. One pooled connection string; the
collector issues sequential cheap reads (`pg_stat_database`,
`pg_stat_activity` count, one grouped `COUNT(*)` over `activity_log`, top-10
`pg_stat_statements` when provisioned). Counter deltas are reset-safe.
**Manual step:** provision `pg_stat_statements` (`CREATE EXTENSION …`; see
`PROVISIONING.md`) — until then slow-query telemetry reports disabled, never
an error state.

## 8. Monitoring schedule

Basic checks every 5 min (`basic_check_interval_sec`), detailed every 15 min
(`detailed_check_interval_sec`), deep diagnosis only after anomaly detection,
AI at most once per new incident within `ai_cooldown_min` (30 min default).
All intervals + thresholds (`slow_query_threshold_ms` 500,
`error_rate_threshold_pct` 5, `db_activity_spike_pct` 150,
`connection_threshold` 50, `api_latency_threshold_ms` 800,
`incident_cooldown_min` 20, `retention_days` 90) configurable in
`/saas-admin/settings` → stored in `monitoring_settings`.

## 9. Security model

Platform vs hospital session scopes (proxy + page + API enforcement);
`readonly` operators blocked from mutations (403); server-side tenant
filtering; `assertReadOnly()` on all raw SQL; sanitized query shapes (sha256)
and metrics-only LLM payloads; monitoring failure → `unknown`, never false
`critical`. Full model: `SECURITY.md`. §49 pre-production checklist: every
tenant row carries `hospital_id`; no API trusts browser `hospital_id`;
database-wide metrics are scope-marked, never attributed; cross-tenant tests
in the suite (`fingerprintFor` isolation + live 401s).

## 10. AI model/provider configuration

8 free-tier OpenAI-compatible providers (Gemini, Groq, Mistral, OpenRouter,
Ollama-local, Hugging Face, Cerebras, Together AI) with `GET /models`
connection test in Settings. Refinement runs only for new incidents when
`ai_analysis_enabled` + an active provider; system prompt pins the agent to
read-only observability engineer behaviour (telemetry-only, uncertainty
labelled, "no changes made"); any failure → deterministic summary stands,
`ai_failed` counted. Contract: `AI-DIAGNOSIS.md`.

## 11. Dashboard routes

`/saas-admin/monitoring` (overview: hospital grid, DB activity, incidents,
system health) · `/hospitals/[id]` (health, trends, incidents) ·
`/incidents` + `/incidents/[id]` (evidence, timeline, AI panel with
"manual action required", operator resolution workflow) · `/system`
(monitoring-system health: cycles, latency, AI counts, row usage, scheduler).

## 12. API routes

`GET dashboard|health|hospitals/[id]|incidents|incidents/[id]|logs|settings`
(platform session, read-only) · `POST collect` (platform session, manual run) ·
`POST incidents/[id]/status` (operator workflow) · `GET|POST
/api/cron/monitoring-collect` (bearer, scheduled run).

## 13. Tests executed

`npm test`: 45 unit (hermetic) + 9 live-gated skipped — all pass.
`npm run test:live` vs dev server: 9/9 (unauth 401s, cron bearer, hospital
refusal). `tsc --noEmit` clean, `eslint` clean on touched files. Live collect
smoke: `success`, 0 warnings; test artefacts cleaned (0 incidents).

## 14. Known limitations

- Slow-query telemetry dormant until `pg_stat_statements` is provisioned.
- Tenant activity proxy = `activity_log` aggregates (`page_visit` dominates);
  error signal = actions matching `%fail%`.
- API telemetry (`api_status`) reports `unknown` — no endpoint instrumentation
  yet; never guessed.
- First cycle after a long idle gap can fire a database activity spike
  (cumulative delta vs stale baseline); the rolling baseline absorbs it.
- Single hospital in registry (id 2); multi-tenant comparison UI is ready but
  unexercised against N>1 tenants.
- `MONITORING_LLM_*` env fallback vs Settings UI: UI (DB) wins when active.

## 15. Production deployment instructions

1. Set env vars (§5) in Vercel; use the Neon pooled `DATABASE_URL`.
2. Run migrations 0012–0014 via `scripts/apply-migration.mjs` against the
   target DB (grants for the app role must cover the new tables).
3. Deploy; monitoring has no cron. Open Monitoring and press **Run
   collection** once to take the first snapshot.
4. Log in `/saas-admin`, open Monitoring → System: the last run is
   `trigger=manual`; add an AI provider in Settings (test the connection);
   provision `pg_stat_statements` per `PROVISIONING.md`.
5. Run `npm run test:live` against the deployment base URL for boundary proof.

## 16. Rollback instructions

Monitoring is additive: stop the Vercel cron (remove the `vercel.json` entry)
to halt collection; dashboard degrades to last-known state with explicit
"unknown/stale" labelling, never false alarms. To fully remove: drop the six
`monitoring_*` + `ai_provider` tables (HMS tables untouched — the collector
never writes outside `monitoring_*`). No HMS code path depends on monitoring.

## 17. Cost/usage considerations

Per-cycle cost ≈ 5 cheap reads + ~15 small writes; 5-min cadence; 90-day
retention purge; dedup + cooldowns suppress repeat incidents/AI calls; LLM at
most ~1 call per new incident (free-tier providers, 10s abort). Monitoring
row footprint is self-reported on the System page (`monitoringRowsTotal`).
