import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { verifyTempMfaToken, encryptSession } from '@/lib/session'
import { ipRejectionReason, resolveUserHospitalId } from '@/lib/auth'
import { ipBlockRejectionReason } from '@/lib/ip-lists'
import { clientIp } from '@/lib/rate-limit'
import { SESSION_SCOPE_HOSPITAL } from '@/lib/session-scope'
import { getTenantById } from '@/lib/tenant'
import { verifyTotp } from '@/lib/totp'
import { COOKIE_NAME } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * `POST /api/auth/2fa` - completes a hospital sign-in that needed a code.
 *
 * The hospital is re-resolved from `hospital_user` here rather than carried in
 * the temp token, for the same reason the first step does it: the tenant must
 * come from the database, not from something the client could have influenced.
 * It is resolved twice on purpose - a membership revoked during the 5 minutes
 * the user spent fetching their code must not produce a working session.
 *
 * A token minted at /saas-admin/login is refused here, and vice versa.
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

  const decoded = await verifyTempMfaToken(tempToken)
  if (!decoded) {
    return NextResponse.json(
      { success: false, message: 'Session expired. Please start login again.' },
      { status: 401 }
    )
  }

  if (decoded.scope !== SESSION_SCOPE_HOSPITAL) {
    return NextResponse.json(
      { success: false, message: 'This sign-in cannot be completed here' },
      { status: 403 }
    )
  }

  const user = await prisma.authentication.findUnique({
    where: { UserId: decoded.tempUserId },
    select: {
      UserId: true,
      UserName: true,
      Admin: true,
      twoFactorSecret: true,
      twoFactorEnabled: true,
      AllowedIP: true,
      BlockedIP: true,
    },
  })
  if (!user || user.twoFactorEnabled !== 'Y' || !user.twoFactorSecret) {
    return NextResponse.json(
      { success: false, message: '2FA is not active for this user' },
      { status: 400 }
    )
  }

  const verified = verifyTotp(user.twoFactorSecret, code)
  if (!verified) {
    return NextResponse.json(
      { success: false, message: 'Invalid verification code. Please try again.' },
      { status: 400 }
    )
  }

  // The password step already passed the lists minutes ago; the address
  // may have changed since, so re-check before minting the session.
  const blockReason = ipBlockRejectionReason(clientIp(request), user.BlockedIP)
  if (blockReason) {
    return NextResponse.json({ success: false, message: blockReason }, { status: 403 })
  }
  const ipReason = ipRejectionReason(clientIp(request), user.AllowedIP)
  if (ipReason) {
    return NextResponse.json({ success: false, message: ipReason }, { status: 403 })
  }

  const hospitalId = await resolveUserHospitalId(user.UserId)
  if (hospitalId === null) {
    return NextResponse.json(
      {
        success: false,
        message:
          'This account is not assigned to any active hospital. Please contact your administrator.',
      },
      { status: 403 }
    )
  }

  const tenant = await getTenantById(hospitalId)
  if (!tenant) {
    return NextResponse.json(
      { success: false, message: 'This hospital is not currently active' },
      { status: 403 }
    )
  }

  const sessionToken = await encryptSession({
    userId: user.UserId,
    userName: user.UserName ?? '',
    hospitalId: tenant.hospitalId,
    adminLevel: user.Admin ?? null,
    scope: SESSION_SCOPE_HOSPITAL,
  })

  const response = NextResponse.json({
    message: 'Login successful',
    userId: user.UserId,
    userName: user.UserName,
    adminLevel: user.Admin,
    hospital: { id: tenant.hospitalId, slug: tenant.slug, name: tenant.name },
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
