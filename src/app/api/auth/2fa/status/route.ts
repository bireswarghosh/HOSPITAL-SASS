import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `GET /api/auth/2fa/status` - the signed-in admin's own 2FA state for the
 * /profile Account Security card. No permission gate: every hospital user
 * may see (and change) their own two-factor setting.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session?.userId) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const row = await prisma.authentication.findUnique({
    where: { UserId: session.userId },
    select: { twoFactorEnabled: true },
  })
  return NextResponse.json({ success: true, enabled: row?.twoFactorEnabled === 'Y' })
}
