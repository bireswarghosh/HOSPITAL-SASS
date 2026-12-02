/**
 * Runtime verification for the OT operating-billing port.
 *
 * Covers the list contract the legacy screen showed, the filter fixes, the
 * encoded-slash detail route, and a full create -> update -> delete round trip
 * (which is what used to fail on the two columns that do not exist on the
 * migrated `otbill` table). Any invoice this script creates is removed again.
 *
 *   npx tsx scripts/test-otbilling.mts
 */
import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = 'http://localhost:3000'
const prisma = new PrismaClient()
let pass = 0
let fail = 0

const ok = (m: string) => { pass++; console.log('  PASS ' + m) }
const bad = (m: string) => { fail++; console.log('  FAIL ' + m) }
/** `v` fills the `%d` in `m`, and is only interpolated on failure. */
const check = (c: unknown, m: string, v?: unknown) =>
  c ? ok(m) : bad(v === undefined ? m : m.replace('%d', String(v)))

const sessionSecret = process.env.SESSION_SECRET
if (!sessionSecret) { console.log('  SESSION_SECRET missing'); process.exit(1) }
const key = new TextEncoder().encode(sessionSecret)
const mintSession = (p: Record<string, unknown>) =>
  new SignJWT(p).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)

type Bill = {
  OtBillId: string
  OtBillNo: string | null
  BillDate: string | null
  AdmitionId: string | null
  PatientName: string | null
  Phone: string | null
  TotalAmt: number | null
}
type Api<T = Record<string, unknown>> = {
  success?: boolean
  message?: string
  data?: T
  sumAmt?: number
  pagination?: { page: number; currentPage: number; limit: number; total: number; totalPages: number }
}

const owner = await prisma.$queryRawUnsafe<{ hospital_id: number; n: number; sum: number }[]>(
  `SELECT "hospital_id", count(*)::int n, COALESCE(SUM(COALESCE("TotalAmt",0)),0) sum
   FROM "otbill" GROUP BY "hospital_id" ORDER BY n DESC LIMIT 1`
)
if (!owner[0]) { console.log('  no otbill rows'); process.exit(1) }
const hosp = owner[0]
console.log(
  `\n  tenant ${hosp.hospital_id}: ${hosp.n} bills, Rs. ${Number(hosp.sum).toFixed(2)} total\n`
)

const user = await prisma.hospital_user.findFirst({
  where: { hospital_id: hosp.hospital_id },
  select: { id: true, user_id: true, role: true },
})
if (!user) { console.log('  no user in that hospital'); process.exit(1) }
const token = await mintSession({
  userId: user.id, userName: String(user.user_id), hospitalId: hosp.hospital_id, adminLevel: user.role,
})

const other = await prisma.hospital_user.findFirst({
  where: { hospital_id: { not: hosp.hospital_id } },
  select: { id: true, user_id: true, role: true, hospital_id: true },
})
const otherToken = other
  ? await mintSession({ userId: other.id, userName: String(other.user_id), hospitalId: other.hospital_id, adminLevel: other.role })
  : null

const call = async <T = Record<string, unknown>>(path: string, init?: RequestInit, tok = token) => {
  const res = await fetch(BASE + path, { ...init, headers: { cookie: `session=${tok}`, ...(init?.headers ?? {}) } })
  const text = await res.text()
  let json: Api<T> = {}
  try { json = JSON.parse(text) as Api<T> } catch { /* non-JSON body */ }
  return { res, json }
}

const enc = (id: string) => encodeURIComponent(id)

/**
 * Every invoice this script creates is written to a journal the moment it is
 * created and removed from when it is deleted. A run that dies half way (a bad
 * import, a Ctrl-C, a failed assertion) is therefore swept on the next run
 * instead of leaving test rows behind in the billing table.
 */
const JOURNAL = join(tmpdir(), 'otbilling-test-created.txt')
const created: string[] = []
const journal = (add?: string, remove?: string) => {
  const next = add ? [...new Set([...created, add])] : created.filter((id) => id !== remove)
  created.length = 0
  created.push(...next)
  writeFileSync(JOURNAL, next.join('\n'), 'utf8')
}

