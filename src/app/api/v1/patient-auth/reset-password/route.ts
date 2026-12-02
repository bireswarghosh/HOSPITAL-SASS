import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { revokeAllRefreshTokens } from '@/lib/patient-tokens'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/v1/patient-auth/reset-password` - step 2 of Booking App patient
 * password recovery.
 *
 * Trade the single-use token from the reset email for a new password. The token
 * is looked up by its SHA-256 hash and claimed inside a transaction that
 * re-checks `usedAt` and `expiresAt`, so two simultaneous submissions of the
 * same link cannot both succeed. All other outstanding links for the patient are
 * deleted afterwards. Public route, no hospital session required.
 *
 * Request body: `{ "token": "<from email>", "password": "new-password" }`
 */
export async function POST(request: Request) {
  const ip = clientIp(request)

  const limit = rateLimit(`patient-reset:${ip}`, 10, 15 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  let body: { token?: unknown; reset_token?: unknown; password?: unknown }
  try {
    body = (await request.json()) as { token?: unknown; reset_token?: unknown; password?: unknown }
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid request body' }, { status: 400 })
  }

  const token =
    typeof body.reset_token === 'string'
      ? body.reset_token.trim()
      : typeof body.token === 'string'
        ? body.token.trim()
        : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!token) {
    return NextResponse.json(
      { success: false, message: 'Reset link is invalid or has expired' },
      { status: 400 }
    )
  }
  if (password.length < 4) {
    return NextResponse.json(
      { success: false, message: 'Password must be at least 4 characters' },
      { status: 400 }
    )
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  const now = new Date()

  const patient = await prisma.$transaction(async (tx) => {
    const claimed = await tx.appointment_booking_app_patient_reset_token.findMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
      take: 1,
    })
    const row = claimed[0]
    if (!row) return null

    // Claim by conditional update: if a competing request already set usedAt,
    // this matches nothing and we bail out instead of resetting twice.
    const claim = await tx.appointment_booking_app_patient_reset_token.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: now },
    })
    if (claim.count === 0) return null

    // Same bcrypt scheme as signup/signin. Writing the plaintext here would
    // leave a recoverable password in the table until the next sign-in.
    const updated = await tx.appointment_booking_app_patient.update({
      where: { id: row.patientId },
      data: { password: await bcrypt.hash(password, 10), updatedAt: now },
      select: { id: true, fullName: true, email: true },
    })

    await tx.appointment_booking_app_patient_reset_token.deleteMany({
      where: { patientId: row.patientId, usedAt: null },
    })

    return updated
  })

  if (!patient) {
    return NextResponse.json(
      { success: false, message: 'Reset link is invalid or has expired' },
      { status: 400 }
    )
  }

  // A password reset invalidates every existing session so a stolen device
  // cannot keep refreshing its way back in.
  await revokeAllRefreshTokens(patient.id).catch(() => {})

  return NextResponse.json({
    success: true,
    message:
      'Password updated successfully. All devices were signed out — sign in again with your new password.',
    patient,
  })
}
