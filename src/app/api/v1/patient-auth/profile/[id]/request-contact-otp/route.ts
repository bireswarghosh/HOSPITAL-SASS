import { NextResponse, type NextRequest } from 'next/server'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { sendMail } from '@/lib/mailer'
import { fetchFullPatientProfile, readPatientAuthSession } from '@/lib/patient-profile'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

const OTP_TTL_MS = 10 * 60 * 1000

/**
 * `POST /api/v1/patient-auth/profile/{id}/request-contact-otp`
 * Sends a 6-digit OTP to verify a pending `email` or `mobile` change.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const patientId = Number(id)
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ success: false, message: 'Invalid patient ID' }, { status: 400 })
  }

  const ip = clientIp(request)
  const limit = rateLimit(`patient-contact-otp:${patientId}:${ip}`, 5, 15 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many OTP requests. Try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  const session = await readPatientAuthSession(request)
  if (session && session.patientId !== patientId) {
    return NextResponse.json({ success: false, message: 'Forbidden' }, { status: 403 })
  }

  const existing = await fetchFullPatientProfile(patientId)
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Patient not found' }, { status: 404 })
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const type = String(body.type ?? '').trim().toLowerCase()
  const value = String(body.value ?? '').trim()

  if (type !== 'email' && type !== 'mobile') {
    return NextResponse.json(
      { success: false, message: 'type must be "email" or "mobile"' },
      { status: 400 }
    )
  }

  if (type === 'email') {
    const cleanEmail = value.toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ success: false, message: 'Invalid email address' }, { status: 400 })
    }
    const taken = await prisma.appointment_booking_app_patient.findFirst({
      where: { email: { equals: cleanEmail, mode: 'insensitive' }, id: { not: patientId } },
      select: { id: true },
    })
    if (taken) {
      return NextResponse.json({ success: false, message: 'Email already registered' }, { status: 409 })
    }
  } else {
    const digits = value.replace(/[^\d]/g, '')
    if (digits.length < 6 || digits.length > 15) {
      return NextResponse.json({ success: false, message: 'Invalid mobile number' }, { status: 400 })
    }
  }

  const otp = String(crypto.randomInt(100000, 1000000))
  const tokenHash = crypto.createHash('sha256').update(otp).digest('hex')
  const expiresAt = new Date(Date.now() + OTP_TTL_MS)

  await prisma.appointment_booking_app_patient_reset_token.create({
    data: {
      patientId,
      tokenHash,
      expiresAt,
      ipAddress: ip.slice(0, 50),
    },
  })

  const targetEmail = type === 'email' ? value.toLowerCase() : existing.email
  await sendMail({
    to: targetEmail,
    subject: 'Verify your contact update — Verification Code',
    text: `Your 6-digit verification code to update your ${type} is: ${otp}\nThis code expires in 10 minutes.`,
    html: `<p>Your 6-digit verification code to update your <strong>${type}</strong> is:</p><h2 style="letter-spacing:4px;">${otp}</h2><p>This code expires in 10 minutes.</p>`,
  }).catch((err) => console.error('contact otp mail warning:', err))

  return NextResponse.json({
    success: true,
    message: `Verification OTP sent to ${targetEmail}`,
    channel: 'email',
    expires_in: 600,
  })
}
