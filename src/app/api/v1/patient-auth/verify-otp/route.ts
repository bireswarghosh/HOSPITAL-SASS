import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { clientIp, rateLimit } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const RESET_TOKEN_TTL_MS = 10 * 60 * 1000

function parseIdentifier(raw: unknown): { email?: string; mobileVariants?: string[]; patientId?: number } | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!value) return null
  if (value.includes('@')) return { email: value.toLowerCase() }
  const digits = value.replace(/[^\d]/g, '')
  if (!digits) return null
  const ten = digits.slice(-10)
  return {
    mobileVariants: Array.from(new Set([digits, ten, `91${ten}`, `+91${ten}`])),
    ...(digits.length <= 9 ? { patientId: Number(digits) } : {}),
  }
}

/**
 * `POST /api/v1/patient-auth/verify-otp` — exchange the emailed 6-digit code for
 * a short-lived reset token.
 *
 * Body: `{ "identifier": "<email | mobile | patient id>", "otp": "123456" }`
 * (`email` is still accepted as an alias for `identifier`).
 *
 * The code is looked up by its SHA-256 hash for that patient, must be unused and
 * within its 10-minute window. On success it is marked used and a fresh 32-byte
 * reset token (hashed at rest) is issued, which
 * `POST /api/v1/patient-auth/reset-password` accepts as `reset_token`.
 *
 * Responses:
 * - 200 `{ success, message, reset_token, expires_in }`
 * - 400 invalid/expired code, 429 rate limited.
 */
export async function POST(request: Request) {
  const ip = clientIp(request)
  const limit = rateLimit(`patient-verify-otp:${ip}`, 10, 15 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  let body: { identifier?: unknown; email?: unknown; otp?: unknown }
  try {
    body = (await request.json()) as { identifier?: unknown; email?: unknown; otp?: unknown }
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid request body' }, { status: 400 })
  }

  const identifier = parseIdentifier(body.identifier ?? body.email)
  const otp = typeof body.otp === 'string' ? body.otp.replace(/\s/g, '') : ''
  if (!identifier) {
    return NextResponse.json(
      { success: false, message: 'Enter the mobile number, email or patient ID linked to your account.' },
      { status: 400 }
    )
  }
  if (!/^\d{6}$/.test(otp)) {
    return NextResponse.json(
      { success: false, message: 'Enter the 6-digit verification code.' },
      { status: 400 }
    )
  }

  const patient = await prisma.appointment_booking_app_patient.findFirst({
    where: {
      OR: [
        ...(identifier.email ? [{ email: { equals: identifier.email, mode: 'insensitive' as const } }] : []),
        ...(identifier.mobileVariants ? [{ mobileNo: { in: identifier.mobileVariants } }] : []),
        ...(identifier.patientId ? [{ id: identifier.patientId }] : []),
      ],
    },
    select: { id: true, status: true },
  })
  if (!patient || (patient.status ?? 'ACTIVE').toUpperCase() === 'INACTIVE') {
    return NextResponse.json(
      { success: false, message: 'Invalid or expired verification code.' },
      { status: 400 }
    )
  }

  const otpHash = crypto.createHash('sha256').update(otp).digest('hex')
  const now = new Date()
  const row = await prisma.appointment_booking_app_patient_reset_token.findFirst({
    where: { patientId: patient.id, tokenHash: otpHash, usedAt: null, expiresAt: { gt: now } },
    select: { id: true },
  })
  if (!row) {
    return NextResponse.json(
      { success: false, message: 'Invalid or expired verification code.' },
      { status: 400 }
    )
  }

  const claim = await prisma.appointment_booking_app_patient_reset_token.updateMany({
    where: { id: row.id, usedAt: null },
    data: { usedAt: now },
  })
  if (claim.count === 0) {
    return NextResponse.json(
      { success: false, message: 'That code was already used. Request a new one.' },
      { status: 400 }
    )
  }

  const resetToken = crypto.randomBytes(32).toString('hex')
  await prisma.appointment_booking_app_patient_reset_token.create({
    data: {
      patientId: patient.id,
      tokenHash: crypto.createHash('sha256').update(resetToken).digest('hex'),
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      ipAddress: ip,
    },
  })

  return NextResponse.json({
    success: true,
    message: 'Code verified. Set your new password within 10 minutes.',
    reset_token: resetToken,
    token: resetToken,
    expires_in: RESET_TOKEN_TTL_MS / 1000,
  })
}
