import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { ALL_OPERATOR_ACCESS } from '@/lib/operator-access'

type Ctx = { params: Promise<{ id: string }> }

const KNOWN = new Set<string>(ALL_OPERATOR_ACCESS)

/** The bypass anchor can never be renamed or removed. */
function isProtected(name: string) {
  return name.toLowerCase() === 'superadmin'
}

function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const name = value.trim().replace(/\s+/g, ' ')
  if (name.length === 0 || name.length > 50) return null
  return name
}

function cleanBundle(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  return [...new Set(value.filter((k): k is string => typeof k === 'string' && KNOWN.has(k)))]
}

/**
 * `PUT /api/saas-admin/roles/[id]`
 *
 * Renames a role (`{ name }`) and/or replaces its section bundle
 * (`{ permissions }`, `{ is_active }`). Renaming moves every holder with it
 * in the same transaction so no account dangles on a deleted name.
 * Super-admin only.
 */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access
  if (access.admin.role !== 'superadmin') {
    return NextResponse.json({ success: false, message: 'Only a super admin can manage roles' }, { status: 403 })
  }

  const { id } = await params
  const roleId = Number(id)
  if (!Number.isInteger(roleId)) {
    return NextResponse.json({ success: false, message: 'Invalid role id' }, { status: 400 })
  }

  const existing = await prisma.saas_role.findUnique({ where: { id: roleId } })
  if (!existing) return NextResponse.json({ success: false, message: 'Role not found' }, { status: 404 })

  let body: { name?: unknown; permissions?: unknown; is_active?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const data: { name?: string; permissions?: string; is_active?: boolean } = {}
  if (body.name !== undefined) {
    const name = cleanName(body.name)
    if (!name) {
      return NextResponse.json({ success: false, message: 'Role name is required (1-50 characters)' }, { status: 400 })
    }
    if (isProtected(existing.name)) {
      return NextResponse.json({ success: false, message: 'The superadmin role cannot be renamed' }, { status: 403 })
    }
    if (isProtected(name)) {
      return NextResponse.json({ success: false, message: 'That name is reserved' }, { status: 400 })
    }
    const clash = await prisma.saas_role.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, id: { not: roleId } },
      select: { id: true },
    })
    if (clash) {
      return NextResponse.json({ success: false, message: `Role "${name}" already exists` }, { status: 409 })
    }
    data.name = name
  }
  if (body.permissions !== undefined) {
    const bundle = cleanBundle(body.permissions)
    if (bundle === null) {
      return NextResponse.json({ success: false, message: 'Permissions must be an array of section keys' }, { status: 400 })
    }
    data.permissions = JSON.stringify(bundle)
  }
  if (body.is_active !== undefined) {
    if (typeof body.is_active !== 'boolean') {
      return NextResponse.json({ success: false, message: 'is_active must be a boolean' }, { status: 400 })
    }
    data.is_active = body.is_active
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ success: false, message: 'Nothing to update' }, { status: 400 })
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.saas_role.update({ where: { id: roleId }, data })
      if (data.name && data.name !== existing.name) {
        await tx.saas_superadmin.updateMany({
          where: { role: existing.name },
          data: { role: data.name },
        })
      }
      return row
    })
    await logSaasAction({
      admin: access.admin,
      action: 'role.update',
      page: '/saas-admin/operators',
      details: `Updated platform role "${existing.name}" (${Object.keys(data).join(', ')})`,
      request,
    })
    return NextResponse.json({ success: true, data: updated, message: 'Role updated' })
  } catch (e) {
    if (e instanceof Error && (e as { code?: string }).code === 'P2002') {
      return NextResponse.json({ success: false, message: 'Role name already exists' }, { status: 409 })
    }
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to update role' },
      { status: 500 }
    )
  }
}

/**
 * `DELETE /api/saas-admin/roles/[id]`
 *
 * Deletes a role. Holders keep exactly what they could open: their permission
 * array is frozen to the deleted bundle first, so removing a role never
 * silently widens anyone to the legacy fail-open. Super-admin only.
 */
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access
  if (access.admin.role !== 'superadmin') {
    return NextResponse.json({ success: false, message: 'Only a super admin can manage roles' }, { status: 403 })
  }

  const { id } = await params
  const roleId = Number(id)
  if (!Number.isInteger(roleId)) {
    return NextResponse.json({ success: false, message: 'Invalid role id' }, { status: 400 })
  }

  const existing = await prisma.saas_role.findUnique({ where: { id: roleId } })
  if (!existing) return NextResponse.json({ success: false, message: 'Role not found' }, { status: 404 })
  if (isProtected(existing.name)) {
    return NextResponse.json({ success: false, message: 'The superadmin role cannot be deleted' }, { status: 403 })
  }

  await prisma.$transaction([
    prisma.saas_superadmin.updateMany({
      where: { role: existing.name, permissions: null },
      data: { permissions: existing.permissions },
    }),
    prisma.saas_role.delete({ where: { id: roleId } }),
  ])
  await logSaasAction({
    admin: access.admin,
    action: 'role.delete',
    page: '/saas-admin/operators',
    details: `Deleted platform role "${existing.name}"; holders frozen to its bundle`,
    request,
  })
  return NextResponse.json({ success: true, message: `Role "${existing.name}" deleted; holders keep their access` })
}
