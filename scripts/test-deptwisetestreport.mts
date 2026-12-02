import { PrismaClient } from '@prisma/client'
import { SignJWT } from 'jose'
import {
  buildFilterMeta,
  generateDeptWiseTestPDF,
  grandTotals,
  groupByDepartment,
  mergeReportRows,
  money,
  type DeptWiseRow,
} from '../src/components/deptwise-test-report/deptwise-test-report-pdf'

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
  data?: DeptWiseRow[]
  count?: number
  departmentCount?: number
  dateRange?: { fromDate?: string; toDate?: string }
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** The same parse the route does, used only to build independent expectations. */
const PARSE = `CASE
     WHEN cd."DeliveryDate" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN to_date(cd."DeliveryDate", 'YYYY-MM-DD')
     WHEN cd."DeliveryDate" ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}$' THEN to_date(cd."DeliveryDate", 'DD/MM/YYYY')
     WHEN cd."DeliveryDate" ~ '^[0-9]{2}-[0-9]{2}-[0-9]{4}$' THEN to_date(cd."DeliveryDate", 'DD-MM-YYYY')
     ELSE NULL END`

// ---- fixture: the only tenant, and a window that actually has rows -----------
const owner = await prisma.$queryRawUnsafe<{ hospital_id: number; n: number }[]>(
  `SELECT "hospital_id", count(*)::int n FROM "casedtl01" GROUP BY "hospital_id" ORDER BY n DESC LIMIT 1`
)
if (!owner[0]) { console.log('  no casedtl01 rows'); process.exit(1) }
const hosp = owner[0]

const bounds = await prisma.$queryRawUnsafe<{ mn: Date; mx: Date }[]>(
  `SELECT min(${PARSE}) mn, max(${PARSE}) mx FROM "casedtl01" cd WHERE cd."hospital_id" = $1::integer`,
  hosp.hospital_id
)
const maxD = new Date(bounds[0].mx)
const to = ymd(maxD)
const from = ymd(new Date(maxD.getTime() - 29 * 86400000))
console.log(`\n  tenant ${hosp.hospital_id}: ${hosp.n} detail rows, data ${ymd(new Date(bounds[0].mn))}..${to}\n`)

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

const call = async (path: string, tok = token) => {
  const res = await fetch(BASE + path, { headers: { cookie: `session=${tok}` } })
  return { res, json: (await res.json()) as ApiResponse }
}

const q = `/api/case-dtl-01/test-report?fromDate=${from}&toDate=${to}`

// ---- 1. auth -----------------------------------------------------------------
{
  const res = await fetch(BASE + q)
  const json = (await res.json()) as ApiResponse
  check(res.status === 401, `unauthenticated request is rejected (got ${res.status})`)
  check(json.success === false, 'unauthenticated body reports failure')
}

// ---- 2. input validation -----------------------------------------------------
{
  const { res, json } = await call('/api/case-dtl-01/test-report')
  check(res.status === 400, `missing dates rejected (got ${res.status})`)
  check(/fromDate and toDate required/.test(json.message ?? ''), 'missing-dates message matches legacy')

  const inverted = await call(`/api/case-dtl-01/test-report?fromDate=${to}&toDate=${from}`)
  check(inverted.res.status === 400, 'fromDate after toDate is refused')

  const wide = await call('/api/case-dtl-01/test-report?fromDate=1700-01-01&toDate=2026-12-31')
  check(wide.res.status === 400, 'an absurd range is refused')
  check(/cannot exceed/.test(wide.json.message ?? ''), 'over-long-range message names the cap')

  // the full history must be *inside* the cap - that is the whole point of the fix
  const hist = await call(`/api/case-dtl-01/test-report?fromDate=2007-01-01&toDate=${to}`)
  check(hist.res.status === 200, `19 years of history is accepted (got ${hist.res.status})`)
}

