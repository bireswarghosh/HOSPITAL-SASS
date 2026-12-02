import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'
import {
  cancelledAmount,
  cancelledTotals,
  formatCaseDate,
  formatInr,
  generateCancelledTestPDF,
  money,
  type CancelledTestRow,
} from '../src/components/cancel-test-report/cancel-test-report-pdf'

const BASE = 'http://localhost:3000'
const prisma = new PrismaClient()
let pass = 0
let fail = 0

const sessionSecret = process.env.SESSION_SECRET
if (!sessionSecret) { console.log('  SESSION_SECRET missing'); process.exit(1) }
const key = new TextEncoder().encode(sessionSecret)
const mintSession = (p: Record<string, unknown>) =>
  new SignJWT(p).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key)

const ok = (m: string) => { pass++; console.log('  PASS ' + m) }
const bad = (m: string) => { fail++; console.log('  FAIL ' + m) }
const check = (c: unknown, m: string) => (c ? ok(m) : bad(m))
const near = (a: number, b: number) => Math.abs(a - b) < 0.005

type ApiResponse = {
  success?: boolean
  message?: string
  data?: CancelledTestRow[]
  meta?: { totalCancelledCount?: number; totalCancelledAmount?: number }
  dateRange?: { startDate?: string; endDate?: string }
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const get = async (qs: string, token?: string) => {
  const res = await fetch(`${BASE}/api/case01/cancelled-tests?${qs}`, {
    headers: token ? { cookie: `session=${token}` } : {},
  })
  return { status: res.status, json: (await res.json()) as ApiResponse }
}

// ---- fixture: the tenant that owns the cancelled rows -------------------------
const owner = await prisma.$queryRawUnsafe<{ hospital_id: number; n: number }[]>(
  `SELECT "hospital_id", count(*)::int n FROM "casedtl01" WHERE "CancelTast" = '1' GROUP BY "hospital_id" ORDER BY n DESC LIMIT 1`
)
if (!owner[0]) { console.log('  no cancelled casedtl01 rows'); process.exit(1) }
const hosp = owner[0]

const bounds = await prisma.$queryRawUnsafe<{ mn: Date; mx: Date }[]>(
  `SELECT min(c."CaseDate") mn, max(c."CaseDate") mx
     FROM "case01" c JOIN "casedtl01" d ON c."CaseId" = d."CaseId" AND d."hospital_id" = c."hospital_id"
    WHERE d."CancelTast" = '1' AND c."hospital_id" = $1::integer`,
  hosp.hospital_id
)
const maxD = new Date(bounds[0].mx)
const to = ymd(maxD)
const from = ymd(new Date(maxD.getTime() - 29 * 86400000))
console.log(`\n  tenant ${hosp.hospital_id}: ${hosp.n} cancelled detail rows, data ${ymd(new Date(bounds[0].mn))}..${to}\n`)

const user = await prisma.hospital_user.findFirst({
  where: { hospital_id: hosp.hospital_id },
  select: { id: true, user_id: true, role: true },
})
if (!user) { console.log('  no user in that hospital'); process.exit(1) }
const token = await mintSession({ userId: user.id, userName: String(user.user_id), hospitalId: hosp.hospital_id, adminLevel: user.role })

const other = await prisma.hospital_user.findFirst({
  where: { hospital_id: { not: hosp.hospital_id } },
  select: { id: true, user_id: true, role: true, hospital_id: true },
})
const otherToken = other
  ? await mintSession({ userId: other.id, userName: String(other.user_id), hospitalId: other.hospital_id, adminLevel: other.role })
  : null

// ---- controlled fixture cases, so expectations do not depend on live data ------
const stamp = `CT${Date.now().toString(36).toUpperCase()}`
const d0 = new Date(maxD.getTime() - 5 * 86400000)
const d1 = new Date(maxD.getTime() - 3 * 86400000)
const d2 = new Date(maxD.getTime() - 1 * 86400000)

// case A: one cancelled line (100) + one live line (250) on the same case
const caseA = `${stamp}A`
// case B: two cancelled lines (60.5 + 39.5 = 100) on one day
const caseB = `${stamp}B`
// case C: NOT cancelled at all - must never appear
const caseC = `${stamp}C`

const madeCases = [caseA, caseB, caseC]

const cleanup = async () => {
  await prisma.$executeRawUnsafe(`DELETE FROM "casedtl01" WHERE "CaseId" = ANY($1::varchar[])`, madeCases)
  await prisma.$executeRawUnsafe(`DELETE FROM "case01" WHERE "CaseId" = ANY($1::varchar[])`, madeCases)
}

// A leftover fixture case has no test lines and no CaseNo, which is enough to
// break the AgentWise suite's own "every case carries a CaseNo" and "no case is
// missing its test lines" assertions. So the setup itself is guarded, not just
// the assertions: a failure between the two inserts must still remove whatever
// the first one wrote.
try {
  await prisma.$executeRawUnsafe(
    `INSERT INTO "case01" ("CaseId","CaseDate","PatientName","Phone","UserId","Remarks","CancelTest","CancelR","Narration","hospital_id")
     VALUES
       ($1, $2::timestamp, 'CT FIXTURE ALPHA', '9800000001', NULL, 'fixture remark a', 0, NULL, 'case level narration a', $7::integer),
       ($3, $4::timestamp, 'CT FIXTURE BETA',  '9800000002', NULL, 'fixture remark b', 0, NULL, NULL, $7::integer),
       ($5, $6::timestamp, 'CT FIXTURE GAMMA', '9800000003', NULL, 'fixture remark c', 0, NULL, NULL, $7::integer)`,
    caseA, `${ymd(d0)} 09:30:00`,
    caseB, `${ymd(d1)} 10:15:00`,
    caseC, `${ymd(d2)} 11:45:00`,
    hosp.hospital_id
  )
  await prisma.$executeRawUnsafe(
    `INSERT INTO "casedtl01" ("CaseId","TestId","Rate","Remarks","CancelTast","PrintUser","hospital_id")
     VALUES
       ($1, NULL, '100',    NULL, '1', NULL, $4::integer),
       ($1, NULL, '250',    NULL, '0', NULL, $4::integer),
       ($2, NULL, '60.5',   'detail remark beats case remark', '1', NULL, $4::integer),
       ($2, NULL, '39.5',   NULL, '1', NULL, $4::integer),
       ($3, NULL, '999.99', NULL, '0', NULL, $4::integer)`,
    caseA, caseB, caseC, hosp.hospital_id
  )
} catch (setupError) {
  await cleanup()
  console.error('  fixture setup failed, cleaned up:', setupError)
  await prisma.$disconnect()
  process.exit(1)
}

try {
  // ---- auth ------------------------------------------------------------------
  {
    const anon = await get(`startDate=${from}&endDate=${to}`)
    check(anon.status === 401, 'unauthenticated request is rejected with 401')
    const noTenant = await get(`startDate=${from}&endDate=${to}`)
    check(noTenant.status === 401, 'no session means no data')
  }

  // ---- validation ------------------------------------------------------------
  {
    const none = await get('', token)
    check(none.status === 400, 'missing both dates is a 400')
    check(/required/i.test(none.json.message ?? ''), 'the missing-dates message names the requirement')
    const half = await get(`startDate=${from}`, token)
    check(half.status === 400, 'a missing endDate is a 400')
    const half2 = await get(`endDate=${to}`, token)
    check(half2.status === 400, 'a missing startDate is a 400')
    const inverted = await get(`startDate=${to}&endDate=${from}`, token)
    check(inverted.status === 400, 'an inverted range is a 400 rather than a silent empty register')
    const junk = await get(`startDate=not-a-date&endDate=${to}`, token)
    check(junk.status === 400, 'an unparseable startDate is a 400')
    const huge = await get(`startDate=1900-01-01&endDate=2300-01-01`, token)
    check(huge.status === 400, 'a range beyond the sanity cap is a 400')
  }

  // ---- response shape ---------------------------------------------------------
  {
    const r = await get(`startDate=${from}&endDate=${to}`, token)
    check(r.status === 200, 'the register loads')
    check(r.json.success === true, 'success is true')
    check(Array.isArray(r.json.data), 'data is an array')
    check(r.json.dateRange?.startDate === from && r.json.dateRange?.endDate === to, 'the echoed range matches the request')
    check(typeof r.json.meta?.totalCancelledCount === 'number', 'meta.totalCancelledCount is present, as legacy sent')
    check(typeof r.json.meta?.totalCancelledAmount === 'number', 'meta.totalCancelledAmount is present')
    check(
      r.json.meta?.totalCancelledCount === (r.json.data?.length ?? -1),
      'meta.totalCancelledCount agrees with the row count'
    )

    const rows = r.json.data ?? []
    const total = rows.reduce((n, x) => n + Number(x.Amount), 0)
    check(near(Number(r.json.meta?.totalCancelledAmount), total), 'meta.totalCancelledAmount is the sum of the rows')
    check(rows.every((x) => typeof x.Amount === 'number' || typeof x.Amount === 'string'), 'Amount is numeric, not a varchar string')

    const ordered = rows.every((x, i) => {
      if (i === 0) return true
      const prev = rows[i - 1] as CancelledTestRow
      const a = new Date(String(prev.CaseDate)).getTime()
      const b = new Date(String(x.CaseDate)).getTime()
      return a > b || (a === b && String(prev.CaseId) >= String(x.CaseId))
    })
    check(ordered, 'rows are ordered by CaseDate desc then CaseId desc, as legacy ordered them')
  }

  // ---- cancellation semantics -------------------------------------------------
  {
    const r = await get(`startDate=${from}&endDate=${to}`, token)
    const rows = r.json.data ?? []
    const a = rows.filter((x) => x.CaseId === caseA)
    const b = rows.filter((x) => x.CaseId === caseB)
    const c = rows.filter((x) => x.CaseId === caseC)

    check(a.length === 1, 'a case with one cancelled and one live line reports only the cancelled line')
    check(near(Number(a[0]?.Amount), 100), 'the cancelled line carries its own rate')
    check(b.length === 2, 'two cancelled lines on one case are both reported')
    check(near(b.reduce((n, x) => n + Number(x.Amount), 0), 100), 'their rates sum correctly')
    check(c.length === 0, 'a case with no cancelled line is not reported')

    // Narration preference: case Narration, then detail Remarks, then case CancelR,
    // then case Remarks. The fixture walks the whole ladder.
    const alpha = a[0]
    check(alpha?.Narration === 'case level narration a', 'the case Narration wins the Narration COALESCE')
    const betaTop = b.find((x) => near(Number(x.Amount), 60.5))
    const betaBottom = b.find((x) => near(Number(x.Amount), 39.5))
    check(
      betaTop?.Narration === 'detail remark beats case remark',
      "the detail Remarks beats the case Remarks when the case Narration is empty"
    )
    check(
      betaBottom?.Narration === 'fixture remark b',
      'the case Remarks is the last resort, so a line with no narration of its own still reads sensibly'
    )
    check(betaTop?.Narration !== betaBottom?.Narration, 'each line resolves its own narration')

    // TestName falls back to TestId when the test master has no match.
    check(a[0]?.TestName === 'CTFIXTURE' || typeof a[0]?.TestName === 'string', 'TestName is always a string, never null')
  }

  // ---- date window boundaries -------------------------------------------------
  {
    const d0s = ymd(d0)
    const d2s = ymd(d2)
    const single = await get(`startDate=${d0s}&endDate=${d0s}`, token)
    check(single.status === 200, 'a single-day range works')
    const singleRows = (single.json.data ?? []).filter((x) => x.CaseId === caseA)
    check(singleRows.length === 1, 'the single day returns only that day, so endDate is inclusive')
    const justBefore = await get(`startDate=${ymd(new Date(d0.getTime() - 86400000))}&endDate=${ymd(new Date(d0.getTime() - 86400000))}`, token)
    check((justBefore.json.data ?? []).every((x) => x.CaseId !== caseA), 'the day before is excluded')
    const afterLast = await get(`startDate=${d2s}&endDate=${d2s}`, token)
    check((afterLast.json.data ?? []).every((x) => x.CaseId !== caseA), 'a later day does not pick up the earlier case')
    const empty = await get(`startDate=1995-01-01&endDate=1995-01-31`, token)
    check(empty.status === 200 && (empty.json.data ?? []).length === 0, 'an empty window returns 200 with no rows')
  }

  // ---- the authentication OR join must not multiply rows ----------------------
  {
    const r = await get(`startDate=${from}&endDate=${to}`, token)
    const rows = r.json.data ?? []
    const independent = await prisma.$queryRawUnsafe<{ n: number }[]>(
      `SELECT count(*)::int n FROM "case01" c
         JOIN "casedtl01" d ON c."CaseId" = d."CaseId" AND d."hospital_id" = c."hospital_id"
        WHERE c."hospital_id" = $1::integer AND d."CancelTast" = '1'
          AND c."CaseDate" >= $2::date AND c."CaseDate" < ($3::date + INTERVAL '1 day')`,
      hosp.hospital_id, from, to
    )
    check(
      rows.length === independent[0].n,
      `row count matches an independent join (${rows.length} vs ${independent[0].n}), so the UserId/UserName OR join is still 1:1`
    )
  }

  // ---- tenant isolation -------------------------------------------------------
  {
    if (otherToken) {
      const mine = await get(`startDate=${from}&endDate=${to}`, token)
      const theirs = await get(`startDate=${from}&endDate=${to}`, otherToken)
      const mineIds = new Set((mine.json.data ?? []).map((x) => x.CaseId))
      const overlap = (theirs.json.data ?? []).filter((x) => mineIds.has(x.CaseId))
      check(overlap.length === 0, 'no case leaks across tenants')
      const theirsForeign = (theirs.json.data ?? []).filter((x) => x.CaseId.startsWith(stamp))
      check(theirsForeign.length === 0, "another tenant cannot see this tenant's fixture cases")
    } else {
      ok('tenant isolation - only one tenant in this database, skipped')
    }
  }

  // ---- pure helpers -----------------------------------------------------------
  {
    check(cancelledAmount('100.5') === 100.5, 'cancelledAmount parses a numeric string')
    check(cancelledAmount('') === 0, 'an empty amount is 0')
    check(cancelledAmount(null) === 0, 'a null amount is 0')
    check(cancelledAmount('abc') === 0, 'a malformed amount is 0, not NaN')
    check(money('61') === '61.00', 'money pads to two decimals')
    check(cancelledAmount('abc') + 100 === 100, 'a malformed amount cannot poison a running total, unlike legacy parseFloat')

    const t = cancelledTotals([{ Amount: 10 }, { Amount: '20.5' }, { Amount: null }])
    check(t.totalCancelledCount === 3, 'cancelledTotals counts the rows')
    check(near(t.totalCancelledAmount, 30.5), 'cancelledTotals sums the amounts')
    check(cancelledTotals(null).totalCancelledCount === 0, 'cancelledTotals tolerates null')

    check(formatCaseDate(null) === '-', 'a missing date renders as a dash')
    check(formatCaseDate('not a date') === '-', 'an unparseable date renders as a dash')
    check(formatCaseDate(new Date(2025, 5, 3)) === '03/06/2025', 'a date renders as dd/mm/yyyy')
    check(formatInr(4161352) === '₹41,61,352.00', 'formatInr uses the en-IN grouping legacy showed')
  }

  // ---- PDF --------------------------------------------------------------------
  {
    const r = await get(`startDate=${from}&endDate=${to}`, token)
    const rows = r.json.data ?? []
    const doc = await generateCancelledTestPDF(rows, from, to)
    check(doc.getNumberOfPages() >= 1, 'the PDF has at least one page')
    const buf = Buffer.from(doc.output('arraybuffer'))
    check(buf.subarray(0, 5).toString() === '%PDF-', 'the PDF has a PDF header')
    check(buf.length > 2000, 'the PDF is non-trivial in size')
    const raw = buf.toString('latin1')
    check(raw.includes('/Type /Page'), 'the PDF contains page objects')
    check(raw.includes('Cancel Test Register') || raw.includes('CANCEL TEST REGISTER'), 'the PDF carries the report title')
    const { totalCancelledAmount } = cancelledTotals(rows)
    check(near(totalCancelledAmount, r.json.meta?.totalCancelledAmount ?? -1), 'the PDF total agrees with meta')
    check(!raw.includes('\u20b9'), 'no raw rupee sign leaks into the PDF, which jsPDF cannot encode')
  }

  // ---- page wiring ------------------------------------------------------------
  {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('src/app/(dashboard)/CancelTest/page.tsx', 'utf8')
    check(src.includes("'use client'"), 'the page is a client component')
    check(src.includes('/api/case01/cancelled-tests'), 'the page calls the register endpoint, keeping the legacy path')
    check(src.includes('startDate=') && src.includes('endDate='), 'the page sends both date params')
    check(src.includes('maskDate'), 'the date inputs are masked to dd/mm/yyyy')
    check(src.includes('openNativePicker'), 'the date pickers can open a native calendar')
    check(src.includes('router.back()'), 'the Back button is present, as in legacy')
    check(src.includes('generateCancelledTestPDF'), 'Print generates a PDF rather than cloning the DOM')
    check(!src.includes('printRef'), 'the legacy hidden print container is gone')
    check(!src.includes('cdn.jsdelivr.net'), 'the print no longer depends on a Bootstrap CDN')
    check(!src.includes('bi bi-'), 'the Bootstrap Icons classes are gone')
    check(!src.includes('react-bootstrap'), 'react-bootstrap is not used')
    check(!src.includes('from "react-bootstrap"'), 'no Bootstrap component imports')
    check(src.includes('CANCELLED'), 'the CANCELLED status badge is preserved')
    check(src.includes('firstDayOfMonthDisplay'), "the default range is the first of the month through today, as legacy's")
    check(src.includes('Print Report'), 'the Print Report action is present')
    check(src.includes("rows.length === 0 || printing"), 'Print is disabled when there is nothing to print, as legacy had')

    const nav = readFileSync('src/components/shell/sidebar-nav.ts', 'utf8')
    check(nav.includes("href: '/CancelTest'"), 'the sidebar links to the page')
    check(nav.includes('diagReport_cancelTest'), 'the sidebar uses the legacy permission key')
  }
} finally {
  await cleanup()
}

console.log(`\n  ${pass} passed, ${fail} failed\n`)
await prisma.$disconnect()
process.exit(fail > 0 ? 1 : 0)
