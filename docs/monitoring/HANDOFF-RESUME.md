# Handoff — resume the plan here

Date: 2026-09-29. Everything below is verified working on the local dev stack
(Next.js dev on `localhost:3000`, PostgreSQL `db_flinalords_new` on `127.0.0.1:5432`,
single tenant `hospital_id=2 "LORDS HEALTH CARE (NURSING HOME)"`).

## DONE — monitoring system (all live, tsc clean project-wide)

1. **Read-only AI monitoring panel** at `/saas-admin/monitoring`
   (dashboard, hospitals, incidents + detail, system, queries pages):
   DB-wide + per-tenant health, incident dedup via
   `${hospitalId ?? 'db'}|${category}|${signal}`, **tenant-only signals for
   tenant diagnosis** (fixed a false-attribution bug — tenant snapshots mirror
   shared-DB status for display only), sections carry the
   "AI recommendation — manual action required…" notice. Business analytics
   stayed in `/saas-admin/reports` (§50).
2. **DB**: migrations `0012_monitoring`, `0013_ai_providers`, `0014_monitoring_observability`
   (`ai_calls`/`ai_failed` on execution log). Apply rule: never `prisma migrate`;
   use `node --env-file=.env scripts/apply-migration.mjs`; kill port 3000 before
   `prisma generate`. `clean npm run build` still panics (pre-existing Turbopack
   bug) — dev-server smoke is the gate.
3. **Settings → AI providers** (`/saas-admin/settings`, sidebar “Configuration”
   group): 8 free-tier OpenAI-compatible providers, `GET /models` connection
   test, AES-256-GCM keys at rest (`v1:iv:tag:ct`, derived from `JWT_SECRET`),
   never echoed (only last-4 mask), audit `ai.providers.update/test`.
4. **LLM hook wired**: refinement runs for new incidents when
   `ai_analysis_enabled` AND an active provider exists; degrades to the
   deterministic summary on failure, records `ai_confidence='high'`.
5. **§44 Monitoring System Health**: `GET /api/saas-admin/monitoring/health` +
   shared `MonitoringHealth` panel on dashboard and System page (last cycle,
   last successful run, 24h ok/failed, latency, AI counts 24h + lifetime,
   monitoring-generated DB rows, backlog, scheduler). System history table has
   AI calls/failed columns.
6. **Scheduled collection**: `GET|POST /api/cron/monitoring-collect` (Bearer
   `CRON_SECRET`, constant-time compare; 401/503, never runs unauthenticated;
   audit = execution log `trigger='cron'`), `vercel.json` `0 */5 * * *`.
   Proven: bearer smoke → `trigger=cron`, health flips `manual→cron`.
   Docs: `SECURITY.md`, `PROVISIONING.md` §3, `MONITORING-DESIGN.md`,
   `DATABASE-MODEL.md` all updated.

## STATE LEFT CLEAN

- DB pristine: 0 `ai_provider` rows, 0 incidents, exec logs ≤ id 6, 66
  monitoring rows, thresholds default (`connection_threshold=50`).
- Reusable smoke scripts in `app/scripts/`: `smoke-ai-counters.js`
  (§44 counters via stub AI), `smoke-cron.js` (401/401/200 + scheduler flip).
  `CRON_SECRET` lives only in `.env` (git-ignored). Login
  `superadmin` / `LordsAdmin@123` (cookie body uses `username`, `rememberMe`;
  send JSON via file — inline `-d` breaks in this shell).
- Minor pre-existing fixes applied: `discert/route.ts` `admissionId` →
  `admitionId` typo; removed unused `BLOCK_COLUMN` in `discert/[id]/route.ts`;
  `src/proxy.ts` matcher now skips all of `/_next` (the HMR websocket
  `/_next/hmr` was hitting the auth redirect — `ERR_INVALID_HTTP_RESPONSE`).

## START NEXT TIME FROM HERE — UPDATE 2026-09-29 (§43 DONE)

**§43 TESTING — implemented (`npm test` = `vitest run`, 54 tests, all green):**
- Runner: `vitest@5` + `vite` (dev-only, `--legacy-peer-deps` for pinned
  `@types/node@20`), `vitest.config.ts` stubs `server-only` and replaces
  `@/lib/prisma` with a throwing proxy — unit tests cannot touch Postgres.