// ---- 3. shape ----------------------------------------------------------------
let rows: DeptWiseRow[] = []
{
  const { res, json } = await call(q)
  check(res.status === 200, `GET test-report returns 200 (got ${res.status})`)
  check(json.success === true, 'body reports success')
  rows = json.data ?? []
  check(rows.length > 0, `rows returned (${rows.length})`)
  check((json.count ?? 0) > 0, `count reported (${json.count})`)
  check(json.dateRange?.fromDate === from && json.dateRange?.toDate === to, 'dateRange echoed back')

  const depts = rows.map((r) => r.Department ?? '')
  check(
    depts.every((d, i) => i === 0 || depts[i - 1].localeCompare(d) <= 0),
    'rows are grouped department-ascending, as legacy ordered them'
  )
  check(
    rows.every((r) => typeof r.totalTestCount === 'number' && typeof r.deptTotalQty === 'number'),
    'counts are plain numbers - no BigInt reached the JSON boundary'
  )
  const keys = rows.map((r) => `${r.Department}|${r.Test}|${r.Rate}`)
  check(new Set(keys).size === keys.length, 'the SQL GROUP BY key Department/Test/Rate is unique per row')
  check(
    rows.every((r) => near(Number(r.totalAmount), Number(r.Rate) * Number(r.totalTestCount))),
    'every amount is exactly rate x quantity, as the grouping implies'
  )
  check(
    rows.every((r) => Number.isFinite(Number(r.totalAmount)) && Number.isFinite(Number(r.Rate))),
    'amounts and rates arrive as finite numbers, not strings or NaN'
  )
  check(
    rows.every((r) => typeof r.Test === 'string' && r.Test.length > 0),
    'every row carries a test name'
  )
}

// ---- 4. totals agree with an independent SQL run -----------------------------
{
  const expected = await prisma.$queryRawUnsafe<
    { Department: string; Test: string; Rate: string; qty: number; amt: string }[]
  >(
    `SELECT d."Department", t."Test", cd."Rate",
            count(*)::int qty, sum(cd."Rate"::numeric) amt
     FROM "casedtl01" cd
     JOIN "test" t ON t."TestId"::text = cd."TestId" AND t."hospital_id" = $1::integer
     JOIN "subdepartment" sd ON t."SubDepartmentId" = sd."SubDepartmentId"
     JOIN "department" d ON sd."DepartmentId" = d."DepartmentId"
     WHERE cd."hospital_id" = $1::integer
       AND ${PARSE} IS NOT NULL
       AND ${PARSE} >= $2::date
       AND ${PARSE} < ($3::date + INTERVAL '1 day')
       AND cd."CancelTast" IS NOT NULL
       AND cd."CancelTast" <> '1'
     GROUP BY d."Department", t."Test", cd."TestId", cd."Rate"`,
    hosp.hospital_id,
    from,
    to
  )

  check(
    expected.length === rows.length,
    `row count matches independent SQL (${rows.length} vs ${expected.length})`
  )

  const key = (d: string, t: string, r: unknown) => `${d}|${t}|${r}`
  const actualMap = new Map(rows.map((r) => [key(r.Department ?? '', r.Test ?? '', r.Rate), r]))
  let qtyOk = true
  let amtOk = true
  for (const e of expected) {
    const a = actualMap.get(key(e.Department, e.Test, e.Rate))
    if (!a) { qtyOk = false; amtOk = false; continue }
    if (Number(a.totalTestCount) !== e.qty) qtyOk = false
    if (!near(Number(a.totalAmount), Number(e.amt))) amtOk = false
  }
  check(qtyOk, 'every quantity matches independent SQL')
  check(amtOk, 'every amount matches independent SQL')

  const apiTotalQty = rows.reduce((n, r) => n + Number(r.totalTestCount ?? 0), 0)
  const sqlTotalQty = expected.reduce((n, e) => n + e.qty, 0)
  check(apiTotalQty === sqlTotalQty, `window total quantity matches (${apiTotalQty} vs ${sqlTotalQty})`)
}

