import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Ported from legacy `GET /api/v1/case-dtl-01/cases-with-tests`
 * (`lords_backend-main/controllers/caseDtl01.controller.js#getAllCasesWithTests`,
 * consumed by `PatientIdReport.jsx`).
 *
 * Same shape: `{ success, data: cases-with-tests[], pagination }`, where each
 * case carries its `tests` lines (`TestId`, `TestName`, `Rate`, `Cancel`,
 * `Reported`). The case
 * columns also cover what `TestScheduleReport` prints (`CaseNo`, `ReceiptAmt`).
 *
 * Legacy differences worth naming:
 * 1. Legacy read every tenant's rows (no `hospital_id` predicate anywhere in
 *    the chain). Here both the case query and the test batch are scoped to the
 *    caller's `hospital_id`, so one hospital can never list another's patients.
 * 2. Legacy capped `limit` at 100 and always returned page 1 from this screen.
 *    The cap is raised to 500 here (still bounded) so the All/Selective picker
 *    is usable on a busy day; pagination params are otherwise honoured.
 * 3. `startDate`/`endDate` stay optional like legacy (both blank = most recent
 *    first; a single bound acts as an open-ended filter).
 */

type CaseRow = {
  CaseId: string
  CaseNo: string | null
  PatientId: string | null
  PatientName: string | null
  Age: number | null
  Sex: string | null
  CaseDate: string | null
  Total: number | null
  DescAmt: number | null
  GrossAmt: number | null
  ReceiptAmt: string | number | null
  DueBillPrint: number | null
}

type TestRow = {
  CaseId: string
  TestId: string | null
  TestName: string | null
  Rate: string | null
  Cancel: string | null
  Reported: string | null
}

export type CaseTestLine = {
  TestId: string | null
  TestName: string
  Rate: string | null
  Cancel: string | null
  Reported: string | null
}

export type CaseWithTests = CaseRow & {
  tests: CaseTestLine[]
}

function cap(value: string | null, min: number, max: number, fallback: number): number {
  const n = parseInt(value ?? '', 10)
  if (Number.isNaN(n)) return fallback
  return Math.min(max, Math.max(min, n))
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
  const patientName = (searchParams.get('PatientName') ?? '').trim()
  const startDate = (searchParams.get('startDate') ?? '').trim()
  const endDate = (searchParams.get('endDate') ?? '').trim()
  const page = cap(searchParams.get('page'), 1, 100000, 1)
  const limit = cap(searchParams.get('limit'), 1, 500, 100)
  // `CaseWiseLab` lists cases even when they have no test lines yet, so the
  // empty-cases filter below is opt-out rather than always-on.
  const includeEmpty = (searchParams.get('includeEmpty') ?? '').trim() === '1'

  if (startDate && endDate && startDate > endDate) {
    return NextResponse.json(
      { success: false, message: 'startDate cannot be after endDate' },
      { status: 400 }
    )
  }

  const hid = tenant.hospitalId
  const offset = (page - 1) * limit

  try {
    const conditions: string[] = ['c."hospital_id" = $1::integer']
    const params: unknown[] = [hid]
    let idx = 2

    if (startDate && endDate) {
      conditions.push(`CAST(c."CaseDate" AS date) BETWEEN $${idx}::date AND $${idx + 1}::date`)
      params.push(startDate, endDate)
      idx += 2
    } else if (startDate) {
      conditions.push(`CAST(c."CaseDate" AS date) >= $${idx}::date`)
      params.push(startDate)
      idx += 1
    } else if (endDate) {
      conditions.push(`CAST(c."CaseDate" AS date) <= $${idx}::date`)
      params.push(endDate)
      idx += 1
    }
    if (patientName) {
      conditions.push(`c."PatientName" ILIKE $${idx}`)
      params.push(`%${patientName}%`)
      idx += 1
    }

    const where = conditions.join(' AND ')

    const [totalRows, cases] = await Promise.all([
      prisma.$queryRawUnsafe<{ n: number }[]>(
        `SELECT COUNT(*)::int AS n FROM "case01" c WHERE ${where}`,
        ...params
      ),
      prisma.$queryRawUnsafe<CaseRow[]>(
        `SELECT c."CaseId", c."CaseNo", c."PatientId", c."PatientName", c."Age", c."Sex",
                c."CaseDate", c."Total", c."DescAmt", c."GrossAmt", c."ReceiptAmt", c."DueBillPrint"
         FROM "case01" c
         WHERE ${where}
         ORDER BY c."CaseDate" DESC NULLS LAST, c."CaseId" DESC
         LIMIT $${idx}::integer OFFSET $${idx + 1}::integer`,
        ...params,
        limit,
        offset
      ),
    ])

    const total = totalRows[0]?.n ?? 0

    let data: CaseWithTests[] = cases.map((c) => ({ ...c, tests: [] }))
    if (cases.length > 0) {
      const caseIds = cases.map((c) => c.CaseId)
      const tests = await prisma.$queryRawUnsafe<TestRow[]>(
        `SELECT cd."CaseId", cd."TestId",
                COALESCE(t."Test", 'N/A') AS "TestName",
                cd."Rate", cd."CancelTast" AS "Cancel", cd."reported" AS "Reported"
         FROM "casedtl01" cd
         LEFT JOIN "test" t ON t."TestId"::text = cd."TestId" AND t."hospital_id" = cd."hospital_id"
         WHERE cd."hospital_id" = $1::integer AND cd."CaseId" = ANY($2::text[])`,
        hid,
        caseIds
      )
      const byCase = new Map<string, CaseWithTests['tests']>()
      for (const t of tests) {
        const list = byCase.get(t.CaseId) ?? []
        list.push({ TestId: t.TestId, TestName: t.TestName ?? 'N/A', Rate: t.Rate, Cancel: t.Cancel, Reported: t.Reported })
        byCase.set(t.CaseId, list)
      }
      // Legacy's picker only lists cases that actually have test lines, except
      // for callers that pass `includeEmpty=1` (CaseWiseLab).
      data = data.map((c) => ({ ...c, tests: byCase.get(c.CaseId) ?? [] }))
      if (!includeEmpty) {
        data = data.filter((c) => c.tests.length > 0)
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Cases with tests retrieved successfully',
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    })
  } catch (e) {
    console.error('[cases-with-tests] failed', e)
    return NextResponse.json(
      { success: false, message: 'Could not load cases with tests' },
      { status: 500 }
    )
  }
}