- Unit (45, hermetic): `types` (severity math), `diagnosis` (all detectors,
  thresholds, escalation, tenant-only attribution, honesty contract
  `requires_human_action` + labelled evidence strength, `api_status` always
  unknown), `sanitize` (PHI redaction, shape-hash stability), `incidents`
  (fingerprint format/isolation, status allowlist), `safety` (13-keyword
  blocklist, all 8 real collector SELECTs pass, no false positives on
  `createdAt`/`xact_commit`), `settings` (defaults + patch coercion),
  `llm` (null-on-any-failure, trim, telemetry-only payload, 10s abort).
- Live boundary (9, `npm run test:live` vs dev server, skipped otherwise):
  unauth → 401 on all 6 monitoring reads + collect, cron no/wrong bearer →
  401, hospital session → 401 on platform monitoring.
- Prod deltas (additive only): new `src/lib/monitoring/safety.ts`
  (`assertReadOnly`, wired into all 8 raw-SQL sites in `db.ts`/`queries.ts`);
  `fingerprintFor` exported; `coerceSettingsPatch` extracted (logic
  unchanged). `tsc` + `eslint` clean on all touched files.
- Verified: full `npm test` 45 passed/9 skipped; `test:live` 9 passed;
  manual collect cycle `success` (0 warnings), test incident + snapshot
  cleaned up (0 incidents, 6 snapshots, 63 metrics, exec +1 audit row kept).

**Still open:** housekeeping only — provision `pg_stat_statements` (unlocks
slow-query telemetry), decide whether repo-wide eslint (legacy dashboard
violations) matters.

## APP-BANNER-SETTINGS PORT 2026-09-29

- Ported legacy `AppBannerSettings.jsx` (`GET/POST/PUT/DELETE /app-banners`,
  inline add/edit form, card grid) to `/(dashboard)/app-banner-settings` +
  `/api/app-banners[/[id]]` (sidebar entry already pointed here).
- Image contract 1:1 (multipart `banner_image`, `image/*`, 5 MB, memory
  upload stored as base64 data URL in `image_url` — no disk files, matching
  the 3 legacy rows). Ordering sort_order ASC + newest first kept.
- Verified live: 3 legacy banners render, upload→update→delete probe (0
  orphans), page 200. Suite 69/69, tsc + eslint clean.

## PRESCRIPTION-DELIVERY PORT (+ rename) 2026-09-29

- Ported legacy `PrescriptionDelivery.jsx` (`GET/POST /prescription-delivery`,
  date filters, patient quick-pick, add/edit drawer, delete) to
  `/(dashboard)/prescription-delivery` + `/api/prescription-deliveries[/[id]]`
  (+ `[id]/status`), reusing `/api/booking-patients`.
- Sidebar renamed `ClipboardPlus Delivery` → **Prescription Delivery** with URL
  `/ClipboardPlus-delivery` → `/prescription-delivery` (permission key
  `bookingApp_prescriptionDelivery` unchanged — saved permissions keep working;
  the old URL was only ever the catch-all placeholder).
- Upload contract 1:1 (multipart `prescription_image`, jpeg/png/pdf, 5 MB,
  `prescription_<ts>-<rand>.<ext>`, filename-only column, served at
  `/uploads/prescriptions/<file>` session-gated like ambulance logos).
  Validation mirrors the controller (patient must exist, home delivery needs
  location+address). Statuses pending/confirmed/delivered/cancelled.
- Verified live: 13 legacy rows, create+file serve+status+delete probe (row +
  file cleaned), page 200. Suite 69/69, tsc + eslint clean.

## NURSING-BOOKINGS PORT 2026-09-29

- Ported legacy `NurshingBookingList.jsx` (date filters, package/patient
  dropdowns, existing-vs-new patient flow, add/edit modal, delete) to
  `/(dashboard)/nursing-bookings` + `/api/nursing-bookings[/[id]]`, reusing
  the parallel stream's `/api/nursing` + `/api/nursing/packages` and the
  existing `/api/booking-patients` (paginated quick-pick with Prev/Next).
- Validation mirrors `nursingBookingController.js` (package must exist;
  existing=yes needs a real `admition.AdmitionId`; existing=no needs full
  details; dates ordered). Dates render DD/MM/YYYY from ISO slices (no TZ
  drift); advance shows ₹ with en-IN grouping; legacy status badges kept.
- Verified live: 16 existing rows, date filter, create→update→delete probe
  (0 orphans), page 200. Suite 69/69, tsc + eslint clean on touched files.

