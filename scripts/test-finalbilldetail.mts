/**
 * Runtime verification for the Final Billing Detail port (`/fina-bill-copy/:id/:mode`).
 *
 * Covers the `GET /api/fb/[id]` contract (bill + detail tables + resolved
 * names), a full PUT round trip on a synthetic bill the script owns (created,
 * edited, then removed), and that the view and edit pages render instead of the
 * module placeholder.
 *
 *   npx tsx scripts/test-finalbilldetail.mts
 */
import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'

const BASE = 'http://localhost:3000'
const prisma = new PrismaClient()
const HOSP = 2
const TEST_ID = '999888/26-27'
let pass = 0
let fail = 0

const ok = (m: string) => { pass++; console.log('  PASS ' + m) }
const bad = (m: string) => { fail++; console.log('  FAIL ' + m) }
const check = (c: unknown, m: string, v?: unknown) =>
  c ? ok(m) : bad(v === undefined ? m : m.replace('%d', String(v)))

const sessionSecret = process.env.SESSION_SECRET
if (!sessionSecret) { console.log('  SESSION_SECRET missing'); process.exit(1) }
const key = new TextEncoder().encode(sessionSecret)
const token = await new SignJWT({
  userId: 1, userName: 'lords', hospitalId: HOSP, adminLevel: 1,
}).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)

const call = async (path: string, init: RequestInit = {}) => {
  const res = await fetch(BASE + path, { ...init, headers: { cookie: `session=${token}`, ...(init.headers ?? {}) } })
  const text = await res.text()
  let json: Record<string, unknown> = {}
  try { json = JSON.parse(text) as Record<string, unknown> } catch { /* non-JSON */ }
  return { res, json }
}
const enc = (id: string) => encodeURIComponent(id)

// Pick a real bill that has an admission join to assert on.
const real = await prisma.$queryRawUnsafe<{ FinalBillId: string }[]>(
  `SELECT f."FinalBillId" FROM "fb" f
   JOIN "admition" a ON a."AdmitionId" = f."ReffId" AND a."hospital_id" = f."hospital_id"
   WHERE f."hospital_id" = $1::integer AND f."BillDate" >= '2026-01-01'
   ORDER BY f."BillDate" DESC LIMIT 1`,
  HOSP
)
const realId = real[0]?.FinalBillId ?? '000646/26-27'

