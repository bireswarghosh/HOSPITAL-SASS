import { NextResponse, type NextRequest } from 'next/server'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { handleRoleVideoHistory } from '@/lib/video-handlers'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/patient/video-history` - video call session history for the signed-in patient. */
export async function GET(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  const hospitalId = await resolvePatientHospital(session)
  if (!hospitalId) return NextResponse.json({ success: false, message: 'Hospital not resolved' }, { status: 400 })
  const limit = Number(request.nextUrl.searchParams.get('limit') ?? 50)
  return handleRoleVideoHistory({ hospitalId, userId: session.patientId, role: 'patient', limit })
}
