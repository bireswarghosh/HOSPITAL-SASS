import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireDoctor } from '@/lib/doctor-auth'
import { startDoctorVideoSession } from '@/lib/video-service'

export const dynamic = 'force-dynamic'

/** `POST /api/v1/doctor/appointments/[id]/video/start` - starts the video consultation session & notifies the patient. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }

  try {
    const doc = await prisma.doctormaster.findUnique({
      where: { DoctorId: auth.doctorId },
      select: { Doctor: true },
    })
    const data = await startDoctorVideoSession({
      appointmentId,
      hospitalId: auth.hospitalId,
      doctorId: auth.doctorId,
      doctorName: doc?.Doctor ?? 'Doctor',
    })
    return NextResponse.json({ success: true, message: 'Video session started', data })
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Could not start video consultation'
    return NextResponse.json({ success: false, message: msg }, { status: 400 })
  }
}
