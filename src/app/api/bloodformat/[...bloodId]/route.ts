import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'
import { pickBloodFields } from '../route'

type Ctx = { params: Promise<{ bloodId: string[] }> }

/**
 * `PUT /api/bloodformat/[...bloodId]` — updates a blood report.
 * (Legacy: `PUT /bloodformat/:bloodId/:year`; BloodIds contain `/`, hence
 * the catch-all segment.)
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })

  const { bloodId: segments } = await params
  const bloodId = (segments ?? []).join('/')
  if (!bloodId) {
    return NextResponse.json({ success: false, message: 'Blood id is required' }, { status: 400 })
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const data = pickBloodFields(body)
  if (body?.ReportDt !== undefined && body?.ReportDt !== null && body?.ReportDt !== '') {
    const d = new Date(
      typeof body.ReportDt === 'string' && body.ReportDt.length === 10
        ? `${body.ReportDt}T00:00:00`
        : String(body.ReportDt)
    )
    if (Number.isNaN(d.getTime())) {
      return NextResponse.json({ success: false, message: 'Invalid ReportDt' }, { status: 400 })
    }
    data.ReportDt = d
  }
  try {
    const existing = await prisma.bloodformat.findFirst({
      where: { BloodId: bloodId, hospital_id: session.hospitalId },
      select: { BloodId: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Blood record not found' }, { status: 404 })
    }
    const updated = await prisma.bloodformat.updateMany({
      where: { BloodId: bloodId, hospital_id: session.hospitalId },
      data: data as Parameters<typeof prisma.bloodformat.update>[0]['data'],
    })
    if (updated.count === 0) {
      return NextResponse.json({ success: false, message: 'Blood record not found' }, { status: 404 })
    }
    const row = await prisma.bloodformat.findFirst({
      where: { BloodId: bloodId, hospital_id: session.hospitalId },
    })
    return NextResponse.json({ success: true, message: 'Blood record updated successfully', data: row })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'bloodformat update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update blood record' }, { status: 500 })
  }
}
