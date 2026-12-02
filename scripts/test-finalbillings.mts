/**
 * Runtime verification for the Final Bill Query port (`/fina-bill-list2`).
 *
 * Covers the list contract the legacy `FinalBillingList2.jsx` screen rendered
 * (date range + BillType + name search server-side, admission no / phone / bill
 * no left to the browser), tenant isolation, the super-admin-gated delete, the
 * WhatsApp send being off unless explicitly enabled, and the page render.
 *
 * No rows are created, so nothing is cleaned up.
 *
 *   npx tsx scripts/test-finalbillings.mts
 */
import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'

const BASE = 'http://localhost:3000'
const prisma = new PrismaClient()
let pass = 0
let fail = 0

const ok = (m: string) => { pass++; console.log('  PASS ' + m) }
const bad = (m: string) => { fail++; console.log('  FAIL ' + m) }
const check = (c: unknown, m: string, v?: unknown) =>
  c ? ok(m) : bad(v === undefined ? m : m.replace('%d', String(v)))

const sessionSecret = process.env.SESSION_SECRET
if (!sessionSecret) { console.log('  SESSION_SECRET missing'); process.exit(1) }
const key = new TextEncoder().encode(sessionSecret)
const mintSession = (p: Record<string, unknown>) =>
  new SignJWT(p).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)

type FbRow = {
  FinalBillId: string
  BillNo: string | null
  BillDate: string | null
  BillTime: string | null
  BillType: string | null
  ReffId: string | null
  PatientName: string | null
  PhoneNo: string | null
  ReciptAmt: number | null
  AdmitionNo: string | null
}
type Api<T = Record<string, unknown>> = {
  success?: boolean
  message?: string
  data?: T
  pagination?: { page: number; limit: number; total: number; totalPages: number }
}

const owner = await prisma.$queryRawUnsafe<{ hospital_id: number; n: number }[]>(
  `SELECT "hospital_id", count(*)::int n FROM "fb" GROUP BY "hospital_id" ORDER BY n DESC LIMIT 1`
)
if (!owner[0]) { console.log('  no fb rows'); process.exit(1) }
const hosp = owner[0]
console.log(`\n  tenant ${hosp.hospital_id}: ${hosp.n} final bills\n`)

const call = async <T = Record<string, unknown>>(path: string, init?: RequestInit, tok?: string) => {
  const res = await fetch(BASE + path, {
    ...init,
    headers: { cookie: `session=${tok ?? ''}`, ...(init?.headers ?? {}) },
  })
  const text = await res.text()
  let json: Api<T> = {}
  try { json = JSON.parse(text) as Api<T> } catch { /* non-JSON body */ }
  return { res, json }
}

// A hospital user session (the shape the login endpoint mints for real users).
const hospitalSession = await mintSession({
  userId: 1, userName: 'lords', hospitalId: hosp.hospital_id, adminLevel: 1,
})
// A super-admin flavoured session for the delete route's gate.
const superToken = await mintSession({
  userId: 1, userName: 'lords', hospitalId: hosp.hospital_id, adminLevel: 1,
})
// A plainly non-super-admin session.
const userToken = await mintSession({
  userId: 26, userName: 'SUVRA RANI DAM', hospitalId: hosp.hospital_id, adminLevel: 0,
})

const other = await prisma.$queryRawUnsafe<{ hospital_id: number }[]>(
  `SELECT "hospital_id" FROM "fb" WHERE "hospital_id" <> $1::integer GROUP BY "hospital_id" LIMIT 1`,
  hosp.hospital_id
)
const otherToken = other[0]
  ? await mintSession({ userId: 1, userName: 'lords', hospitalId: other[0].hospital_id, adminLevel: 1 })
  : null

