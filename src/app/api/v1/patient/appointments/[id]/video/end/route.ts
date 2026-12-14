import { NextResponse, type NextRequest } from 'next/server'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { endParticipantVideoSession } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/** `POST /api/v1/patient/appointments/[id]/video/end` - patient ends the active video consultation. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getPatientSession()
  if (!session) return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  const hospitalId = await resolvePatientHospital(session)
  if (!hospitalId) return NextResponse.json({ success: false, message: 'Hospital not resolved' }, { status: 400 })
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const reason = typeof body?.end_reason === 'string' ? body.end_reason : 'ended_by_patient'
  try {
    const ended = await endParticipantVideoSession({
      appointmentId,
      hospitalId,
      userId: session.patientId,
      role: 'patient',
      reason,
    })
    return NextResponse.json({
      success: true,
      message: 'Video consultation completed',
      data: {
        appointment_id: appointmentId,
        session_id: ended?.session_id,
        video_status: ended?.status ?? 'completed',
        duration_seconds: ended?.duration_seconds ?? 0,
        ended_at: ended?.ended_at ? new Date(ended.ended_at).toISOString() : new Date().toISOString(),
      },
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Could not end video consultation' },
      { status: 400 }
    )
  }
}
