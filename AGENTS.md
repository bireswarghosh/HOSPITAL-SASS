<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## API docs stay current automatically

`/api-docs`, `/api/docs/catalog` and `/api/docs/postman` scan every
`src/app/api/**/route.ts` file, so a new endpoint appears as soon as the route
is saved. When adding a route:

1. Put a `/** ... */` block above each handler; it becomes the description.
2. Booking App routes are grouped automatically from their path prefix.
3. Add an optional entry to `src/lib/api-catalog.ts` only when you want a
   hand-written request/response example or a richer description.

Do not add a route without JSDoc if it belongs to a user-facing section.

---

## Project Memory: Legacy Reference, Multi-Tenant SaaS & Scalable Architecture

### 1. Legacy Production System (STRICTLY READ-ONLY)
- **Local Reference Path:** `C:\Users\LENOVO\Desktop\lords soft  wear` *(note the two spaces in `soft  wear`)*
  - **Legacy Frontend:** `C:\Users\LENOVO\Desktop\lords soft  wear\loards_healthcare-DIGI-BOARD--FRONTEND-NEW-ONE`
  - **Legacy Backend (Node.js / Express + MySQL):** `C:\Users\LENOVO\Desktop\lords soft  wear\lords_backend`
- **Legacy Live Production Domain:** `https://hospital.lordshealthcare.org/` (running live on the user's VPS with MySQL).
- **Local Legacy MySQL SQL Dump (STRICTLY READ-ONLY):** `C:\Users\LENOVO\Downloads\db_flinalords_20261207_013039_mysql_data.sql\db_flinalords_20261207_013039_mysql_data.sql` (exact snapshot of the live legacy MySQL database & data; use this local dump for schema/data/value verification instead of touching the live VPS).
- **CRITICAL SAFETY RULE:** **NEVER** modify, write to, or alter any files in `C:\Users\LENOVO\Desktop\lords soft  wear` or the SQL dump, and **NEVER** send mutating/test requests to `https://hospital.lordshealthcare.org/` or its live VPS MySQL. That system is live in production and must be treated strictly as a **read-only reference**.

### 2. New SaaS Project (`d:\ALL PROJECT\hospital sass`)
- **Stack:** Next.js 16 + Prisma + PostgreSQL (`db.prisma.io`), live SaaS deployment at `https://appstromate.vercel.app`.
- **Master Architecture & Indexing Plan:** Always follow [SCALABLE_ARCHITECTURE_MASTER_PLAN.md](./SCALABLE_ARCHITECTURE_MASTER_PLAN.md).
- **Zero Business Logic Change (100% Exact Parity):**
  - The legacy codebase is 100% working production software. **Do not change even 1% of the business logic, calculations, validations, workflows, or database behavior.**
  - Whenever the user gives a legacy URL such as `https://hospital.lordshealthcare.org/<page-route>`, inspect the **complete end-to-end slice** for `<page-route>` in `C:\Users\LENOVO\Desktop\lords soft  wear`:
    1. Frontend page & components in `loards_healthcare-DIGI-BOARD--FRONTEND-NEW-ONE`
    2. All frontend API calls & request/response contracts
    3. Backend Express routes, controllers, middleware & business logic in `lords_backend`
    4. Underlying MySQL tables/queries vs. our Prisma/PostgreSQL schema
  - Clone the **exact same functions and business logic** into Next.js (`d:\ALL PROJECT\hospital sass`).
- **Strict Multi-Tenancy (`hospital_id` / `hospital_code` — ZERO Global Leakage):**
  - Legacy software served a single hospital (`LORDS`).
  - The SaaS platform serves **multiple hospitals / multiple branches** independently in one system.
  - Every table query (`SELECT`, `INSERT`, `UPDATE`, `DELETE`), session, master dropdown, dashboard page, print receipt/PDF header, admin/super-admin action, and User App API must strictly scope by **`hospital_id = tenant.hospitalId`** — never expose global (`hospital_id IS NULL`) rows across tenants.

### 3. Scalable Performance & Database Indexing Guardrails
- **Composite Indexes:** Every high-traffic multi-tenant table must have `(hospital_id, <date_or_created_at> DESC)` and `(hospital_id, <fk_col>)` indexes (see `SCALABLE_ARCHITECTURE_MASTER_PLAN.md` for the 12 active indexes already created).
- **Connection Discipline:** Always reuse the singleton `prisma` from `src/lib/prisma.ts`; use a pooled `DATABASE_URL` in production; avoid N+1 queries inside loops and avoid `SELECT *` on tables with blob/text payloads.
- **30-Year / Multi-Million-Row Query Rule:** Never wrap indexed date columns in SQL functions (`DATE(col)`), always bound date-range queries, cap `limit <= 1000`, and never run unindexed `SELECT *` across multi-decade tables (see `SCALABLE_ARCHITECTURE_MASTER_PLAN.md` Section 5).
- **OPD Unified 3 Payment Methods:** Across `visit_entry`, `Opd_Other_Charges`, `opd-report-section`, PDFs, and grouping, always use the 3 canonical methods: `0 = Cash`, `1 = UPI / Online` (App + UTR), `2 = Bank / Card / Cheque` (Bank Name + Cheque/Card/Ref No), with `paymentMethods` JSON array synced to `PaymentType`.

### 4. Mandatory Workflow & Checklist for Every Module / URL
1. **Read & Align:** Check `AGENTS.md` + `SCALABLE_ARCHITECTURE_MASTER_PLAN.md` + Legacy source (`lords soft  wear` + local SQL dump).
2. **Old vs New Compare & Fix (`hospital_id` + Indexes):** Fix every parity gap, enforce strict `hospital_id` scoping on all queries and masters, and add composite `(hospital_id, ...)` indexes for any newly touched high-volume table.
3. **Postman Collection + Docs + Typecheck + Push Live:** Update `USER_APP_POSTMAN_COLLECTION.json` & `USER_APP_API_DOCUMENTATION.md` (when User App APIs are touched), run `npx tsc --noEmit`, `git commit`, and `git push origin main`.
