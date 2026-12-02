import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getUserAdminAccess } from '@/lib/user-admin-access'

/**
 * `GET /api/auth/roles`
 *
 * Lists the calling admin's hospital roles (name-only; capabilities stay on
 * the per-user Permissions JSON edited on /access-control).
 */
export async function GET() {
  const access = await getUserAdminAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canRead) {
    return NextResponse.json({ success: false, message: 'Not authorized to view roles' }, { status: 403 })
  }

  const roles = await prisma.hospital_role.findMany({
    where: { hospital_id: access.hospitalId },
    select: { id: true, name: true, is_active: true },
    orderBy: { name: 'asc' },
  })

  return NextResponse.json({ success: true, data: roles })
}

function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const name = value.trim().replace(/\s+/g, ' ')
  if (name.length === 0 || name.length > 100) return null
  return name
}

/**
 * `POST /api/auth/roles`
 *
 * Creates a role for the calling admin's hospital. Body: `{ name }`.
 * The hospital comes from the authenticated admin, never the request body.
 */
export async function POST(request: Request) {
  const access = await getUserAdminAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canEdit) {
    return NextResponse.json({ success: false, message: 'Not authorized to manage roles' }, { status: 403 })
  }

  const body = await request.json().catch(() => null)
  const name = cleanName(body?.name)
  if (!name) {
    return NextResponse.json(
      { success: false, message: 'Role name is required (1-100 characters)' },
      { status: 400 }
    )
  }

  try {
    const role = await prisma.hospital_role.create({
      data: { hospital_id: access.hospitalId, name, is_active: true },
      select: { id: true, name: true, is_active: true },
    })
    return NextResponse.json({ success: true, message: 'Role created successfully', data: role }, { status: 201 })
  } catch (e) {
    if (e instanceof Error && (e as { code?: string }).code === 'P2002') {
      return NextResponse.json(
        { success: false, message: `Role "${name}" already exists` },
        { status: 409 }
      )
    }
    throw e
  }
}
