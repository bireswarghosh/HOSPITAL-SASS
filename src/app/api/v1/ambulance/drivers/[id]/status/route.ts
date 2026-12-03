import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

const VALID_STATUSES = new Set(['available', 'on_duty', 'off_duty'])

/**
 * `PUT /api/v1/ambulance/drivers/{id}/status` — update driver availability
 * status (`available` | `on_duty` | `off_duty`), scoped to `hospital_id`.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid driver ID' }, { status: 400 })
  }
  try {
    const body = (await request.json()) as { status?: unknown }
    const status = typeof body.status === 'string' ? body.status.trim() : ''
    if (!VALID_STATUSES.has(status)) {
      return NextResponse.json({ success: false, message: 'Invalid status value' }, { status: 400 })
    }

    const affected = await prisma.$executeRaw`
      UPDATE appointment_booking_app_ambulance_drivers
         SET status = ${status}, "updatedAt" = NOW()
       WHERE id = ${id} AND is_active = 1 AND hospital_id = ${session.hospitalId}
    `
    if (affected === 0) {
      return NextResponse.json({ success: false, message: 'Driver not found' }, { status: 404 })
    }
    return NextResponse.json({
      success: true,
      message: `Driver status changed to ${status}`,
    })
  } catch (err) {
    console.error('Update driver status error:', err)
    return NextResponse.json({ success: false, message: 'Failed to update status' }, { status: 500 })
  }
}
