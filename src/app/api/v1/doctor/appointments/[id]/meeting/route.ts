import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireDoctor } from '@/lib/doctor-auth'
import { doctorMeetingPayload, ensureMeetingForAppointment } from '@/lib/video-meetings'

export const dynamic = 'force-dynamic'

/**
 * Doctor app join payload. The doctor joins the same Agora channel as the
 * patient (or the same Jitsi room) using the doctor UID/token.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth

  const { id } = await params
  const appointmentId = Number(id)
  if (!Number.isInteger(appointmentId)) {
    return NextResponse.json({ success: false, message: 'Invalid appointment' }, { status: 400 })
  }

  const appointment = await prisma.appointment_booking_app_appointments.findFirst({
    where: { id: appointmentId, doctor_id: auth.doctorId, hospital_id: auth.hospitalId },
    select: { id: true, appointment_type: true, status: true },
  })
  if (!appointment) {
    return NextResponse.json({ success: false, message: 'Appointment not found' }, { status: 404 })
  }
  const type = (appointment.appointment_type ?? '').toLowerCase()
  if (!type.includes('video') && !type.includes('online')) {
    return NextResponse.json({ success: false, message: 'Not a video appointment' }, { status: 400 })
  }
  if (['cancelled', 'rejected'].includes(String(appointment.status ?? '').toLowerCase())) {
    return NextResponse.json({ success: false, message: 'Appointment is not active' }, { status: 400 })
  }

  const result = await ensureMeetingForAppointment(appointment.id, auth.hospitalId)
  if (!result.ok || !result.payload) {
    return NextResponse.json(
      { success: false, message: result.error ?? 'Could not create video room' },
      { status: 503 }
    )
  }
  return NextResponse.json({ success: true, meeting: doctorMeetingPayload(result.payload) })
}
