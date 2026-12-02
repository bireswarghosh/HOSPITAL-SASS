import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { getUserAdminAccess } from '@/lib/user-admin-access'

/**
 * The columns the User Management screen is allowed to see.
 *
 * The legacy endpoint ran `SELECT *` and therefore shipped the bcrypt hash, the
 * 2FA shared secret and the raw Permissions JSON to the browser. Nothing here
 * selects those, so they can never leak through this route.
 */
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

export async function GET() {
  const access = await getUserAdminAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canRead) {
    return NextResponse.json({ success: false, message: 'Not authorized to view users' }, { status: 403 })
  }

  const users = await prisma.authentication.findMany({
    where: {
      UserId: {
        in: (
          await prisma.hospital_user.findMany({
            where: { hospital_id: access.hospitalId, is_active: true },
            select: { user_id: true },
          })
        )
          .map((m) => m.user_id)
          .filter((id): id is number => typeof id === 'number'),
      },
    },
    select: SAFE_COLUMNS,
    orderBy: { UserId: 'asc' },
  })

  return NextResponse.json({
    success: true,
    data: users,
    canEdit: access.canEdit,
    // Lets the table mark the signed-in user's own row without the page having to
    // be a server component.
    currentUserName: access.userName,
  })
}

export async function POST(request: Request) {
  const access = await getUserAdminAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canEdit) {
    return NextResponse.json({ success: false, message: 'Not authorized to manage users' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  const userName = typeof body?.UserName === 'string' ? body.UserName.trim() : ''
  const password = typeof body?.Password === 'string' ? body.Password : ''

  if (!userName) {
    return NextResponse.json({ success: false, message: 'Username is required' }, { status: 400 })
  }
  if (!password) {
    return NextResponse.json({ success: false, message: 'Password is required' }, { status: 400 })
  }

  const existing = await prisma.authentication.findFirst({ where: { UserName: userName }, select: { UserId: true } })
  if (existing) {
    return NextResponse.json({ success: false, message: `Username "${userName}" is already taken` }, { status: 409 })
  }

  // A role id of 0 (or missing) means "no role". Anything else must be an
  // active role of this hospital, otherwise the account would point at a
  // role from another tenant or a deleted one.
  const roleId = Number(body?.UserRoleId ?? 0)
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

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.authentication.create({
      data: {
        UserName: userName,
        Password: await bcrypt.hash(password, 10),
        Active: normaliseActive(body?.Active ?? 'Y'),
        Admin: normaliseAdminLevel(body?.Admin ?? '1'),
        UserRoleId: roleId,
        AllowedIP: typeof body?.AllowedIP === 'string' && body.AllowedIP.trim() !== '' ? body.AllowedIP.trim() : null,
      },
      select: SAFE_COLUMNS,
    })

    // Membership is what `authenticateUser` uses to decide the tenant. Without
    // it a newly created user can enter the correct password and still be
    // refused with "not assigned to any active hospital", so create both in
    // one transaction. The hospital comes from the authenticated admin, never
    // from the request body.
    await tx.hospital_user.create({
      data: {
        hospital_id: access.hospitalId,
        user_id: user.UserId,
        role: (user.Admin ?? 0) === 1 ? 'hospital_admin' : 'staff',
        is_active: true,
      },
    })

    return user
  })

  await prisma.activity_log.create({
    data: {
      hospital_id: access.hospitalId,
      userId: access.userId,
      username: access.userName ?? '',
      action: 'create_user',
      page: '/user-management',
      details: `Created user ${userName}`,
      ipAddress: requestIp(request),
      userAgent: request.headers.get('user-agent') ?? '',
    },
  })

  return NextResponse.json(
    { success: true, message: 'User created successfully', data: created },
    { status: 201 }
  )
}
