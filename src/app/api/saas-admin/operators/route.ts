import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

/**
 * `POST /api/saas-admin/operators`
 *
 * Create a platform operator - a `saas_superadmin` account. This is a separate
 * door from the hospital `authentication` table on purpose: a platform operator
 * can read across every tenant and must never be creatable as a side effect of
 * a per-hospital flow, so the mutation is console-gated here.
 *
 * The password is bcrypt-hashed with the same cost as hospital accounts.
 * `username` is enforced unique (case-insensitively) even though the table has
 * no unique index, because `authenticateSuperAdmin` resolves by username and
 * duplicates would make two accounts answer to one name.
 */

const ROLES = ['superadmin', 'support', 'readonly']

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

export async function POST(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  let body: { username?: unknown; password?: unknown; fullName?: unknown; email?: unknown; role?: unknown; allowedIp?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const username = str(body.username)
  const password = str(body.password)
  const role = str(body.role) ?? 'support'
  if (!username) return NextResponse.json({ success: false, message: 'Username is required' }, { status: 400 })
  if (!password || password.length < 8) {
    return NextResponse.json({ success: false, message: 'Password must be at least 8 characters' }, { status: 400 })
  }
  if (!ROLES.includes(role) && !(await roleExists(role))) {
    const known = await prisma.saas_role.findMany({
      where: { is_active: true },
      select: { name: true },
      orderBy: { name: 'asc' },
    })
    const options = known.length > 0 ? known.map((r) => r.name).join(', ') : ROLES.join(', ')
    return NextResponse.json({ success: false, message: `Role must be one of: ${options}` }, { status: 400 })
  }

  const duplicate = await prisma.saas_superadmin.findFirst({
    where: { username: { equals: username, mode: 'insensitive' } },
    select: { id: true },
  })
  if (duplicate) {
    return NextResponse.json({ success: false, message: `Username "${username}" is already taken` }, { status: 409 })
  }

  try {
    const operator = await prisma.saas_superadmin.create({
      data: {
        username,
        passwordHash: await bcrypt.hash(password, 10),
        fullName: str(body.fullName),
        email: str(body.email),
        role,
        status: 'active',
        allowedIp: str(body.allowedIp),
        twoFactorEnabled: 'N',
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        role: true,
        status: true,
        allowedIp: true,
        twoFactorEnabled: true,
        createdAt: true,
      },
    })
    await logSaasAction({
      admin: access.admin,
      action: 'operator.create',
      page: '/saas-admin/operators',
      details: `Created operator "${username}" (${role})`,
      request,
    })
    return NextResponse.json({ success: true, data: operator, message: 'Operator created' }, { status: 201 })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to create operator' },
      { status: 500 }
    )
  }
}