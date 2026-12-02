# Local → Prisma production DB sync — handoff (paused, continue tomorrow)

**Date paused:** 23 Nov 2026
**Goal:** copy rows that exist in the local Postgres but are missing from the live
Prisma Postgres, **without creating duplicates and without overwriting anything**.

---

## 1. Databases inspected (read-only check, already done)

| | Local (`.env` `DATABASE_URL`) | Remote (Prisma) |
|---|---|---|
| Version | PostgreSQL 18.4 (Windows) | PostgreSQL 17.2 (Prisma Cloud, linux) |
| Tables | 418 | **368** |
| Rows (common tables) | 8,259,169 | 8,095,128 (at first check) |

Findings:

- **50 local tables do not exist remotely**: the whole `mrd_*` module,
  `hospital_module`, `hospital_role`, `hospital_video_provider`, `hospital_lead`,
  `firebase_settings`, `ai_voice_history`, reminder/token/device tables and
  `_prisma_migrations`. These need **schema migrations, not a data upload** — the
  sync script deliberately does not create tables on production.
- **Remote is ahead in 18 tables** (e.g. `review_social_event` 982 vs 7,
  `appointment_booking_app_nursing_bookings` 16 vs 13) → local is stale there and
  those tables are skipped automatically.
- **Real missing business rows**, counted by primary key (not just row deltas):
  - `case01` **1,002**
  - `moneyreceipt01` **1,384**
  - `admition` **199**
  - `patientregistration` **356**
- 14 tables have **no primary key** (clinical detail: `testproval`,
  `finalbillalldtl`, `finalbilldtl`, `discertdtl`, `finalbillbeddtl`,
  `admitionbed`, `diadtl`, `chiefdtl`, `pasthistorydtl`, `invstdtl`,
  `otbilldtl`, `outdoorbilldtl`, `outdoorbillmst`, `doctorvisitdt`) with
  ~10,740 extra rows in total.
- Extra rows are dominated by logs: `whatsapp_logs` +95,012 and
  `activity_log` +43,464. **The user explicitly chose to upload everything,
  including logs.**

---

## 2. Tooling created

### `scripts/sync-to-prisma.js`

Duplicate-safe, idempotent, resumable.

```powershell
# env (only needed for the shell session)
$env:PRISMA_DATABASE_URL='postgres://…@db.prisma.io:5432/postgres?sslmode=require'

node scripts/sync-to-prisma.js            # DRY RUN (default, writes nothing)
node scripts/sync-to-prisma.js --apply    # write
node scripts/sync-to-prisma.js --apply --tables=case01,moneyreceipt01
node scripts/sync-to-prisma.js --apply --exclude=activity_log
```

Safety rules implemented:

1. **Tables with a PK** → `INSERT … ON CONFLICT (<pk>) DO NOTHING`; existing
   remote rows are never duplicated or modified.
2. **Tables without a PK** → each row is md5-hashed (shared columns only) on both
   sides and only the *surplus* copies are inserted, so identical rows already on
   remote are not added again.
3. No deletes. Remote-only rows untouched.
4. Only the intersection of local/remote columns is written (schema drift safe).
5. Per-table error isolation: a failure is logged and the run continues.
6. Serial sequences are advanced after inserts (`setval`) so future app inserts
   don't collide.
7. Skips tables where `remote >= local` (nothing to add by count).

### `scripts/verify-sync.js`

Read-only check: lists every common table where `local > remote` after the sync
(i.e. rows that still could not be placed).

```powershell
$env:PRISMA_DATABASE_URL='…'
node scripts/verify-sync.js
```

---

## 3. Where the live sync stopped / was hardened

First `--apply` run hit the 40-minute shell cap (resumable by design). The second
background run died with **`ECONNRESET` on the TLS socket** while paging
`casedtl01` — an unhandled client error, not a data problem.

The tool was hardened:

- both clients attach an `error` handler (a dropped socket can no longer crash the
  process),
- `keepAlive`, `connectionTimeoutMillis`, `query_timeout` / `statement_timeout`,
- per-table retry with a fresh connection when the error looks network-related,
- **keyset algorithm for PK tables**: read local keys → read remote keys in 50k
  pages → fetch and insert only the missing rows (≈11 remote reads for a 517k-row
  table instead of ≈2,600 round trips),
