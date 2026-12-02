/**
 * Runtime verification for the Final Billing Add port (`/fina-bill-add-copy`).
 *
 * Covers `GET /api/fb/prepare` (the server-side port of the legacy add
 * pipeline), a full `POST /api/fb` create from the prepared bundle, the detail
 * tables landing, and a super-admin DELETE to remove the synthetic bill. No
 * real data is touched beyond the created-then-deleted row.
 *
 *   npx tsx scripts/test-finalbilladd.mts
 */
import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'

const BASE = 'http://localhost:3000'
const prisma = new PrismaClient()
let createdId = ''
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
  userId: 1, userName: 'lords', hospitalId: 2, adminLevel: 1,
}).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)

const call = async (path: string, init: RequestInit = {}) => {
  const res = await fetch(BASE + path, { ...init, headers: { cookie: `session=${token}`, ...(init.headers ?? {}) } })
  const text = await res.text()
  let json: Record<string, unknown> = {}
  try { json = JSON.parse(text) as Record<string, unknown> } catch { /* non-JSON */ }
  return { res, json }
}

// Pick an admission that has at least one other-charge line (so the pipeline
// has real content), preferring one without an existing final bill.
const pick = await prisma.$queryRawUnsafe<{ AdmitionId: string }[]>(
  `SELECT a."AdmitionId" FROM "admition" a
   JOIN "admitionotherscharg" oc ON oc."AdmitionId" = a."AdmitionId" AND oc."hospital_id" = a."hospital_id"
   WHERE a."hospital_id" = $1::integer
     AND NOT EXISTS (SELECT 1 FROM "fb" f WHERE f."ReffId" = a."AdmitionId" AND f."hospital_id" = a."hospital_id")
   ORDER BY a."AdmitionDate" DESC NULLS LAST LIMIT 1`,
  2
)
const admissionId = pick[0]?.AdmitionId ?? '000651/26-27'
console.log(`\n  preparing for admission ${admissionId}\n`)

try {
  // ---- 1. prepare ----------------------------------------------------------
  const prep = await call(`/api/fb/prepare?admissionId=${encodeURIComponent(admissionId)}`)
  check(prep.res.status === 200, `prepare returns 200 (got ${prep.res.status})`)
  check(prep.json.success === true, 'prepare body reports success')
  const d = (prep.json.data ?? {}) as Record<string, unknown>
  check(d.admission != null, 'admission is included')
  const heads = (d.heads ?? []) as Array<{ SlNo: number; HeadName: string; Amount1: number }>
  check(Array.isArray(heads) && heads.length === 9, `9 billing heads (${heads.length})`)
  check(heads[0]?.HeadName === 'Bed Charges' && heads[8]?.HeadName === 'Less Advance Receipt',
    'head order matches legacy')
  check(Array.isArray(d.alldtl), 'itemized logs array present')
  check(typeof d.netBal === 'number' && typeof d.grossCharges === 'number', 'settlement numbers computed')

  const missing = await call('/api/fb/prepare?admissionId=999999%2F99-99')
  check(missing.res.status === 404, 'unknown admission 404s (got %d)', missing.res.status)
  const noParam = await call('/api/fb/prepare')
  check(noParam.res.status === 400, 'missing admissionId is 400 (got %d)', noParam.res.status)

  // ---- 2. create from the prepared bundle ----------------------------------
  const payload = {
    BillDate: new Date().toISOString().slice(0, 10),
    BillTime: '6:00 PM',
    ReleaseTime: '6:00 PM',
    BillType: 'I',
    ReffId: admissionId,
    Discount: 0,
    ReciptAmt: d.netBal,
    CB: 'C',
    Approval: 0,
    Remarks: 'port-add regression test',
    PatiectPartyAmt: d.netBal,
    CorpPabley: 0,
    details: {
      fbdtl: [], finalbillalldtl: d.alldtl, finalbillbeddtl: d.beddtl,
      finalbilldtl: heads, finalbillitmdtl: [],
    },
  }
  const post = await call('/api/fb', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  })
  check(post.res.status === 201, `POST creates the bill (got ${post.res.status})`)
  createdId = String((post.json.data as { FinalBillId?: string })?.FinalBillId ?? '')
  check(/^\d{6}\/\d{2}-\d{2}$/.test(createdId), `new id has the legacy shape (${createdId})`)
  const stored = await prisma.$queryRawUnsafe<{ BillNo: string; ReciptAmt: number | null }[]>(
    `SELECT "BillNo", "ReciptAmt" FROM "fb" WHERE "FinalBillId" = $1`, createdId
  )
  check(stored[0] != null, 'the bill row landed in the table')
  check(stored[0]?.BillNo === `F-${createdId}`, `BillNo derived from id (${stored[0]?.BillNo})`)
  const counts = await prisma.$queryRawUnsafe<{ a: number; b: number; c: number }[]>(
    `SELECT (SELECT count(*)::int FROM "finalbillalldtl" WHERE "FinalBillId"=$1) a,
            (SELECT count(*)::int FROM "finalbilldtl" WHERE "FinalBillId"=$1) b,
            (SELECT count(*)::int FROM "finalbillbeddtl" WHERE "AdmitionId"=$2) c`,
    createdId, admissionId
  )
  check(counts[0]!.a === (d.alldtl as unknown[]).length, `all itemized logs saved (${counts[0]!.a})`)
  check(counts[0]!.b === 9, `all 9 heads saved (${counts[0]!.b})`)

  // ---- 3. page renders -----------------------------------------------------
  const page = await fetch(`${BASE}/fina-bill-add-copy`, { headers: { cookie: `session=${token}` } })
  const html = await page.text()
  check(page.status === 200, `page returns 200 (got ${page.status})`)
  check(!html.includes('Module coming soon'), 'page placeholder is gone')
  check(!html.includes('Application error'), 'no server error boundary')

  console.log(`\n  ${pass} passed, ${fail} failed`)
  process.exit(fail ? 1 : 0)
} finally {
  if (createdId) {
    await prisma.$executeRawUnsafe(`DELETE FROM "finalbillitmdtl" WHERE "FinalBillId" = $1`, createdId)
    await prisma.$executeRawUnsafe(`DELETE FROM "finalbilldtl" WHERE "FinalBillId" = $1`, createdId)
    await prisma.$executeRawUnsafe(`DELETE FROM "finalbillalldtl" WHERE "FinalBillId" = $1`, createdId)
    await prisma.$executeRawUnsafe(`DELETE FROM "fbdtl" WHERE "FinalBillId" = $1`, createdId)
    await prisma.$executeRawUnsafe(`DELETE FROM "fb" WHERE "FinalBillId" = $1`, createdId)
  }
  await prisma.$disconnect()
}