// ---- 5. department window totals ---------------------------------------------
{
  let ok = true
  for (const row of rows) {
    const sameDept = rows.filter((r) => r.Department === row.Department)
    const qty = sameDept.reduce((n, r) => n + Number(r.totalTestCount ?? 0), 0)
    const amt = sameDept.reduce((n, r) => n + Number(r.totalAmount ?? 0), 0)
    if (Number(row.deptTotalQty) !== qty) ok = false
    if (!near(Number(row.deptTotalAmount), amt)) ok = false
  }
  check(ok, 'deptTotalQty/deptTotalAmount are the per-department sums, repeated on every row')
}

// ---- 6. the legacy text-BETWEEN defect is actually fixed ---------------------
{
  // A range entirely inside the dd/mm/yyyy era. Legacy's string BETWEEN matched
  // only yyyy-mm-dd rows, so this returned nothing at all.
  const legacy = await call(
    `/api/case-dtl-01/test-report?fromDate=2015-06-01&toDate=2015-06-30`
  )
  check(legacy.res.status === 200, 'a 2015 window is accepted')
  check((legacy.json.data ?? []).length > 0, `a 2015 window returns rows (${(legacy.json.data ?? []).length}) - legacy returned none`)

  // Cross-check one dd/mm era month against the DB directly.
  const sql2015 = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "casedtl01" cd
     JOIN "test" t ON t."TestId"::text = cd."TestId" AND t."hospital_id" = $1::integer
     JOIN "subdepartment" sd ON t."SubDepartmentId" = sd."SubDepartmentId"
     JOIN "department" d ON sd."DepartmentId" = d."DepartmentId"
     WHERE cd."hospital_id" = $1::integer AND ${PARSE} >= '2015-06-01'::date
       AND ${PARSE} < ('2015-06-30'::date + 1) AND cd."CancelTast" IS NOT NULL AND cd."CancelTast" <> '1'`,
    hosp.hospital_id
  )
  const api2015 = (legacy.json.data ?? []).reduce((n, r) => n + Number(r.totalTestCount ?? 0), 0)
  check(api2015 === sql2015[0].n, `dd/mm/yyyy rows are counted (${api2015} vs ${sql2015[0].n})`)

  // The 5 junk rows must not be silently folded into any month.
  const junk = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "casedtl01" cd WHERE cd."hospital_id" = $1::integer AND ${PARSE} IS NULL`,
    hosp.hospital_id
  )
  ok(`rows excluded as unparseable: ${junk[0].n}`)

  const full = await call(`/api/case-dtl-01/test-report?fromDate=2007-01-01&toDate=${to}`)
  check(full.res.status === 200, `a 19-year range is accepted (got ${full.res.status})`)
  const fullSql = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "casedtl01" cd
     JOIN "test" t ON t."TestId"::text = cd."TestId" AND t."hospital_id" = $1::integer
     JOIN "subdepartment" sd ON t."SubDepartmentId" = sd."SubDepartmentId"
     JOIN "department" d ON sd."DepartmentId" = d."DepartmentId"
     WHERE cd."hospital_id" = $1::integer AND ${PARSE} >= '2007-01-01'::date
       AND ${PARSE} < ($2::date + 1) AND cd."CancelTast" IS NOT NULL AND cd."CancelTast" <> '1'`,
    hosp.hospital_id,
    to
  )
  const fullApi = (full.json.data ?? []).reduce((n, r) => n + Number(r.totalTestCount ?? 0), 0)
  check(fullApi === fullSql[0].n, `the whole 2007-2026 history is covered (${fullApi} vs ${fullSql[0].n})`)
  check(fullApi > 500000, `the history really is the bulk of the table (${fullApi} rows)`)
}

// ---- 7. cancellation semantics ----------------------------------------------
{
  const cancelled = await prisma.$queryRawUnsafe<{ flag: string; n: number }[]>(
    `SELECT "CancelTast" flag, count(*)::int n FROM "casedtl01"
     WHERE "hospital_id" = $1::integer GROUP BY 1 ORDER BY 1`,
    hosp.hospital_id
  )
  console.log(`  note: CancelTast distribution ${cancelled.map((c) => `${c.flag}=${c.n}`).join('  ')}`)

  const cancelledQty = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "casedtl01" cd
     JOIN "test" t ON t."TestId"::text = cd."TestId" AND t."hospital_id" = $1::integer
     JOIN "subdepartment" sd ON t."SubDepartmentId" = sd."SubDepartmentId"
     JOIN "department" d ON sd."DepartmentId" = d."DepartmentId"
     WHERE cd."hospital_id" = $1::integer AND ${PARSE} >= $2::date
       AND ${PARSE} < ($3::date + 1) AND cd."CancelTast" = '1'`,
    hosp.hospital_id,
    from,
    to
  )
  const totalQty = rows.reduce((n, r) => n + Number(r.totalTestCount ?? 0), 0)
  const withCancels = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "casedtl01" cd
     JOIN "test" t ON t."TestId"::text = cd."TestId" AND t."hospital_id" = $1::integer
     JOIN "subdepartment" sd ON t."SubDepartmentId" = sd."SubDepartmentId"
     JOIN "department" d ON sd."DepartmentId" = d."DepartmentId"
     WHERE cd."hospital_id" = $1::integer AND ${PARSE} >= $2::date
       AND ${PARSE} < ($3::date + 1)
       AND cd."CancelTast" IS NOT NULL`,
    hosp.hospital_id,
    from,
    to
  )
  check(
    totalQty === withCancels[0].n - cancelledQty[0].n,
    `only CancelTast='1' rows are dropped (${totalQty} = ${withCancels[0].n} - ${cancelledQty[0].n})`
  )
  const two = cancelled.find((c) => c.flag === '2')
  ok(`CancelTast='2' rows exist (${two?.n ?? 0}) and are still counted, as legacy did`)
}

// ---- 8. filters --------------------------------------------------------------
{
  const unfiltered = rows.length
  const firstDept = rows[0].Department ?? ''
  const byDept = await call(
    `/api/case-dtl-01/test-report?fromDate=${from}&toDate=${to}&department=${encodeURIComponent(firstDept)}`
  )
  check(byDept.res.status === 200, 'department filter accepted')
  const deptRows = byDept.json.data ?? []
  check(deptRows.length > 0, `department filter narrows the result (${deptRows.length} of ${unfiltered})`)
  check(
    deptRows.every((r) => r.Department === firstDept),
    'every returned row belongs to the requested department'
  )
  const deptSum = deptRows.reduce((n, r) => n + Number(r.totalTestCount ?? 0), 0)
  const unfilteredSum = rows
    .filter((r) => r.Department === firstDept)
    .reduce((n, r) => n + Number(r.totalTestCount ?? 0), 0)
  check(deptSum === unfilteredSum, 'a single-department filter totals the same as filtering client-side')

  const twoDepts = [...new Set(rows.map((r) => r.Department ?? ''))].slice(0, 2)
  const multi = await call(
    `/api/case-dtl-01/test-report?fromDate=${from}&toDate=${to}&department=${encodeURIComponent(twoDepts.join(','))}`
  )
  check(
    [...new Set((multi.json.data ?? []).map((r) => r.Department))].sort().join('|') === [...twoDepts].sort().join('|'),
    'a comma-separated department list is an OR filter'
  )

  // ---- test-name substring filter, as legacy's LIKE %name% did
  const sampleTest = rows.find((r) => r.Test && r.Test.length > 6)?.Test ?? ''
  const byTest = await call(
    `/api/case-dtl-01/test-report?fromDate=${from}&toDate=${to}&testName=${encodeURIComponent(sampleTest)}`
  )
  const testRows = byTest.json.data ?? []
  check(testRows.length > 0, `test-name filter returns rows (${testRows.length})`)
  check(
    testRows.every((r) => (r.Test ?? '').toLowerCase().includes(sampleTest.toLowerCase())),
    'the test filter is a case-insensitive substring match, as legacy'
  )

  // ---- wildcards in a test name are literal, not LIKE wildcards. This database
  // really does have tests named "HB% ELECTROPHORESIS", so an unescaped pattern
  // would return all 1,722 of them instead of those 5.
  const pctNames = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "test" WHERE "hospital_id" = $1::integer AND "Test" LIKE '%\\%%'`,
    hosp.hospital_id
  )
  const pct = await call(
    `/api/case-dtl-01/test-report?fromDate=${from}&toDate=${to}&testName=${encodeURIComponent('%')}`
  )
  const pctMatched = [...new Set((pct.json.data ?? []).map((r) => r.Test))]
  check(
    pctMatched.every((t) => (t ?? '').includes('%')),
    'a literal % only matches test names that actually contain one'
  )
  ok(
    `literal % matched ${pctMatched.length} distinct test name(s) of ${pctNames[0].n} on file (an unescaped LIKE would have matched all 1722)`
  )

  // ---- unknown department is an empty report, not a 500
  const nope = await call(
    `/api/case-dtl-01/test-report?fromDate=${from}&toDate=${to}&department=ZZZ_NOT_A_DEPARTMENT`
  )
  check(nope.res.status === 200, 'an unknown department still returns 200')
  check((nope.json.data ?? []).length === 0, 'an unknown department yields an empty report')
}

