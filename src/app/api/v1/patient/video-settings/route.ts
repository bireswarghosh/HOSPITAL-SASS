import { NextResponse } from 'next/server'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { handleRoleVideoSettings } from '@/lib/video-handlers'

export const dynamic = 'force-dynamic'

/** `GET /api/v1/patient/video-settings` - effective hospital video consultation settings for the Patient App (no secrets). */
export async function GET() {
  const session = await getPatientSession()
  if (!session) return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  const hospitalId = await resolvePatientHospital(session)
  if (!hospitalId) return NextResponse.json({ success: false, message: 'Hospital not resolved' }, { status: 400 })
  return handleRoleVideoSettings(hospitalId)
}
