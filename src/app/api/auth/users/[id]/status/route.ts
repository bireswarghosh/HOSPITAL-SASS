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

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getUserAdminAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canEdit) {
    return NextResponse.json({ success: false, message: 'Not authorized to manage users' }, { status: 403 })
  }

  const { id } = await params
  const userId = Number(id)
  if (!Number.isInteger(userId)) {
    return NextResponse.json({ success: false, message: 'Invalid user id' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const requested = body?.Active
  if (requested !== 'Y' && requested !== 'N') {
    return NextResponse.json({ success: false, message: 'Active must be "Y" or "N"' }, { status: 400 })
  }

  if (userId === access.userId && requested === 'N') {
    return NextResponse.json(
      { success: false, message: 'You cannot deactivate your own account' },
      { status: 400 }
    )
  }

  const existing = await prisma.authentication.findUnique({
    where: { UserId: userId },
    select: { UserId: true, UserName: true, Active: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 })
  }
  if (!(await isHospitalMember(access.hospitalId, userId))) {
    return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 })
  }

  const updated = await prisma.authentication.update({
    where: { UserId: userId },
    data: { Active: requested },
    select: SAFE_COLUMNS,
  })

  await prisma.activity_log.create({
    data: {
      hospital_id: access.hospitalId,
      userId: access.userId,
      username: access.userName ?? '',
      action: 'update_user_status',
      page: '/user-management',
      details: `Set ${existing.UserName ?? userId} to ${requested === 'Y' ? 'Active' : 'Inactive'}`,
      ipAddress: requestIp(request),
      userAgent: request.headers.get('user-agent') ?? '',
    },
  })

  return NextResponse.json({ success: true, message: 'Status updated successfully', data: updated })
}