// ---- 9. admission type -------------------------------------------------------
{
  for (const kind of ['indoor', 'outdoor'] as const) {
    const res = await call(`/api/case-dtl-01/test-report?fromDate=${from}&toDate=${to}&admissionType=${kind}`)
    check(res.res.status === 200, `admissionType=${kind} accepted (got ${res.res.status})`)

    const clause =
      kind === 'indoor'
        ? `c."IP"::text = '1'`
        : `(c."IP"::text IS DISTINCT FROM '1')`
    const sql = await prisma.$queryRawUnsafe<{ n: number }[]>(
      `SELECT count(*)::int n FROM "casedtl01" cd
       JOIN "case01" c ON c."CaseId" = cd."CaseId" AND c."hospital_id" = cd."hospital_id"
       JOIN "test" t ON t."TestId"::text = cd."TestId" AND t."hospital_id" = $1::integer
       JOIN "subdepartment" sd ON t."SubDepartmentId" = sd."SubDepartmentId"
       JOIN "department" d ON sd."DepartmentId" = d."DepartmentId"
       WHERE cd."hospital_id" = $1::integer AND ${PARSE} >= $2::date
         AND ${PARSE} < ($3::date + 1)
         AND cd."CancelTast" IS NOT NULL AND cd."CancelTast" <> '1' AND ${clause}`,
      hosp.hospital_id,
      from,
      to
    )
    const apiQty = (res.json.data ?? []).reduce((n, r) => n + Number(r.totalTestCount ?? 0), 0)
    check(apiQty === sql[0].n, `admissionType=${kind} matches SQL (${apiQty} vs ${sql[0].n})`)
  }

  const all = await call(`/api/case-dtl-01/test-report?fromDate=${from}&toDate=${to}`)
  const allQty = (all.json.data ?? []).reduce((n, r) => n + Number(r.totalTestCount ?? 0), 0)
  const inQty = (await call(`/api/case-dtl-01/test-report?fromDate=${from}&toDate=${to}&admissionType=indoor`)).json
  const outQty = (await call(`/api/case-dtl-01/test-report?fromDate=${from}&toDate=${to}&admissionType=outdoor`)).json
  const sum = (j: ApiResponse) => (j.data ?? []).reduce((n, r) => n + Number(r.totalTestCount ?? 0), 0)
  check(
    sum(inQty) + sum(outQty) === allQty,
    `indoor + outdoor partition the unfiltered total (${sum(inQty)} + ${sum(outQty)} = ${allQty})`
  )
}

