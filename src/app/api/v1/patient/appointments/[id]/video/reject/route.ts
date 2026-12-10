import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { handlePatientAcceptReject } from '@/lib/video-handlers'

export const dynamic = 'force-dynamic'

/** `POST /api/v1/patient/appointments/[id]/video/reject` - patient declines incoming video consultation call. */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getPatientSession()
  if (!session) return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  const me = await prisma.appointment_booking_app_patient.findUnique({
    where: { id: session.patientId },
    select: { fullName: true, hospital_id: true },
  })
  const hospitalId = await resolvePatientHospital(session, me?.hospital_id)
  if (!hospitalId) return NextResponse.json({ success: false, message: 'Hospital not resolved' }, { status: 400 })
  return handlePatientAcceptReject({
    appointmentId,
    hospitalId,
    patientId: session.patientId,
    patientName: me?.fullName ?? 'Patient',
    decision: 'reject',
  })
}
