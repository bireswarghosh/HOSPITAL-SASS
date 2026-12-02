import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getUserAdminAccess, isHospitalMember } from '@/lib/user-admin-access'

const SAFE_COLUMNS = {
  UserId: true,
  UserName: true,
  Active: true,
  Admin: true,
  AllowedIP: true,
  twoFactorEnabled: true,
} as const

function requestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? ''
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getUserAdminAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canEdit || !access.isAdmin) {
    return NextResponse.json(
      { success: false, message: 'Not authorized as admin' },
      { status: 403 }
    )
  }

  const { id } = await params
  const userId = Number(id)
  if (!Number.isInteger(userId)) {
    return NextResponse.json({ success: false, message: 'Invalid user id' }, { status: 400 })
  }

  const existing = await prisma.authentication.findUnique({
    where: { UserId: userId },
    select: { UserId: true, UserName: true, twoFactorEnabled: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 })
  }
  if (!(await isHospitalMember(access.hospitalId, userId))) {
    return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 })
  }
  if (existing.twoFactorEnabled !== 'Y') {
    return NextResponse.json(
      { success: false, message: 'Two-factor authentication is not enabled for this user' },
      { status: 400 }
    )
  }

  // Clearing the secret is what actually turns 2FA off; the flag alone would let
  // the user keep answering challenges with a secret the server no longer has.
  await prisma.authentication.update({
    where: { UserId: userId },
    data: { twoFactorSecret: null, twoFactorEnabled: 'N' },
    select: SAFE_COLUMNS,
  })

  await prisma.activity_log.create({
    data: {
      hospital_id: access.hospitalId,
      userId: access.userId,
      username: access.userName ?? '',
      action: 'admin_reset_2fa',
      page: '/user-management',
      details: `Disabled 2FA for ${existing.UserName ?? userId}`,
      ipAddress: requestIp(request),
      userAgent: request.headers.get('user-agent') ?? '',
    },
  })

  return NextResponse.json({
    success: true,
    message: 'Two-factor authentication disabled by administrator successfully.',
  })
}