## PICKUP-REQUESTS PORT 2026-09-29

- Ported legacy `PickupRequestList.jsx` (`GET/POST /pickup`, date filters,
  ambulance+patient dropdowns, add/edit modal, delete) to
  `/(dashboard)/pickup-requests` + `/api/pickup-requests[/[id]]`, reusing the
  existing `/api/ambulances` + `/api/booking-patients` for dropdowns.
- Response keeps the legacy shape (snake_case + camelCase aliases +
  `ambulance_name`/`patient_name` joins). Two deliberate PG-driven divergences:
  `ambulance_id` is required (NOT NULL in PG; legacy MySQL allowed null) and
  address columns store `''` not null. Added a read-only status pill (pending
  default) — legacy never surfaced it.
- Verified live: 8 existing rows listed, date filter, create→update→delete
  probe (0 orphans), page 200. Suite 69/69, tsc + eslint clean. NOTE: the
  other workstream's `src/app/api/nursing/` currently has its own tsc errors —
  not ours, not touched.

## AMBULANCE-LIST PORT 2026-09-29

- Ported legacy `AmbulanceList.jsx` (`GET /ambulance` CRUD + logo upload) to
  `/(dashboard)/ambulance-list` + `/api/ambulances[/[id]]` (Prisma models
  already existed; sidebar link already pointed here).
- Upload contract kept 1:1 (multipart `logo`, images only, 5 MB, stored under
  `public/uploads/ambulance/` so legacy `/uploads/ambulance/*.png` URLs keep
  working); update replaces + deletes old file best-effort, delete removes
  file. `/public/uploads/` git-ignored. Serving is session-gated (200 auth,
  307→login anonymous) — stricter than legacy public static, correct here.
- Verified live: list 2 legacy rows, create+logo serve+update+delete probe
  (row + file cleaned, 0 orphans), page 200. Suite 69/69, tsc + eslint clean.

## HELP & SUPPORT (hospital /Help + platform /saas-admin/help) 2026-09-29

- **Tables** (migration `0017`): `support_ticket` (tenant-scoped,
  open→in_progress→resolved), `support_ticket_message` (hospital/platform
  thread), `platform_support_config` (single row: WhatsApp/call/email/hours +
  toggles; empty = "not configured yet", never invented).
- **APIs:** hospital `/api/support/{config,tickets,tickets/[id],tickets/[id]/messages}`
  (`getHospitalSession`, hospital-scoped); platform
  `/api/saas-admin/support/{tickets,tickets/[id],tickets/[id]/status,config}`
  (`requireSaasAccess`, write-gated mutations); all failure responses logged
  via `logApiError`. Hospital follow-up on resolved reopens to in_progress.
- **Pages:** hospital `/Help` (dark hero, WhatsApp wa.me / tel: / mailto
  cards with graceful empty states, ticket form, expandable threads + reply);
  platform `/saas-admin/help` (open/in-progress/resolved hero counts, filterable
  queue, inline thread + reply-with-status + status buttons, contact config
  editor). Sidebar `Help & Tickets` added; topbar Help now routes to `/Help`.
- **Bug caught live:** hospital page posted to `…/tickets/[id]/messages` but
  only `POST …/tickets/[id]` existed — the `[...slug]` catch-all swallowed it
  as "Module coming soon". Created the dedicated `messages/route.ts` and
  removed the duplicate POST. Full lifecycle verified live
  (open→reply→resolve→reopen, 3 msgs), then probe ticket deleted + config
  cleared so the owner enters real numbers.
- Suite 69/69 (incl. live), tsc + eslint clean. NOTE: dev server restarted
  twice more for `prisma generate` (new models).

## HOSPITAL DETAIL REDESIGN 2026-09-29

- **Data:** `getHospitalDetail` now returns `database` (latest shared-DB
  snapshot + commit rate + active queries + 24h slow-pattern count + stale),
  `timeline` (last 14 tenant snapshots), `actionBreakdown` (top-8
  `activity_log` actions, trailing hour, aggregates only), `latest.stale`.
- **Page:** dark hero (initial avatar tinted by overall status, open-incident
  pill, snapshot time), 4 premium status tiles, status-aware KPI cards (DB
  connections + commit rate replace the filler cards), "Shared database —
  affects this tenant" card (connections / active queries / commit rate /
  slow patterns), status-timeline bars, top-actions panel, kept MiniBars
  trends + polished incident table.
