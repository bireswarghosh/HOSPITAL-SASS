import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getUserAdminAccess, isHospitalMember } from '@/lib/user-admin-access'
import { parseIpList } from '@/lib/ip-lists'

const SAFE_COLUMNS = {
  UserId: true,
  UserName: true,
  Active: true,
  Admin: true,
  UserRoleId: true,
  AllowedIP: true,
  BlockedIP: true,
  twoFactorEnabled: true,
} as const

function normaliseAdminLevel(value: unknown): number {
  const parsed = Number(value)
  if (parsed === 1 || parsed === 2) return parsed
  return 0
}

function normaliseActive(value: unknown): 'Y' | 'N' {
  return value === 'N' || value === 'n' || value === 0 || value === '0' ? 'N' : 'Y'
}

function requestIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? ''
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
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

  const existing = await prisma.authentication.findUnique({
    where: { UserId: userId },
    select: { UserId: true, UserName: true, Admin: true, UserRoleId: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 })
  }
  // 404 either way: a hospital admin must not learn whether an id belongs to
  // another hospital's staff, let alone edit it.
  if (!(await isHospitalMember(access.hospitalId, userId))) {
    return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 })
  }

  const body = await request.json().catch(() => null)
  const userName = typeof body?.UserName === 'string' ? body.UserName.trim() : ''
  if (!userName) {
    return NextResponse.json({ success: false, message: 'Username is required' }, { status: 400 })
  }

  // An empty password means "leave the current one alone", which is how the
  // edit form signals that the admin did not retype it.
  const password = typeof body?.Password === 'string' ? body.Password : ''
  const nextActive = normaliseActive(body?.Active ?? 'Y')

  // Deactivating your own account would lock you out of the screen that just
  // saved the change, so it is refused rather than silently accepted.
  if (userId === access.userId && nextActive === 'N') {
    return NextResponse.json(
      { success: false, message: 'You cannot deactivate your own account' },
      { status: 400 }
    )
  }

  const clash = await prisma.authentication.findFirst({
    where: { UserName: userName, UserId: { not: userId } },
    select: { UserId: true },
  })
  if (clash) {
    return NextResponse.json({ success: false, message: `Username "${userName}" is already taken` }, { status: 409 })
  }

  const blocked = parseIpList(body?.BlockedIP, 'block')
  if (!blocked.ok) {
    return NextResponse.json({ success: false, message: blocked.error }, { status: 400 })
  }

  const data: Record<string, unknown> = {
    UserName: userName,
    Active: nextActive,
    // The role picker replaced the Admin dropdown in the UI, so Admin is
    // only overwritten when explicitly sent; otherwise the stored value is
    // preserved instead of being reset to the create-form default.
    Admin: body?.Admin === undefined ? (existing.Admin ?? 1) : normaliseAdminLevel(body.Admin),
    AllowedIP: typeof body?.AllowedIP === 'string' && body.AllowedIP.trim() !== '' ? body.AllowedIP.trim() : null,
    BlockedIP: blocked.value,
  }
  // Role assignment: undefined keeps the current role, 0/null clears it,
  // anything else must be an active role of this hospital.
  if (body?.UserRoleId !== undefined && body?.UserRoleId !== null) {
    const roleId = Number(body.UserRoleId)
    if (!Number.isInteger(roleId) || roleId < 0) {
      return NextResponse.json({ success: false, message: 'Invalid role' }, { status: 400 })
    }
    if (roleId !== 0) {
      const role = await prisma.hospital_role.findFirst({
        where: { id: roleId, hospital_id: access.hospitalId, is_active: true },
        select: { id: true },
      })
      if (!role) {
        return NextResponse.json({ success: false, message: 'Selected role does not exist' }, { status: 400 })
      }
    }
    data.UserRoleId = roleId
  }
  if (password) {
    data.Password = await bcrypt.hash(password, 10)
  }

  const updated = await prisma.authentication.update({
    where: { UserId: userId },
    data: data as never,
    select: SAFE_COLUMNS,
  })

  await prisma.activity_log.create({
    data: {
      hospital_id: access.hospitalId,
      userId: access.userId,
      username: access.userName ?? '',
      action: 'update_user',
      page: '/user-management',
      details: `Updated user ${existing.UserName ?? userId}${password ? ' (password changed)' : ''}`,
      ipAddress: requestIp(request),
      userAgent: request.headers.get('user-agent') ?? '',
    },
  })

  return NextResponse.json({ success: true, message: 'User updated successfully', data: updated })
}
