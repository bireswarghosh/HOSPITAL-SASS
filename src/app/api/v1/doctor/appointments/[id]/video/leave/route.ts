import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import { handleRoleVideoLeave } from '@/lib/video-handlers'

export const dynamic = 'force-dynamic'

/** `POST /api/v1/doctor/appointments/[id]/video/leave` - doctor leaves call temporarily without completing consultation. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  return handleRoleVideoLeave({ appointmentId, hospitalId: auth.hospitalId, userId: auth.doctorId, role: 'doctor' })
}
