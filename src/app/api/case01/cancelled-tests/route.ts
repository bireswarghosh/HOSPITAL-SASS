import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

/**
 * Ported from legacy `GET /case01/cancelled-tests`
 * (`lords_backend-main/controllers/case01.controller.js#getCancelledTests`,
 * `models/case01.model.js#getCancelledTests`).
 *
 * ## What legacy did
 *
 * `Case01 JOIN CaseDtl01`, left-joined to `test` and to `authentication` three
 * times, filtered to rows where the *detail* line is cancelled
 * (`CancelTast = '1'`) or the *case* is cancelled (`CancelTest = 1`), inside a
 * `CaseDate` window, newest case first. The three `authentication` aliases feed
 * one `CancelledBy` COALESCE and the four text columns feed one `Narration`
 * COALESCE, both preferring the detail line's own data over the case's.
 *
 * Response shape is preserved exactly -
 * `{ success, data: records, meta: { totalCancelledCount, totalCancelledAmount } }` -
 * because the page's two summary cards and its print footer both read off it.
 *
 * ## Tenant scoping
 *
 * Legacy read all four tables with no hospital filter. `hospital_id` is added to
 * `case01`, `casedtl01` and `test` here. `authentication` is a global user table
 * with no `hospital_id` column, so it stays unfiltered - the same as legacy, and
 * the only way to resolve a user name at all.
 *
 * ## Deviations, all forced by the MySQL -> PostgreSQL move
 *
 * 1. `d."Rate"` is `varchar` here and `integer` in MySQL, so `COALESCE(d.Rate, 0)`
 *    would hand the page a string. It is cast to `numeric`; the page then sums
 *    numbers rather than coercing strings.
 * 2. `c."CancelTest"` is `integer` here. Legacy's `c.CancelTest = '1'` is a
 *    MySQL implicit cast and would be a type error in PostgreSQL, so the
 *    predicate is `= 1`. Worth knowing: **every row in this database has
 *    `CancelTest` 0 or NULL, never 1** - 196,454 zeroes and 3,354 NULLs - so this
 *    branch never fires and the register is driven entirely by
 *    `CancelTast = '1'`. It is kept so a future case-level cancel still reports.
 * 3. `DATE_ADD(?, INTERVAL 1 DAY)` becomes `($2::date + INTERVAL '1 day')`, so
 *    `endDate` is inclusive as legacy intended.
 * 4. `casedtl01."TestId"` is text and `test."TestId"` is an integer, so the join
 *    needs the cast MySQL applied implicitly.
 *
 * The `a3` join (`PrintUser = UserId::text OR PrintUser = UserName`) looks like
 * a row multiplier, because `PrintUser` holds both numeric ids and user names -
 * 458,386 rows say `'1'`, 48,720 are NULL and the rest are names. It is not:
 * `authentication` has 32 rows, no duplicate `UserName` and no numeric-looking
 * `UserName`, so every detail line matches at most one user. The OR is load
 * bearing and is kept as-is. (A test asserts 1:1 so a future duplicate user name
 * cannot silently inflate the register.)
 */

export const dynamic = 'force-dynamic'

type CancelledRow = {
  CaseId: string
  PatientName: string | null
  Phone: string | null
  CaseDate: Date | string | null
  CancelledBy: string | null
  Narration: string | null
  TestId: string | null
  TestName: string | null
  Amount: string | number | null
  CancelTast: string | null
}

/** A sanity bound, not a performance one: `case01."CaseDate"` is indexed, and the
 *  whole 2007-2026 history returns in well under a second. */
const MAX_RANGE_DAYS = 36600

function toISODateString(value: unknown): string {
  const s = String(value ?? '')
  return s.length >= 10 ? s.slice(0, 10) : s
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
  const startDate = toISODateString(searchParams.get('startDate'))
  const endDate = toISODateString(searchParams.get('endDate'))

  if (!startDate || !endDate) {
    return NextResponse.json(
      { success: false, message: 'Both startDate and endDate query parameters are required' },
      { status: 400 }
    )
  }

  const from = new Date(`${startDate}T00:00:00Z`)
  const to = new Date(`${endDate}T00:00:00Z`)
  const diffDays = (to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)
  if (!Number.isFinite(diffDays)) {
    return NextResponse.json(
      { success: false, message: 'startDate and endDate must be ISO dates' },
      { status: 400 }
    )
  }
  // Legacy had no such check: MySQL simply returned no rows for an inverted
  // window, which on the page read as "no cancelled tests found".
  if (diffDays < 0) {
    return NextResponse.json(
      { success: false, message: 'startDate cannot be after endDate' },
      { status: 400 }
    )
  }
  if (diffDays > MAX_RANGE_DAYS) {
    return NextResponse.json(
      { success: false, message: `Date range cannot exceed ${MAX_RANGE_DAYS} days` },
      { status: 400 }
    )
  }

  const rows = await prisma.$queryRawUnsafe<CancelledRow[]>(
    `SELECT c."CaseId",
            c."PatientName",
            c."Phone",
            c."CaseDate",
            COALESCE(
              NULLIF(a3."UserName", ''),
              NULLIF(d."PrintUser", ''),
              NULLIF(a1."UserName", ''),
              NULLIF(a2."UserName", ''),
              NULLIF(c."UserId"::text, ''),
              ''
            ) AS "CancelledBy",
            COALESCE(
              NULLIF(c."Narration", ''),
              NULLIF(d."Remarks", ''),
              NULLIF(c."CancelR", ''),
              NULLIF(c."Remarks", ''),
              ''
            ) AS "Narration",
            d."TestId",
            COALESCE(t."Test", d."TestId", '') AS "TestName",
            COALESCE(d."Rate"::numeric, 0) AS "Amount",
            d."CancelTast"
     FROM "case01" c
     JOIN "casedtl01" d
       ON c."CaseId" = d."CaseId"
      AND d."hospital_id" = c."hospital_id"
     LEFT JOIN "test" t
       ON t."TestId"::text = d."TestId"
      AND t."hospital_id" = c."hospital_id"
     LEFT JOIN "authentication" a1 ON c."UserId" = a1."UserId"
     LEFT JOIN "authentication" a2 ON c."ValueEntryBy" = a2."UserId"
     LEFT JOIN "authentication" a3
       ON (d."PrintUser" = a3."UserId"::text OR d."PrintUser" = a3."UserName")
     WHERE c."hospital_id" = $1::integer
       AND (d."CancelTast" = '1' OR c."CancelTest" = 1)
       AND c."CaseDate" >= $2::date
       AND c."CaseDate" < ($3::date + INTERVAL '1 day')
     ORDER BY c."CaseDate" DESC, c."CaseId" DESC`,
    tenant.hospitalId,
    startDate,
    endDate
  )

  const data = rows.map((r) => ({
    CaseId: r.CaseId,
    PatientName: r.PatientName ?? '',
    Phone: r.Phone ?? '',
    CaseDate: r.CaseDate,
    CancelledBy: r.CancelledBy ?? '',
    Narration: r.Narration ?? '',
    TestId: r.TestId ?? '',
    TestName: r.TestName ?? '',
    Amount: r.Amount ?? 0,
    CancelTast: r.CancelTast ?? '',
  }))

  const totalCancelledAmount = data.reduce(
    (sum, r) => sum + Number.parseFloat(String(r.Amount ?? 0)) || 0,
    0
  )

  return NextResponse.json({
    success: true,
    data,
    meta: {
      totalCancelledCount: data.length,
      totalCancelledAmount,
    },
    dateRange: { startDate, endDate },
  })
}
