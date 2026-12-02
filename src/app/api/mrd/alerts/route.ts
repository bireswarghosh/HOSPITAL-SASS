import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getMrdAccess } from '@/lib/mrd/access'
import { runMrdExpiryAlerts } from '@/lib/mrd/alerts'

export const dynamic = 'force-dynamic'

/** GET /api/mrd/alerts — expiry and compliance alerts for the hospital. */
export async function GET(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const includeAcknowledged = request.nextUrl.searchParams.get('all') === '1'
  const alerts = await prisma.mrd_alert.findMany({
    where: { hospital_id: access.hospitalId, ...(includeAcknowledged ? {} : { acknowledged_at: null }) },
    orderBy: [{ acknowledged_at: 'asc' }, { due_at: 'asc' }, { id: 'desc' }],
    take: 200,
  })
  return NextResponse.json({ success: true, data: alerts }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/mrd/alerts — refresh expiry alerts now. */
export async function POST() {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const result = await runMrdExpiryAlerts(access.hospitalId)
  return NextResponse.json({ success: true, message: `${result.created} new alert(s)`, data: result })
}

/** PUT /api/mrd/alerts — acknowledge one alert or all open alerts. */
export async function PUT(request: NextRequest) {
  const access = await getMrdAccess()
  if (!access) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({})) as { id?: unknown; all?: unknown }
  if (body.all === true) {
    const result = await prisma.mrd_alert.updateMany({
      where: { hospital_id: access.hospitalId, acknowledged_at: null },
      data: { acknowledged_at: new Date(), acknowledged_by: access.userId },
    })
    return NextResponse.json({ success: true, message: `${result.count} alert(s) acknowledged` })
  }
  const id = Number(body.id)
  if (!Number.isInteger(id)) return NextResponse.json({ success: false, message: 'Invalid alert id' }, { status: 400 })
  await prisma.mrd_alert.updateMany({
    where: { id, hospital_id: access.hospitalId },
    data: { acknowledged_at: new Date(), acknowledged_by: access.userId },
  })
  return NextResponse.json({ success: true, message: 'Alert acknowledged' })
}
