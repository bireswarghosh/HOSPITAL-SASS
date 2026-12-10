import { NextResponse, type NextRequest } from 'next/server'
import { getPatientSession, resolvePatientHospital } from '@/lib/patient-session'
import { registerUserDeviceToken } from '@/lib/push-notifications'

export const dynamic = 'force-dynamic'

/** `POST /api/v1/patient/devices/register` - register/refresh patient FCM push token and device id. */
export async function POST(request: NextRequest) {
  const session = await getPatientSession()
  if (!session) return NextResponse.json({ success: false, message: 'Not signed in' }, { status: 401 })
  const hospitalId = await resolvePatientHospital(session)
  if (!hospitalId) return NextResponse.json({ success: false, message: 'Hospital not resolved' }, { status: 400 })
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const fcmToken = typeof body?.fcm_token === 'string' ? body.fcm_token.trim() : ''
  const deviceId = typeof body?.device_id === 'string' ? body.device_id.trim() : ''
  if (!fcmToken || !deviceId) {
    return NextResponse.json({ success: false, message: 'device_id and fcm_token are required' }, { status: 400 })
  }
  await registerUserDeviceToken({
    hospitalId,
    userId: session.patientId,
    userRole: 'patient',
    deviceId,
    fcmToken,
    platform: typeof body?.platform === 'string' ? body.platform : null,
    appVersion: typeof body?.app_version === 'string' ? body.app_version : null,
  })
  return NextResponse.json({ success: true, message: 'Patient device registered', device_id: deviceId })
}