- Verified live on hospital 2: healthy/normal, 6 connections, 384/min, page
  200. `tsc` + `eslint` clean.

## API ERROR LOG + MEASURED api_status 2026-09-29

- **Why API was `unknown`:** no instrumentation existed; the engine refused to
  guess (§17/§33). Now measured from `monitoring_api_log` (migration `0016`).
- **Capture:** `src/instrumentation.ts` `onRequestError` logs every unhandled
  500 globally (zero route changes); `src/lib/api-log.ts` (`shapeApiPath`,
  `redactMessage`, `apiFingerprint`, best-effort `logApiError`) wired into all
  10 monitoring/cron route failure responses (400/404/500). 401/403 never
  logged (access control working, not an issue).
- **Engine:** `assessHealth` derives api_status (5xx≥3 critical, 5xx≥1
  warning, 4xx≥10 warning, else healthy); new `api` diagnosis finding on 5xx;
  incidents keyed `db|api|server_errors`; retention purges the log.
- **Panel:** dashboard "API error log" card (status pills, method chips,
  shaped endpoints, samples, hits, last seen) + API tile shows live error
  counts. Verified live: 3 probe failures logged, grouped, `api_status:
  healthy`, page 200. Suite: 64/64 (incl. live), tsc + eslint clean.
  NOTE: dev server was restarted for `prisma generate` (new model).

## UNKNOWN-PANEL FIX + REDESIGN 2026-09-29

- **Root cause of all-`unknown`:** `getDashboardData` keyed every snapshot to
  the latest `cycle_id`. The §43 verification cycle's snapshot row had been
  deleted during cleanup, so `database`/`latest` came back null; additionally
  the collector skipped quiet hospitals, so tenant rows were null most cycles.
- **Fix:** collector now writes a tenant snapshot per hospital every cycle
  (quiet = healthy zeros; `unknown` reserved for monitoring failure, §33);
  `getDashboardData` falls back to the most recent snapshot per scope/hospital
  with a `stale: true` flag when it predates the latest cycle.
- **Redesign:** status-aware KPI gradients (green Database when healthy, muted
  all-clear incidents), premium shared-DB tiles with accent bars + icon chips,
  per-severity incident bars, tenant rows with initial chips / error-rate bars
  / open-count pills / stale chips, polished system-health tiles.
- Verified live: fresh cycle `success` (2 snapshots, 0 incidents); dashboard
  API returns healthy DB + healthy tenant zeros, `stale: false`; page 200.
  `tsc` + `eslint` clean.

## §41 + §51 DONE 2026-09-29

- `docs/monitoring/ARCHITECTURE.md` written (the missing §41 doc — all five
  now exist: ARCHITECTURE, MONITORING-DESIGN, SECURITY, DATABASE-MODEL,
  AI-DIAGNOSIS).
- `docs/monitoring/FINAL-DELIVERABLE.md` written (§51: architecture, files
  created/modified, migrations 0012–0014, env vars, Vercel/Neon config,
  schedule, security model, AI config, dashboard + API routes, tests,
  limitations, deploy/rollback, costs). One fix applied after verification:
  incident status transition is `POST`, not `PATCH`.
**Observation:** first cycle after a ~1-day idle gap fires a `database`
activity spike (cumulative delta vs stale baseline) — cold-start artifact,
rolling baseline absorbs it; consider documenting in §51 limitations.

## START NEXT TIME FROM HERE (older — §43 item above is now done)

1. **`docs/02_WORKFLOW_PLAN_PHASES.md` (repo root) — the migration master plan.**
   The monitoring carve-out is done; the remaining spec items are:
   - **§43 TESTING** (still open): automated suite for security
     (unauthorized admin / cross-tenant / credential exposure), monitoring
     (high activity, timeout, API errors, slow query, monitoring failure),
     AI (duplicates, false positives, low-confidence), infra (Vercel timeout,
     Neon failure). No test framework exists yet — start here.
   - **§51 FINAL DELIVERABLE DOC**: architecture, files, migrations, env,
     Vercel/Neon config, monitoring schedule, security model, AI config,
     routes, tests, limitations, deploy/rollback, costs. Draft after §43.
2. Housekeeping worth doing eventually: provision `pg_stat_statements` manually
   in the DB (unlocks slow-query telemetry), and decide whether
   repo-wide eslint (legacy dashboard violations) matters.
