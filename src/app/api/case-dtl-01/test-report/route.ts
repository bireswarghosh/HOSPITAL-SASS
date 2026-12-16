import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * Ported from legacy `GET /case-dtl-01/test-report`
 * (`lords_backend-main/controllers/caseDtl01.controller.js#getTestReport`).
 *
 * ## What legacy did
 *
 * One `WHERE cd.DeliveryDate BETWEEN ? AND ?` over `casedtl01`, joined to
 * `test` / `subdepartment` / `department` / `case01`, grouped by
 * `Department, Test, TestId, Rate`, with the per-department quantity and amount
 * carried on every row via `SUM(...) OVER (PARTITION BY Department)`.
 *
 * Legacy read all four tables with **no tenant filter at all**. The queries
 * below add `hospital_id` to `casedtl01`, `test` and `case01` (the tables that
 * have it), so the report is per-tenant. `department` and `subdepartment` are
 * global master tables in this schema and carry no `hospital_id`, which is why
 * they are the only two left unfiltered - same as legacy.
 *
 * ## The one behavioural change: `DeliveryDate` is text
 *
 * Legacy's `BETWEEN` was a *string* comparison, and the column holds three
 * different date formats:
 *
 *   485,969 rows  `dd/mm/yyyy`   (2007-05-01 .. 2025)
 *    14,630 rows  `dd-mm-yyyy`
 *    11,779 rows  `yyyy-mm-dd`   (2026-04-01 .. 2026-09-23)
 *         5 rows  unparseable (`  /  /    `)
 *
 * A `yyyy-mm-dd` range only ever matches the 11,779 ISO rows, so every report
 * for a date before 2026-04 came back empty even though the data was there.
 * `DELIVERY_DATE_SQL` below parses all three formats into a real `date` and the
 * range is then a proper date comparison, with the 5 unparseable rows excluded.
 * Everything else - the joins, the grouping, the window totals, the filter
 * semantics - is legacy's, unchanged.
 *
 * ## Range cap
 *
 * Unlike the sibling report ports this endpoint deliberately does **not** walk
 * the range in chunks. The cost here is dominated by parsing the whole
 * `casedtl01` text column, not by the width of the range: a 30-day window takes
 * ~0.5s and the full 2007-2026 history takes ~2.8s. Chunking a 20-year range
 * into yearly calls would run the same full scan ~20 times and take *longer*
 * than a single request. The cap is therefore only a guard against absurd input.
 */

export const dynamic = 'force-dynamic'

type ReportRow = {
  Department: string | null
  Test: string | null
  Rate: string | number | null
  totalTestCount: number
  totalAmount: string | number | null
  deptTotalQty: number
  deptTotalAmount: string | number | null
}

/** `casedtl01."DeliveryDate"` -> a real `date`, or NULL when unparseable (handles ISO dates & ISO timestamps like `2026-10-07 05:30:00+05:30`). */
const DELIVERY_DATE_SQL = `CASE
       WHEN TRIM(cd."DeliveryDate") ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN to_date(LEFT(TRIM(cd."DeliveryDate"), 10), 'YYYY-MM-DD')
       WHEN TRIM(cd."DeliveryDate") ~ '^[0-9]{2}/[0-9]{2}/[0-9]{4}' THEN to_date(LEFT(TRIM(cd."DeliveryDate"), 10), 'DD/MM/YYYY')
       WHEN TRIM(cd."DeliveryDate") ~ '^[0-9]{2}-[0-9]{2}-[0-9]{4}' THEN to_date(LEFT(TRIM(cd."DeliveryDate"), 10), 'DD-MM-YYYY')
       ELSE NULL
     END`

/**
 * A sanity bound, not a performance bound. Because the cost of this query is a
 * scan of the whole `casedtl01` text column regardless of how wide the range is
 * (~0.5s for a 30-day window, ~2.8s for the full 2007-2026 history), any cap
 * low enough to actually protect the database would also reject a legitimate
 * full-history report. 100 years is here to catch nonsense input only.
 */
const MAX_RANGE_DAYS = 36600

/**
 * Legacy built `LIKE '%name%'` straight from the query string, so a test name
 * containing `%` or `_` silently matched everything. The wildcards are escaped
 * here so the filter matches what was typed; `\` is escaped first.
 */
function likePattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, (m) => `\\${m}`)}%`
}

function toISODateString(value: unknown): string {
  const s = String(value ?? '')
  return s.length >= 10 ? s.slice(0, 10) : s
}

function splitList(value: string | null): string[] {
  return (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const fromDate = toISODateString(searchParams.get('fromDate'))
  const toDate = toISODateString(searchParams.get('toDate'))

  if (!fromDate || !toDate) {
    return NextResponse.json(
      { success: false, message: 'fromDate and toDate required' },
      { status: 400 }
    )
  }

  const from = new Date(`${fromDate}T00:00:00Z`)
  const to = new Date(`${toDate}T00:00:00Z`)
  const diffDays = (to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)
  if (!Number.isFinite(diffDays)) {
    return NextResponse.json(
      { success: false, message: 'fromDate and toDate must be ISO dates' },
      { status: 400 }
    )
  }
  if (diffDays < 0) {
    return NextResponse.json(
      { success: false, message: 'fromDate cannot be after toDate' },
      { status: 400 }
    )
  }
  if (diffDays > MAX_RANGE_DAYS) {
    return NextResponse.json(
      { success: false, message: `Date range cannot exceed ${MAX_RANGE_DAYS} days` },
      { status: 400 }
    )
  }

  const testNames = splitList(searchParams.get('testName'))
  const departmentNames = splitList(searchParams.get('department'))
  const admissionType = (searchParams.get('admissionType') ?? '').trim().toLowerCase()

  // ---- parameters. $1/$2/$3 are fixed; filters append from $4 on. ------------
  const params: unknown[] = [tenant.hospitalId, fromDate, toDate]
  const filters: string[] = []

  if (testNames.length > 0) {
    const ph = testNames.map((_, i) => `$${params.length + i + 1}`)
    for (const name of testNames) params.push(likePattern(name))
    filters.push(`t."Test" ILIKE ANY (ARRAY[${ph.join(', ')}]::text[])`)
  }

  if (departmentNames.length > 0) {
    const ph = departmentNames.map((_, i) => `$${params.length + i + 1}`)
    for (const d of departmentNames) params.push(d)
    filters.push(`d."Department" = ANY(ARRAY[${ph.join(', ')}]::text[])`)
  }

  // Legacy: indoor is `IP = '1'`, outdoor is `IP != '1' OR IP IS NULL`. The
  // column is compared as text so this holds whether it is int or varchar.
  // `IS DISTINCT FROM` is the single-expression form of legacy's two conditions.
  // The `case01` join is only needed when this filter is on, so it is skipped
  // otherwise - `case01` is the second-largest table in the schema. The condition
  // is applied inside the `src` CTE, where `c` is still in scope; the outer
  // query only sees `src`'s projected columns.
  let caseJoin = ''
  let admissionClause = ''
  if (admissionType === 'indoor' || admissionType === 'outdoor') {
    caseJoin = 'JOIN "case01" c ON c."CaseId" = p."CaseId" AND c."hospital_id" = p."hospital_id"'
    admissionClause =
      admissionType === 'indoor'
        ? `AND c."IP"::text = '1'`
        : `AND c."IP"::text IS DISTINCT FROM '1'`
  }

  const whereClause = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : ''

  // The window sums are cast back down to `int` / `numeric`: PostgreSQL returns
  // `sum(count(*))` as bigint, and a BigInt in the response body is a
  // `TypeError: Do not know how to serialize a BigInt` at the JSON boundary.
  const rows = await prisma.$queryRawUnsafe<ReportRow[]>(
    `     WITH parsed AS (
       SELECT cd."CaseId", cd."TestId", cd."Rate", cd."CancelTast", cd."hospital_id",
              ${DELIVERY_DATE_SQL} AS "d"
       FROM "casedtl01" cd
       WHERE cd."hospital_id" = $1::integer
     ),
     src AS (
       SELECT p."CaseId", p."TestId", p."Rate", p."hospital_id"
       FROM parsed p
       ${caseJoin}
       WHERE p."d" IS NOT NULL
         AND p."d" >= $2::date
         AND p."d" < ($3::date + INTERVAL '1 day')
         -- legacy "CancelTast != '1'": MySQL's != is a three-valued operator
         -- there too, so a NULL cancel flag was dropped rather than kept.
         AND p."CancelTast" IS NOT NULL
         AND p."CancelTast" <> '1'
         ${admissionClause}
     )
     SELECT d."Department",
            t."Test",
            cd."Rate",
            count(*)::int AS "totalTestCount",
            sum(cd."Rate"::numeric) AS "totalAmount",
            (sum(count(*)) OVER (PARTITION BY d."Department"))::int AS "deptTotalQty",
            (sum(sum(cd."Rate"::numeric)) OVER (PARTITION BY d."Department"))::numeric AS "deptTotalAmount"
     FROM src cd
     JOIN "test" t ON t."TestId"::text = cd."TestId" AND t."hospital_id" = $1::integer
     JOIN "subdepartment" sd ON t."SubDepartmentId" = sd."SubDepartmentId" AND sd."hospital_id" = t."hospital_id"
     JOIN "department" d ON sd."DepartmentId" = d."DepartmentId" AND d."hospital_id" = sd."hospital_id"
     ${whereClause}
     GROUP BY d."Department", t."Test", cd."TestId", cd."Rate"
     ORDER BY d."Department" ASC, "totalTestCount" DESC`,
    ...params
  )

  const data = rows.map((r) => ({
    Department: r.Department ?? '',
    Test: r.Test ?? '',
    Rate: r.Rate ?? 0,
    totalTestCount: r.totalTestCount,
    totalAmount: r.totalAmount ?? 0,
    deptTotalQty: r.deptTotalQty,
    deptTotalAmount: r.deptTotalAmount ?? 0,
  }))

  const departments = new Set(data.map((r) => r.Department))

  return NextResponse.json({
    success: true,
    data,
    count: data.reduce((n, r) => n + Number(r.totalTestCount ?? 0), 0),
    departmentCount: departments.size,
    dateRange: { fromDate, toDate },
  })
}