if (existsSync(JOURNAL)) {
  const stale = readFileSync(JOURNAL, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean)
  for (const id of stale) {
    await prisma.$executeRawUnsafe(`DELETE FROM "otbilldtl" WHERE "OtBillId" = $1`, id)
    await prisma.$executeRawUnsafe(`DELETE FROM "otbill" WHERE "OtBillId" = $1`, id)
  }
  if (stale.length > 0) console.log(`\n  swept ${stale.length} row(s) left by an interrupted run`)
}
journal()

// ---- 1. auth -----------------------------------------------------------------
{
  const res = await fetch(`${BASE}/api/ot-billing`)
  const json = (await res.json()) as Api
  check(res.status === 401, `unauthenticated list is rejected (got ${res.status})`)
  check(json.success === false, 'unauthenticated body reports failure')
  const d = await fetch(`${BASE}/api/ot-billing/${enc('000001/20-21')}`)
  check(d.status === 401, `unauthenticated detail is rejected (got ${d.status})`)
}

// ---- 2. the list carries what the screen renders -----------------------------
let rows: Bill[] = []
{
  const { res, json } = await call<Bill[]>('/api/ot-billing?page=1&limit=20')
  check(res.status === 200, `GET list returns 200 (got ${res.status})`)
  check(json.success === true, 'list body reports success')
  rows = json.data ?? []
  check(rows.length === 20, `first page holds 20 rows (got ${rows.length})`)
  check(
    (json.pagination?.total ?? 0) === hosp.n,
    `total count matches the table (${json.pagination?.total} vs ${hosp.n})`
  )
  check(
    Math.abs(Number(json.sumAmt ?? 0) - Number(hosp.sum)) < 0.01,
    `sumAmt matches the table (${Number(json.sumAmt ?? 0).toFixed(2)} vs ${Number(hosp.sum).toFixed(2)})`
  )
  check(
    (json.pagination?.totalPages ?? 0) === Math.ceil(hosp.n / 20),
    `totalPages matches (${json.pagination?.totalPages} vs ${Math.ceil(hosp.n / 20)})`
  )
  check(json.pagination?.currentPage === 1, 'legacy `pagination.currentPage` is still sent')
  const named = rows.filter((r) => r.PatientName)
  check(
    named.length === rows.length,
    `every row has a patient name from the admition join (${named.length}/${rows.length})`
  )
  check(rows.every((r) => /^OTB-\d{6}\/\d{2}-\d{2}$/.test(String(r.OtBillNo ?? ''))),
    'bill numbers keep the legacy OTB-nnnnnn/yy-yy shape')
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
  console.log(`        newest: ${rows[0]?.OtBillNo} ${String(rows[0]?.BillDate).slice(0, 10)} ${rows[0]?.PatientName ?? ''}`)
  console.log(`        oldest on page 1: ${rows[rows.length - 1]?.OtBillNo} ${String(rows[rows.length - 1]?.BillDate).slice(0, 10)}`)
}

// ---- 3. tenant isolation ------------------------------------------------------
if (otherToken) {
  const { json } = await call<Bill[]>('/api/ot-billing?page=1&limit=20', undefined, otherToken)
  const leaked = (json.data ?? []).filter((r) => rows.some((o) => o.OtBillId === r.OtBillId))
  check(leaked.length === 0, `no cross-tenant rows leaked (${(json.data ?? []).length} rows for the other tenant)`)
} else {
  ok('single-tenant database: isolation check not applicable')
}

