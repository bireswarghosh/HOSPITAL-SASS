import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import { cancelDoctorVideoSession } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/** `POST /api/v1/doctor/appointments/[id]/video/cancel` - doctor cancels an outgoing video call before completion. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const reason = typeof body?.reason === 'string' ? body.reason : 'cancelled_by_doctor'
  try {
    const cancelled = await cancelDoctorVideoSession({
      appointmentId,
      hospitalId: auth.hospitalId,
      doctorId: auth.doctorId,
      reason,
    })
    return NextResponse.json({
      success: true,
      message: 'Video call cancelled',
      data: {
        appointment_id: appointmentId,
        session_id: cancelled?.session_id,
        video_status: cancelled?.status ?? 'cancelled',
      },
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Could not cancel video call' },
      { status: 400 }
    )
  }
}
