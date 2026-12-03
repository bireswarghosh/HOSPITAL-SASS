import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

const VALID_STATUSES = new Set(['pending', 'confirmed', 'processing', 'completed', 'cancelled'])

/**
 * `PUT /api/v1/diagnostic-bookings/{id}` — update status and/or payment
 * fields for a diagnostic booking, strictly scoped to `hospital_id`.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid booking id' }, { status: 400 })
  }

  try {
    const existing = await prisma.diagnostic_bookings.findFirst({
      where: { id, hospital_id: hospitalId },
      select: { id: true, status: true, advance_amount: true, due_amount: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Diagnostic booking not found' }, { status: 404 })
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const statusRaw = typeof body.status === 'string' ? body.status.trim().toLowerCase() : undefined
    if (statusRaw !== undefined && !VALID_STATUSES.has(statusRaw)) {
      return NextResponse.json({ success: false, message: 'Invalid status' }, { status: 400 })
    }

    const updated = await prisma.diagnostic_bookings.update({
      where: { id },
      data: {
        ...(statusRaw !== undefined ? { status: statusRaw } : {}),
        ...(body.advance_amount !== undefined && Number.isFinite(Number(body.advance_amount))
          ? { advance_amount: Number(body.advance_amount) }
          : {}),
        ...(body.due_amount !== undefined && Number.isFinite(Number(body.due_amount))
          ? { due_amount: Number(body.due_amount) }
          : {}),
      },
    })

    if (typeof body.payment_status === 'string' && body.payment_status.trim()) {
      const pStatus = body.payment_status.trim().slice(0, 30)
      await prisma.$executeRaw`
        UPDATE diagnostic_bookings SET payment_status = ${pStatus} WHERE id = ${id} AND hospital_id = ${hospitalId}
      `
    }

    return NextResponse.json({ success: true, booking: updated })
  } catch (err) {
    console.error('Update diagnostic booking error:', err)
    return NextResponse.json({ success: false, message: 'Failed to update diagnostic booking' }, { status: 500 })
  }
}

/**
 * `DELETE /api/v1/diagnostic-bookings/{id}` — remove a diagnostic booking
 * scoped to `hospital_id`.
 */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const id = Number((await params).id)
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid booking id' }, { status: 400 })
  }

  try {
    const existing = await prisma.diagnostic_bookings.findFirst({
      where: { id, hospital_id: hospitalId },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Diagnostic booking not found' }, { status: 404 })
    }
    await prisma.diagnostic_bookings.delete({ where: { id } })
    return NextResponse.json({ success: true, message: 'Booking deleted' })
  } catch (err) {
    console.error('Delete diagnostic booking error:', err)
    return NextResponse.json({ success: false, message: 'Failed to delete diagnostic booking' }, { status: 500 })
  }
}