- serial sequences bumped with `setval` after inserts.

Rows **already committed** to production:

- `bloodformat` +272
- `camping` +3 · `camping_doctors` +3 · `camping_leads` +66
- **`case01` +1,002**
- **`case_bill_dtl` +3,751**
- `case_test_data` +1,161
- `activity_log` now matches local (179,672) — the earlier run copied it
- `casedtl01` remote 517,830 vs local 517,818 (production received live rows)
- booking-app tables: ambulance / appointments / nurses / categories / patient
  processed; package services still blocked by an FK.

Re-running is always safe: `ON CONFLICT DO NOTHING` for PK tables and md5
surplus-only inserts for no-PK tables mean nothing is duplicated.

**Remaining work list (dry run, second pass):** `appointment_booking_app_appointments`
(+19), `appointment_booking_app_package_services` (FK), `cashless` (+2),
`chiefdtl` (hash), `diadtl` (hash), `discert` (+110), `discertdtl` (hash),
`doctormaster` (+22), `doctorvisit` (+210), `doctorvisitdt` (hash), `fb` (+203),
`finalbillalldtl` (hash), `finalbillbeddtl` (hash), `finalbilldtl` (hash),
`generic_medicines` (+50), `google_oauth_config` (+3), `health_card_members`
(+17), `health_card_plans` (+3), `health_cards` (+9), `hospital_user` (+1),
`indoormoneyreecipt` (+359), `invstdtl` (hash), `loyalty_accounts` (+5),
`loyalty_ledger` (+12), `moneyreceipt01` (+1,384), `monitoring_api_log` (+292),
`notifications` (+88), `otbill` (+21), `otbilldtl` (hash), `outdoorbilldtl`
(hash), `outdoorbillmst` (hash), `outdoorothercharge` (+1), `pasthistorydtl`
(hash), `patient_daily_due` (+2), `patientregistration` (+356), `patientvisit`
(+326), `plan` (+2), `productivity_log` (+379), `saas_activity_log` (+175),
`testproval` (hash, 393k rows — slowest).

**A third `--apply` pass was running when this note was updated**
(log: `sync-apply-3.log`).

---

## 4. Continue tomorrow — next steps

1. Check whether the third `--apply` pass finished:
   ```powershell
   Get-Content sync-apply-3.log | Select-Object -Last 20
   Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
     Where-Object { $_.CommandLine -like '*sync-to-prisma*' }
   ```
2. Re-run the sync until a pass finishes with no large inserts (it is safe and
   idempotent):
   ```powershell
   $env:PRISMA_DATABASE_URL='…'
   node scripts/sync-to-prisma.js --apply
   ```
3. Run the verifier and work through any `BEHIND` tables:
   ```powershell
   node scripts/verify-sync.js
   ```
4. Re-try `appointment_booking_app_package_services` **after** its parent package
   rows exist (run with `--tables=appointment_booking_app_package_services`).
5. Expect the no-PK hash tables (`testproval` 393k, `finalbilldtl` 100k, …) to be
   the slowest step — they scan the whole local table to detect surplus copies.
6. Decide (not done, needs approval): whether the **50 remote-missing tables**
   should be created via Prisma migrations. The sync intentionally does not do
   DDL on production.
7. Housekeeping: delete the temporary probe files in the repo root
   (`probe-*.js`, `probe-*.json`, `sync-apply*.log`, `sync-errors.log`) once the
   sync is confirmed complete, and keep `scripts/sync-to-prisma.js` +
   `scripts/verify-sync.js` for future runs.

---

## 5. Notes / gotchas

- The Prisma URL contains a secret — never commit it; pass it via
  `PRISMA_DATABASE_URL` in the shell only.
- `pg` prints an SSL warning about `sslmode=require` being treated as
  `verify-full`; harmless here.
- Production keeps receiving rows while the sync runs, so "remote ≥ local" is a
  normal end state and some tables will show remote ahead of local.
- Local `whatsapp_logs` / `activity_log` are being uploaded per the user's
  explicit "everything including logs" choice.