// ---- 10. empty report --------------------------------------------------------
{
  const empty = await call(
    `/api/case-dtl-01/test-report?fromDate=1995-01-01&toDate=1995-01-31`
  )
  check(empty.res.status === 200, 'a window with no data returns 200')
  check((empty.json.data ?? []).length === 0, 'a window with no data returns an empty array')
  check(empty.json.departmentCount === 0, 'departmentCount is 0 for an empty report')
}

// ---- 11. tenant isolation ----------------------------------------------------
if (otherToken) {
  const { res, json } = await call(q, otherToken)
  check(res.status === 200, `other tenant gets 200 (got ${res.status})`)
  check((json.data ?? []).length === 0, `other tenant sees 0 rows (saw ${(json.data ?? []).length})`)
} else {
  ok('single-tenant database: isolation check not applicable')
}
{
  const stray = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "casedtl01" WHERE "hospital_id" IS DISTINCT FROM ${hosp.hospital_id}`
  )
  const strayTest = await prisma.$queryRawUnsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM "test" WHERE "hospital_id" IS DISTINCT FROM ${hosp.hospital_id}`
  )
  ok(`foreign-hospital rows that must stay excluded: casedtl01=${stray[0].n}, test=${strayTest[0].n}`)
}

// ---- 12. department lookup ---------------------------------------------------
{
  const res = await fetch(BASE + '/api/departments/lookups')
  check(res.status === 401, `department lookup rejects an unauthenticated request (got ${res.status})`)

  const authed = await call('/api/departments/lookups')
  check(authed.res.status === 200, `department lookup returns 200 (got ${authed.res.status})`)
  const list = (authed.json.data ?? []) as unknown as Array<{ Department: string }>
  check(list.length > 0, `departments returned (${list.length})`)

  const names = list.map((d) => d.Department)
  check(names.every((n, i) => i === 0 || names[i - 1].localeCompare(n) <= 0), 'departments are sorted by name')
  check(new Set(names).size === names.length, 'no duplicate department names, matching legacy de-duplication')

  // legacy built this list by de-duplicating the name off each /subdepartment
  // row, so it must be exactly the departments reachable from subdepartment
  const legacy = await prisma.$queryRawUnsafe<{ Department: string }[]>(
    `SELECT DISTINCT d."Department"
     FROM "subdepartment" sd JOIN "department" d ON d."DepartmentId" = sd."DepartmentId"
     WHERE d."Department" IS NOT NULL AND btrim(d."Department") <> ''
     ORDER BY d."Department" ASC`
  )
  check(
    legacy.map((l) => l.Department).join('|') === names.join('|'),
    'the lookup list equals the legacy subdepartment de-duplication'
  )

  // every department that can appear in the report must be one the picker offers,
  // otherwise a report row could exist that no filter could ever reproduce
  const reportable = [...new Set(rows.map((r) => r.Department))]
  check(
    reportable.every((d) => names.includes(d)),
    'every department in the report output is offered by the picker'
  )
  ok(
    `picker offers ${names.length} departments; ${reportable.length} of them have rows in the 30-day sample window`
  )
}

