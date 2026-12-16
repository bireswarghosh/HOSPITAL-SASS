# Indoor (IPD) Fixes & Developer Handoff Changelog

This document tracks every bug, root cause, code change, and UI/API improvement made across the **Indoor (IPD)** modules so it can be shared directly with the original developer.

---

## Fix #1 — Bed Transfer (`/BedTransfer`) Transaction Timeout & Fullscreen Modal Layout

- **Date:** 2026-12-16
- **Module / URL:** `/BedTransfer` (`POST /api/admition-beds`, `DELETE /api/admition-beds`)

### 1. Intermittent Prisma Transaction Error on Bed Transfer
- **Symptom:** Submitting a bed transfer occasionally threw a Prisma transaction error (`P2028` / transaction timeout) on the first attempt, then succeeded on retry.
- **Root Cause:**
  - `POST` and `DELETE` handlers in `src/app/api/admition-beds/route.ts` executed `LOCK TABLE admitionbed IN EXCLUSIVE MODE` inside `prisma.$transaction(async (tx) => { ... })` with Prisma's default 5-second (`5000ms`) interactive transaction timeout.
  - Under serverless PostgreSQL (`connection_limit=1`, cold starts, or concurrent requests across hospitals), a full-table exclusive lock + 5s timeout caused transient failures.
- **Fix Applied:**
  - Replaced `LOCK TABLE admitionbed IN EXCLUSIVE MODE` in both `POST` and `DELETE` with a tenant- and admission-scoped transaction advisory lock:
    ```sql
    SELECT pg_advisory_xact_lock(hashtext($1 || ':' || $2))
    ```
    scoped to `(hospital_id, admissionId)`, so concurrent transfers for different admissions or different hospitals never block each other.
  - Increased interactive transaction limits on both `prisma.$transaction` calls to `{ maxWait: 10000, timeout: 20000 }`.

### 2. Bed Transfer Modal Width & Squished Transfer History Input Boxes
- **Symptom:** The Bed Transfer popup modal (`max-w-6xl`) was too narrow for the 12-column `TRANSFER HISTORY` editable table, causing `Rate` and `To Day Rate` input boxes to shrink to tiny `:` widths.
- **Fix Applied:**
  - Expanded the Bed Transfer dialog in `src/app/(dashboard)/BedTransfer/page.tsx` to near-fullscreen (`h-[96vh] w-[97vw] max-w-[1680px]`).
  - Updated `src/components/bed-transfer/bed-transfer-detail.tsx`:
    - Increased `TRANSFER HISTORY` table `min-w` from `920px` to `1260px`.
    - Added explicit `min-w-[96px]` on `Rate` and `To Day Rate` inputs, `min-w-[130px]` on `A Date` / `R Date` inputs, `min-w-[110px]` on `A Time` / `R Time` inputs, and `whitespace-nowrap` on `Department` and `Bed No` cells.

### Files Modified
- `src/app/api/admition-beds/route.ts`
- `src/app/(dashboard)/BedTransfer/page.tsx`
- `src/components/bed-transfer/bed-transfer-detail.tsx`
- `INDOOR_FIXES_CHANGELOG.md` (created)

---

## Fix #2 — Final Bill (`/fina-bill-add-copy`, `/fina-bill-list2`, `/fina-bill-copy/[id]/[mode]`) Calculation Parity & Multi-Tenant Hardening

- **Date:** 2026-12-16
- **Module / URLs:** `/fina-bill-add-copy`, `/fina-bill-list2`, `/fina-bill-copy/[id]/[mode]`, `GET /api/fb/prepare`, `GET /api/fb/bed-preview`, `POST /api/fb`, `PUT /api/fb/[id]`

