import { NextResponse, type NextRequest } from 'next/server'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { handleRoleVideoLeave } from '@/lib/video-handlers'

export const dynamic = 'force-dynamic'

/** `POST /api/v1/patient/appointments/[id]/video/leave` - patient temporarily leaves the call without completing consultation. */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getPatientSession()
  if (!session) return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  const appointmentId = Number((await params).id)
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid appointment id' }, { status: 400 })
  }
  const hospitalId = await resolvePatientHospital(session)
  if (!hospitalId) return NextResponse.json({ success: false, message: 'Hospital not resolved' }, { status: 400 })
  return handleRoleVideoLeave({ appointmentId, hospitalId, userId: session.patientId, role: 'patient' })
}
