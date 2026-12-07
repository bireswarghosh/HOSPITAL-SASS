# Indoor / IPD Module — Bugs Found, Multi-Tenant Gaps & Fixes Report

**Project:** AppstroMed Multi-Tenant Hospital SaaS (`https://appstromate.vercel.app`)  
**Modules Covered:** `/PatientRegistrationDetail`, `/PatientRegistrationList`

---

## 1. Issues Found & Fixed

### A. `Day Care Rate` Not Populating on Particular Selection (`/PatientRegistrationDetail`)
- **Bug Found:** Selecting a Day Care item (`M1`, `M2`, etc.) from the **Particular** dropdown updated `DayCareId` only and never populated `DayCareRate` (always stayed `0`), because `norm(dc, 'DayCareId', 'DayCare')` discarded the `Rate` field.
- **Fix Applied:** Stored `dayCareRates` map from `/api/day-care` and updated `DayCareId` `onChange` in `src/components/patient-admission-form.tsx` to populate `DayCareRate` immediately (and reset to `0` when `DayCareYN` is `N`).

### B. `daycare` Master API Missing `hospital_id` Isolation (`/api/day-care`)
- **Bug Found:** `GET /api/day-care` queried `prisma.daycare.findMany({ where: {} })` without any `hospital_id` filter—leaking Day Care particulars globally across hospitals.
- **Fix Applied:** Scoped `GET /api/day-care` strictly by `hospital_id = tenant.hospitalId` (no global `NULL` fallback). Verified all 9 other IPD dropdowns (`subdepartments`, `disease`, `mexecutives`, `referals`, `packages`, `bed`, `bookings/search`, `admissions`, `doctors`) are strictly `hospital_id` scoped.

### C. `OPD Visit Selection` Modal Search Slow / Stuck (`Loading...`)
- **Bug Found:** `GET /api/patient-visits?search=...` queried `patientregistration` with no `take` limit or `ORDER BY`, causing slow scans when searching OPD visits from `/PatientRegistrationDetail`; also the modal only searched on Enter/button click.
- **Fix Applied:** Added `orderBy: { RegistrationDate: 'desc' }, take: 200` to the `patientregistration` search in `src/app/api/patient-visits/route.ts` and added 300ms live debounced search in the `OPD Visit Selection` modal.

---

## 2. `/OTBillingIpd` (OT Operating Billing) Fixes

### A. `500 Internal Server Error` on Create & N+1 Detail Inserts
- **Bug Found:** `otbill` columns (`OTType`, `anttype`, `Findings`, `Unit`) have strict Postgres `VarChar(20)` / `VarChar(250)` limits, causing `500` when longer strings were passed, or when `BillDate` was empty. Also `otbilldtl` rows were inserted in an N+1 loop inside the transaction.
- **Fix Applied:**
  - Enforced safe column-length slicing (`slice(0, 20)` / `slice(0, 250)`) and defaulted `BillDate` to today in `src/lib/ot-billing.ts`.
  - Replaced N+1 `otbilldtl` inserts with a single batch `INSERT` in `src/app/api/ot-billing/route.ts`.
  - Created composite index `idx_otbill_hosp_date` on `otbill (hospital_id, "BillDate" DESC)`.

### B. Newly Created OT Invoice Not Appearing in List
- **Bug Found:** After creating an OT invoice, `OTBillingIpd/page.tsx` opened the view drawer without refreshing the table (`load(1)`), and if the invoice `BillDate` was outside the current filter (e.g. created right around midnight), the table showed `No OT invoices found`.
- **Fix Applied:** Auto-widened the active `fromDate` / `toDate` filter to include the created invoice's `BillDate` and immediately called `await load(1)` before opening the view drawer.
