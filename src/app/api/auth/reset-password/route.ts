import { NextResponse } from 'next/server'
import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { resolveUserHospitalId } from '@/lib/auth'

export const dynamic = 'force-dynamic'

/**
 * Step 2 of the password reset: trade a valid token for a new password.
 *
 * The token is looked up by hash, and the row is claimed inside a transaction
 * that re-checks `usedAt` and `expiresAt`. Doing the check in the UPDATE
 * rather than after a SELECT means two simultaneous submissions of the same
 * link cannot both succeed - the second finds zero rows and is rejected.
 */

const MIN_PASSWORD = 8

type ResetBody = { token?: unknown; password?: unknown }

export async function POST(req: Request) {
  const ip = clientIp(req)

  const limit = rateLimit(`reset:${ip}`, 10, 15 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  let body: ResetBody
  try {
    body = (await req.json()) as ResetBody
  } catch {
    return NextResponse.json(
      { success: false, message: 'Invalid request body' },
      { status: 400 }
    )
  }

  const token = typeof body.token === 'string' ? body.token.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!token) {
    return NextResponse.json(
      { success: false, message: 'Reset link is invalid or has expired' },
      { status: 400 }
    )
  }
  if (password.length < MIN_PASSWORD) {
    return NextResponse.json(
      { success: false, message: `Password must be at least ${MIN_PASSWORD} characters` },
      { status: 400 }
    )
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
  const hashed = await bcrypt.hash(password, 10)
  const now = new Date()

  const user = await prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordresettoken.findMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
      take: 1,
    })
    const row = claimed[0]
    if (!row) return null

    // Claim by conditional update: if a competing request already set usedAt,
    // this matches nothing and we bail out instead of resetting twice.
    const claim = await tx.passwordresettoken.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: now },
    })
    if (claim.count === 0) return null

    await tx.authentication.update({
      where: { UserId: row.userId },
      data: { Password: hashed },
    })

    // Any other outstanding link for this account is now dead.
    await tx.passwordresettoken.deleteMany({
      where: { userId: row.userId, usedAt: null },
    })

    return tx.authentication.findUnique({
      where: { UserId: row.userId },
      select: { UserId: true, UserName: true },
    })
  })

  if (!user) {
    return NextResponse.json(
      { success: false, message: 'Reset link is invalid or has expired' },
      { status: 400 }
    )
  }

  // The token identifies the user, so the tenant comes from their membership
  // rather than from anything the request supplied. A user with no active
  // membership cannot sign in anyway, so the reset is recorded on the platform
  // trail instead of a hospital's.
  const hospitalId = await resolveUserHospitalId(user.UserId)

  const auditRow = {
    userId: user.UserId,
    username: user.UserName ?? '',
    action: 'password_reset_completed',
    page: '/reset-password',
    details: 'Password changed via emailed reset link',
    ipAddress: ip,
    userAgent: '',
  }

  if (hospitalId === null) {
    await prisma.saas_activity_log.create({ data: auditRow })
  } else {
    await prisma.activity_log.create({ data: { hospital_id: hospitalId, ...auditRow } })
  }

  return NextResponse.json({
    success: true,
    message: 'Password updated. You can sign in now.',
  })
}
