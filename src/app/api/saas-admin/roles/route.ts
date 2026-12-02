import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { ALL_OPERATOR_ACCESS } from '@/lib/operator-access'

const KNOWN = new Set<string>(ALL_OPERATOR_ACCESS)

/**
 * `GET /api/saas-admin/roles`
 *
 * Named platform roles with live holder counts. Readable by any console
 * operator; mutation routes below require a super admin.
 */
export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  const roles = await prisma.saas_role.findMany({ orderBy: { name: 'asc' } })
  const holders =
    roles.length === 0
      ? []
      : await prisma.saas_superadmin.groupBy({
          by: ['role'],
          where: { role: { in: roles.map((r) => r.name) } },
          _count: { role: true },
        })
  const holderCount = new Map(holders.map((h) => [h.role, h._count.role]))

  return NextResponse.json({
    success: true,
    data: roles.map((r) => ({
      id: r.id,
      name: r.name,
      permissions: r.permissions,
      is_active: r.is_active,
      holders: holderCount.get(r.name) ?? 0,
      protected: r.name.toLowerCase() === 'superadmin',
    })),
  })
}

function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const name = value.trim().replace(/\s+/g, ' ')
  if (name.length === 0 || name.length > 50) return null
  return name
}

function cleanBundle(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  const out = [...new Set(value.filter((k): k is string => typeof k === 'string' && KNOWN.has(k)))]
  return out
}

/**
 * `POST /api/saas-admin/roles`
 *
 * Creates a platform role. Body: `{ name, permissions?: string[] }`.
 * Super-admin only: a role definition decides what other operators can open.
 * New operators assigned this role inherit the bundle live (until they get
 * their own explicit permission array).
 */
export async function POST(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access
  if (access.admin.role !== 'superadmin') {
    return NextResponse.json({ success: false, message: 'Only a super admin can manage roles' }, { status: 403 })
  }

  let body: { name?: unknown; permissions?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const name = cleanName(body.name)
  if (!name) {
    return NextResponse.json({ success: false, message: 'Role name is required (1-50 characters)' }, { status: 400 })
  }
  const permissions = body.permissions === undefined ? [] : cleanBundle(body.permissions)
  if (permissions === null) {
    return NextResponse.json({ success: false, message: 'Permissions must be an array of section keys' }, { status: 400 })
  }

  const duplicate = await prisma.saas_role.findFirst({
    where: { name: { equals: name, mode: 'insensitive' } },
    select: { id: true },
  })
  if (duplicate) {
    return NextResponse.json({ success: false, message: `Role "${name}" already exists` }, { status: 409 })
  }

  try {
    const role = await prisma.saas_role.create({
      data: { name, permissions: JSON.stringify(permissions), is_active: true },
    })
    await logSaasAction({
      admin: access.admin,
      action: 'role.create',
      page: '/saas-admin/operators',
      details: `Created platform role "${name}" (${permissions.length} sections)`,
      request,
    })
    return NextResponse.json({ success: true, data: role, message: 'Role created' }, { status: 201 })
  } catch (e) {
    if (e instanceof Error && (e as { code?: string }).code === 'P2002') {
      return NextResponse.json({ success: false, message: `Role "${name}" already exists` }, { status: 409 })
    }
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to create role' },
      { status: 500 }
    )
  }
}
