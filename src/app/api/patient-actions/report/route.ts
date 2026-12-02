import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_ROWS = 2000

/**
 * `GET /api/patient-actions/report?date_from=&date_to=` — unbounded (capped)
 * row set for the client-side PDF, mirroring the legacy report endpoint.
 * Without dates it returns the latest rows up to the cap.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const sp = request.nextUrl.searchParams
    const from = sp.get('date_from') ?? ''
    const to = sp.get('date_to') ?? ''
    if ((from && !DATE_RE.test(from)) || (to && !DATE_RE.test(to))) {
      return NextResponse.json({ success: false, message: 'Dates must be YYYY-MM-DD' }, { status: 400 })
    }
    const rows = await prisma.patient_actions.findMany({
      where: {
        hospital_id: session.hospitalId,
        ...(from || to
          ? {
              created_at: {
                ...(from ? { gte: new Date(`${from}T00:00:00`) } : {}),
                ...(to ? { lte: new Date(`${to}T23:59:59.999`) } : {}),
              },
            }
          : {}),
      },
      orderBy: { admin_action_no: 'desc' },
      take: MAX_ROWS,
    })
    return NextResponse.json({ success: true, data: rows })
  } catch (e) {
    await logApiError({
      method: 'GET',
      path: '/api/patient-actions/report',
      status: 500,
      message: e instanceof Error ? e.message : 'Patient actions report failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to load report' }, { status: 500 })
  }
}
