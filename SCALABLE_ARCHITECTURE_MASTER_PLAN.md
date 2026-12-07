# AppstroMed Multi-Tenant SaaS — Scalable Architecture, Indexing & Master TODO Plan

**Stack:** Next.js 16 (App Router) + Prisma + PostgreSQL (`db.prisma.io`)  
**Live Deployment:** `https://appstromate.vercel.app`  
**Architecture Goal:** Serve 100+ independent hospitals/branches with sub-100ms report/dashboard queries, strict `hospital_id` isolation, and 100% parity with legacy production (`https://hospital.lordshealthcare.org/`).

---

## 1. Database Indexing Strategy (Applied & Ongoing)

Every high-volume multi-tenant table MUST filter by `hospital_id` first, followed by the sort/range column (`date` / `created_at` / `RegistrationId`).

### Active Composite Indexes (Applied on `db.prisma.io`)
| Table | Index Name | Columns | Primary Query Served |
| :--- | :--- | :--- | :--- |
| `patientvisit` | `idx_pv_hosp_date` | `(hospital_id, "PVisitDate" DESC)` | Visit List, OPD Report Center |
| `patientvisit` | `idx_pv_hosp_reg` | `(hospital_id, "RegistrationId")` | Patient Visit History |
| `outdoorbillmst` | `idx_obm_hosp_date` | `(hospital_id, "OutBillDate" DESC)` | OPD Other Charges, OPD Report Center |
| `outdoorbillmst` | `idx_obm_hosp_reg` | `(hospital_id, "RegistrationId")` | Patient Bill Count & History |
| `patientregistration` | `idx_pr_hosp_date` | `(hospital_id, "RegistrationDate" DESC)` | Patient Table Report, Search |
| `patientregistration` | `idx_pr_hosp_phone` | `(hospital_id, "PhoneNo")` | Visit Entry Phone Lookup |
| `diagnostic_bookings` | `idx_diag_hosp_date` | `(hospital_id, created_at DESC)` | Diagnostic Bookings List |
| `appointment_booking_app_appointments` | `idx_appt_hosp_date` | `(hospital_id, date DESC)` | Doctor-Wise Appointments |
| `appointment_booking_app_ambulance_pickup` | `idx_amb_hosp_created` | `(hospital_id, "createdAt" DESC)` | Ambulance Pickup Requests |
| `appointment_booking_app_nursing_bookings` | `idx_nurs_hosp_start` | `(hospital_id, start_date DESC)` | Nursing Care Bookings |
| `appointment_booking_app_prescription_delivery` | `idx_rx_hosp_created` | `(hospital_id, "createdAt" DESC)` | Prescription Delivery List |
| `notifications` | `idx_notif_hosp_created` | `(hospital_id, created_at DESC)` | Admin Live Polling Alerts |

### Indexing Rules for Future Modules (IPD, Diagnosis, Pharmacy, Accounts)
1. **Always Index:** Every new transactional table (>1,000 rows/hospital) MUST have `(hospital_id, <primary_date_col> DESC)` and `(hospital_id, <foreign_key>)`.
2. **Never Over-Index:** Do NOT index low-cardinality boolean/status flags alone or tiny master tables (<200 rows) unless paired with `hospital_id` and queried at high QPS.

---

## 2. Connection Pooling & Scaling Roadmap

1. **Phase 1 (Current — Vercel Hobby + Prisma Postgres):**
   - Always use a **Pooled `DATABASE_URL`** (PgBouncer / Prisma Accelerate) in production `.env` so serverless cold starts never exhaust `max_connections` (`too many connections for role`).
   - Reuse the singleton `prisma` client from `src/lib/prisma.ts`; never instantiate `new PrismaClient()` inside API routes.
2. **Phase 2 (20–100+ Hospitals — High Concurrency & Heavy PDF/Excel):**
   - Move the identical Next.js app (zero code changes) to a dedicated **VPS / Docker / PM2** or **Vercel Pro** to eliminate serverless cold starts and 10s/60s execution timeouts.
   - Enable Redis/in-memory caching for rarely changing per-hospital masters (`speciality`, `visittype`, `hospital_settings`) keyed by `hospital:${hospitalId}:<master>`.

---

## 3. Query & API Performance Rules

