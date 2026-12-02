import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/** `cancel_reason` is a `VarChar(500)`. Legacy never bounded it. */
const MAX_REASON = 500

/**
 * Port of legacy `PUT /api/v1/appointments/:id/cancel`
 * (snapshots/legacy_backend/routes/appointment.router.js).
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy had no auth, so any caller could cancel any appointment. This one
 *    requires a session and checks the appointment belongs to the session's
 *    hospital.
 * 2. Legacy passed the reason straight into a parameterised UPDATE with no
 *    length check, so a reason over 500 characters raised a driver error and
 *    surfaced as a 500 "Failed to cancel appointment". It is bounded here.
 * 3. The page additionally requires 10 characters before it will call this.
 *    That rule was client-side in legacy too, so it is left there; the server
 *    only enforces what the column can actually hold.
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { id } = await params
  const appointmentId = parseInt(id, 10)
  if (Number.isNaN(appointmentId)) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as { reason?: unknown } | null
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : ''
  if (reason === '') {
    return NextResponse.json({ success: false, message: 'Cancellation reason is required' }, { status: 400 })
  }
  if (reason.length > MAX_REASON) {
    return NextResponse.json(
      { success: false, message: `Cancellation reason must be at most ${MAX_REASON} characters` },
      { status: 400 }
    )
  }

  const existing = await prisma.appointment_booking_app_appointments.findFirst({
    where: { id: appointmentId, doctormaster: { hospital_id: tenant.hospitalId } },
    select: { id: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
  }

  const updated = await prisma.appointment_booking_app_appointments.update({
    where: { id: appointmentId },
    data: { status: 'cancelled', cancel_reason: reason },
    select: { id: true, status: true, cancel_reason: true },
  })

  return NextResponse.json({ success: true, message: 'Appointment cancelled with reason', data: updated })
}
