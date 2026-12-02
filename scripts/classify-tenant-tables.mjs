// Classifies every table that still lacks hospital_id, so the migration only
// touches tenant-owned data and reference data is left alone.
//
// Outputs scripts/tenant-tables.json for review. Run:
//   node --env-file=.env scripts/classify-tenant-tables.mjs
import { readFileSync, writeFileSync } from 'node:fs'

for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)
  if (!m) continue
  let v = m[2].trim()
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
  if (process.env[m[1]] === undefined) process.env[m[1]] = v
}

const { PrismaClient } = await import('@prisma/client')
const prisma = new PrismaClient()

const rows = await prisma.$queryRawUnsafe(`
  SELECT c.relname AS table,
         c.reltuples::bigint AS est_rows
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relkind = 'r'
     AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns a
        WHERE a.table_schema='public' AND a.table_name=c.relname AND a.column_name='hospital_id')
   ORDER BY c.relname`)

const tables = rows.map((r) => r.table)
console.log(`tables without hospital_id: ${tables.length}\n`)

// ---------------------------------------------------------------------------
// TENANT: from docs/01_SYSTEM_COMPLETE_DETAILS.md line 173 (the master list)
// plus the master families doc/03 lists. A hospital's own price list, room
// inventory and staff roster are its data, never shared.
// ---------------------------------------------------------------------------
const TENANT_EXPLICIT = `
acgenled acgroup achead acsubgrp advice agent agentcommissiomdtl agentcommission
agentpayment autodiscount billformatmaster billprinthead cashless cashpaymenthead
cashpaymenttrans categorymst chief chiefdtl collector companymst companytestrate
companywisebedrate companywiseothercharges companywiseotitemrate copaymentmst
creditcareofmst cropdisc culmedhd culturedtl culturemed culturemst daycare
department departmentindoor depgroup designation diadtl discavd discert discertdet
discertdtl discothermaster discounttype disease dose dparamitersetup dripcategory
dripcategorymaster duebillmst dueparty emr eyesaledtl eyesalemst
fixedformateprint godown healthdtl healthmst indoorcompany indoorcompanybedch
indoorcompanyotch indoorcompanyothch invstdtl itemdtl itemgroup itemmst itemopbal
itemsubgroup issuedepdtl issuedepmaster issuedtl01 issuemeddtl issuemeddtlc
issuemedmaster issuemedmasterc issuemst01 marketing marketingex medeadvancereceipt
medicinemst medicineparamiter medstock mexecutive nurse nurse_notes nursestation
nursestationdtl opbal opdmed otcategory othercharges ottype pack package
packageotherch packexclude packinclude paramiterindoor paramiteroutdoor pasthistory
pasthistorydtl pathologist profile profiletest rack radreq referal remarks
reportheading retest retestdtl returnmeddtl returnmedmaster roomno
row sampletype service serviceotherch servicetype specialty
speciality stockadj stockadjdtl stocktrns stocktrnsdtl subcompany subdepartment
testproperty testproprepoval testproval visittype visittypegrp visitour vrate
`.trim().split(/\s+/)

// ---------------------------------------------------------------------------
// Per-year families. The ledger is duplicated once per financial year
// (doc/01 line 98: atcbdt01..15,17 / atcbhd01..15,17), so these are declared as
// patterns and expanded against the real table list.
// ---------------------------------------------------------------------------
const TENANT_PATTERNS = [/^atcbdt\d+$/, /^atcbhd\d+$/, /^casedtl\d+$/, /^case\d+$/, /^billmaster\d+$/, /^billdtl\d+$/, /^billreffr\d+$/]
const GLOBAL_PATTERNS = [/^appointment_booking_app_/]

// ---------------------------------------------------------------------------
// EXCLUDE: never gets a hospital_id, because another column already scopes it
// and a second one would be a second source of truth.
//
//   authentication / passwordresettoken / pathologistlogin
//       Credential tables. Tenancy comes from hospital_user membership; a
//       hospital_id here would let a user be a member of one hospital and own a
//       row in another. `pathologistlogin` is a third credential system in the
//       legacy data and should be folded into `authentication` rather than
//       given its own tenancy.
//   saas_superadmin
//       Platform identities. Deliberately not tenant-scoped - a console operator
//       must not belong to a hospital, and getTenant() returns null for them.
//   plan / usertrial
//       SaaS catalogue and trials, already tied to hospital via subscription.
// ---------------------------------------------------------------------------
const EXCLUDE_EXPLICIT = `
authentication passwordresettoken pathologistlogin saas_superadmin plan usertrial
`.trim().split(/\s+/)

// ---------------------------------------------------------------------------
// GLOBAL: reference data that is genuinely identical for every hospital, so
// `hospital_id` stays NULL per doc/04 line 25.
//
// The four called out here were initially classified as tenant-owned, which is
// worth recording: salutation, religion, zone and area are cheap to make
// per-tenant and every master screen exposes them as if they were. But they are
// reference vocabularies (a religion list, a ward zone list), and duplicating
// them per hospital means every hospital has to re-enter the same rows and they
// drift. doc/04 names salutation explicitly. A hospital that needs custom values
// can get them by moving the table to TENANT, which is a one-line change here.
// ---------------------------------------------------------------------------
const GLOBAL_EXPLICIT = `
gstmst salutation religion zone area birthcer deathcer bloodformatlisvalue
barcodeseq dtproperties encript ai_settings refedit wall impl_i_table
impl_sampledata
`.trim().split(/\s+/)