1. **No `SELECT *` on Heavy Tables:** Select only required columns; exclude base64/binary blobs from list endpoints.
2. **No N+1 Queries:** Always batch with `IN (...)` or `LEFT JOIN` + `GROUP BY` (never query inside a `for` loop).
3. **Mandatory Pagination:** Every list API must enforce `page` + `limit` (default `50–100`, max `500` or explicit export cap).
4. **Strict `hospital_id` Isolation:** Every `GET`, `POST`, `PUT`, `DELETE` must scope by `tenant.hospitalId` (`OR hospital_id IS NULL` is forbidden on tenant-owned masters and transactions).
5. **1-vCPU / Low-RAM VPS Readiness:**
   - Batch all multi-item inserts (`INSERT INTO ... VALUES (...),(...)`) instead of `for` loops over DB queries.
   - Cap list query limits (`<= 500–1000` rows per request) so memory stays flat on 1 vCPU / 1–2 GB RAM VPS instances.
   - Keep `connection_limit` bounded (e.g. `5–10` per Node process) via PgBouncer / pooled `DATABASE_URL`.

---

## 5. 30-Year / Multi-Million Row Scale Rules (Zero-Latency PostgreSQL)

When hospitals accumulate **28–30+ years of historical data** (millions to tens of millions of rows):

1. **Mandatory Date-Range Bounds:** Every report, search, and list query MUST default to a narrow date window (today / 7 days / 30 days) and use `>= start::timestamp AND < (end::date + INTERVAL '1 day')` (never wrap indexed date columns in `DATE(col)` or `TO_CHAR(col, ...)`, which disables index usage!).
2. **Keyset / Cursor Pagination Over Deep `OFFSET`:** For deep pagination on multi-million-row tables, prefer keyset cursors (`WHERE ("PVisitDate", "PVisitId") < ($1, $2)`) over large `OFFSET` scans.
3. **Avoid Expensive `COUNT(*)` Scans:** On tables >1M rows, prefer `LIMIT limit + 1` (`hasMore`) or narrow indexed count queries rather than full-table `COUNT(*)`.
4. **Composite B-Tree + Partitioning Readiness:** Maintain `(hospital_id, <date_col> DESC)` on every transactional table; when any single table exceeds 10M+ rows, partition by year (`RANGE ("PVisitDate")`) and archive/compress cold partitions without changing application queries.
5. **Strict Multi-AI Handoff Compliance:** Any AI agent (Antigravity, OpenCode, Claude, Codex, etc.) working in `d:\ALL PROJECT\hospital sass` MUST read `AGENTS.md` and this file before writing any query or API route.

---

## 4. Ordered Module-by-Module Master Checklist (Next Steps)

1. **[DONE]** Booking App (`ambulance`, `nursing`, `diagnostic`, `packages`, `prescription-deliveries`, `doctor-wise-appointments`, `payments`, `records?tab=all`, `check-distance`).
2. **[DONE]** Outdoor / OPD Core (`visit_entry`, `table-data`, `Opd_Other_Charges`, `opd-report-section`, unified 3 payment methods + split `paymentMethods` + Outdoor Masters `hospital_id` isolation + 12 Postgres composite indexes).
3. **[NEXT — Diagnosis Module]:** Verify `/DiagnosticBookingList`, `/TestMaster`, `/CaseEntry`, `/MoneyReceipt`, and all Diagnostic report PDFs for 100% legacy parity + `hospital_id` scoping + composite indexes on `caseentry` / `moneyreceipt`.
4. **[NEXT — IPD / Indoor Module]:** Verify Admission, Bed Transfer, IPD Estimate, IPD Other Charges, Final Bill, Discharge Summary for 100% legacy parity + `hospital_id` scoping + composite indexes on `admission` / `ipd_bill`.
5. **[NEXT — Pharmacy / Inventory & Accounts]:** Verify Medicine Purchase, Issue, Return, Stock Ledger, and Cash/Bank/Daybook reports for `hospital_id` scoping and indexed date queries.
6. **[NEXT — Super Admin & Tenant Onboarding]:** Verify `/saas-admin` hospital provisioning (`seed-defaults`), per-hospital Razorpay/Cloudinary/WhatsApp settings, and automated smoke test suite.