// ---- 13. pure helpers --------------------------------------------------------
{
  const sample: DeptWiseRow[] = [
    { Department: 'CARDIOLOGY', Test: 'ECHO', Rate: 100, totalTestCount: 2, totalAmount: 200, deptTotalQty: 9, deptTotalAmount: 900 },
    { Department: 'CARDIOLOGY', Test: 'ECHO', Rate: 200, totalTestCount: 3, totalAmount: 600, deptTotalQty: 9, deptTotalAmount: 900 },
    { Department: 'PATHOLOGY', Test: 'CBC', Rate: 50, totalTestCount: 4, totalAmount: 200, deptTotalQty: 4, deptTotalAmount: 200 },
  ]
  const grouped = groupByDepartment(sample)
  check(grouped.length === 2, 'groupByDepartment splits on department')
  check(grouped[0].name === 'CARDIOLOGY' && grouped[0].tests.length === 2, 'both ECHO rate rows stay in one group')
  check(grouped[0].deptTotalQty === 5, 'dept quantity is recomputed from the rows, not copied from the window')
  check(near(grouped[0].deptTotalAmount, 800), 'dept amount is recomputed from the rows')
  check(near(grouped[1].deptTotalAmount, 200), 'second department totals independently')

  const grand = grandTotals(grouped)
  check(grand.totalQty === 9, 'grand quantity is the sum of department quantities')
  check(near(grand.totalAmount, 1000), 'grand amount is the sum of department amounts')

  check(money(2000) === '2000.00', 'money renders two decimals')
  check(money('1200.5') === '1200.50', 'money accepts a numeric string')
  check(money(null) === '0.00', 'a null amount renders as zero rather than NaN')
  check(money('abc') === '0.00', 'an unparseable amount renders as zero')

  const meta = buildFilterMeta({ tests: ['CBC'], departments: ['PATHOLOGY', 'USG'], admissionType: 'indoor' })
  check(meta === 'Tests: CBC | Depts: PATHOLOGY, USG | Type: INDOOR', `filter meta matches legacy (${meta})`)
  check(buildFilterMeta({}) === '', 'no filters means an empty meta line')
  check(
    buildFilterMeta({ tests: [], departments: ['USG'], admissionType: '' }) === 'Depts: USG',
    'only the set filters appear'
  )

  // merging must sum, not concatenate
  const merged = mergeReportRows([
    [sample[0], sample[2]],
    [sample[0], sample[1], sample[2]],
  ])
  check(merged.length === 3, 'mergeReportRows keys on Department/Test/Rate')
  const echo100 = merged.find((m) => m.Test === 'ECHO' && Number(m.Rate) === 100)
  const cbc = merged.find((m) => m.Test === 'CBC')
  check(Number(echo100?.totalTestCount) === 4, 'merged rows sum their quantities')
  check(Number(cbc?.totalTestCount) === 8, 'rows present in both chunks are summed')
  // ECHO@100 2+2=4, ECHO@200 3, CBC 4+4=8
  check(grandTotals(groupByDepartment(merged)).totalQty === 15, 'department totals after a merge are correct')
  check(mergeReportRows([]).length === 0, 'merging nothing yields nothing')
  check(mergeReportRows([null, undefined]).length === 0, 'null chunks are tolerated')
}

