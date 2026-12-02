import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string[] }> }

/**
 * `GET /api/bloodformat/case/[...caseId]` — blood-report rows for a case.
 * (Legacy: `GET /bloodformat/case/:id?page=1&limit=20`; an empty list means
 * "no blood report yet" and the screen offers the Add flow.)
 */
export async function GET(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { id: segments } = await params
  const caseId = (segments ?? []).join('/')
  if (!caseId) {
    return NextResponse.json({ success: false, message: 'Case id is required' }, { status: 400 })
  }
  const sp = request.nextUrl.searchParams
  const page = Math.max(1, parseInt(sp.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(sp.get('limit') ?? '20', 10) || 20))
  try {
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT * FROM "bloodformat" WHERE "CaseId" = $1 AND "hospital_id" = $2 ORDER BY "ReportDt" DESC NULLS LAST LIMIT $3::integer OFFSET $4::integer`,
      caseId,
      session.hospitalId,
      limit,
      (page - 1) * limit
    )
    return NextResponse.json({ success: true, data: rows })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/bloodformat/case',
      status: 500,
      message: e instanceof Error ? e.message : 'bloodformat read failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to load blood reports' }, { status: 500 })
  }
}
