import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireDoctor } from '@/lib/doctor-auth'
import { endDoctorVideoSession } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/** `POST /api/v1/doctor/appointments/[id]/video/end` - doctor ends the consultation, computes duration, updates usage, and marks completed. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  const body = (await request.json().catch(() => ({}))) as { reason?: unknown; mark_appointment_completed?: unknown }
  const reason = typeof body.reason === 'string' ? body.reason : undefined
  try {
    const ended = await endDoctorVideoSession({
      appointmentId,
      hospitalId: auth.hospitalId,
      doctorId: auth.doctorId,
      reason,
    })
    if (body.mark_appointment_completed !== false) {
      await prisma.appointment_booking_app_appointments.updateMany({
        where: { id: appointmentId, doctor_id: auth.doctorId, hospital_id: auth.hospitalId },
        data: { status: 'completed' },
      })
    }
    return NextResponse.json({
      success: true,
      message: 'Video consultation completed',
      data: {
        appointment_id: appointmentId,
        session_id: ended.session_id,
        video_status: ended.status,
        duration_seconds: ended.duration_seconds,
        ended_at: ended.ended_at,
      },
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Could not end consultation' },
      { status: 400 }
    )
  }
}