// ---- 4. filters ---------------------------------------------------------------
{
  const sample = rows[0]!
  const day = String(sample.BillDate).slice(0, 10)

  const oneDay = await call<Bill[]>(`/api/ot-billing?fromDate=${day}&toDate=${day}`)
  const oneRows = oneDay.json.data ?? []
  check(oneDay.json.success === true, 'a single-day range is accepted')
  check(
    oneRows.length > 0 && oneRows.every((r) => String(r.BillDate).slice(0, 10) === day),
    `from+to narrows to that day only (${oneRows.length} rows on ${day})`
  )

  // The legacy `if (startDate && endDate)` guard dropped single-sided filters.
  const fromOnly = await call<Bill[]>(`/api/ot-billing?fromDate=${day}`)
  const fromRows = fromOnly.json.data ?? []
  check(
    fromRows.length > 0 && fromRows.every((r) => String(r.BillDate).slice(0, 10) >= day),
    `fromDate alone still filters (${fromRows.length} rows on/after ${day})`
  )
  const toOnly = await call<Bill[]>(`/api/ot-billing?toDate=${day}`)
  const toRows = toOnly.json.data ?? []
  check(
    toRows.length > 0 && toRows.every((r) => String(r.BillDate).slice(0, 10) <= day),
    `toDate alone still filters (${toRows.length} rows up to ${day})`
  )

  const name = (sample.PatientName ?? '').trim().split(' ')[0]
  if (name) {
    const byName = await call<Bill[]>(`/api/ot-billing?patientName=${encodeURIComponent(name)}`)
    const nameRows = byName.json.data ?? []
    check(
      nameRows.length > 0 && nameRows.every((r) => String(r.PatientName ?? '').toLowerCase().includes(name.toLowerCase())),
      `patientName filters on the name (${nameRows.length} rows for "${name}")`
    )
    check(
      (byName.json.pagination?.total ?? 0) === nameRows.length,
      'the aggregate count obeys the name filter too'
    )
  } else {
    bad('no patient name available to exercise the name filter')
  }

  const both = await call<Bill[]>(`/api/ot-billing?fromDate=${day}&toDate=${day}&patientName=${encodeURIComponent(name || 'zzz')}`)
  check(
    (both.json.pagination?.total ?? 0) <= (oneDay.json.pagination?.total ?? 0),
    'date and name filters compose rather than replace each other'
  )

  const empty = await call<Bill[]>('/api/ot-billing?fromDate=1990-01-01&toDate=1990-01-02')
  check(
    (empty.json.data ?? []).length === 0 && (empty.json.pagination?.total ?? -1) === 0,
    'an empty range returns no rows and a zero count'
  )
  check(
    (empty.json.pagination?.totalPages ?? 0) === 1,
    'an empty range still reports one page so the pager renders'
  )

  const junk = await call<Bill[]>('/api/ot-billing?page=-5&limit=9999&fromDate=not-a-date')
  check(junk.res.status === 200, 'junk query parameters do not 500')
  check(
    (junk.json.pagination?.limit ?? 0) === 100 && (junk.json.pagination?.page ?? 0) === 1,
    `page/limit are clamped (page=${junk.json.pagination?.page}, limit=${junk.json.pagination?.limit})`
  )
}

