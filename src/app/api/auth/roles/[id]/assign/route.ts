import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getUserAdminAccess } from '@/lib/user-admin-access'

/**
 * `POST /api/auth/roles/[id]/assign`
 *
 * Replaces the holder set of a hospital role. Body: `{ userIds: number[] }`.
 * Every listed user must be an active member of the calling admin's hospital;
 * holders not in the list are unassigned (back to no role). Users from other
 * hospitals are refused rather than silently skipped, so a bad selection can
 * never move an account across tenants.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getUserAdminAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canEdit) {
    return NextResponse.json({ success: false, message: 'Not authorized to manage roles' }, { status: 403 })
  }

  const { id } = await params
  const roleId = Number(id)
  if (!Number.isInteger(roleId)) {
    return NextResponse.json({ success: false, message: 'Invalid role id' }, { status: 400 })
  }

  const role = await prisma.hospital_role.findFirst({
    where: { id: roleId, hospital_id: access.hospitalId, is_active: true },
    select: { id: true, name: true },
  })
  if (!role) {
    return NextResponse.json({ success: false, message: 'Role not found' }, { status: 404 })
  }

  const body = await request.json().catch(() => null)
  const rawList: unknown = body?.userIds
  if (!Array.isArray(rawList)) {
    return NextResponse.json({ success: false, message: 'Missing field: userIds (array)' }, { status: 400 })
  }
  const userIds: number[] = [
    ...new Set(rawList.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)),
  ]
  if (userIds.length > 500) {
    return NextResponse.json({ success: false, message: 'Too many users at once (max 500)' }, { status: 400 })
  }

  // Tenant guard: every target must be an active member of this hospital.
  const memberships = await prisma.hospital_user.findMany({
    where: { hospital_id: access.hospitalId, user_id: { in: userIds }, is_active: true },
    select: { user_id: true },
  })
  const memberIds = new Set(memberships.map((m) => m.user_id))
  const outsiders = userIds.filter((uid) => !memberIds.has(uid))
  if (outsiders.length > 0) {
    return NextResponse.json(
      { success: false, message: `${outsiders.length} selected user(s) are not active members of this hospital` },
      { status: 400 }
    )
  }

  // Current holders of this role that belong to this hospital (normally all
  // of them, since role ids are globally unique to one hospital's role).
  const holderIds = (
    await prisma.authentication.findMany({
      where: { UserRoleId: roleId },
      select: { UserId: true },
    })
  ).map((u) => u.UserId)
  const holderMemberIds = (
    await prisma.hospital_user.findMany({
      where: { hospital_id: access.hospitalId, user_id: { in: holderIds }, is_active: true },
      select: { user_id: true },
    })
  ).map((m) => m.user_id as number)

  const toAssign = userIds
  const toUnassign = holderMemberIds.filter((uid) => !userIds.includes(uid))

  await prisma.$transaction([
    ...(toAssign.length > 0
      ? [
          prisma.authentication.updateMany({
            where: { UserId: { in: toAssign } },
            data: { UserRoleId: roleId },
          }),
        ]
      : []),
    ...(toUnassign.length > 0
      ? [
          prisma.authentication.updateMany({
            where: { UserId: { in: toUnassign }, UserRoleId: roleId },
            data: { UserRoleId: 0 },
          }),
        ]
      : []),
  ])

  return NextResponse.json({
    success: true,
    message: `Role "${role.name}" assigned to ${toAssign.length} user(s)${toUnassign.length > 0 ? `, ${toUnassign.length} unassigned` : ''}`,
  })
}
