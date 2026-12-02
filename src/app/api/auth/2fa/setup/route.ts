import { NextResponse } from 'next/server'
import QRCode from 'qrcode'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { generateSecret } from '@/lib/totp'

/**
 * `POST /api/auth/2fa/setup` - starts self-service 2FA enrollment for the
 * signed-in admin. Mirrors the legacy `/auth/2fa/setup`: a fresh secret is
 * stored with `twoFactorEnabled = 'N'` and the QR + manual key are returned
 * for the authenticator app. Nothing is enforced until
 * `/api/auth/2fa/verify-setup` confirms a code.
 *
 * Refused while 2FA is already on: starting over would replace the working
 * secret with an unverified one and lock the account out of 2FA if the user
 * abandons the flow. Disable first, then re-enable.
 */
export async function POST() {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const existing = await prisma.authentication.findUnique({
    where: { UserId: session.userId },
    select: { UserName: true, twoFactorEnabled: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Account not found' }, { status: 404 })
  }
  if (existing.twoFactorEnabled === 'Y') {
    return NextResponse.json(
      { success: false, message: '2FA is already enabled. Disable it first to set up a new device.' },
      { status: 400 }
    )
  }

  const label = `Lords Health Care (${existing.UserName ?? session.userId})`
  const secret = generateSecret(label)
  if (!secret.otpauth_url) {
    return NextResponse.json({ success: false, message: 'Failed to start 2FA setup' }, { status: 500 })
  }

  await prisma.authentication.update({
    where: { UserId: session.userId },
    data: { twoFactorSecret: secret.base32, twoFactorEnabled: 'N' },
  })

  let qrCodeUrl: string
  try {
    qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url)
  } catch {
    return NextResponse.json({ success: false, message: 'Failed to generate QR code' }, { status: 500 })
  }

  return NextResponse.json({ success: true, qrCodeUrl, secret: secret.base32 })
}