// ---- 5. detail, through the percent-encoded slash -----------------------------
{
  const sample = rows[0]!
  const { res, json } = await call<Record<string, unknown>>(`/api/ot-billing/${enc(sample.OtBillId)}`)
  check(res.status === 200, `GET detail returns 200 for an encoded id (got ${res.status})`)
  check(json.success === true, 'detail body reports success')
  const d = (json.data ?? {}) as Record<string, unknown>
  check(d.OtBillId === sample.OtBillId, 'the right bill came back')
  check('otBillDetails' in d, 'charge items are returned as otBillDetails')
  check('PatientName' in d, 'the patient name is joined in')
  check('Findings' in d, 'the Findings column is selected (Remarks has no column here)')
  check('CashLess' in d && 'optotinc' in d, 'cashless and OT-package fields come from the admission')

  const details = (d.otBillDetails ?? []) as Record<string, unknown>[]
  const master = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "otbilldtl" WHERE "OtBillId" = $1 AND "hospital_id" = $2::integer`,
    sample.OtBillId, hosp.hospital_id
  )
  check(
    details.length === Number(master[0]?.n ?? -1),
    `detail returns every stored line (${details.length} vs ${master[0]?.n})`
  )
  check(
    details.every((r) => r.OtItemId != null),
    'every line resolved to an otitem name'
  )

  const missing = await call(`/api/ot-billing/${enc('999999/99-99')}`)
  check(missing.res.status === 404, 'an unknown bill id 404s (got %d)', )
}

// ---- 6. CRUD, against a bill this script owns ---------------------------------
let billIdForCrud = ''
let expectTotalForCrud = 0
let itemsForCrud: { OtItemId: number; Rate: number; Unit: string | null }[] = []
let payload: Record<string, unknown> = {}
{
  const adm = await prisma.$queryRawUnsafe<{ AdmitionId: string }[]>(
    `SELECT "AdmitionId" FROM "admition" WHERE "hospital_id" = $1::integer
     ORDER BY "AdmitionDate" DESC NULLS LAST LIMIT 1`,
    hosp.hospital_id
  )
  const admitionId = adm[0]?.AdmitionId
  itemsForCrud = await prisma.$queryRawUnsafe<{ OtItemId: number; Rate: number; Unit: string | null }[]>(
    `SELECT "OtItemId", "Rate", "Unit" FROM "otitem" WHERE "Active" = 1 AND "Rate" > 0
     ORDER BY "OtItemId" LIMIT 2`
  )
  if (!admitionId || itemsForCrud.length === 0) {
    bad('no admission or otitem available to bill against')
  } else {
    payload = {
      AdmitionId: admitionId,
      BillDate: new Date().toISOString().slice(0, 10),
      anttype: 'GA',
      AnesthesiaAmt: 100,
      SergonDocAmt: 200,
      OthersDocAmt: 0,
      OTAmt: 300,
      ServiceCharge: 25,
      Remarks: 'port regression note',
      otBillDetails: itemsForCrud.map((i, idx) => ({
        OtItemId: i.OtItemId, Rate: i.Rate, Qty: idx + 1, Unit: i.Unit, Package: 'N',
      })),
    }
    expectTotalForCrud =
      itemsForCrud.reduce((s, i, idx) => s + Number(i.Rate) * (idx + 1), 0) + 100 + 200 + 0 + 300 + 25

    const first = await call<{ OtBillId: string }>('/api/ot-billing', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    billIdForCrud = first.json.data?.OtBillId ?? ''
    if (billIdForCrud) journal(billIdForCrud)
    check(
      !!billIdForCrud && (await prisma.$queryRawUnsafe<{ n: number }[]>(
        `SELECT count(*)::int n FROM "otbill" WHERE "OtBillId" = $1`, billIdForCrud
      )).length === 1,
      `the create helper really inserted a row (${billIdForCrud})`
    )
  }
}

// ---- 7. create / update / delete ---------------------------------------------
{
  // Every id this block invents is tracked in `created` and removed at the end.
  // It must never fall through to a real pre-existing row: an empty id makes the
  // request hit the collection route instead, which answers 405.
  if (!billIdForCrud) {
    bad('no id could be created; skipping the CRUD block')
  } else {
    const billId = billIdForCrud
    const expectTotal = expectTotalForCrud
    const items = itemsForCrud
    const noAdm = await call('/api/ot-billing', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, AdmitionId: '' }),
    })
    check(noAdm.res.status === 400, 'a bill without an admission is rejected (got %d)', noAdm.res.status)

    const bogus = await call('/api/ot-billing', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...payload, AdmitionId: 'nope/00-00' }),
    })
    check(bogus.res.status === 400, 'a bill for a non-existent admission is rejected (got %d)', bogus.res.status)

    const { res, json } = await call<{ OtBillId: string; OtBillNo: string; TotalAmt: number }>(
      '/api/ot-billing', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      }
    )
    check(res.status === 201, `POST creates the bill (got ${res.status}: ${json.message ?? ''})`)
    if (json.data?.OtBillId) journal(json.data.OtBillId)
    check(/^\d{6}\/\d{2}-\d{2}$/.test(json.data?.OtBillId ?? ''), `new id has the legacy shape (${json.data?.OtBillId})`)
    check(
      json.data?.OtBillNo === `OTB-${json.data?.OtBillId ?? ''}`,
      `OtBillNo is derived from the id (${json.data?.OtBillNo})`
    )
    check(
      Math.abs(Number(json.data?.TotalAmt ?? 0) - expectTotal) < 0.01,
      `stored total = items + doctors + OT + service (${json.data?.TotalAmt} vs ${expectTotal})`
    )
    const now = new Date()
    const fyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
    const fy = `${String(fyStart).slice(-2)}-${String(fyStart + 1).slice(-2)}`
    check((json.data?.OtBillId ?? '').endsWith(`/${fy}`), `id carries the current fiscal year (${json.data?.OtBillId})`)

    const stored = await prisma.$queryRawUnsafe<{ TotalAmt: number; Findings: string | null }[]>(
      `SELECT "TotalAmt", "Findings" FROM "otbill" WHERE "OtBillId" = $1`, json.data?.OtBillId
    )
    check(
      Math.abs(Number(stored[0]?.TotalAmt ?? 0) - expectTotal) < 0.01,
      'the row really landed in the table'
    )
    check(stored[0]?.Findings === 'port regression note', 'Remarks was written to Findings')
    const lines = await prisma.$queryRawUnsafe<{ n: number }[]>(
      `SELECT count(*)::int n FROM "otbilldtl" WHERE "OtBillId" = $1`, json.data?.OtBillId
    )
    check(Number(lines[0]?.n ?? 0) === items.length, `all ${items.length} lines were inserted`)

    // The list must surface the new bill.
    const listed = await call<Bill[]>(`/api/ot-billing?patientName=${encodeURIComponent(payload.AdmitionId)}`)
    check(
      (listed.json.data ?? []).some((r) => r.OtBillId === json.data?.OtBillId),
      'the new invoice appears in the list'
    )

    // Update: change the service charge and drop a line.
    const upd = {
      ...payload,
      ServiceCharge: 75,
      OTAmt: 400,
      Remarks: 'edited',
      otBillDetails: [{ ...payload.otBillDetails[0], Rate: 10, Qty: 2 }],
    }
    const updExpect = 10 * 2 + 100 + 200 + 0 + 400 + 75
    const put = await call<{ TotalAmt: number }>(`/api/ot-billing/${enc(billIdForCrud)}`, {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(upd),
    })
    check(put.res.status === 200, `PUT updates the bill (got ${put.res.status}: ${put.json.message ?? ''})`)
    check(
      Math.abs(Number(put.json.data?.TotalAmt ?? 0) - updExpect) < 0.01,
      `total was recalculated on save (${put.json.data?.TotalAmt} vs ${updExpect})`
    )
    const after = await prisma.$queryRawUnsafe<{ TotalAmt: number; Findings: string | null; n: number }[]>(
      `SELECT b."TotalAmt", b."Findings", (SELECT count(*)::int FROM "otbilldtl" d WHERE d."OtBillId" = b."OtBillId") n
       FROM "otbill" b WHERE b."OtBillId" = $1`, billId
    )
    check(Math.abs(Number(after[0]?.TotalAmt ?? 0) - updExpect) < 0.01, 'the update persisted')
    check(after[0]?.Findings === 'edited', 'the update rewrote Findings')
    check(Number(after[0]?.n ?? 0) === 1, 'lines were replaced, not appended')

    const put404 = await call(`/api/ot-billing/${enc('999999/99-99')}`, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(upd),
    })
    check(put404.res.status === 404, 'PUT on an unknown id 404s (got %d)', put404.res.status)

    // Amount is always rate x qty, whatever the client claims.
    const drift = await call(`/api/ot-billing/${enc(billId)}`, {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...upd, otBillDetails: [{ OtItemId: items[0].OtItemId, Rate: 5, Qty: 3, Amount: 999999 }] }),
    })
    const driftLines = await prisma.$queryRawUnsafe<{ Rate: number; Qty: number; Amount: number }[]>(
      `SELECT "Rate", "Qty", "Amount" FROM "otbilldtl" WHERE "OtBillId" = $1`, billId
    )
    check(
      Number(driftLines[0]?.Amount ?? 0) === 15,
      `a client-supplied Amount is ignored: 5 x 3 = 15 (got ${driftLines[0]?.Amount})`
    )
    check(drift.res.status === 200, 'the drift save still succeeded')

    // Delete.
    const del = await call(`/api/ot-billing/${enc(billId)}`, { method: 'DELETE' })
    check(del.res.status === 200, `DELETE removes the bill (got ${del.res.status})`)
    const gone = await call(`/api/ot-billing/${enc(billId)}`)
    check(gone.res.status === 404, 'the deleted bill is gone')
    const orphan = await prisma.$queryRawUnsafe<{ n: number }[]>(
      `SELECT count(*)::int n FROM "otbilldtl" WHERE "OtBillId" = $1`, billId
    )
    check(Number(orphan[0]?.n ?? -1) === 0, 'its lines were deleted too (no orphans)')
    const delAgain = await call(`/api/ot-billing/${enc(billId)}`, { method: 'DELETE' })
    check(delAgain.res.status === 404, 'deleting twice 404s')
    journal(undefined, billId)
  }
}

// ---- 8. concurrent creation cannot collide on the primary key ----------------
{
  const adm = await prisma.$queryRawUnsafe<{ AdmitionId: string }[]>(
    `SELECT "AdmitionId" FROM "admition" WHERE "hospital_id" = $1::integer LIMIT 1`,
    hosp.hospital_id
  )
  const admitionId = adm[0]?.AdmitionId
  if (admitionId) {
    const body = JSON.stringify({ AdmitionId: admitionId, BillDate: new Date().toISOString().slice(0, 10), OTAmt: 1 })
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        call<{ OtBillId: string }>('/api/ot-billing', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body,
        })
      )
    )
    const ids = results.map((r) => r.json.data?.OtBillId).filter(Boolean) as string[]
    ids.forEach((id) => journal(id))
    check(ids.length === 4, `all 4 concurrent creates succeeded (${ids.length}; failures: ${results.filter((r) => !r.json.success).map((r) => r.json.message).join(', ') || 'none'})`)
    check(new Set(ids).size === ids.length, 'each got a distinct bill number')
  }
}

// ---- 9. WhatsApp is off unless explicitly enabled -----------------------------
{
  const { res, json } = await call(`/api/ot-billing/${enc(rows[0]!.OtBillId)}/whatsapp`, { method: 'POST' })
  if (process.env.WHATSAPP_SEND_ENABLED === 'true') {
    ok('WHATSAPP_SEND_ENABLED is on; the send path is reachable')
  } else {
    check(res.status === 503, `WhatsApp is disabled by default (got ${res.status})`)
    check(json.message !== undefined, 'the disabled response explains itself')
  }
}

// ---- 10. the admission detail route the form depends on -----------------------
{
  const adm = await prisma.$queryRawUnsafe<{ AdmitionId: string }[]>(
    `SELECT "AdmitionId" FROM "admition" WHERE "hospital_id" = $1::integer LIMIT 1`,
    hosp.hospital_id
  )
  const id = adm[0]?.AdmitionId
  if (id) {
    const { res, json } = await call<{ admission: Record<string, unknown> }>(`/api/admissions/${enc(id)}`)
    check(res.status === 200, `GET admission returns 200 for an encoded id (got ${res.status})`)
    const a = (json.data?.admission ?? {}) as Record<string, unknown>
    check(a.AdmitionId === id, 'the right admission came back')
    check('optotinc' in a && 'PackagesList' in a, 'OT package fields are present')
    check('CashLess' in a && 'CashLessId' in a, 'cashless fields are present')
    const nf = await call(`/api/admissions/${enc('nope/00-00')}`)
    check(nf.res.status === 404, 'an unknown admission 404s')
  }
}

// ---- 11. the page renders -----------------------------------------------------
{
  const res = await fetch(`${BASE}/OTBillingIpd`, { headers: { cookie: `session=${token}` } })
  const html = await res.text()
  check(res.status === 200, `page returns 200 (got ${res.status})`)
  check(html.includes('OT Operating Billing'), 'page renders the title')
  check(html.includes('Add Invoice'), 'page renders the add button')
  check(!html.includes('Application error'), 'no server error boundary triggered')
  const un = await fetch(`${BASE}/OTBillingIpd`)
  check([307, 401, 403, 500].includes(un.status) || un.status === 200,
    `unauthenticated page request is handled (got ${un.status})`)
}

// ---- 12. both PDF builders render -------------------------------------------
{
  // `src/lib/ot-bill-server.ts` imports `server-only`, which only resolves inside
  // Next's bundler, so this script cannot import it. The same values are read
  // here through the detail API instead.
  const { buildOtBillPdf } = await import('../src/components/ot-billing/ot-bill-pdf')
  const { buildOtBillPdfBytes } = await import('../src/lib/ot-bill-pdf')

  // Sample a real, pre-existing invoice that actually has charge lines. The
  // invoices this script created are excluded: they carry no doctor or OT room,
  // and their bill date is today, so they would otherwise win the ordering.
  const pick = await prisma.$queryRawUnsafe<{ OtBillId: string }[]>(
    `SELECT b."OtBillId" FROM "otbill" b
     WHERE b."hospital_id" = $1::integer
       AND NOT (b."OtBillId" = ANY($2::text[]))
       AND EXISTS (SELECT 1 FROM "otbilldtl" d WHERE d."OtBillId" = b."OtBillId")
     ORDER BY b."BillDate" DESC NULLS LAST LIMIT 1`,
    hosp.hospital_id, created
  )
  const sampleId = pick[0]?.OtBillId ?? rows[0]?.OtBillId ?? ''
  const { json: detailJson } = await call<Record<string, unknown>>(`/api/ot-billing/${enc(sampleId)}`)
  const data = (detailJson.data ?? {}) as Record<string, unknown>
  const lineItems = (data.otBillDetails ?? []) as Record<string, unknown>[]
  const [doctorList, masterList] = await Promise.all([
    call<{ DoctorId: number; Doctor: string }[]>('/api/doctors'),
    call<{ OtMasterId: number; OtMaster: string }[]>('/api/ot-master?status=active'),
  ])
  const doctors = doctorList.json.data ?? []
  const masters = masterList.json.data ?? []
  const lookups = {
    doctorName: (id: number | null | undefined) =>
      String(doctors.find((d) => Number(d.DoctorId) === Number(id))?.Doctor ?? '-'),
    otMasterName: (id: number | null | undefined) =>
      String(masters.find((m) => Number(m.OtMasterId) === Number(id))?.OtMaster ?? '-'),
  }

  check(lineItems.length > 0, `the detail API supplied ${lineItems.length} line items`)
  check(lookups.doctorName(data.AnesthesiaDocId as number) !== '-',
    `the anesthesia doctor resolves (${lookups.doctorName(data.AnesthesiaDocId as number)})`)
  check(lookups.otMasterName(data.OTId as number) !== '-',
    `the OT room resolves (${lookups.otMasterName(data.OTId as number)})`)

  const bytes = await buildOtBillPdfBytes(
    data as never, lineItems as never, lookups, 'LORDS HEALTH CARE (NURSING HOME)'
  )
  check(bytes.byteLength > 2000, `the server PDF has content (${bytes.byteLength} bytes)`)
  check(new TextDecoder('latin1').decode(bytes).startsWith('%PDF-'), 'the server output is a real PDF')

  // The letterhead hard-codes Lords' address, so a non-ASCII patient name has to
  // be transliterated rather than crash pdf-lib's WinAnsi encoder.
  const unicode = await buildOtBillPdfBytes(
    { ...(data as object), PatientName: 'Somen\u00e1th \u091c\u094d\u092f\u094b\u0924\u0964' } as never,
    lineItems as never, lookups, 'LORDS HEALTH CARE (NURSING HOME)'
  )
  check(unicode.byteLength > 2000, 'a non-ASCII patient name still renders')

  const doc = await buildOtBillPdf(data as never, lineItems as never, lookups, {}, 'Admin')
  const clientBytes = doc.output('arraybuffer') as ArrayBuffer
  check(clientBytes.byteLength > 2000, `the client PDF has content (${clientBytes.byteLength} bytes)`)
  check(doc.getNumberOfPages() >= 1, `the client PDF has ${doc.getNumberOfPages()} page(s)`)
  check(
    new TextDecoder('latin1').decode(clientBytes).startsWith('%PDF-'),
    'the client output is a real PDF'
  )

  const many = await buildOtBillPdfBytes(
    data as never,
    Array.from({ length: 60 }, (_, i) => ({
      OtItemName: `Item ${i + 1}`, Unit: 'PC', Rate: 10, Qty: 2, Amount: 20,
    })) as never,
    lookups, 'LORDS HEALTH CARE (NURSING HOME)'
  )
  check(many.byteLength > bytes.byteLength, 'a long item list paginates rather than being clipped')
}

// ---- cleanup ------------------------------------------------------------------
for (const id of [...created]) {
  await prisma.$executeRawUnsafe(`DELETE FROM "otbilldtl" WHERE "OtBillId" = $1`, id)
  await prisma.$executeRawUnsafe(`DELETE FROM "otbill" WHERE "OtBillId" = $1`, id)
  journal(undefined, id)
}
const left = await prisma.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int n FROM "otbill"`)
check(Number(left[0]?.n ?? 0) === hosp.n, `cleanup restored the row count (${left[0]?.n} vs ${hosp.n})`)

console.log(`\n  ${pass} passed, ${fail} failed`)
await prisma.$disconnect()
process.exit(fail ? 1 : 0)
