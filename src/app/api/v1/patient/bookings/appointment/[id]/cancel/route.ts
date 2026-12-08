import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { createHospitalNotification } from '@/lib/hospital-notifications'

export const dynamic = 'force-dynamic'

/**
 * `PUT /api/v1/patient/bookings/appointment/[id]/cancel` - the signed-in
 * patient cancels their own appointment.
 */
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const { id } = await context.params
  const appointmentId = Number(id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }

  let body: { cancel_reason?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    // optional body
  }
  const cancelReason =
    typeof body.cancel_reason === 'string' && body.cancel_reason.trim()
      ? body.cancel_reason.trim().slice(0, 255)
      : 'Cancelled by patient'

  try {
    const existing = await prisma.appointment_booking_app_appointments.findFirst({
      where: { id: appointmentId, patient_id: session.patientId },
      select: { id: true, status: true, hospital_id: true },
    })
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
    }
    if (String(existing.status ?? '').toLowerCase() === 'completed') {
      return NextResponse.json({ success: false, message: 'Completed appointment cannot be cancelled' }, { status: 409 })
    }

    const updated = await prisma.appointment_booking_app_appointments.update({
      where: { id: appointmentId },
      data: { status: 'cancelled', cancel_reason: cancelReason },
      select: { id: true, status: true, cancel_reason: true, hospital_id: true },
    })

    await createHospitalNotification({
      hospitalId: existing.hospital_id,
      category: 'appointment',
      title: '❌ Appointment Cancelled',
      description: `Patient #${session.patientId} cancelled appointment #${appointmentId}: ${cancelReason}`,
      bookingId: appointmentId,
      redirectLink: '/doctor-wise-appointments',
    })

    return NextResponse.json({
      success: true,
      message: 'Appointment cancelled successfully',
      appointment: updated,
    })
  } catch (e) {
    console.error('patient cancel appointment error:', e)
    return NextResponse.json({ success: false, message: 'Could not cancel appointment' }, { status: 500 })
  }
}
