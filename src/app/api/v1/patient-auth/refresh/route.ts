import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { encryptPatientSession } from '@/lib/patient-session'
import { rotateRefreshToken } from '@/lib/patient-tokens'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const ACCESS_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60 // 7 days for smooth app & Postman testing

/**
 * `POST /api/v1/patient-auth/refresh` — renew a Booking App session without a
 * password.
 *
 * Body: `{ "refresh_token": "...", "device_id": "optional" }`
 *
 * The refresh token is single-use: it is revoked and replaced on every call
 * (rotation), and a rotated/replayed token is rejected with 401. The new access
 * token keeps the patient's hospital (`hospital_code` scoping from sign-in), so
 * multitenancy survives renewal.
 *
 * Responses:
 * - 200 `{ access_token, refresh_token, token_type: "Bearer", expires_in,
 *   refresh_expires_in, patientId, hospitalId }`
 * - 400 missing token, 401 invalid/expired/replayed token.
 */
export async function POST(request: NextRequest) {
  let body: { refresh_token?: unknown; device_id?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: 'Invalid JSON body' }, { status: 400 })
  }

  const refreshToken = typeof body.refresh_token === 'string' ? body.refresh_token.trim() : ''
  if (!refreshToken) {
    return NextResponse.json({ message: 'refresh_token is required' }, { status: 400 })
  }

  const ipAddress = clientIp(request)
  const limit = rateLimit(`patient-refresh:${ipAddress}`, 60, 15 * 60_000)
  if (!limit.allowed) {
    return NextResponse.json(
      { message: 'Too many refresh attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  try {
    const rotated = await rotateRefreshToken(refreshToken, {
      ipAddress,
      deviceId: typeof body.device_id === 'string' ? body.device_id : null,
    })
    if (!rotated) {
      return NextResponse.json({ message: 'Invalid or expired refresh token' }, { status: 401 })
    }

    // Reject accounts deactivated after the token was issued.
    const patient = await prisma.appointment_booking_app_patient.findUnique({
      where: { id: rotated.patientId },
      select: { id: true, status: true, hospital_id: true },
    })
    if (!patient) {
      return NextResponse.json({ message: 'Invalid or expired refresh token' }, { status: 401 })
    }
    if ((patient.status ?? 'ACTIVE').toUpperCase() === 'INACTIVE') {
      return NextResponse.json({ message: 'Account is deactivated. Please contact support.' }, { status: 403 })
    }

    const accessToken = await encryptPatientSession(patient.id, {
      ...(rotated.hospitalId ?? patient.hospital_id
        ? { hospitalId: (rotated.hospitalId ?? patient.hospital_id) as number }
        : {}),
      expiresIn: `${ACCESS_TOKEN_TTL_SECONDS}s`,
    })

    return NextResponse.json({
      access_token: accessToken,
      token: accessToken,
      refresh_token: rotated.token,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_expires_in: rotated.expiresIn,
      patientId: patient.id,
      hospitalId: rotated.hospitalId ?? patient.hospital_id ?? null,
    })
  } catch {
    return NextResponse.json({ message: 'Server error' }, { status: 500 })
  }
}