// Everything in the review bucket is tenant-owned patient, clinical, stock,
// finance, card or audit data unless listed above. Walking the bucket:
//
//   clinical/lab   advmeddtl biochemistry bodyfluid01 ctest01 diago docvtime
//                  extimate dietchart dietentry ivfbloodtestdtl ivfbloodtesthdr
//                  patienthistort requidigodetail requidigomaster requimeddetail
//                  requimedmaster reportapproval tpaapproval
//   finance        challan challandtl creditrec duereceipt duepartydtl
//                  medeindoorbill unadjvou doctorcashpayment doctorcommissiondtl
//                  rptaprvlcaseno
//   stock/pharmacy batch bom bomdtl inden indendtl goodsreplacednote
//   bookings       ipdbooking diagnostic_bookings
//   per-patient    patient_actions patient_daily_due
//   consent/disc   consent consententry dischargetemplate dischargetemplatedet
//   agents         casewiseagent agentbusn
//   cards/loyalty  health_cards health_card_members health_card_plans
//                  health_card_renewals health_card_usage_logs loyalty_accounts
//                  loyalty_ledger loyalty_settings
//   misc tenant    activity_log buisiness2 camping camping_doctors camping_leads
//                  hospital_settings doctorvisitsetup productivity_log sms
//                  extimate
//
// The two entries that were NOT obvious and are worth a second opinion:
//   `camping*`     - reads as a vertical/campaign feature rather than a hospital
//                    master. Scoped per hospital because its rows are per
//                    hospital's data either way.
//   `buisiness2`   - legacy business-partner master (misspelled in the dump).
//                    Treated as a company master, so per hospital.
const REVIEW_TENANT = `
activity_log advmeddtl agentbusn batch biochemistry bodyfluid01 bom bomdtl
buisiness2 camping camping_doctors camping_leads casewiseagent challan challandtl
consent consententry creditrec ctest01 diagnostic_bookings diago dietchart
dietentry dischargetemplate dischargetemplatedet doctorcashpayment
doctorcommissiondtl doctorvisitsetup docvtime duereceipt duepartydtl extimate
goodsreplacednote health_card_members health_card_plans health_card_renewals
health_card_usage_logs health_cards healthdtl hospital_settings impl_sampledata
inden indendtl ipdbooking ivfbloodtestdtl ivfbloodtesthdr loyalty_accounts
loyalty_ledger loyalty_settings medeindoorbill patient_actions patient_daily_due
patienthistort productivity_log reportapproval requidigodetail requidigomaster
requimeddetail requimedmaster rptaprvlcaseno sms tpaapproval unadjvou
whatsapp_campaigns whatsapp_contacts whatsapp_logs whatsapp_templates
`.trim().split(/\s+/)

const matches = (t, pats) => pats.some((p) => p.test(t))

const tenant = []
const global = []
const exclude = []
const review = []

for (const t of tables) {
  if (EXCLUDE_EXPLICIT.includes(t)) exclude.push(t)
  else if (TENANT_EXPLICIT.includes(t) || REVIEW_TENANT.includes(t) || matches(t, TENANT_PATTERNS)) tenant.push(t)
  else if (GLOBAL_EXPLICIT.includes(t) || matches(t, GLOBAL_PATTERNS)) global.push(t)
  else review.push(t)
}

const fmt = (label, list) => {
  console.log(`\n=== ${label}: ${list.length} ===`)
  console.log(list.join(' '))
}
fmt('EXCLUDE (never tenant-scoped)', exclude)
fmt('GLOBAL (shared reference data)', global)
fmt('TENANT (gets hospital_id)', tenant)
fmt('STILL UNCLASSIFIED', review)

writeFileSync(
  'scripts/tenant-tables.json',
  JSON.stringify({ tenant, global, exclude, review }, null, 2)
)
console.log(`\nwrote scripts/tenant-tables.json (${tenant.length} tenant tables)`)

// Sizing: the backfill rewrites every table it touches, so the largest
// tenant-owned tables decide whether this is a 5 second or a 20 minute
// migration. reltuples is an estimate and that is fine for sizing.
const sized = rows
  .filter((r) => tenant.includes(r.table))
  .map((r) => ({ table: r.table, rows: Number(r.est_rows) || 0 }))
  .sort((a, b) => b.rows - a.rows)
  .slice(0, 12)
const totalEst = rows.filter((r) => tenant.includes(r.table)).reduce((s, r) => s + (Number(r.est_rows) || 0), 0)
console.log(`\ntotal estimated rows to backfill: ${totalEst.toLocaleString()}`)
console.log('largest tenant tables:')
for (const s of sized) console.log(`  ${String(s.rows.toLocaleString()).padStart(12)}  ${s.table}`)

await prisma.$disconnect()
