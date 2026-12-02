import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { verifyPassword } from '@/lib/auth'

function requestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? ''
}

/**
 * `POST /api/auth/2fa/disable` - self-service 2FA removal, gated on the
 * current password (mirrors the legacy `/auth/2fa/disable`). The secret is
 * cleared with the flag so a stale secret can never be re-armed.
 */
export async function POST(request: Request) {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!password) {
    return NextResponse.json({ success: false, message: 'Enter your current password' }, { status: 400 })
  }

  const row = await prisma.authentication.findUnique({
    where: { UserId: session.userId },
    select: { UserId: true, UserName: true, Password: true, twoFactorEnabled: true },
  })
  if (!row) {
    return NextResponse.json({ success: false, message: 'Account not found' }, { status: 404 })
  }
  if (row.twoFactorEnabled !== 'Y') {
    return NextResponse.json({ success: true, message: '2FA is already off' })
  }

  if (!(await verifyPassword({ UserId: row.UserId, Password: row.Password }, password))) {
    return NextResponse.json({ success: false, message: 'Incorrect password' }, { status: 400 })
  }

  await prisma.authentication.update({
    where: { UserId: session.userId },
    data: { twoFactorSecret: null, twoFactorEnabled: 'N' },
  })

  try {
    await prisma.activity_log.create({
      data: {
        hospital_id: session.hospitalId,
        userId: session.userId,
        username: row.UserName ?? session.userName ?? '',
        action: 'disable_2fa',
        page: '/profile',
        details: 'Disabled two-factor authentication',
        ipAddress: requestIp(request),
        userAgent: request.headers.get('user-agent') ?? '',
      },
    })
  } catch {
    /* audit failure must not undo the disable */
  }

  return NextResponse.json({ success: true, message: '2FA disabled successfully' })
}
