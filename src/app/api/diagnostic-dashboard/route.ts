import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * casedtl01."CancelTast" is a status flag, not a boolean. Observed values:
 * '0' = reported/complete, '2' = pending, '1' (or 'Y') = cancelled.
 * The legacy screens treat only '1'/'Y' as cancelled, so match that.
 */
const testCancelled = (alias: string) =>
  `(UPPER(BTRIM(COALESCE(${alias}."CancelTast", ''))) IN ('1', 'Y'))`
const testPending = (alias: string) => `(BTRIM(COALESCE(${alias}."CancelTast", '')) = '2')`

function cap(value: string | null, min: number, max: number, fallback: number): number {
  const n = parseInt(value ?? '', 10)
  if (Number.isNaN(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

type CaseRow = {
  CaseId: string
  CaseNo: string | null
  PatientName: string | null
  CaseDate: string | null
  Phone: string | null
  MobileNo: string | null
  Add1: string | null
  Add2: string | null
  Add3: string | null
  Area: string | null
  Age: number | null
  AgeType: string | null
  Sex: string | null
  GrossAmt: number | null
  Amount: number | null
  Total: number | null
  Balance: number | null
  CancelTest: number | null
  CancelR: string | null
  CancelDate: string | null
  DoctorId: number | null
  DoctorName: string | null
  DtlTestId: string | null
  TestName: string | null
  DtlCancel: string | null
  DtlRate: string | null
  DtlReported: string | null
  DepartmentName: string | null
}

function isCancelledFlag(value: string | null | undefined): boolean {
  if (value === null || value === undefined) return false
  const v = String(value).trim().toUpperCase()
  return v === '1' || v === 'Y'
}

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const fromDate = searchParams.get('fromDate')
  const toDate = searchParams.get('toDate')
  if (!fromDate || !toDate) {
    return NextResponse.json({ success: false, message: 'fromDate and toDate required' }, { status: 400 })
  }

  const caseLimit = cap(searchParams.get('caseLimit'), 1, 2000, 800)
  const detailLimit = cap(searchParams.get('detailLimit'), 1, 3000, 1500)
  const topLimit = cap(searchParams.get('topLimit'), 1, 50, 10)
  const hid = tenant.hospitalId

  try {
    const [caseStats, testStats, statsCompare, caseRows, topTests, topDepts, bookings, camping] =
      await Promise.all([
        // Case-level rollup (no join, so money is not fanned out per test line)
        prisma.$queryRawUnsafe<{
          total_cases: number
          cancelled_cases: number
          total_patients: number
          male: number
          female: number
          total_gross: number
          total_net: number
        }[]>(
          `SELECT COUNT(*)::int AS total_cases,
                  COUNT(*) FILTER (WHERE EXISTS (
                    SELECT 1 FROM "casedtl01" x WHERE x."CaseId" = c."CaseId" AND ${testCancelled('x')}
                  ))::int AS cancelled_cases,
                  COUNT(DISTINCT COALESCE(NULLIF(c."PatientId", ''), c."CaseId"))::int AS total_patients,
                  COUNT(*) FILTER (WHERE UPPER(BTRIM(COALESCE(c."Sex", ''))) = 'M')::int AS male,
                  COUNT(*) FILTER (WHERE UPPER(BTRIM(COALESCE(c."Sex", ''))) = 'F')::int AS female,
                  COALESCE(SUM(COALESCE(c."GrossAmt", 0)), 0) AS total_gross,
                  COALESCE(SUM(COALESCE(c."Amount", 0)), 0) AS total_net
           FROM "case01" c
           WHERE c."hospital_id" = $1::integer
             AND CAST(c."CaseDate" AS date) BETWEEN $2::date AND $3::date`,
          hid,
          fromDate,
          toDate
        ),

        // Test-level rollup across the same range
        prisma.$queryRawUnsafe<{ total_tests: number; cancelled_tests: number; pending_tests: number }[]>(
          `SELECT COUNT(cd."TestId")::int AS total_tests,
                  COUNT(cd."TestId") FILTER (WHERE ${testCancelled('cd')})::int AS cancelled_tests,
                  COUNT(cd."TestId") FILTER (WHERE ${testPending('cd')})::int AS pending_tests
           FROM "casedtl01" cd
           JOIN "case01" c ON c."CaseId" = cd."CaseId"
           WHERE c."hospital_id" = $1::integer
             AND CAST(c."CaseDate" AS date) BETWEEN $2::date AND $3::date`,
          hid,
          fromDate,
          toDate
        ),

        prisma.$queryRawUnsafe<{
          today: number
          yesterday: number
          this_month: number
          last_month: number
          this_year: number
          last_year: number
        }[]>(
          `SELECT
             COUNT(*) FILTER (WHERE CAST("CaseDate" AS date) = CURRENT_DATE)::int AS today,
             COUNT(*) FILTER (WHERE CAST("CaseDate" AS date) = CURRENT_DATE - 1)::int AS yesterday,
             COUNT(*) FILTER (WHERE "CaseDate" >= date_trunc('month', CURRENT_DATE))::int AS this_month,
             COUNT(*) FILTER (WHERE "CaseDate" >= date_trunc('month', CURRENT_DATE - INTERVAL '1 month') AND "CaseDate" < date_trunc('month', CURRENT_DATE))::int AS last_month,
             COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM "CaseDate") = EXTRACT(YEAR FROM CURRENT_DATE))::int AS this_year,
             COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM "CaseDate") = EXTRACT(YEAR FROM CURRENT_DATE) - 1)::int AS last_year
           FROM "case01"
           WHERE "hospital_id" = $1::integer`,
          hid
        ),

        // Case header + its test lines, limited at the *case* level
        prisma.$queryRawUnsafe<CaseRow[]>(
          `WITH scoped AS (
             SELECT *
             FROM "case01"
             WHERE "hospital_id" = $1::integer
               AND CAST("CaseDate" AS date) BETWEEN $2::date AND $3::date
             ORDER BY "CaseDate" DESC, "CaseTime" DESC NULLS LAST
             LIMIT $4::integer
           )
           SELECT c."CaseId", c."CaseNo", c."PatientName", c."CaseDate", c."Phone", c."MobileNo",
                  c."Add1", c."Add2", c."Add3", c."Area", c."Age", c."AgeType", c."Sex",
                  c."GrossAmt", c."Amount", c."Total", c."Balance",
                  c."CancelTest", c."CancelR", c."CancelDate", c."DoctorId",
                  doc."Doctor" AS "DoctorName",
                  cd."TestId" AS "DtlTestId",
                  t."Test" AS "TestName",
                  cd."CancelTast" AS "DtlCancel",
                  cd."Rate" AS "DtlRate",
                  cd."reported" AS "DtlReported",
                  dep."Department" AS "DepartmentName"
           FROM scoped c
           LEFT JOIN "doctormaster" doc ON c."DoctorId" = doc."DoctorId"
           LEFT JOIN "casedtl01" cd ON cd."CaseId" = c."CaseId"
           LEFT JOIN "test" t ON t."TestId"::text = cd."TestId"
           LEFT JOIN "department" dep ON dep."DepartmentId" = t."SubDepartmentId"
           ORDER BY c."CaseDate" DESC, cd."SlNo" NULLS LAST`,
          hid,
          fromDate,
          toDate,
          caseLimit
        ),

        prisma.$queryRawUnsafe<{ TestName: string | null; total_tests: number; total_amount: number }[]>(
          `SELECT t."Test" AS "TestName",
                  COUNT(*)::int AS total_tests,
                  COALESCE(SUM(
                    CASE WHEN cd."Rate" ~ '^\\s*-?[0-9]+(\\.[0-9]+)?\\s*$'
                         THEN cd."Rate"::numeric ELSE 0 END
                  ), 0)::float8 AS total_amount
           FROM "casedtl01" cd
           JOIN "case01" c ON c."CaseId" = cd."CaseId"
           LEFT JOIN "test" t ON t."TestId"::text = cd."TestId"
           WHERE c."hospital_id" = $1::integer
             AND CAST(c."CaseDate" AS date) BETWEEN $2::date AND $3::date
           GROUP BY t."Test"
           ORDER BY total_tests DESC
           LIMIT $4::integer`,
          hid,
          fromDate,
          toDate,
          topLimit
        ),

        prisma.$queryRawUnsafe<{ DepartmentName: string | null; total_tests: number }[]>(
          `SELECT dep."Department" AS "DepartmentName", COUNT(*)::int AS total_tests
           FROM "casedtl01" cd
           JOIN "case01" c ON c."CaseId" = cd."CaseId"
           LEFT JOIN "test" t ON t."TestId"::text = cd."TestId"
           LEFT JOIN "department" dep ON dep."DepartmentId" = t."SubDepartmentId"
           WHERE c."hospital_id" = $1::integer
             AND CAST(c."CaseDate" AS date) BETWEEN $2::date AND $3::date
             AND dep."Department" IS NOT NULL
           GROUP BY dep."Department"
           ORDER BY total_tests DESC
           LIMIT $4::integer`,
          hid,
          fromDate,
          toDate,
          topLimit
        ),

        // Public web-booking leads (table is not tenant keyed, matching the legacy feed)
        prisma.$queryRawUnsafe<{
          id: number
          name: string | null
          phone: string | null
          status: string | null
          test_name: string | null
          appointment_date: string | null
          booking_date: string | null
        }[]>(
          `SELECT b."id", b."name", b."phone", b."status", t."Test" AS "test_name",
                  b."appointment_date", b."booking_date"
           FROM "diagnostic_bookings" b
           LEFT JOIN "test" t ON t."TestId" = b."test_id"
           WHERE CAST(COALESCE(b."appointment_date", b."booking_date") AS date) BETWEEN $1::date AND $2::date
           ORDER BY COALESCE(b."appointment_date", b."booking_date") DESC
           LIMIT $3::integer`,
          fromDate,
          toDate,
          detailLimit
        ),

        // Camps overlapping the selected window
        prisma.$queryRawUnsafe<{
          camping_id: number
          camping_name: string
          location: string | null
          start_date: string | null
          end_date: string | null
          total_leads: number
        }[]>(
          `SELECT c."camping_id", c."camping_name", c."location", c."start_date", c."end_date",
                  COUNT(l."lead_id")::int AS total_leads
           FROM "camping" c
           LEFT JOIN "camping_leads" l ON l."camping_id" = c."camping_id"
           WHERE CAST(c."start_date" AS date) <= $2::date
             AND CAST(c."end_date" AS date) >= $1::date
           GROUP BY c."camping_id", c."camping_name", c."location", c."start_date", c."end_date"
           ORDER BY c."start_date" DESC
           LIMIT $3::integer`,
          fromDate,
          toDate,
          topLimit
        ),
      ])

    // Collapse the fanned-out join back into one entry per case
    const caseMap = new Map<
      string,
      {
        CaseId: string
        CaseNo: string | null
        PatientName: string | null
        CaseDate: string | null
        Phone: string | null
        MobileNo: string | null
        Add1: string | null
        Add2: string | null
        Add3: string | null
        Area: string | null
        Age: number | null
        AgeType: string | null
        Sex: string | null
        GrossAmt: number | null
        Amount: number | null
        Total: number | null
        Balance: number | null
        CancelTest: number | null
        CancelR: string | null
        CancelDate: string | null
        DoctorId: number | null
        DoctorName: string | null
        tests: { TestId: string | null; TestName: string | null; Cancel: string | null; Rate: string | null; Reported: string | null; DepartmentName: string | null }[]
      }
    >()

    for (const r of caseRows ?? []) {
      let entry = caseMap.get(r.CaseId)
      if (!entry) {
        entry = {
          CaseId: r.CaseId,
          CaseNo: r.CaseNo,
          PatientName: r.PatientName,
          CaseDate: r.CaseDate,
          Phone: r.Phone,
          MobileNo: r.MobileNo,
          Add1: r.Add1,
          Add2: r.Add2,
          Add3: r.Add3,
          Area: r.Area,
          Age: r.Age,
          AgeType: r.AgeType,
          Sex: r.Sex,
          GrossAmt: r.GrossAmt,
          Amount: r.Amount,
          Total: r.Total,
          Balance: r.Balance,
          CancelTest: r.CancelTest,
          CancelR: r.CancelR,
          CancelDate: r.CancelDate,
          DoctorId: r.DoctorId,
          DoctorName: r.DoctorName,
          tests: [],
        }
        caseMap.set(r.CaseId, entry)
      }
      if (r.DtlTestId !== null && r.DtlTestId !== undefined) {
        entry.tests.push({
          TestId: r.DtlTestId,
          TestName: r.TestName,
          Cancel: r.DtlCancel,
          Rate: r.DtlRate,
          Reported: r.DtlReported,
          DepartmentName: r.DepartmentName,
        })
      }
    }

    const cases = [...caseMap.values()]

    const cs = caseStats[0] ?? {
      total_cases: 0,
      cancelled_cases: 0,
      total_patients: 0,
      male: 0,
      female: 0,
      total_gross: 0,
      total_net: 0,
    }
    const ts = testStats[0] ?? { total_tests: 0, cancelled_tests: 0, pending_tests: 0 }
    const sc = statsCompare[0] ?? {
      today: 0,
      yesterday: 0,
      this_month: 0,
      last_month: 0,
      this_year: 0,
      last_year: 0,
    }

    // Cancelled line items with their parent case, for the drilldown modal
    const cancelledDetail = cases.flatMap((c) =>
      c.tests
        .filter((t) => isCancelledFlag(t.Cancel))
        .map((t) => ({
          CaseId: c.CaseId,
          PatientName: c.PatientName,
          CaseDate: c.CaseDate,
          Phone: c.Phone,
          TestName: t.TestName,
          TestId: t.TestId,
          Reason: c.CancelR || null,
          CancelDate: c.CancelDate,
        }))
    )

    return NextResponse.json({
      success: true,
      data: {
        totalCases: cs.total_cases,
        totalPatients: cs.total_patients,
        cancelledCases: cs.cancelled_cases,
        male: cs.male,
        female: cs.female,
        totalGrossAmt: Number(cs.total_gross) || 0,
        totalNetAmt: Number(cs.total_net) || 0,
        totalTests: ts.total_tests,
        cancelledTests: ts.cancelled_tests,
        pendingTests: ts.pending_tests,
        statsCompare: sc,
        cases,
        topTests: (topTests ?? []).filter((t) => t.TestName).slice(0, topLimit),
        topDepts: (topDepts ?? []).filter((d) => d.DepartmentName).slice(0, topLimit),
        bookings: bookings ?? [],
        camping: camping ?? [],
        campingGrandTotal: (camping ?? []).reduce((s, c) => s + (c.total_leads || 0), 0),
        cancelledDetail,
      },
    })
  } catch (e) {
    console.error('diagnostic-dashboard error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
