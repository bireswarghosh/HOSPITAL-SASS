import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Port of legacy `PUT /api/v1/appointments/:id/status`
 * (snapshots/legacy_backend/routes/appointment.router.js).
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy validated the status and then interpolated it into an
 *    `$executeRaw` UPDATE. It also had no auth, so any caller could move any
 *    appointment to any state. This requires a session and checks the
 *    appointment belongs to the session's hospital first.
 * 2. `appointments.js` and `appointment.router.js` are two near-identical
 *    files, and only the router is mounted. They disagree on the allowed set:
 *    the dead one rejected 'completed', which is exactly what the page's
 *    Complete button sends. The mounted router accepts it.
 * 3. Legacy accepted the transition from any state, so a cancelled
 *    appointment could be accepted again. Kept: the page's action buttons
 *    already gate which transition is offered, and inventing a state machine
 *    here would silently change which buttons work.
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

  const body = (await request.json().catch(() => null)) as { status?: unknown } | null
  const status = typeof body?.status === 'string' ? body.status.trim().toLowerCase() : ''
  if (!['accepted', 'cancelled', 'completed'].includes(status)) {
    return NextResponse.json({ success: false, message: 'Invalid status' }, { status: 400 })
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
    data: { status },
    select: { id: true, status: true },
  })

  return NextResponse.json({ success: true, message: 'Status updated', data: updated })
}