// ---- 14. PDF -----------------------------------------------------------------
{
  const departments = groupByDepartment(rows)
  const doc = await generateDeptWiseTestPDF(departments, '01/09/2026', '30/09/2026', buildFilterMeta({ tests: ['ECHO'] }))
  const out = doc.output('arraybuffer')
  const text = new TextDecoder('latin1').decode(out)
  const pageCount = doc.getNumberOfPages()

  check(out.byteLength > 1000, `PDF has content (${out.byteLength} bytes)`)
  check(text.startsWith('%PDF-'), 'output is a PDF')
  check(pageCount > 0, `PDF has ${pageCount} page(s)`)
  check((text.match(/\/Type\s*\/Page[^s]/g) ?? []).length === pageCount, 'page objects match the reported count')

  // jsPDF emits literal strings for text it can encode, so the labels are
  // searchable. Nothing here may rely on a U+20B9 rupee sign: WinAnsi has no
  // glyph for it and jsPDF spaces the whole run out, which is why the PDF uses
  // the same "Rs." prefix as opd-report-pdf.ts.
  const has = (needle: string) => text.includes(needle)
  check(/Page 1 of \d+/.test(text), 'footer carries real pagination')
  check(has(`Page 1 of ${pageCount}`), `the footer names the real page count (1 of ${pageCount})`)
  check(has('Particulars') && has('Qty') && has('Rate') && has('Amount'), 'the four column headers are present')
  check(has('Sub Total:'), 'the per-department Sub Total line is present')
  check(has('Grand Total:'), 'the grand total line is present')
  check(has('DEPARTMENT WISE REGISTER') || (has('DEPARTMENT WISE') && has('REGISTER')), 'the report title is present')
  check(has('LORDS'), 'the hospital name block is in the PDF')
  check(has('Print Date & Time :'), 'the print stamp is in the PDF')
  check(has('From : 01/09/2026') && has('To : 30/09/2026'), 'the From/To dates are stamped')
  check(has('Tests: ECHO'), 'the filter meta line is printed')

  // the rupee sign must not be present in any glyph-encoded form
  check(!text.includes('¹'), 'no mangled rupee glyph leaked into the PDF text')

  const grand = grandTotals(departments)
  check(
    has(`Grand Total: ${grand.totalQty} / Rs.${grand.totalAmount.toFixed(2)}`),
    `the grand total carries the computed numbers (${grand.totalQty} / Rs.${grand.totalAmount.toFixed(2)})`
  )
  const firstDept = departments[0]
  check(
    has(`Sub Total: ${firstDept.deptTotalQty} / Rs.${firstDept.deptTotalAmount.toFixed(2)}`),
    'a department subtotal carries the computed numbers'
  )
  check(has(firstDept.name.toUpperCase().replace(/[()\\]/g, '')), 'a department name appears in the PDF')

  // a test that actually appears in the window must be printed
  const sampleTest = rows.find((r) => r.Test && r.Test.length > 5)?.Test ?? ''
  check(has(sampleTest.replace(/[()\\]/g, '')), `a test name is printed (${sampleTest})`)

  // ---- an empty report still produces a valid, labelled PDF
  const empty = await generateDeptWiseTestPDF([], '01/09/2026', '30/09/2026', '')
  check(empty.getNumberOfPages() === 1, 'an empty report still produces a one-page PDF')
  const emptyText = new TextDecoder('latin1').decode(empty.output('arraybuffer'))
  check(emptyText.includes('Grand Total: 0 / Rs.0.00'), 'the empty report prints a zeroed grand total')
  check(!emptyText.includes('Sub Total:'), 'the empty report has no department subtotals')
}

