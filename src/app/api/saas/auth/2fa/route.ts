import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { findSuperAdminById, platformUserId } from '@/lib/superadmin'
import { verifyTempMfaToken, encryptSession } from '@/lib/session'
import {
  PLATFORM_HOSPITAL_ID,
  SESSION_SCOPE_SUPERADMIN,
} from '@/lib/session-scope'
import { verifyTotp } from '@/lib/totp'
import { prisma } from '@/lib/prisma'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { COOKIE_NAME } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/saas/auth/2fa` - completes a platform sign-in that needed a code.
 *
 * Refuses a hospital-scoped temp token, so the two 2FA flows cannot be crossed
 * over. Re-reads the account rather than trusting the token's contents, and
 * re-checks `status` so an operator disabled while fetching their code does not
 * end up with a session.
 */
export async function POST(request: NextRequest) {
  let body: { tempToken?: string; code?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: 'Invalid JSON body' }, { status: 400 })
  }

  const { tempToken, code } = body
  if (!tempToken || !code) {
    return NextResponse.json(
      { success: false, message: 'Token and code are required' },
      { status: 400 }
    )
  }

  const ipAddress = clientIp(request)
  const limit = rateLimit(`saas-2fa:${ipAddress}`, 10, 15 * 60 * 1000)
  if (!limit.allowed) {
    return NextResponse.json(
      { success: false, message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  const decoded = await verifyTempMfaToken(tempToken)
  if (!decoded) {
    return NextResponse.json(
      { success: false, message: 'Session expired. Please start login again.' },
      { status: 401 }
    )
  }

  if (decoded.scope !== SESSION_SCOPE_SUPERADMIN) {
    return NextResponse.json(
      { success: false, message: 'This sign-in cannot be completed here' },
      { status: 403 }
    )
  }

  const admin = await findSuperAdminById(decoded.tempUserId)
  if (!admin || admin.twoFactorEnabled !== 'Y' || !admin.twoFactorSecret) {
    return NextResponse.json(
      { success: false, message: '2FA is not active for this account' },
      { status: 400 }
    )
  }

  if (admin.status !== 'active') {
    return NextResponse.json(
      { success: false, message: 'This account has been disabled' },
      { status: 403 }
    )
  }

  if (!verifyTotp(admin.twoFactorSecret, code)) {
    return NextResponse.json(
      { success: false, message: 'Invalid verification code. Please try again.' },
      { status: 400 }
    )
  }

  const sessionToken = await encryptSession({
    userId: platformUserId(admin.id),
    userName: admin.username,
    hospitalId: PLATFORM_HOSPITAL_ID,
    adminLevel: null,
    scope: SESSION_SCOPE_SUPERADMIN,
  })

  await prisma.saas_superadmin.update({
    where: { id: admin.id },
    data: { lastLoginAt: new Date(), lastLoginIp: ipAddress.slice(0, 50) },
  })

  await prisma.saas_activity_log.create({
    data: {
      userId: null,
      username: admin.username,
      action: 'saas_login',
      page: '/saas-admin/login',
      details: `Platform sign-in completed with 2FA (role ${admin.role})`,
      ipAddress: ipAddress.slice(0, 50),
      userAgent: '',
    },
  })

  const response = NextResponse.json({
    message: 'Login successful',
    superAdmin: {
      id: admin.id,
      username: admin.username,
      fullName: admin.fullName,
      role: admin.role,
    },
  })

  response.cookies.set(COOKIE_NAME, sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  })

  return response
}
