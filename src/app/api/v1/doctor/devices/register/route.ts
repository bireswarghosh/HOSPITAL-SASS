import { NextResponse, type NextRequest } from 'next/server'
import { requireDoctor } from '@/lib/doctor-auth'
import { registerUserDeviceToken } from '@/lib/push-notifications'

export const dynamic = 'force-dynamic'

/** `POST /api/v1/doctor/devices/register` - register/refresh doctor FCM token & device id. */
export async function POST(request: NextRequest) {
  const auth = await requireDoctor(request)
  if (auth instanceof NextResponse) return auth
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const fcmToken = typeof body?.fcm_token === 'string' ? body.fcm_token.trim() : ''
  const deviceId = typeof body?.device_id === 'string' ? body.device_id.trim() : ''
  if (!fcmToken || !deviceId) {
    return NextResponse.json({ success: false, message: 'device_id and fcm_token are required' }, { status: 400 })
  }
  await registerUserDeviceToken({
    hospitalId: auth.hospitalId,
    userId: auth.doctorId,
    userRole: 'doctor',
    deviceId,
    fcmToken,
    platform: typeof body?.platform === 'string' ? body.platform : null,
    appVersion: typeof body?.app_version === 'string' ? body.app_version : null,
  })
  return NextResponse.json({ success: true, message: 'Doctor device registered', device_id: deviceId })
}
