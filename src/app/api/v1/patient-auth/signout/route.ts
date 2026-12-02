import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { PATIENT_COOKIE_NAME, getPatientSession } from '@/lib/patient-session'
import {
  revokeAllRefreshTokens,
  revokeDeviceRefreshTokens,
  revokeRefreshToken,
} from '@/lib/patient-tokens'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/v1/patient-auth/signout` — end a Booking App session.
 *
 * Three scopes, chosen by the body:
 *
 * | Body | Effect |
 * |---|---|
 * | `{ "refresh_token": "..." }` | revoke that one token (this session) |
 * | `{ "all_devices": true }` | revoke every refresh token for the signed-in patient |
 * | `{ "device_id": "..." }` | revoke this device's tokens and unregister it |
 *
 * `all_devices` / `device_id` need a valid Bearer access token (or the portal
 * cookie); `refresh_token` alone is enough for a normal sign-out. The
 * `patient_session` cookie is always cleared.
 *
 * The response says exactly what was revoked:
 * `{ success, message, scope: "token" | "device" | "all_devices" | "session" }`.
 * Idempotent — unknown or already-revoked tokens still return 200.
 */
export async function POST(request: NextRequest) {
  let body: { refresh_token?: unknown; all_devices?: unknown; device_id?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    // Sign-out with no body is valid: it just clears the cookie.
  }

  const refreshToken = typeof body.refresh_token === 'string' ? body.refresh_token.trim() : ''
  const deviceId = typeof body.device_id === 'string' ? body.device_id.trim() : ''
  const allDevices = body.all_devices === true

  let scope: 'token' | 'device' | 'all_devices' | 'session' = 'session'

  try {
    if (refreshToken) {
      await revokeRefreshToken(refreshToken)
      scope = 'token'
    }

    if (allDevices || deviceId) {
      const session = await getPatientSession()
      if (!session) {
        return NextResponse.json(
          {
            success: false,
            message: 'Sign in with a Bearer token to sign out other devices.',
          },
          { status: 401 }
        )
      }
      if (allDevices) {
        await revokeAllRefreshTokens(session.patientId)
        await prisma.appointment_booking_app_patient_device.deleteMany({
          where: { patientId: session.patientId },
        })
        scope = 'all_devices'
      } else {
        await revokeDeviceRefreshTokens(session.patientId, deviceId)
        await prisma.appointment_booking_app_patient_device.deleteMany({
          where: { patientId: session.patientId, deviceId: deviceId.slice(0, 120) },
        })
        scope = 'device'
      }
    }
  } catch {
    // Never block a sign-out on the revocation write.
  }

  const message =
    scope === 'all_devices'
      ? 'Signed out of all devices.'
      : scope === 'device'
        ? 'Signed out of this device.'
        : 'Signed out.'

  const response = NextResponse.json({ success: true, message, scope })
  response.cookies.set({
    name: PATIENT_COOKIE_NAME,
    value: '',
    path: '/',
    maxAge: 0,
  })
  return response
}
