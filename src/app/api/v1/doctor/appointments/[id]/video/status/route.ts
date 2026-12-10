import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import { handleRoleVideoStatus } from '@/lib/video-handlers'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/doctor/appointments/[id]/video/status` - live call & participant joining status. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  return handleRoleVideoStatus({ appointmentId, hospitalId: auth.hospitalId, userId: auth.doctorId, role: 'doctor' })
}
