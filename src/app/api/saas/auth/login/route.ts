import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { authenticateSuperAdmin, platformUserId } from '@/lib/superadmin'
import { encryptSession, signTempMfaToken } from '@/lib/session'
import {
  PLATFORM_HOSPITAL_ID,
  SESSION_SCOPE_SUPERADMIN,
} from '@/lib/session-scope'
import { prisma } from '@/lib/prisma'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { COOKIE_NAME } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/saas/auth/login` - platform sign-in, `/saas-admin/login`.
 *
 * Separate from `/api/auth/login` on purpose. This endpoint resolves no tenant
 * at all: a super-admin session is stamped with `hospitalId: 0`, which
 * `getTenant()` refuses to turn into a real hospital. So holding a valid session
 * from this door gives access to the portal and nothing else - it cannot be
 * replayed against a tenant API, and a hospital credential tried here is
 * rejected because the account does not exist in `saas_superadmin`.
 *
 * Rate limit is much tighter than the hospital door (5 vs 10) and the failure
 * message is uniform, so this cannot be used to enumerate operators.
 */
export async function POST(request: NextRequest) {
  let body: { username?: string; password?: string; rememberMe?: boolean }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: 'Invalid JSON body' }, { status: 400 })
  }

  const { username, password, rememberMe } = body
  if (!username || !password) {
    return NextResponse.json(
      { message: 'Username and password are required' },
      { status: 400 }
    )
  }

  const ipAddress = clientIp(request)

  const limit = rateLimit(
    `saas-login:${ipAddress}:${username.trim().toLowerCase()}`,
    5,
    15 * 60 * 1000
  )
  if (!limit.allowed) {
    return NextResponse.json(
      { message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  const result = await authenticateSuperAdmin(
    username.trim(),
    password,
    ipAddress
  )

  if (!result.ok) {
    void prisma.saas_activity_log
      .create({
        data: {
          userId: null,
          username: username.trim().slice(0, 100),
          action: 'saas_login_failed',
          page: '/saas-admin/login',
          details: result.message,
          ipAddress: ipAddress.slice(0, 50),
          userAgent: '',
        },
      })
      .catch(() => {})
    return NextResponse.json({ message: result.message }, { status: result.status })
  }

  void prisma.saas_activity_log
    .create({
      data: {
        userId: null,
        username: result.username,
        action: 'saas_login',
        page: '/saas-admin/login',
        details: `Platform sign-in (role ${result.role})`,
        ipAddress: ipAddress.slice(0, 50),
        userAgent: '',
      },
    })
    .catch(() => {})

  if (result.mfaRequired) {
    const tempToken = await signTempMfaToken(
      result.id,
      SESSION_SCOPE_SUPERADMIN
    )
    return NextResponse.json({
      mfaRequired: true,
      tempToken,
      message: 'Two-factor authentication code required',
    })
  }

  return issueSuperAdminSession({
    id: result.id,
    username: result.username,
    fullName: result.fullName,
    role: result.role,
    rememberMe,
    ipAddress,
  })
}

/**
 * Mint the platform session cookie.
 *
 * `hospitalId` is the sentinel, never a real id, and the `saas-admin` cookie is
 * written to the same name as the hospital one. One cookie, one identity at a
 * time: switching doors means signing in again, which is what stops a stale
 * hospital cookie from silently reading as platform access.
 */
async function issueSuperAdminSession(input: {
  id: number
  username: string
  fullName: string | null
  role: string
  rememberMe?: boolean
  ipAddress: string
}) {
  const sessionToken = await encryptSession({
    userId: platformUserId(input.id),
    userName: input.username,
    hospitalId: PLATFORM_HOSPITAL_ID,
    adminLevel: null,
    scope: SESSION_SCOPE_SUPERADMIN,
  })

  await prisma.saas_superadmin.update({
    where: { id: input.id },
    data: { lastLoginAt: new Date(), lastLoginIp: input.ipAddress.slice(0, 50) },
  })

  const response = NextResponse.json({
    message: 'Login successful',
    superAdmin: {
      id: input.id,
      username: input.username,
      fullName: input.fullName,
      role: input.role,
    },
  })

  response.cookies.set(COOKIE_NAME, sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    ...(input.rememberMe ? { maxAge: 7 * 24 * 60 * 60 } : {}),
  })

  return response
}
