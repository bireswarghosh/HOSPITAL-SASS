import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireDoctor } from '@/lib/doctor-auth'
import { handleRoleVideoJoinAction } from '@/lib/video-handlers'

export const dynamic = 'force-dynamic'

/** `POST /api/v1/doctor/appointments/[id]/video/token/refresh` - issues a fresh short-lived token for the active room. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  const doc = await prisma.doctormaster.findUnique({ where: { DoctorId: auth.doctorId }, select: { Doctor: true } })
  return handleRoleVideoJoinAction({
    appointmentId,
    hospitalId: auth.hospitalId,
    userId: auth.doctorId,
    userName: doc?.Doctor ?? 'Doctor',
    role: 'doctor',
    action: 'refresh',
  })
}
