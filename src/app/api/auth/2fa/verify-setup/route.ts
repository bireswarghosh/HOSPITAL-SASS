import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { verifyTotp } from '@/lib/totp'

function requestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? ''
}

/**
 * `POST /api/auth/2fa/verify-setup` - completes self-service enrollment: the
 * 6-digit code from the authenticator app is checked against the secret
 * stored by `/api/auth/2fa/setup`, and only then is 2FA switched on.
 */
export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const code = typeof body?.code === 'string' ? body.code.replace(/\D/g, '') : ''
  if (code.length !== 6) {
    return NextResponse.json({ success: false, message: 'Enter the 6-digit code' }, { status: 400 })
  }

  const row = await prisma.authentication.findUnique({
    where: { UserId: session.userId },
    select: { UserName: true, twoFactorSecret: true, twoFactorEnabled: true },
  })
  if (!row?.twoFactorSecret) {
    return NextResponse.json({ success: false, message: '2FA setup was not started' }, { status: 400 })
  }
  if (row.twoFactorEnabled === 'Y') {
    return NextResponse.json({ success: true, message: '2FA is already enabled' })
  }

  if (!verifyTotp(row.twoFactorSecret, code)) {
    return NextResponse.json({ success: false, message: 'Invalid code. Please try again.' }, { status: 400 })
  }

  await prisma.authentication.update({
    where: { UserId: session.userId },
    data: { twoFactorEnabled: 'Y' },
  })

  try {
    await prisma.activity_log.create({
      data: {
        hospital_id: session.hospitalId,
        userId: session.userId,
        username: row.UserName ?? session.userName ?? '',
        action: 'enable_2fa',
        page: '/profile',
        details: 'Enabled two-factor authentication',
        ipAddress: requestIp(request),
        userAgent: request.headers.get('user-agent') ?? '',
      },
    })
  } catch {
    /* audit failure must not undo the enable */
  }

  return NextResponse.json({ success: true, message: '2FA enabled successfully' })
}
