import { NextResponse, type NextRequest } from 'next/server'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { streamAppointmentVideoEvents } from '@/lib/video-sse'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/patient/appointments/[id]/video/events` - SSE stream of live call status transitions for the patient. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getPatientSession()
  if (!session) return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  const hospitalId = await resolvePatientHospital(session)
  if (!hospitalId) return NextResponse.json({ success: false, message: 'Hospital not resolved' }, { status: 400 })
  const lastId = Number(request.headers.get('last-event-id') || request.nextUrl.searchParams.get('after_id') || 0) || 0
  return streamAppointmentVideoEvents({
    appointmentId,
    hospitalId,
    userId: session.patientId,
    role: 'patient',
    signal: request.signal,
    lastEventId: lastId,
  })
}