### 1. Service Charges (`DagP`) Table Mismatch (`0` vs `10%`)
- **Symptom:** Prepared Final Bills always computed `Service Charges` as `0`, even for hospitals with `DagP = 10` configured in Indoor Parameter Setup.
- **Root Cause:** `src/lib/final-bill-prepare.ts` queried `SELECT "DagP" FROM "dparamitersetup" WHERE "hospital_id" = $1::integer` (which failed silently because `DagP` lives in `paramiterindoor`, matching legacy `/parameters`).
- **Fix Applied:**
  - Updated `src/lib/final-bill-prepare.ts` to query `SELECT "DagP" FROM "paramiterindoor" WHERE "hospital_id" = $1::integer LIMIT 1`.
  - Updated `GET /api/fb/bed-preview` (`src/app/api/fb/bed-preview/route.ts`) and `fetchBedPreviewWithMeta` (`src/lib/bed-windows.ts`) to also fetch `b."ServiceCh"` + `paramiterindoor."DagP"` and return `dagP` and `bedServiceCharge`.
  - Updated `src/components/fina-bill-add/final-billing-add.tsx` and `src/components/fina-bill-copy/final-billing-copy.tsx` so changing `BillDate` or `ReleaseTime` live-recalculates **both** `Bed Charges` and `Service Charges` (`SlNo: 7` + `SERVICE CHARGES` row in `finalbillalldtl`), and persists both on save.

### 2. Diagnostic Receipt Discounts & Case Cancellation Parity
- **Symptom:** Diagnostic dues in `prepareFinalBill` omitted receipt-level discounts stored in `moneyreceipt01.DiscAmt` and did not match all legacy cancellation conditions.
- **Fix Applied (`src/lib/final-bill-prepare.ts`):**
  - Ordered `moneyreceipt01` rows chronologically (`ORDER BY "ReceiptDate" ASC NULLS LAST, "ReceiptTime" ASC NULLS LAST, "ReceiptId" ASC`).
  - Computed `disc = Math.max(num(item.DescAmt) || num(item.Desc), num(receipts[0]?.DiscAmt)) + receipts.slice(1).reduce((s, m) => s + num(m.DiscAmt), 0)`.
  - Matched legacy fallback & full-cancellation check: `(num(item.GrossAmt) || num(item.Total)) - num(item.CTestAmt)`, `allTestsCancelled`, and `(num(item.CTestAmt) > 0 && num(item.GrossAmt) === 0)`.

### 3. Indian Financial Year (`getSessionYear`) & Timezone-Safe Date Strings
- **Symptom:** `splitBedHistoryDateWise` used `.toISOString().split('T')[0]` (UTC shift risk on IST dates), and `POST /api/fb` used calendar year instead of Indian Apr–Mar financial year.
- **Fix Applied:**
  - Replaced `.toISOString().split('T')[0]` in `src/lib/final-bill-prepare.ts` with local `fmtYmd`.
  - Updated `getSessionYear()` in `src/app/api/fb/route.ts` to use `m >= 4 ? '${yy}-${next}' : '${prev}-${yy}'` (Apr–Mar FY, matching historical `001536/25-26` vs `000740/26-27` IDs).
  - Increased interactive `$transaction` timeouts to `{ maxWait: 10000, timeout: 20000 }` on `POST /api/fb` and `PUT /api/fb/[id]`.

### Files Modified
- `src/lib/final-bill-prepare.ts`
- `src/lib/bed-windows.ts`
- `src/app/api/fb/route.ts`
- `src/app/api/fb/[id]/route.ts`
- `src/app/api/fb/bed-preview/route.ts`
- `src/components/fina-bill-add/final-billing-add.tsx`
- `src/components/fina-bill-copy/final-billing-copy.tsx`

---

## Fix #3 — Discharge (`/discharge`, `/discharge/[id]/advice`) Multi-Tenant Join Scoping & Transaction Timeouts

- **Date:** 2026-12-16
- **Module / URLs:** `/discharge`, `/discharge/[id]/advice`, `/api/discert`, `/api/discert/[id]`, `/api/discert/[id]/emr`, `/api/discertdtl/[id]`

