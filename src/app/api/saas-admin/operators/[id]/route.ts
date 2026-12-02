import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { ALL_OPERATOR_ACCESS } from '@/lib/operator-access'

/**
 * `PUT /api/saas-admin/operators/[id]`
 *
 * Edit a platform operator's profile. The identity fields that gate the door
 * (`username`, `passwordHash`) are deliberately not writable here - username is
 * a login key and password changes have their own endpoint. The allowed-IP
 * allowlist trusts the same comma-separated format as the legacy
 * `authentication.AllowedIP`.
 */

type Ctx = { params: Promise<{ id: string }> }

async function roleExists(name: string): Promise<boolean> {
  const row = await prisma.saas_role.findFirst({
    where: { name: { equals: name, mode: 'insensitive' }, is_active: true },
    select: { id: true },
  })
  return row !== null
}

function str(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === '' ? null : s
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const operatorId = Number(id)
  if (!Number.isInteger(operatorId)) {
    return NextResponse.json({ success: false, message: 'Invalid operator id' }, { status: 400 })
  }

  const existing = await prisma.saas_superadmin.findUnique({ where: { id: operatorId }, select: { id: true, username: true } })
  if (!existing) return NextResponse.json({ success: false, message: 'Operator not found' }, { status: 404 })

  let body: { fullName?: unknown; email?: unknown; role?: unknown; allowedIp?: unknown; permissions?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const data: Record<string, unknown> = {}
  if (body.fullName !== undefined) data.fullName = str(body.fullName)
  if (body.email !== undefined) data.email = str(body.email)
  if (body.allowedIp !== undefined) data.allowedIp = str(body.allowedIp)
  if (body.role !== undefined) {
    const role = str(body.role)
    if (!role || !(await roleExists(role))) {
      const known = await prisma.saas_role.findMany({
        where: { is_active: true },
        select: { name: true },
        orderBy: { name: 'asc' },
      })
      const options = known.length > 0 ? known.map((r) => r.name).join(', ') : role
      return NextResponse.json({ success: false, message: `Role must be one of: ${options}` }, { status: 400 })
    }
    data.role = role
  }

  if (body.permissions !== undefined) {
    // Only a full super-admin decides what another operator can open.
    if (access.admin.role !== 'superadmin') {
      return NextResponse.json(
        { success: false, message: 'Only a super admin can change operator access' },
        { status: 403 }
      )
    }
    if (!Array.isArray(body.permissions)) {
      return NextResponse.json({ success: false, message: 'Permissions must be an array' }, { status: 400 })
    }
    const allowed = new Set<string>(ALL_OPERATOR_ACCESS)
    const permissions = body.permissions.filter(
      (key): key is string => typeof key === 'string' && allowed.has(key)
    )
    data.permissions = JSON.stringify(Array.from(new Set(permissions)))
  }

  try {
    const operator = await prisma.saas_superadmin.update({
      where: { id: operatorId },
      data: data as { role?: string },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        role: true,
        status: true,
        allowedIp: true,
        twoFactorEnabled: true,
        permissions: true,
        lastLoginAt: true,
      },
    })
    await logSaasAction({
      admin: access.admin,
      action: 'operator.update',
      page: `/saas-admin/operators/${operatorId}`,
      details: `Updated operator "${existing.username}" (${Object.keys(data).join(', ')})`,
      request,
    })
    return NextResponse.json({ success: true, data: operator, message: 'Operator updated' })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Update failed' },
      { status: 500 }
    )
  }
}