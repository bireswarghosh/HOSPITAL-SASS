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
