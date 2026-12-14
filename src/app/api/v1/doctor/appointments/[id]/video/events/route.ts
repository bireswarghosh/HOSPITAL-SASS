import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import { streamAppointmentVideoEvents } from '@/lib/video-sse'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/doctor/appointments/[id]/video/events` - SSE stream of live call status transitions. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  const lastId = Number(request.headers.get('last-event-id') || request.nextUrl.searchParams.get('after_id') || 0) || 0
  return streamAppointmentVideoEvents({
    appointmentId,
    hospitalId: auth.hospitalId,
    userId: auth.doctorId,
    role: 'doctor',
    signal: request.signal,
    lastEventId: lastId,
  })
}
