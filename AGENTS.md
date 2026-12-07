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

## Project Memory: Legacy Single-Hospital Production Reference & Multi-Tenant SaaS Rules

### 1. Legacy Production System (STRICTLY READ-ONLY)
- **Local Reference Path:** `C:\Users\LENOVO\Desktop\lords soft  wear` *(note the two spaces in `soft  wear`)*
  - **Legacy Frontend:** `C:\Users\LENOVO\Desktop\lords soft  wear\loards_healthcare-DIGI-BOARD--FRONTEND-NEW-ONE`
  - **Legacy Backend (Node.js / Express + MySQL):** `C:\Users\LENOVO\Desktop\lords soft  wear\lords_backend`
- **Legacy Live Production Domain:** `https://hospital.lordshealthcare.org/` (running live on the user's VPS with MySQL).
- **Local Legacy MySQL SQL Dump (STRICTLY READ-ONLY):** `C:\Users\LENOVO\Downloads\db_flinalords_20261207_013039_mysql_data.sql\db_flinalords_20261207_013039_mysql_data.sql` (exact snapshot of the live legacy MySQL database & data; use this local dump for schema/data/value verification instead of touching the live VPS).
- **CRITICAL SAFETY RULE:** **NEVER** modify, write to, or alter any files in `C:\Users\LENOVO\Desktop\lords soft  wear` or the SQL dump, and **NEVER** send mutating/test requests to `https://hospital.lordshealthcare.org/` or its live VPS MySQL. That system is live in production and must be treated strictly as a **read-only reference**.

### 2. New SaaS Project (`d:\ALL PROJECT\hospital sass`)
- **Stack:** Next.js + PostgreSQL (migrated from the exact same MySQL database schema), live SaaS deployment at `https://appstromate.vercel.app`.
- **Zero Business Logic Change (100% Exact Parity):**
  - The legacy codebase is 100% working production software. **Do not change even 1% of the business logic, calculations, validations, workflows, or database behavior.**
  - Whenever the user gives a legacy URL such as `https://hospital.lordshealthcare.org/<page-route>`, inspect the **complete end-to-end slice** for `<page-route>` in `C:\Users\LENOVO\Desktop\lords soft  wear`:
    1. Frontend page & components in `loards_healthcare-DIGI-BOARD--FRONTEND-NEW-ONE`
    2. All frontend API calls & request/response contracts
    3. Backend Express routes, controllers, middleware & business logic in `lords_backend`
    4. Underlying MySQL tables/queries vs. our Prisma/PostgreSQL schema
  - Clone the **exact same functions and business logic** into Next.js (`d:\ALL PROJECT\hospital sass`).
- **The ONLY Architectural Difference — Multi-Tenancy (`hospital_id` / `hospital_code`):**
  - Legacy software served a single hospital (`LORDS`).
  - The SaaS platform serves **multiple hospitals / multiple branches** independently in one system.
  - Every table query, session, dashboard page, admin/super-admin action, and User App API must strictly scope and pass multi-tenant **`hospital_id`** (and `hospital_code` where applicable) so each branch/hospital sees and operates only on its own data—while preserving 100% identical feature behavior.

### 3. Mandatory 3-Step Checklist for Every Module / URL
1. **Memory Updated:** Keep this `AGENTS.md` project memory aligned with any new module rules or endpoints.
2. **Old vs New Compare & Fix (`hospital_id` Multi-Tenant):** Compare the legacy route (`https://hospital.lordshealthcare.org/<route>` in `C:\Users\LENOVO\Desktop\lords soft  wear`) against the new SaaS route, fix every parity gap, and ensure multi-tenant `hospital_id` scoping on all queries, admin actions, and User App APIs.
3. **Postman Collection + Docs + Test:** Update `USER_APP_POSTMAN_COLLECTION.json` (local), `USER_APP_API_DOCUMENTATION.md`, and push the module to Postman Cloud (`99dfec67-adf8-42ef-8e49-73f11af5ffb1`), then typecheck, deploy, and test. Any issue found during user testing is fixed immediately.
