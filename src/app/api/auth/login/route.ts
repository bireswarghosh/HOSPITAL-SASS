import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { authenticateUser } from '@/lib/auth'
import { encryptSession, signTempMfaToken } from '@/lib/session'
import { SESSION_SCOPE_HOSPITAL } from '@/lib/session-scope'
import { getTenantById } from '@/lib/tenant'
import { prisma } from '@/lib/prisma'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { COOKIE_NAME } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/auth/login` - hospital sign-in, `/login`.
 *
 * The hospital in the session is the one resolved from the user's
 * `hospital_user` membership by `authenticateUser`, NOT a slug sent by the
 * caller. An earlier version accepted a `tenantSlug` from the request body and
 * defaulted to `lords-health-care`, which meant the tenant was chosen by
 * whoever made the request. Nothing tenant-related is read from the body now.
 */
export async function POST(request: NextRequest) {
  let body: { username?: string; password?: string; rememberMe?: boolean }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { message: 'Invalid JSON body' },
      { status: 400 }
    )
  }

  const { username, password, rememberMe } = body
  if (!username || !password) {
    return NextResponse.json(
      { message: 'Username and password are required' },
      { status: 400 }
    )
  }

  const ipAddress = clientIp(request)

  // Keyed on IP *and* username so one attacker cannot lock every account out by
  // grinding a single name, and so one shared NAT IP does not throttle a whole
  // hospital. Ten per fifteen minutes is far above a real sign-in day.
  const limit = rateLimit(
    `login:${ipAddress}:${username.trim().toLowerCase()}`,
    10,
    15 * 60 * 1000
  )
  if (!limit.allowed) {
    return NextResponse.json(
      { message: 'Too many attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    )
  }

  const result = await authenticateUser(username.trim(), password, ipAddress)

  if (!result.ok) {
    return NextResponse.json(
      { message: result.message },
      { status: result.status }
    )
  }

  const user = await prisma.authentication.findUnique({
    where: { UserId: result.userId },
    select: {
      UserId: true,
      UserName: true,
      Admin: true,
      twoFactorEnabled: true,
    },
  })

  if (user?.twoFactorEnabled === 'Y') {
    const tempToken = await signTempMfaToken(
      result.userId,
      SESSION_SCOPE_HOSPITAL
    )
    return NextResponse.json({
      mfaRequired: true,
      tempToken,
      message: 'Two-factor authentication code required',
    })
  }

  return issueSession({
    userId: result.userId,
    userName: result.userName,
    adminLevel: user?.Admin ?? null,
    hospitalId: result.hospitalId,
    rememberMe,
  })
}

/**
 * Mint the session cookie and the success body.
 *
 * Shared with the 2FA completion step so the two cannot drift on cookie
 * attributes, which is the kind of drift that ends up as "remember me does not
 * work after 2FA".
 */
async function issueSession(input: {
  userId: number
  userName: string
  adminLevel: number | null
  hospitalId: number
  rememberMe?: boolean
}) {
  const tenant = await getTenantById(input.hospitalId)
  if (!tenant) {
    // The membership existed a moment ago and the hospital was active; if it is
    // gone now the tenant was suspended mid-request. Refuse rather than minting
    // a session pointing at a hospital that no longer resolves.
    return NextResponse.json(
      { message: 'This hospital is not currently active' },
      { status: 403 }
    )
  }

  const sessionToken = await encryptSession({
    userId: input.userId,
    userName: input.userName,
    hospitalId: tenant.hospitalId,
    adminLevel: input.adminLevel,
    scope: SESSION_SCOPE_HOSPITAL,
  })

  const response = NextResponse.json({
    message: 'Login successful',
    userId: input.userId,
    userName: input.userName,
    adminLevel: input.adminLevel,
    hospital: {
      id: tenant.hospitalId,
      slug: tenant.slug,
      name: tenant.name,
    },
  })

  response.cookies.set(COOKIE_NAME, sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    // "Remember me" off => a browser-session cookie that dies with the tab, even
    // though the JWT inside still carries its own 7-day expiry. Capped at 7 days
    // rather than a month, because `encryptSession` cannot mint a longer JWT.
    ...(input.rememberMe ? { maxAge: 7 * 24 * 60 * 60 } : {}),
  })

  return response
}
