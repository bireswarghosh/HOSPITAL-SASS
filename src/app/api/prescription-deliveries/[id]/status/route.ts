import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { logApiError } from '@/lib/api-log'

type Ctx = { params: Promise<{ id: string }> }

const STATUSES = ['pending', 'confirmed', 'delivered', 'cancelled'] as const

/** `PUT /api/prescription-deliveries/[id]/status` — status-only change. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const { id } = await params
  const deliveryId = Number(id)
  if (!Number.isInteger(deliveryId)) {
    return NextResponse.json({ success: false, message: 'Invalid delivery id' }, { status: 400 })
  }
  try {
    const body = (await request.json()) as Record<string, unknown>
    const status = typeof body.status === 'string' ? body.status.trim() : ''
    if (!STATUSES.includes(status as (typeof STATUSES)[number])) {
      return NextResponse.json({ success: false, message: 'Invalid status' }, { status: 400 })
    }
    const existing = await prisma.appointment_booking_app_prescription_delivery.findFirst({
      where: { id: deliveryId, hospital_id: session.hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Delivery not found' }, { status: 404 })
    }
    const delivery = await prisma.appointment_booking_app_prescription_delivery.update({
      where: { id: deliveryId },
      data: { status },
    })
    return NextResponse.json({ success: true, message: 'Status updated', delivery })
  } catch (e) {
    await logApiError({
      method: request.method,
      path: request.nextUrl.pathname,
      status: 500,
      message: e instanceof Error ? e.message : 'Status update failed',
    })
    return NextResponse.json({ success: false, message: 'Failed to update status' }, { status: 500 })
  }
}
