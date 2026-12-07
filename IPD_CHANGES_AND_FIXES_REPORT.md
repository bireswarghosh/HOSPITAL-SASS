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
