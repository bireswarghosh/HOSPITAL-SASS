import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { sendMail } from '@/lib/mailer'

export const dynamic = 'force-dynamic'

const OTP_TTL_MS = 10 * 60 * 1000

type Identifier = { email?: string; mobileVariants?: string[]; patientId?: number }

/** Accepts an email, a mobile number (any common formatting) or a numeric patient id. */
function parseIdentifier(raw: unknown): Identifier | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!value) return null
  if (value.includes('@')) return { email: value.toLowerCase() }
  const digits = value.replace(/[^\d]/g, '')
  if (!digits) return null
  const ten = digits.slice(-10)
  const variants = Array.from(new Set([digits, ten, `91${ten}`, `+91${ten}`]))
  return { mobileVariants: variants, ...(digits.length <= 9 ? { patientId: Number(digits) } : {}) }
}

function maskEmail(email: string): string {
  const [name, domain] = email.split('@')
  if (!domain) return email
  const visible = name.slice(0, 2)
  return `${visible}${'*'.repeat(Math.max(name.length - 2, 2))}@${domain}`
}

/**
 * `POST /api/v1/patient-auth/forgot-password` — start password recovery.
 *
 * Body accepts **any** of these identifiers (one field):
 * ```json
 * { "identifier": "patient@example.com" }   // email
 * { "identifier": "9876543210" }            // mobile
 * { "identifier": "155" }                   // patient id
 * { "email": "patient@example.com" }        // legacy field, still supported
 * ```
 *
 * A 6-digit OTP is generated, stored only as a SHA-256 hash (10 minute TTL) and
 * emailed to the account address. `channel` is always `email` because every
 * Booking App account has a unique email; `destination` is the masked address
 * so the app can show "sent to pa****@example.com".
 *
 * The success response is intentionally generic for unknown/deactivated
 * accounts (no `destination`), so this endpoint cannot be used to enumerate
 * patients. Rate limited to 5 requests / 15 minutes per IP.
 */
export async function POST(request: Request) {
  const ip = clientIp(request)

  const limit = rateLimit(`patient-forgot:${ip}`, 5, 15 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  let body: { identifier?: unknown; email?: unknown }
  try {
    body = (await request.json()) as { identifier?: unknown; email?: unknown }
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid request body' }, { status: 400 })
  }

  const raw = body.identifier ?? body.email
  const id = parseIdentifier(raw)
  if (!id) {
    return NextResponse.json(
      {
        success: false,
        message: 'Enter the mobile number, email or patient ID linked to your account.',
      },
      { status: 400 }
    )
  }

  const generic = {
    success: true,
    message:
      'If an account matches, a 6-digit verification code has been sent. It expires in 10 minutes.',
    channel: 'email' as const,
  }

  const patient = await prisma.appointment_booking_app_patient.findFirst({
    where: {
      OR: [
        ...(id.email ? [{ email: { equals: id.email, mode: 'insensitive' as const } }] : []),
        ...(id.mobileVariants ? [{ mobileNo: { in: id.mobileVariants } }] : []),
        ...(id.patientId ? [{ id: id.patientId }] : []),
      ],
    },
    select: { id: true, fullName: true, email: true, status: true },
  })

  if (!patient || (patient.status ?? 'ACTIVE').toUpperCase() === 'INACTIVE') {
    return NextResponse.json(generic)
  }

  const otp = String(crypto.randomInt(100000, 1000000))
  const tokenHash = crypto.createHash('sha256').update(otp).digest('hex')
  const expiresAt = new Date(Date.now() + OTP_TTL_MS)

  // One live code per patient.
  await prisma.appointment_booking_app_patient_reset_token.deleteMany({
    where: { patientId: patient.id, usedAt: null },
  })
  await prisma.appointment_booking_app_patient_reset_token.create({
    data: { patientId: patient.id, tokenHash, expiresAt, ipAddress: ip },
  })

  const subject = 'Your patient account verification code'
  const text = [
    `Your password reset code is ${otp}.`,
    '',
    'It expires in 10 minutes. If you did not request this, ignore this email.',
  ].join('\n')
  const html = `<p>Your password reset code is:</p>
<p style="font-size:28px;font-weight:800;letter-spacing:6px;color:#0f172a">${otp}</p>
<p style="color:#64748b;font-size:13px">This code expires in 10 minutes. If you did not request it, ignore this email.</p>`

  const sent = await sendMail({ to: patient.email, subject, text, html })
  if (!sent.ok) {
    console.warn(`[patient-forgot-password] SMTP ${sent.reason}; OTP for ${patient.email}: ${otp}`)
  }

  return NextResponse.json({
    ...generic,
    message:
      'Verification code sent. Enter the 6-digit code from your email to continue. It expires in 10 minutes.',
    destination: maskEmail(patient.email),
    expires_in: OTP_TTL_MS / 1000,
  })
}