### Root Causes & Fixes
1. **Strict Multi-Tenant `hospital_id` Join Filters:**
   - Added `AND b."hospital_id" = a."hospital_id"` (`bedmaster`) and `AND di."hospital_id" = a."hospital_id"` (`departmentindoor`) in `GET /api/discert` and `GET /api/discert/[id]`.
   - Added `AND "hospital_id" = $2::integer` on `doctormaster` lookup in `GET /api/discert/[id]`.
2. **Prisma Serverless Transaction Timeouts:**
   - Added `{ maxWait: 10000, timeout: 20000 }` on `$transaction` in `POST /api/discert`, `DELETE /api/discert/[id]`, `PUT /api/discert/[id]/emr`, and `PUT /api/discertdtl/[id]`.
3. **Discharge-to-Diet-Chart Quick Links:**
   - Added a **Diet Chart** button in `/discharge` table row actions and `/discharge/[id]/advice` header toolbar linking directly to `/PatientDietChart?admitionId=...&disCerId=...`.

### Files Modified
- `src/app/api/discert/route.ts`
- `src/app/api/discert/[id]/route.ts`
- `src/app/api/discert/[id]/emr/route.ts`
- `src/app/api/discertdtl/[id]/route.ts`
- `src/app/(dashboard)/discharge/page.tsx`
- `src/app/(dashboard)/discharge/[id]/advice/page.tsx`

---

## Feature #4 — Multi-Tenant Diet Chart System (`/DietChartMaster`, `/PatientDietChart`)

- **Date:** 2026-12-16
- **Routes / URLs:** `/DietChartMaster` (`Indoor Master (IPD)`), `/PatientDietChart` (`Indoor (IPD)`)

### Architecture & Implementation
1. **PostgreSQL Multi-Tenant Tables & Per-Hospital Seed (`src/lib/diet-chart.ts`):**
   - Idempotently creates `"diet_chart_templates"` and `"patient_diet_charts"`, each scoped with `"hospital_id" INTEGER NOT NULL DEFAULT 1` and composite tenant indexes (`diet_chart_templates_hospital_idx`, `patient_diet_charts_hospital_adm_idx`, unique `("hospital_id", "admition_id", "template_id")`).
   - Seeds each hospital's default `'Standard Diet Chart (Diabetic and General)'` template on first access.
   - Integrates with Google Docs & Drive (`src/lib/google-docs.ts`): template Google Doc creation, `.docx`/`.html` upload (with built-in zero-dependency `zlib` DOCX XML fallback), A4 margin presets (`standard` vs `letterhead`), patient Google Doc copy + 5x4 patient/Code128 barcode header injection (`setDietChartHeader`), and HTML sync/export.
   - Also supports direct offline HTML customization/saving so every hospital can edit & A4-print diet charts immediately even without Google OAuth linked.
2. **API Endpoints:**
   - `GET/POST /api/dietchart` & `GET/PUT/DELETE /api/dietchart/[id]` (legacy `dietchart` plan catalogue scoped to `hospital_id`).
   - `GET/POST /api/diet-chart-docs/templates`, `PUT/DELETE /api/diet-chart-docs/templates/[id]`, `POST .../get-or-create`, `POST .../sync`, `POST .../unlink`, `POST .../upload-docx`.
   - `GET /api/diet-chart-docs/patients` (paginated `discharged` / `admitted` / `all` filters scoped to `hospital_id`), `POST /api/diet-chart-docs/patient/open`, `POST /api/diet-chart-docs/patient/sync`, `POST /api/diet-chart-docs/patient/delete`.
3. **Frontend & Sidebar Navigation:**
   - Created `src/app/(dashboard)/DietChartMaster/page.tsx` and `src/app/(dashboard)/PatientDietChart/page.tsx` (with tenant-dynamic A4 print header from `/api/hospital-settings`, `JsBarcode` Code128 barcode, and Dietitian signature footer).
   - Added `Patient Diet Chart` (`/PatientDietChart`) under **Indoor (IPD)** and `Diet Chart Master` (`/DietChartMaster`) under **Indoor Master (IPD)** in `src/components/shell/sidebar-nav.ts`.