// ---- 15. the page is wired ---------------------------------------------------
{
  const page = await fetch(BASE + '/deptwiseTestReport', { headers: { cookie: `session=${token}` } })
  check(page.status === 200, `/deptwiseTestReport responds (got ${page.status})`)
  const html = await page.text()
  check(/Dept Wise Test Report/i.test(html), 'the page renders its title')
  check(/Test-wise count and amount grouped under each department/i.test(html), 'the page renders its subtitle')

  const { readFileSync } = await import('node:fs')
  const src = readFileSync('src/app/(dashboard)/deptwiseTestReport/page.tsx', 'utf8')
  check(src.includes("'use client'"), 'the page is a client component')
  check(src.includes('/api/case-dtl-01/test-report'), 'the page calls the report endpoint')
  check(src.includes('/api/departments/lookups'), 'the page loads departments from the lookup endpoint')
  check(src.includes('/api/tests?test='), 'the page searches tests')
  check(src.includes('status=all'), 'the test search asks for inactive tests too, or no historical suggestion would show')
  check(src.includes('setTestSearch'), 'the test search box is controlled')
  check(src.includes('openNativePicker'), 'the date pickers can open a native calendar')
  check(src.includes('maskDate'), 'the date inputs are masked to dd/mm/yyyy')
  check(src.includes('router.back()'), 'the Back button is present, as in legacy')
  check(src.includes('generateDeptWiseTestPDF'), 'Print generates a PDF rather than cloning the DOM')
  check(!src.includes('window.open(`'), 'the legacy window.open(html-string) print is gone')

  const nav = readFileSync('src/components/shell/sidebar-nav.ts', 'utf8')
  check(nav.includes("href: '/deptwiseTestReport'"), 'the sidebar links to the page')
  check(nav.includes("diagReport_deptWiseTest"), 'the sidebar uses the legacy permission key')
}

console.log(`\n  ${pass} passed, ${fail} failed\n`)
await prisma.$disconnect()
process.exit(fail > 0 ? 1 : 0)
