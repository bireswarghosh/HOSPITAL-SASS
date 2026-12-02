import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getUserAdminAccess } from '@/lib/user-admin-access'

/**
 * `PUT /api/auth/roles/[id]`
 *
 * Renames a role of the calling admin's hospital. Body: `{ name }`.
 */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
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

  const body = await request.json().catch(() => null)
  const raw = typeof body?.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : ''
  if (raw.length === 0 || raw.length > 100) {
    return NextResponse.json(
      { success: false, message: 'Role name is required (1-100 characters)' },
      { status: 400 }
    )
  }

  const existing = await prisma.hospital_role.findFirst({
    where: { id: roleId, hospital_id: access.hospitalId },
    select: { id: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Role not found' }, { status: 404 })
  }

  try {
    const role = await prisma.hospital_role.update({
      where: { id: roleId },
      data: { name: raw },
      select: { id: true, name: true, is_active: true },
    })
    return NextResponse.json({ success: true, message: 'Role updated successfully', data: role })
  } catch (e) {
    if (e instanceof Error && (e as { code?: string }).code === 'P2002') {
      return NextResponse.json(
        { success: false, message: `Role "${raw}" already exists` },
        { status: 409 }
      )
    }
    throw e
  }
}

/**
 * `DELETE /api/auth/roles/[id]`
 *
 * Deletes a role of the calling admin's hospital. Users holding the role are
 * unassigned (their `UserRoleId` returns to 0 = no role) in the same
 * transaction, so no account is left pointing at a role that no longer
 * exists.
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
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

  const existing = await prisma.hospital_role.findFirst({
    where: { id: roleId, hospital_id: access.hospitalId },
    select: { id: true, name: true },
  })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Role not found' }, { status: 404 })
  }

  await prisma.$transaction([
    prisma.authentication.updateMany({
      where: { UserRoleId: roleId },
      data: { UserRoleId: 0 },
    }),
    prisma.hospital_role.delete({ where: { id: roleId } }),
  ])

  return NextResponse.json({ success: true, message: `Role "${existing.name}" deleted; holders unassigned` })
}
