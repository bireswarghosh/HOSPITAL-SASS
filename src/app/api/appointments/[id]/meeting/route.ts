import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'
import { doctorMeetingPayload, ensureMeetingForAppointment } from '@/lib/video-meetings'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/appointments/:id/meeting`
 *
 * Hospital staff/doctor door for a video consultation. Creates the meeting
 * automatically if it does not exist yet and returns the join payload. The
 * appointment is verified against the signed-in hospital before a room is
 * issued, so one tenant can never open another hospital's consultation.
 */
export async function POST(
  _request: Request,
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

  const appointment = await prisma.appointment_booking_app_appointments.findFirst({
    where: { id: appointmentId, hospital_id: tenant.hospitalId },
    select: { id: true, appointment_type: true, status: true },
  })
  if (!appointment) {
    return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
  }

  const type = (appointment.appointment_type ?? '').toLowerCase()
  if (!type.includes('video') && !type.includes('online')) {
    return NextResponse.json(
      { success: false, message: 'This is not a video consultation' },
      { status: 400 }
    )
  }
  if (['cancelled', 'canceled', 'rejected'].includes(String(appointment.status ?? '').toLowerCase())) {
    return NextResponse.json(
      { success: false, message: 'This appointment is no longer active' },
      { status: 400 }
    )
  }

  const result = await ensureMeetingForAppointment(appointment.id, tenant.hospitalId)
  if (!result.ok || !result.payload) {
    return NextResponse.json(
      {
        success: false,
        message: result.error ?? 'A video room could not be created right now',
        tried: result.tried,
      },
      { status: 503 }
    )
  }

  return NextResponse.json({ success: true, meeting: doctorMeetingPayload(result.payload) })
}
