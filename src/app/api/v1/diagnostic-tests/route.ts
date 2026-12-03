import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

const EXAMPLE_CSV = [
  'TestName,TestCode,Rate,Method,DeliveryAfter,Description',
  'Complete Blood Count (CBC),CBC01,350,Automated Hematology,1,Full blood count with hemoglobin and platelets',
  'Lipid Profile,LIP01,650,Photometry,1,Cholesterol HDL LDL and Triglycerides',
  'Thyroid Profile (T3 T4 TSH),THY01,550,CLIA,1,Complete thyroid function panel',
  'HbA1c (Glycated Hemoglobin),HBA1C,450,HPLC,1,3-month average blood glucose',
].join('\n')

function csvEscape(v: unknown): string {
  const s = String(v ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * `GET /api/v1/diagnostic-tests` — hospital-scoped diagnostic test master
 * (`test` table). Supports `?template=csv` (example CSV) and `?format=csv`
 * (export current hospital tests).
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  if (sp.get('template') === 'csv') {
    return new NextResponse(EXAMPLE_CSV, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="diagnostic_tests_example.csv"',
      },
    })
  }

  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId
  const search = (sp.get('search') ?? '').trim()

  try {
    const tests = await prisma.test.findMany({
      where: {
        hospital_id: hospitalId,
        ...(search
          ? {
              OR: [
                { Test: { contains: search, mode: 'insensitive' } },
                { TestCode: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { TestId: 'desc' },
      select: {
        TestId: true,
        Test: true,
        ReportingName: true,
        TestCode: true,
        Rate: true,
        Method: true,
        DeliveryAfter: true,
        Introduction: true,
        Active: true,
      },
    })

    if (sp.get('format') === 'csv') {
      const lines = [
        'TestName,TestCode,Rate,Method,DeliveryAfter,Description',
        ...tests.map((t) =>
          [
            csvEscape(t.Test),
            csvEscape(t.TestCode),
            csvEscape(t.Rate ?? 0),
            csvEscape(t.Method),
            csvEscape(t.DeliveryAfter ?? 1),
            csvEscape(t.Introduction),
          ].join(',')
        ),
      ]
      return new NextResponse(lines.join('\n'), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="diagnostic_tests_export.csv"',
        },
      })
    }

    return NextResponse.json({ success: true, tests })
  } catch (err) {
    console.error('List diagnostic tests error:', err)
    return NextResponse.json({ success: false, message: 'Failed to load diagnostic tests' }, { status: 500 })
  }
}

type TestInput = {
  Test?: unknown
  TestName?: unknown
  TestCode?: unknown
  Rate?: unknown
  Method?: unknown
  DeliveryAfter?: unknown
  Introduction?: unknown
  Description?: unknown
  Active?: unknown
}

function normaliseTestInput(raw: TestInput, hospitalId: number) {
  const name = String(raw.Test ?? raw.TestName ?? '').trim().slice(0, 50)
  if (!name) return null
  const rateNum = Number(raw.Rate ?? 0)
  const deliveryNum = Number(raw.DeliveryAfter ?? 1)
  return {
    hospital_id: hospitalId,
    Test: name,
    ReportingName: name,
    TestCode: raw.TestCode ? String(raw.TestCode).trim().slice(0, 10) : null,
    Rate: Number.isFinite(rateNum) && rateNum >= 0 ? rateNum : 0,
    Method: raw.Method ? String(raw.Method).trim().slice(0, 50) : null,
    DeliveryAfter: Number.isFinite(deliveryNum) && deliveryNum >= 0 ? Math.min(365, Math.round(deliveryNum)) : 1,
    Introduction: raw.Introduction ?? raw.Description ? String(raw.Introduction ?? raw.Description).trim() : null,
    Active: raw.Active === 0 || raw.Active === false ? 0 : 1,
  }
}

/**
 * `POST /api/v1/diagnostic-tests` — create a single diagnostic test or bulk
 * import `{ items: [...] }` from CSV, strictly scoped to `hospital_id`.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  try {
    const body = (await request.json().catch(() => ({}))) as { items?: TestInput[] } & TestInput

    if (Array.isArray(body.items)) {
      const rows = body.items
        .map((item) => normaliseTestInput(item, hospitalId))
        .filter((x): x is NonNullable<typeof x> => x !== null)
      if (rows.length === 0) {
        return NextResponse.json({ success: false, message: 'No valid test rows found in CSV' }, { status: 400 })
      }
      const result = await prisma.test.createMany({ data: rows })
      return NextResponse.json(
        { success: true, message: `${result.count} diagnostic tests imported`, count: result.count },
        { status: 201 }
      )
    }

    const row = normaliseTestInput(body, hospitalId)
    if (!row) {
      return NextResponse.json({ success: false, message: 'Test name is required' }, { status: 400 })
    }
    const created = await prisma.test.create({ data: row })
    return NextResponse.json({ success: true, message: 'Diagnostic test added', test: created }, { status: 201 })
  } catch (err) {
    console.error('Create diagnostic test error:', err)
    return NextResponse.json({ success: false, message: 'Failed to save diagnostic test' }, { status: 500 })
  }
}