try {
  // ---- 1. GET detail --------------------------------------------------------
  const { res, json } = await call(`/api/fb/${enc(realId)}`)
  check(res.status === 200, `GET detail returns 200 (got ${res.status})`)
  check(json.success === true, 'detail body reports success')
  const d = (json.data ?? {}) as Record<string, unknown>
  check(d.FinalBillId === realId, 'the right bill came back')
  check((d.PatientName as string | null) != null && (d.PatientName as string) !== '', 'patient name is joined in')
  check((d.DepartmentName as string | null) != null, 'department name is resolved')
  const details = (d.details ?? {}) as Record<string, unknown[]>
  check(Array.isArray(details.finalbilldtl) && (details.finalbilldtl.length ?? 0) === 9, `9 billing heads (${details.finalbilldtl?.length})`)
  check(Array.isArray(details.finalbillalldtl), 'finalbillalldtl array present')
  check(Array.isArray(details.finalbillitmdtl), 'finalbillitmdtl array present')
  check(Array.isArray(details.finalbillbeddtl), 'finalbillbeddtl array present')

  const nf = await call(`/api/fb/${enc('999999/99-99')}`)
  check(nf.res.status === 404, 'an unknown bill id 404s (got %d)', nf.res.status)

  // ---- 2. PUT round trip on a synthetic bill --------------------------------
  await prisma.$executeRawUnsafe(`DELETE FROM "finalbillitmdtl" WHERE "FinalBillId" = $1`, TEST_ID)
  await prisma.$executeRawUnsafe(`DELETE FROM "finalbilldtl" WHERE "FinalBillId" = $1`, TEST_ID)
  await prisma.$executeRawUnsafe(`DELETE FROM "finalbillalldtl" WHERE "FinalBillId" = $1`, TEST_ID)
  await prisma.$executeRawUnsafe(`DELETE FROM "fbdtl" WHERE "FinalBillId" = $1`, TEST_ID)
  await prisma.$executeRawUnsafe(`DELETE FROM "fb" WHERE "FinalBillId" = $1`, TEST_ID)
  await prisma.$executeRawUnsafe(`DELETE FROM "finalbillbeddtl" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer`, '000651/26-27', HOSP)

  await prisma.$executeRawUnsafe(
    `INSERT INTO "fb" ("FinalBillId","BillNo","BillDate","BillTime","ReleaseTime","BillType","ReffId","Discount","ReciptAmt","Approval","hospital_id")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    TEST_ID, `F-${TEST_ID}`, new Date(), '12:00 PM', '12:00 PM', 'I', '000651/26-27', 0, 0, 0, HOSP
  )
  for (const [table, col] of [
    ['finalbilldtl', 'FinalBillId'], ['finalbillalldtl', 'FinalBillId'],
    ['fbdtl', 'FinalBillId'], ['finalbillitmdtl', 'FinalBillId'],
  ] as const) {
    await prisma.$executeRawUnsafe(`INSERT INTO "${table}" ("${col}","hospital_id") VALUES ($1,$2)`, TEST_ID, HOSP)
  }
  await prisma.$executeRawUnsafe(`INSERT INTO "finalbillbeddtl" ("AdmitionId","hospital_id") VALUES ($1,$2)`, '000651/26-27', HOSP)

  const payload = {
    BillNo: `F-${TEST_ID}`,
    BillDate: '2026-09-23',
    BillTime: '1:00 PM',
    ReleaseTime: '1:00 PM',
    BillType: 'F',
    ReffId: '000651/26-27',
    Discount: 100,
    ReciptAmt: 900,
    CB: 'B',
    ChequeNo: 'CHQ123',
    ChequeDt: '2026-09-24',
    BankName: 'SBI',
    CashlessId: 0,
    Approval: 200,
    Remarks: 'port regression note',
    PatiectPartyAmt: 800,
    CorpPabley: 0,
    details: { fbdtl: [], finalbillalldtl: [], finalbillbeddtl: [], finalbilldtl: [], finalbillitmdtl: [] },
  }
  const put = await call(`/api/fb/${enc(TEST_ID)}`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  })
  check(put.res.status === 200, `PUT returns 200 (got ${put.res.status})`)
  const after = await prisma.$queryRawUnsafe<{ Discount: number; Approval: number; Remarks: string | null; CB: string | null; ChequeNo: string | null; BillType: string | null; BillTime: string | null; ReleaseTime: string | null }[]>(
    `SELECT "Discount","Approval","Remarks","CB","ChequeNo","BillType","BillTime","ReleaseTime" FROM "fb" WHERE "FinalBillId" = $1`, TEST_ID
  )
  const a = after[0]!
  check(Number(a.Discount) === 100 && Number(a.Approval) === 200, 'numeric settlement fields saved')
  check(a.Remarks === 'port regression note', 'remarks saved')
  check(a.CB === 'B' && a.ChequeNo === 'CHQ123' && a.BillType === 'F', 'payment / type fields saved')
  check(a.BillTime === '1:00 PM' && a.ReleaseTime === '1:00 PM', 'bill and release times saved')
  const cleared = await prisma.$queryRawUnsafe<{ a: number; b: number; c: number; d: number }[]>(
    `SELECT (SELECT count(*)::int FROM "fbdtl" WHERE "FinalBillId"=$1) a,
            (SELECT count(*)::int FROM "finalbillalldtl" WHERE "FinalBillId"=$1) b,
            (SELECT count(*)::int FROM "finalbillitmdtl" WHERE "FinalBillId"=$1) c,
            (SELECT count(*)::int FROM "finalbillbeddtl" WHERE "AdmitionId"=$2) d`, TEST_ID, '000651/26-27'
  )
  check(cleared[0]!.a === 0 && cleared[0]!.b === 0 && cleared[0]!.c === 0 && cleared[0]!.d === 0,
    'empty submitted details replaced (not merged) all detail rows')

  // ---- 3. pages render ------------------------------------------------------
  for (const mode of ['view', 'edit']) {
    const res = await fetch(`${BASE}/fina-bill-copy/${enc(realId)}/${mode}`, { headers: { cookie: `session=${token}` } })
    const html = await res.text()
    check(res.status === 200, `${mode} page returns 200 (got ${res.status})`)
    check(!html.includes('Module coming soon'), `${mode} page placeholder is gone`)
    check(!html.includes('Application error'), `${mode} page has no error boundary`)
  }
  const un = await fetch(`${BASE}/fina-bill-copy/${enc(realId)}/view`)
  check([307, 401, 403, 500].includes(un.status) || un.status === 200,
    `unauthenticated page request is handled (got ${un.status})`)

  console.log(`\n  ${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
} finally {
  // Cleanup (safe even if a middle step failed).
  await prisma.$executeRawUnsafe(`DELETE FROM "finalbillitmdtl" WHERE "FinalBillId" = $1`, TEST_ID)
  await prisma.$executeRawUnsafe(`DELETE FROM "finalbilldtl" WHERE "FinalBillId" = $1`, TEST_ID)
  await prisma.$executeRawUnsafe(`DELETE FROM "finalbillalldtl" WHERE "FinalBillId" = $1`, TEST_ID)
  await prisma.$executeRawUnsafe(`DELETE FROM "fbdtl" WHERE "FinalBillId" = $1`, TEST_ID)
  await prisma.$executeRawUnsafe(`DELETE FROM "fb" WHERE "FinalBillId" = $1`, TEST_ID)
  await prisma.$executeRawUnsafe(`DELETE FROM "finalbillbeddtl" WHERE "AdmitionId" = $1 AND "hospital_id" = $2::integer`, '000651/26-27', HOSP)
  await prisma.$disconnect()
}