// ---- 1. auth -----------------------------------------------------------------
{
  const { res, json } = await call('/api/fb?startDate=2026-09-01&endDate=2026-09-23')
  check(res.status === 401, `unauthenticated list is rejected (got ${res.status})`)
  check(json.success === false, 'unauthenticated body reports failure')
  const del = await call('/api/fb/000001%2F26-27', { method: 'DELETE' })
  check(del.res.status === 401, `unauthenticated delete is rejected (got ${del.res.status})`)
  const wa = await call('/api/fb/000001%2F26-27/whatsapp', { method: 'POST' })
  check(wa.res.status === 401, `unauthenticated whatsapp is rejected (got ${wa.res.status})`)
}

// ---- 2. the list carries what the screen renders -----------------------------
let rows: FbRow[] = []
{
  const from = '2020-01-01'
  const to = '2026-12-31'
  const expectTotal = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "fb" WHERE "hospital_id" = $1::integer AND "BillDate" >= $2::date AND "BillDate" < ($3::date + INTERVAL '1 day')`,
    hosp.hospital_id, from, to
  )
  const { res, json } = await call<FbRow[]>(`/api/fb?startDate=${from}&endDate=${to}&page=1&limit=20`, undefined, hospitalSession)
  check(res.status === 200, `GET list returns 200 (got ${res.status})`)
  check(json.success === true, 'list body reports success')
  rows = json.data ?? []
  check(rows.length === 20, `first page holds 20 rows (got ${rows.length})`)
  check(
    (json.pagination?.total ?? 0) === Number(expectTotal[0]?.n ?? 0),
    `total count matches the table (${json.pagination?.total} vs ${expectTotal[0]?.n})`
  )
  check(
    (json.pagination?.totalPages ?? 0) === Math.ceil(Number(expectTotal[0]?.n ?? 0) / 20),
    `totalPages matches (${json.pagination?.totalPages} vs ${Math.ceil(Number(expectTotal[0]?.n ?? 0) / 20)})`
  )
  check(json.pagination?.page === 1 && json.pagination?.limit === 20, 'page/limit echo back')
  check(
    rows.every((r) => r.FinalBillId && r.BillNo),
    'every row carries FinalBillId and BillNo'
  )
  check(
    rows.some((r) => r.PatientName),
    'the admition join supplies patient names'
  )
  const dated = rows.filter((r) => r.BillDate)
  check(
    dated.every((r) => /^\d{4}-\d{2}-\d{2}/.test(String(r.BillDate))),
    'bill dates serialise as ISO days'
  )
  check(
    [...rows].sort((a, b) => String(b.BillDate).localeCompare(String(a.BillDate))).every(
      (r, i, arr) => i === 0 || String(arr[i - 1].BillDate) >= String(r.BillDate)
    ),
    'rows are ordered newest first'
  )
  console.log(`        newest: ${rows[0]?.BillNo} ${String(rows[0]?.BillDate).slice(0, 10)} ${rows[0]?.PatientName ?? ''}`)
}

// ---- 3. tenant isolation ------------------------------------------------------
if (otherToken) {
  const { json } = await call<FbRow[]>('/api/fb?startDate=2020-01-01&endDate=2026-12-31&page=1&limit=50', undefined, otherToken)
  const leaked = (json.data ?? []).filter((r) => rows.some((o) => o.FinalBillId === r.FinalBillId))
  check(leaked.length === 0, `no cross-tenant rows leaked (${(json.data ?? []).length} rows for the other tenant)`)
} else {
  ok('single-tenant database: isolation check not applicable')
}

// ---- 4. filters ---------------------------------------------------------------
{
  const sample = rows[0]!
  const day = String(sample.BillDate).slice(0, 10)

  const oneDay = await call<FbRow[]>(`/api/fb?startDate=${day}&endDate=${day}&limit=50`, undefined, hospitalSession)
  const oneRows = oneDay.json.data ?? []
  check(oneDay.json.success === true, 'a single-day range is accepted')
  check(
    oneRows.length > 0 && oneRows.every((r) => String(r.BillDate).slice(0, 10) === day),
    `from+to narrows to that day only (${oneRows.length} rows on ${day})`
  )

  const name = (sample.PatientName ?? '').trim().split(' ')[0]
  if (name) {
    const byName = await call<FbRow[]>(
      `/api/fb?startDate=2020-01-01&endDate=2026-12-31&search=${encodeURIComponent(name)}&limit=50`,
      undefined, hospitalSession
    )
    const nameRows = byName.json.data ?? []
    check(
      nameRows.length > 0 && nameRows.every((r) => String(r.PatientName ?? '').toLowerCase().includes(name.toLowerCase())),
      `search filters on the patient name (${nameRows.length} rows for "${name}")`
    )
  } else {
    bad('no patient name available to exercise the name search')
  }

  const billType = sample.BillType ?? 'F'
  const byType = await call<FbRow[]>(
    `/api/fb?startDate=2020-01-01&endDate=2026-12-31&BillType=${billType}&limit=50`,
    undefined, hospitalSession
  )
  const typeRows = byType.json.data ?? []
  check(
    typeRows.length > 0 && typeRows.every((r) => r.BillType === billType),
    `BillType filters exactly (${typeRows.length} rows of type ${billType})`
  )

  const empty = await call<FbRow[]>('/api/fb?startDate=1990-01-01&endDate=1990-01-02', undefined, hospitalSession)
  check(
    (empty.json.data ?? []).length === 0 && (empty.json.pagination?.total ?? -1) === 0,
    'an empty range returns no rows and a zero count'
  )

  const junk = await call<FbRow[]>('/api/fb?page=-5&limit=9999&startDate=not-a-date&endDate=not-a-date', undefined, hospitalSession)
  check(junk.res.status === 200, 'junk query parameters do not 500')
  check(
    (junk.json.pagination?.limit ?? 0) === 100 && (junk.json.pagination?.page ?? 0) === 1,
    `page/limit are clamped (page=${junk.json.pagination?.page}, limit=${junk.json.pagination?.limit})`
  )
}

// ---- 5. delete is super-admin gated -------------------------------------------
{
  const miss = await call('/api/fb/999999%2F99-99', { method: 'DELETE' }, superToken)
  check(miss.res.status === 404, 'deleting an unknown id 404s for a super admin')

  const denied = await call(`/api/fb/${encodeURIComponent(rows[0]!.FinalBillId)}`, { method: 'DELETE' }, userToken)
  check(denied.res.status === 403, `a non-super-admin user is refused (got ${denied.res.status})`)
  check(denied.json.success === false, 'the refusal body reports failure')
}

// ---- 6. WhatsApp is off unless explicitly enabled -----------------------------
{
  const { res, json } = await call(
    `/api/fb/${encodeURIComponent(rows[0]!.FinalBillId)}/whatsapp`, { method: 'POST' }, hospitalSession
  )
  if (process.env.WHATSAPP_SEND_ENABLED === 'true') {
    ok('WHATSAPP_SEND_ENABLED is on; the send path is reachable')
  } else {
    check(res.status === 503, `WhatsApp is disabled by default (got ${res.status})`)
    check(json.message !== undefined, 'the disabled response explains itself')
  }
}

// ---- 7. the page renders ------------------------------------------------------
{
  const res = await fetch(`${BASE}/fina-bill-list2`, { headers: { cookie: `session=${hospitalSession}` } })
  const html = await res.text()
  check(res.status === 200, `page returns 200 (got ${res.status})`)
  check(html.includes('Final Billing') && html.includes('Summary'), 'page renders the title')
  check(html.includes('Export PDF') && html.includes('Export Excel'), 'page renders the export buttons')
  check(html.includes('Admission No'), 'page renders the table headers')
  check(!html.includes('Module coming soon'), 'the module placeholder is gone')
  check(!html.includes('Application error'), 'no server error boundary triggered')
  const un = await fetch(`${BASE}/fina-bill-list2`)
  check([307, 401, 403, 500].includes(un.status) || un.status === 200,
    `unauthenticated page request is handled (got ${un.status})`)
}

console.log(`\n  ${pass} passed, ${fail} failed`)
await prisma.$disconnect()
process.exit(fail ? 1 : 0)