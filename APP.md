# Appstromed-SAAS — Master Architecture, Parity & Implementation Reference (`APP.md`)

> **Last Verified:** 2026-11-30  
> **Target Repository (Active Workspace):** `d:\ALL PROJECT\hospital sass` ([polyghosh-atg/Appstromed-SAAS](https://github.com/polyghosh-atg/Appstromed-SAAS), branch `master`)  
> **Hosted URL (Vercel):** `https://appstromed-saas-three.vercel.app/`  
> **Reference Legacy Codebase (STRICTLY READ-ONLY):** `C:\Users\LENOVO\Desktop\lords soft  wear`

---

## 1. Golden Rules & Workspace Boundaries

1. **NEVER modify anything inside `C:\Users\LENOVO\Desktop\lords soft  wear`.**
   - That folder is the live, production-running single-company Lords Health Care software reference.
   - Treat it as **100% read-only** (inspect code, routes, SQL queries, UI components, and docs only; do not edit files, install packages, or run processes there).
2. **All new feature ports, fixes, and SaaS enhancements happen only in `d:\ALL PROJECT\hospital sass`.**
3. **API Documentation Convention (`AGENTS.md`):**
   - Every `src/app/api/**/route.ts` file is auto-scanned by `/api-docs`, `/api/docs/catalog`, and `/api/docs/postman`.
   - Always put a `/** ... */` JSDoc block above each exported handler (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`).
4. **Multi-Tenancy Fail-Closed Rule:**
   - Every hospital-facing API route must resolve the tenant exclusively from the authenticated session (`getTenant()` / `requireTenant()` in `src/lib/tenant.ts`), never from a client-supplied `hospital_id` body field or header.
   - Never mix hospital sessions (`/login` -> `authentication` + `hospital_user`) with platform super-admin sessions (`/saas-admin/login` -> `saas_superadmin`).

---

## 2. System Comparison at a Glance

| Dimension | Reference Legacy Software (`lords soft  wear`) | New Multi-Tenant SaaS (`Appstromed-SAAS`) |
|---|---|---|
| **Architecture** | Decoupled Frontend SPA + Express Backend | Monolith Full-Stack Next.js App Router |
| **Frontend Stack** | React 18 + Vite (`loards_healthcare-DIGI-BOARD--FRONTEND-NEW-ONE`), Bootstrap + Tailwind + Syncfusion/Tiptap/Quill | Next.js `16.3.6` (Turbopack) + React `19.2.8` + Tailwind CSS v4 + Lucide |
| **Backend Stack** | Node.js + Express (`lords_backend`) + Socket.IO | Next.js Route Handlers (`src/app/api/**/route.ts`) + Prisma `5.22.0` |
| **Database** | MySQL 8 (`flinalords`, fallback host `72.61.240.192:3306`, `303` tables) | PostgreSQL (`db_flinalords_new` locally / Prisma Cloud in prod, `403` Prisma models, `69` migrations) |
| **Frontend Routes** | `335` unique `<Route path=...>` entries in `App.jsx` | `269` Next.js `page.tsx` routes (`231` under `(dashboard)`) + `(dashboard)/[...slug]` fallback |
| **API Endpoints** | `193` Express router files (`287+` documented endpoints) | `599` Next.js `route.ts` files (`95` under `/api/v1/` patient app, `38` under `/api/mrd/`) |
| **Tenancy** | Single hospital hardcoded (`LORDS HEALTH CARE`) | Multi-tenant via `hospital` (`hospital_id`) + `hospital_user` + `hospital_module` + `saas_superadmin` |
| **Deployment** | Render (Backend) + Vercel (Vite Frontend) | Vercel (`appstromed-saas-three.vercel.app`), auto-deployed from GitHub `master` |

---

## 3. Environment, Database & Live Verification Status

### 3.1 Database Configurations Found

1. **Local `.env` (Previous Developer's Local PG18 Setup):**
   - `DATABASE_URL="postgresql://lords@127.0.0.1:5432/db_flinalords_new?schema=public&connection_limit=10"`
   - Also sets `SESSION_SECRET`, `JWT_SECRET`, `APP_URL="http://localhost:3000"`, `CRON_SECRET`, `GOOGLE_DRIVE_CASE_FOLDER_ID`, `GOOGLE_DRIVE_API_KEY`.
   - **Current machine state:**
     - Port `5432` is running **PostgreSQL 16** (used by another workspace, no passwordless `trust` auth for `lords`).
     - Port `5433` is running **PostgreSQL 18** (requires password authentication; `trust` auth for `lords` is not configured).
     - Therefore, running `npm run dev` with the existing `.env` fails on any DB call with:
       `Authentication failed against database server at 127.0.0.1, the provided database credentials for lords are not valid.`
2. **Vercel Env Files (`.env.local` & `.env.vercel.local`):**
   - `.env.local` contains only `VERCEL_OIDC_TOKEN` (no `DATABASE_URL`).
   - `.env.vercel.local` contains literal `"[SENSITIVE]"` placeholders for `DATABASE_URL`, `appstromed_DATABASE_URL`, `appstromed_DATABASE_URL_POOLED`, `appstromed_POSTGRES_URL`, `appstromed_PRISMA_DATABASE_URL`, `SESSION_SECRET`, `JWT_SECRET`, etc.
   - Vercel CLI (`vercel whoami`) is not authenticated on this machine (`Error: Not authorized`).
   - **Action needed to connect locally to Live DB:** Obtain the actual `DATABASE_URL` / `PRISMA_DATABASE_URL` from Vercel Project Settings -> Environment Variables (or restore one of the `backups/*.dump` files into local PG 18 on port `5433` and update `.env`).
3. **Database Backups Available in `backups/`:**
   - `backups/20261121-170624-lords-pre-purge-db_flinalords_new.dump` (~234 MB)
   - `backups/prisma-push-20261102-210523.dump` (~199 MB)
   - `backups/20261018-160553-pre-import-db_flinalords_new.dump` (~173 MB)
   - `backups/20260928-193625-db_flinalords_new-schema.sql` (schema SQL)
4. **Local vs Production Schema/Row Drift (`SYNC-TO-PRISMA-NOTES.md`, 23 Nov 2026):**
   - Local PG18 (dev machine): `418` tables (~8.26M rows).
   - Remote Prisma Cloud PG 17.2 (production): `368` tables (~8.1M+ rows).
   - **50 local tables do not exist on remote Prisma Cloud**, including:
     - All `mrd_*` tables (MRD Document Platform)
     - `hospital_module`, `hospital_role`, `hospital_video_provider`, `hospital_lead`
     - `firebase_settings`, `ai_voice_history`, medicine reminder/token/device tables, `_prisma_migrations`
   - In `sync-apply-3.log`, `appointment_booking_app_appointments` and `appointment_booking_app_package_services` hit foreign-key sync errors because parent records differed.
5. **Legacy Reference MySQL (`lords_backend/config/db.js`):**
   - MySQL 8 database `flinalords` (fallback host `72.61.240.192:3306`). Completely separate from the SaaS PostgreSQL DB.

### 3.2 Login & Runtime Test Results (Verified 2026-11-30)

| Target | Endpoint / URL | Result | Details |
|---|---|---|---|
| **Local Dev Server** | `http://127.0.0.1:3000/login` | UI loads, Login **FAILS (500)** | `npm install` + `npx prisma generate` + `npm run dev` boot cleanly in ~1.2s. Submitting `bireswar` / `bireswar` returns `HTTP 500` (`Network error. Please try again.`). |
| **Local Health Check** | `http://127.0.0.1:3000/api/health` | `usesLocalDatabase: true`, `db.reachable: false` | Fails auth against `127.0.0.1` for user `lords`. |
| **Live Vercel Health** | `https://appstromed-saas-three.vercel.app/api/health` | **HTTP 200 (`success: true`)** | `db.reachable: true`, `usesLocalDatabase: false`, `hasSuperAdminTable: true`. |
| **Live Vercel Login** | `https://appstromed-saas-three.vercel.app/login` | **SUCCEEDS (HTTP 200)** | Credentials `bireswar` / `bireswar` authenticate cleanly: `userId: 48`, `userName: "bireswar"`, `adminLevel: 1` (Super Admin), `hospital: { id: 2, slug: "lords-health-care", code: "LORDS", name: "LORDS HEALTH CARE (NURSING HOME)" }`. Redirects to `/` (`Hospital Command Center`). |

---

## 4. Multi-Tenancy, Auth & Permission Architecture

### 4.1 Four Distinct Auth Doors (`src/proxy.ts`)

1. **Hospital Staff Portal (`/login` -> `POST /api/auth/login` -> `src/lib/auth.ts`)**
   - Reads `authentication` (`UserName`, `Active = 'Y'`, `Admin != 0`).
   - Supports both `$2a$`/`$2b$` bcrypt hashes and legacy plaintext passwords (auto-upgrades plaintext to bcrypt on successful login).
   - Enforces `BlockedIP` (checked first) and `AllowedIP`.
   - Resolves `hospitalId` strictly via `hospital_user` (`is_active = true`, `hospital.status = 'active'`).
   - Supports TOTP 2FA (`twoFactorEnabled === 'Y'`).
   - Issues HS256 JWT in `session` cookie (`SESSION_SECRET`, 7-day max if Remember Me, session cookie otherwise).
2. **Platform Super-Admin Console (`/saas-admin/login` -> `POST /api/saas/auth/login` -> `src/lib/superadmin.ts`)**
   - Reads `saas_superadmin` (bcrypt, 12+ char password minimum).
   - Mints `session` cookie with `scope: "superadmin"` and sentinel `hospitalId: 0`.
   - `getTenant()` returns `null` for platform sessions so `/saas-admin` and tenant APIs can never bleed into each other.
3. **Patient Portal (`/patient-login`, `/patient/*` -> `/api/v1/patient-auth/*`)**
   - Backed by `appointment_booking_app_patient` + refresh/reset tokens.
4. **MRD External Portal (`/mrd/portal`, `/api/mrd/portal/*`)**
   - 24h magic-link access for external patient/requester uploads and document views.

### 4.2 Tenant Data Classification (`scripts/tenant-tables.json`)

- **233 tenant tables** carry `hospital_id` (e.g., `patientregistration`, `admition`, `case01`, `moneyreceipt01`, `fb`, `otbill`, `discert`, `test`, `doctormaster`, `bedmaster`, `whatsapp_logs`, etc.).
- **32 global/shared tables** (`area`, `religion`, `salutation`, `gstmst`, `zone`, etc. — plus note `appointment_booking_app_*` were originally global and later gained tenant columns in migrations `0047`, `0048`, `0061`, `0062`).
- **6 excluded tables** (`authentication`, `passwordresettoken`, `pathologistlogin`, `plan`, `saas_superadmin`, `usertrial`).
- **API Route Coverage Audit (599 total `route.ts` files):**
  - `536` explicitly reference `getTenant` / `requireTenant` / `hospital_id` / `hospitalId` / `getHospitalSession`.
  - Remaining routes are `/api/saas-admin/*`, `/api/public/*`, `/api/auth/*`, `/api/health`, `/api/db-status`, `/api/cron/*`, global lookups (`/api/area`, `/api/religion`, `/api/salutation`), and some `/api/telemedicine/doctors/[id]/*` + `/api/v1/patient/*` routes that should be audited case-by-case when touched.

### 4.3 Module Gating (`src/lib/module-catalog.ts`, `src/lib/hospital-modules.ts`)

- `24` canonical modules across 4 groups:
  - **Clinical:** `opd`, `ipd`, `ot`, `diagnostic`, `emr`, `ivf`, `diet`, `telemedicine`
  - **Operations:** `masters`, `pharmacy`, `inventory`, `blood_bank`, `ambulance`, `nursing`
  - **Growth:** `booking_app`, `doctor`, `marketing`, `health_cards`, `loyalty`, `whatsapp`, `ai`
  - **Platform:** `mrd` (stored as `mrd_documents`), `reports`, `user_management`
- Effective access = `hospital_module` override row if present, else active/trial `subscription -> plan.feature_json.modules`.
- **Important fallback:** If `hospital_module` query fails (e.g., table missing on production Prisma Cloud), `getEnabledHospitalModules()` catches the error and returns `null`, which keeps all sidebar sections visible rather than blanking the UI.

---

## 5. Module-by-Module Parity Matrix (Old Lords Software vs Appstromed-SAAS)

### Legend
- **Ported:** Working Next.js page + real DB-backed APIs in `Appstromed-SAAS`.
- **Partial / Divergent:** Exists in SaaS, but incomplete, consolidated differently, missing sub-features, or needs parity verification.
- **Stub / Mock:** UI exists, but NOT connected to PostgreSQL (uses hardcoded mock data or `localStorage`).
- **Missing / Broken:** Exists in old Lords software (or linked in sidebar), but hits `(dashboard)/[...slug]` ("Module coming soon") or has no route.
- **New in SaaS:** Built specifically for the multi-tenant SaaS platform (not in old Lords app).

| Domain | Ported in SaaS | Partial / Divergent | Missing / Broken / Mock |
|---|---|---|---|
| **Dashboards** | `/` (`HospitalCommandCenter`), `/OpdDashboard`, `/IpdDashboard`, `/DiagnosticDashboard` | IPD 3D Bed Status lives at `/bed-status` rather than standalone `/Ipd360CommandCenter` | **Missing:** `/Ipd360CommandCenter` (standalone route), `/PathologyDashboard` |
| **Outdoor (OPD)** | `/visit_entry`, `/visit_entry/edit/[id]`, `/table-data` (Visit List), `/emr`, `/Opd_Other_Charges`, `/IVFBiodataMaster` | `/dr-rect-visit-detail` hidden from OPD section (kept under Outdoor Report) | Verify parity of OPD prescription print (`DrPressPrint`), WhatsApp triggers, and IVF photo/document storage on Vercel |
| **Outdoor Masters** | `/OutdoorParameterSetup`, `/ServiceMaster`, `/OutdoorOtherChargeMaster`, `/ChiefMaster`, `/DiagoMaster`, `/PastHistoryMaster`, `/DoseMaster`, `/AdviceMaster`, `/VisitourMaster`, `/VisitTypeGrpMaster`, `/VisitTypeMaster`, `/MedicinMaster`, `/CashPaymentHead` | `/doctor` exists in Doctor Section; `/ReferalMaster` exists in Indoor Master | **5 Active Sidebar Links Hit "Coming Soon" (`[...slug]`):** `/RoomMaster`, `/ReferalMasterOutdoor`, `/DoctorMaster`, `/StaffMaster` (+ unlinked `/OTMasterOutdoor`, `/OTTypeOutdoor`, `/OTSlotMasterOutdoor`) |
| **Outdoor Reports** | `/opd-report-section`, `/date-wise-registration-charge`, `/dr-rect-visit-detail`, `/patient-history`, `/others-bill-register`, `/daterangebillopd`, `/daterangebillother` | — | **6 Commented-Out Reports (No `page.tsx`):** `/cash-register`, `/cash-register-list`, `/cash-payment-register`, `/date-wise-cash-register`, `/staff-register`, `/visit-type-group-wise-report` |
| **Indoor (IPD)** | `/PatientRegistrationList`, `/sampleReceipts` (Indoor Money Receipt), `/PatientWiseDueDetails`, `/othercharges`, `/OTBillingIpd`, `/DoctorVisit`, `/BedTransfer`, `/Bed-Transfer/[id]/[mode]`, `/discharge` (`add`, `[id]`, `edit`), `/fina-bill-list2`, `/fina-bill-copy`, `/fina-bill-add-copy` | Final billing uses `-copy` / `-list2` routes; Discharge consolidated under `/discharge`; Admission details/estimate/OT need side-by-side verification against old `PatientAdmissionDetail.jsx`, `Estimate.jsx`, `OTNoteProcedure.jsx` | **Missing standalone routes:** `/Estimate`, `/PatientAdmissionDetail`, `/PatientEnquiryDetail`, `/OTBillingList`, `/OTBillingDetail`, `/OTNoteProcedure`, `/DischargeMrd`, `/FinalBillingList`, `/FinalBillingDetail`, `/FinalBillQuery` |
| **Indoor Masters** | `/IndoorParameterSetup`, `/DepartmentGroup`, `/ZoneMaster`, `/AreaMaster`, `/BedMaster`, `/bed-status`, `/ReligionMaster`, `/NurseStation`, `/DayCareBedRate`, `/OTAll` (+ individual `/OTMaster`, `/OTSlotMaster`, `/OTType`, `/OTCategory`, `/OTItemMaster`), `/CashlessMaster`, `/ConsentMaster`, `/BillPrintHeadMaster`, `/OtherChargesMaster`, `/IndoorPackageMaster`, `/CompanyWiseBedRateNew`, `/CompanyWiseOtItemRate`, `/CompanyWiseOtherChargesRate`, `/CompanyTestRate`, `/ReferalMaster`, `/profile-master`, `/DiseaseMaster`, `/CashPaymentHeadMaster`, `/AgentMaster` | `/ZoneMaster` consolidates Zone & Area; `/NurseStation` consolidates Nurse, Station & Details; `/DepartmentGroup` consolidates Dept & SubDept; `/OTAll` consolidates OT masters | **Missing:** `/DiscountAllowedMaster`, `/CompanyMaster`, `/SubCompany`, `/RoomNoMaster`, `/TypeOfService`, `/DrIPCategory`, `/AgentBusiness`, `/AgentForm`, `/DoctorBusiness`, `/DueOnAccount` |
| **Indoor Reports** | `/date-wise-registration-charge-indoor`, `/discharge-pateint-reg`, `/datawise-moneyreceipt`, `/dateWiseFinalBillRegPdf`, `/dateWiseOtherChargesReg`, `/dateWiseFinalBillOtherChargesReg`, `/dateWiseDrChargesDetailPdf`, `/dateWiseBedChargesPdf`, `/daterangebillipd` | Need side-by-side PDF/calculation parity checks vs old reports | — |
| **Diagnosis & Lab** | `/CaseList`, `/CaseEntry`, `/MoneyReceipt`, `/LaboratoryQuery` (includes `blood-report-form.tsx`), `/CaseFlowExplorer`, `/DiagBookingList`, `/DiagBooking/add`, `/SampleCollection`, `/SampleCollectionDetails`, `/legacy_pos`, `/RadiologyRequisition`, `/RadiologyRequisitionDetail` | Blood Report embedded in `/LaboratoryQuery` rather than `/BloodReport/...`; check `MoneyReceipt` multi-payment/refund & PDF vs old | **Broken Sidebar Link:** `/PathologistLogin` (hits `[...slug]` "Coming soon"). **Missing:** `/UniversalPReg`, `/UniversalPRegList`, `/ReceptionReporting`, `/Refund`, `/CaseView/[caseId]`, `/case-test-data` |
| **Diagnosis Masters** | `/DiagnosticParameterSetup`, `/CategoryMaster`, `/TestMaster`, `/TestCalculation`, `/PackageMaster`, `/SampleType` | Test templates (`html_content` + provisioning) refactored for multi-tenancy | **Missing:** `/TestPara`, `/TestPropertyGroup`, `/TestReportSeq`, `/TestReportingSequence`, `/EditTestRate`, `/SpecialProperty`, `/Formula`, `/DiagProfile`, `/Collector`, `/ReportHeading`, `/RemarksMaster`, `/Saluation`, `/test-editor/[testId]`, `/doc-editor`, `/word-editor-v2` |
| **Dia Reports** | `/PatientIdReport`, `/TestScheduleReport`, `/caseWiseLab`, `/DoctorList`, `/MonthlyBill`, `/CancelTest`, `/deptwiseTestReport`, `/AgentWiseSaleReport` | Need query/PDF parity checks against old Vite reports | — |
| **Booking App & Patient App** | `/booking-dashboard`, `/app-notifications`, `/Patient-list`, `/ambulance-list`, `/pickup-requests`, `/blood-availability`, `/nurshing_care`, `/nursing-bookings`, `/DiagnosticBookingList`, `/medicine-reminders`, `/PackageManagement`, `/prescription-delivery`, `/doctor-wise-appointments`, `/GenericMedicineManagement`, `/app-settings` + 95 `/api/v1/*` routes | `/app-settings` consolidates Razorpay, Cloudinary, Terms, Banners, Social Media; `nurshing_care` has uncommitted local edits | Standalone `/AddAmbulance`, `/edit-ambulance/[id]`, `/razorpay-settings`, `/cloudinary-settings`, `/app-social-media-settings` merged into list/app-settings |
| **Doctor Section** | `/active-doctors`, `/department`, `/doctor`, `/SpecialityMaster` | — | `/DoctorMaster` (in Outdoor Master sidebar) hits `[...slug]` |
| **Marketing & WhatsApp** | `/whatsapp` (Inbox + Meta Templates), `/patient-actions`, `/CampingManagement`, `/whatsapp-broadcast`, `/whatsapp-doctor-broadcast`, `/whatsapp-settings`, `/review-social`, `/v/[slug]` | WhatsApp gated by `WHATSAPP_SEND_ENABLED=true` env flag + per-tenant `whatsapp_settings` | **Hidden/Unported:** 13 legacy `/whatsapp/*` screens (`send-text`, `send-media`, `send-button`, `send-poll`, `send-list`, `send-location`, `send-vcard`, `send-sticker`, `send-product`, `send-channel`, `check-number`, `user-management`, `device-management`) |
| **AI Features & AI Intelligence** | `/aiUserChat`, `/aiDoctorChat`, `/aiAppointmentHistory`, `/ai-medical-image`, `/ai-radiology-device-image`, `/ai-laboratory-device-results`, `/ai-treatment-recommendations`, `/aiDrugInteraction`, `/aiHealthAnalytics`, `/ai-risk-assessment`, `/ai/[...slug]` (`AiRouter`: dashboard, copilot, operations, voice, clinical/patient/billing/inventory/analytics AI, api-settings) | Legacy `/ai-assistant`, `/aiMedicalImaging`, `/ai-health-analytics`, `/aiTreatmentPlan` are redirects; verify which `/ai/*` panels use real DB vs static placeholders | **Missing from old `AiPart.jsx`:** `/aiPrescription`, `/aiScribe`, `/ai-calling-panel`, `/userAiBookings`, `/aiSettings` |
| **Inventory & Pharmacy** | UI screens exist at `/inventory/*` (`dashboard`, `categories`, `brands`, `manufacturers`, `uom`, `vendors`, `warehouses`, `stores`, `products`, `purchase-requests`, `purchase-orders`, `goods-receipt`, `purchase-returns`, `dept-requisitions`, `issues`, `employee-issues`, `patient-consumption`, `stock-transfers`, `stock-returns`, `stock-adjustments`, `damage`, `physical-verification`, `audit-trail`, `reports`, `notifications`) | — | **CRITICAL — 100% MOCK / `localStorage`:** `src/components/inventory/inventory-list-page.tsx` & `src/app/(dashboard)/inventory/dashboard/page.tsx` use hardcoded seed data (`src/lib/inventory-data.ts`) and `window.localStorage` (`lords-inventory:*`). **NOT connected to PostgreSQL!** Legacy DB tables (`itemmst`, `itemgroup`, `itemsubgroup`, `batch`, `godown`, `rack`, `medstock`, `issuemedmaster`, `returnmedmaster`, `stockadj`, `stocktrns`, `bom`) are unported in UI. |
| **Finance / Accounting** | Master tables exist in Prisma (`achead`, `acgroup`, `acsubgrp`, `acgenled`, `atcbhd01-17`, `atcbdt01-17`, `duereceipt`, `gstmst`) | Only `/CashPaymentHeadMaster` & `/CashPaymentHead` exist in UI | **Missing UI:** General Ledger, Account Head/Group/Subgroup CRUD, Monthly Accounting (`atcbhd*`), Due Receipts, GST Master, Cash Registers |
| **Settings & Admin** | `/user-management`, `/access-control`, `/activity-log`, `/firebase-settings`, `/google-settings`, `/whatsapp-settings`, `/hospital-settings`, `/api-docs` | `/profile`, `/task`, `/chat` exist as pages but are commented out in `sidebar-nav.ts` | Verify Google Drive / OAuth & Firebase multi-tenant storage on Vercel (serverless filesystem is ephemeral!) |
| **MRD Platform (New)** | `/mrd` (`documents`, `my-documents`, `taxonomy`, `workflow`, `ask`, `reports`, `retention`, `settings`, `folders`, `categories`, `subcategories`, `tags`, `stages`, `alerts`, `approvals`, `signing`, `requests`, `reminders`, `archive`, `trash`), `/mrd/portal`, `38` API routes | Works against local PG schema | **Remote DB Gap:** `mrd_*` tables missing on production Prisma Cloud (`SYNC-TO-PRISMA-NOTES.md`). Tesseract OCR & local `private-uploads` need S3/R2 on Vercel. |
| **SaaS Admin (New)** | `/saas-admin` (`hospitals`, `plans`, `subscriptions`, `operators`, `leads`, `monitoring`, `system-health`, `backup-center`, `storage`, `cron`, `settings`, `reports`, `help`) | — | `hospital_module`, `hospital_role`, `hospital_video_provider`, `hospital_lead` missing on prod DB per `SYNC-TO-PRISMA-NOTES.md`. |
| **Cards & Loyalty (New)** | `/cards/loyalty`, `/cards/health-plans`, `/cards/health-cards` | — | Verify parity with `DOCUMENTATION/CARDS_AND_LOYALTY_SYSTEM.md` in legacy reference. |

---

## 6. Critical Unfinished Work & Technical Gotchas Discovered

1. **5 Active Broken Sidebar Links (`(dashboard)/[...slug]`):**
   - Clicking **Room Master** (`/RoomMaster`), **Referal Master** (`/ReferalMasterOutdoor`), **Doctor Set Up** (`/DoctorMaster`), **Staff Master** (`/StaffMaster`), or **Path Login** (`/PathologistLogin`) currently renders *"Module coming soon — This screen is part of the legacy Lords Health Care system and has not been ported to the new SaaS app yet."*
2. **Inventory & Store Is a Frontend Prototype (`localStorage`):**
   - None of the 25 `/inventory/*` pages read or write PostgreSQL. Any data added disappears across browsers/users and never updates `medstock` / `batch` / `itemmst`.
3. **Production Schema Behind Local Schema (50 Missing Tables):**
   - Per `SYNC-TO-PRISMA-NOTES.md`, Prisma migrations (`prisma/migrations/0001` through `0066` — 69 folders) have not all been applied to the remote Prisma Cloud production DB (`368` tables remote vs `418` local).
4. **Serverless (Vercel) File Storage & Binary Dependencies:**
   - Legacy `lords_backend` wrote files to local `uploads/` (`ivf-photos`, `case-documents`, `prescriptions`, logos). On Vercel serverless, local disk writes are ephemeral — routes must use Cloudinary (`cloudinary`) or S3/R2 (`@aws-sdk/client-s3`) or DB storage.
   - `next.config.ts` marks `pdfjs-dist`, `@napi-rs/canvas`, `tesseract.js`, `@aws-sdk/client-s3` as `serverExternalPackages`.
5. **Uncommitted Working Tree Changes (Present Before Setup):**
   - `M src/app/(dashboard)/nurshing_care/page.tsx` — adds 3-tier WhatsApp dispatch preview modal after assigning a nurse via `POST /api/nursing-bookings/[id]/assign`.
   - `M src/app/api/nursing-bookings/route.ts` — exposes `address` and `transaction_id` on `GET /api/nursing-bookings`.
   - `D nb.json` — deleted root JSON file.
   - Untracked sync/probe artifacts: `SYNC-TO-PRISMA-NOTES.md`, `scripts/sync-to-prisma.js`, `scripts/verify-sync.js`, `probe-*.js`, `probe-*.json`, `sync-apply*.log`, `dev*.log`, `tmp-fix3.mjs`, `otb-css.tmp.mjs`, `dbcnt4.tmp.mjs`.

---

## 7. Standard Playbook for Porting / Fixing Any Feature

Whenever the user asks to inspect an old Lords feature and implement or fix it in `Appstromed-SAAS`, follow this exact checklist:

1. **Inspect Reference (Read-Only):**
   - Locate the legacy UI in `C:\Users\LENOVO\Desktop\lords soft  wear\loards_healthcare-DIGI-BOARD--FRONTEND-NEW-ONE\src\...`
   - Locate the legacy Express route/controller/SQL in `C:\Users\LENOVO\Desktop\lords soft  wear\lords_backend\...`
   - Note every field, calculation, validation, ID pattern (`NNNNNN/YY-YY`), PDF/print layout, WhatsApp trigger, and permission key.
2. **Audit Target SaaS Implementation:**
   - Check `prisma/schema.prisma` for the exact table/model columns and `hospital_id` index/column.
   - Check `src/app/api/...` and `src/app/(dashboard)/...` to see what already exists vs what is missing/broken.
3. **Implement Multi-Tenant Backend (`src/app/api/**/route.ts`):**
   - Authenticate with `getHospitalSession()` + `requireTenant()` (`src/lib/tenant.ts`).
   - Check user permissions (`src/lib/permissions.ts`) and module gating if applicable.
   - Scope **all** `SELECT`, `INSERT`, `UPDATE`, `DELETE` queries with `hospital_id = tenant.hospitalId`.
   - Add `/** ... */` JSDoc above every handler so `/api-docs` stays updated.
   - Write audit entry to `activity_log` with `hospital_id` where mutations happen.
4. **Implement UI (`src/app/(dashboard)/...` & `src/components/...`):**
   - Match the existing SaaS Tailwind design system (and adhere to Modern Web standards for modals/dialogs/popovers where introducing new UI primitives).
   - Ensure `sidebar-nav.ts` links resolve to real `page.tsx` routes (never `[...slug]`).
5. **Verify & Deploy:**
   - Run TypeScript check (`npx tsc --noEmit`), relevant unit tests (`npm test`), and verify in browser against the connected PostgreSQL DB.
   - Commit cleanly (excluding temporary logs/probe files and never committing `.env*` secrets) and push to `origin master` to trigger Vercel deployment.
