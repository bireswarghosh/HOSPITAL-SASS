import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession } from '@/lib/patient-session'
import { ensureMeetingForAppointment, patientMeetingPayload } from '@/lib/video-meetings'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/v1/patient/appointments/:id/meeting`
 *
 * Returns the patient's join payload, creating it automatically with the
 * hospital's provider chain if it does not exist yet. The appointment is
 * checked against the signed-in patient, so one patient can never join
 * another patient's consultation.
 */

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getPatientSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  }

  const { id } = await context.params
  const appointmentId = Number(id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment' }, { status: 400 })
  }

  const appointment = await prisma.appointment_booking_app_appointments.findFirst({
    where: { id: appointmentId, patient_id: session.patientId },
    select: { id: true, hospital_id: true, status: true },
  })
  if (!appointment) {
    return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
  }

  const blocked = ['cancelled', 'canceled', 'rejected'].includes(
    String(appointment.status ?? '').toLowerCase()
  )
  if (blocked) {
    return NextResponse.json(
      { success: false, message: 'This appointment is no longer active' },
      { status: 400 }
    )
  }

  if (!appointment.hospital_id) {
    return NextResponse.json(
      { success: false, message: 'This appointment is not linked to a hospital' },
      { status: 503 }
    )
  }

  const result = await ensureMeetingForAppointment(appointment.id, appointment.hospital_id)
  if (!result.ok || !result.payload) {
    return NextResponse.json(
      {
        success: false,
        message: result.error ?? 'A video link could not be created right now',
        tried: result.tried,
      },
      { status: 503 }
    )
  }

  return NextResponse.json({ success: true, meeting: patientMeetingPayload(result.payload) })
}
