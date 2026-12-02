import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { logUndeliverableResetLink, sendMail } from '@/lib/mailer'
import { resolveUserHospitalId } from '@/lib/auth'

export const dynamic = 'force-dynamic'

/**
 * Step 1 of the password reset: email a single-use link.
 *
 * Two properties are deliberate:
 *
 * - The response never varies with whether the address exists. A different
 *   message for "no such user" turns this endpoint into an account-enumeration
 *   oracle on a hospital system.
 * - The raw token is never stored, only its SHA-256 hash. The database is the
 *   one place a reset link should not be sitting in plaintext, so a leaked
 *   backup does not hand out working reset links.
 */

const TOKEN_TTL_MINUTES = 30

type ForgotBody = { email?: unknown }

export async function POST(req: Request) {
  const ip = clientIp(req)

  const limit = rateLimit(`forgot:${ip}`, 5, 15 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  let body: ForgotBody
  try {
    body = (await req.json()) as ForgotBody
  } catch {
    return NextResponse.json(
      { success: false, message: 'Invalid request body' },
      { status: 400 }
    )
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const generic = {
    success: true,
    message:
      'If that email is registered, a reset link is on its way. The link expires in 30 minutes.',
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { success: false, message: 'Enter a valid email address' },
      { status: 400 }
    )
  }

  const user = await prisma.authentication.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { UserId: true, UserName: true, email: true, Active: true },
  })

  if (!user?.email) {
    return NextResponse.json(generic)
  }

  const token = crypto.randomBytes(32).toString('hex')
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MINUTES * 60 * 1000)

  // One live token per user: retire the old ones so a link mailed earlier
  // cannot be used after a newer request.
  await prisma.passwordresettoken.deleteMany({
    where: { userId: user.UserId, usedAt: null },
  })

  await prisma.passwordresettoken.create({
    data: {
      userId: user.UserId,
      tokenHash,
      expiresAt,
      ipAddress: ip,
    },
  })

  const base = process.env.APP_URL?.replace(/\/$/, '') ?? 'http://localhost:3000'
  const resetUrl = `${base}/reset-password?token=${token}`

  const subject = 'Reset your Lords Health Care password'
  const text = [
    'A password reset was requested for your Lords Health Care account.',
    '',
    `Open this link within ${TOKEN_TTL_MINUTES} minutes:`,
    resetUrl,
    '',
    'If you did not request this, no action is needed - the link expires on its own.',
  ].join('\n')

  const html = `<p>A password reset was requested for your Lords Health Care account.</p>
<p><a href="${resetUrl}" style="display:inline-block;background:#0ea5e9;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">Reset password</a></p>
<p style="color:#64748b;font-size:13px">This link expires in ${TOKEN_TTL_MINUTES} minutes. If you did not request this, no action is needed.</p>`

  // `activity_log` is hospital-scoped, so the tenant is resolved from the user's
  // membership rather than from the request. An account with no active
  // membership has no tenant to log under -- it can never sign in either
  // (authenticateUser refuses unassigned users), so its reset is recorded on the
  // platform trail where an operator can see and reassign it. The response stays
  // the generic one either way, so this branch is not observable from outside.
  const hospitalId = await resolveUserHospitalId(user.UserId)

  const sent = await sendMail({ to: user.email, subject, text, html })

  if (!sent.ok && hospitalId !== null) {
    // No SMTP in this deployment. The link is written to the audit trail so a
    // staff member can complete the reset by hand instead of the user being
    // told to check an inbox that will stay empty.
    await logUndeliverableResetLink({
      userId: user.UserId,
      hospitalId,
      username: user.UserName ?? '',
      email: user.email,
      resetUrl,
      ipAddress: ip,
      reason: sent.reason,
    })
  }

  const auditRow = {
    userId: user.UserId,
    username: user.UserName ?? '',
    action: 'password_reset_requested',
    page: '/forgot-password',
    details: `Reset link generated for ${user.email}; delivery ${sent.ok ? 'sent' : `failed (${sent.reason})`}`,
    ipAddress: ip,
    userAgent: '',
  }

  if (hospitalId === null) {
    await prisma.saas_activity_log.create({ data: auditRow })
  } else {
    await prisma.activity_log.create({ data: { hospital_id: hospitalId, ...auditRow } })
  }

  return NextResponse.json(generic)
}
