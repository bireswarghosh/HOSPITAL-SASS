import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

/**
 * `POST /api/saas-admin/operators/[id]/status`
 *
 * Enable or disable a platform operator. Disabling takes effect immediately:
 * `getSuperAdminAccount` re-reads the row on every call and returns null when
 * `status !== 'active'`, so a disabled operator is bounced at use (page and
 * API) even with a still-valid cookie.
 *
 * Self-disable is refused - an operator cannot be the one who locks the door
 * they are standing in.
 */

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const operatorId = Number(id)
  if (!Number.isInteger(operatorId)) {
    return NextResponse.json({ success: false, message: 'Invalid operator id' }, { status: 400 })
  }

  let body: { status?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  const status = body.status === 'active' ? 'active' : body.status === 'disabled' ? 'disabled' : null
  if (!status) {
    return NextResponse.json({ success: false, message: 'Target status must be active or disabled' }, { status: 400 })
  }

  if (operatorId === access.admin.id && status === 'disabled') {
    return NextResponse.json({ success: false, message: 'You cannot disable your own account' }, { status: 409 })
  }

  const existing = await prisma.saas_superadmin.findUnique({ where: { id: operatorId }, select: { id: true, username: true } })
  if (!existing) return NextResponse.json({ success: false, message: 'Operator not found' }, { status: 404 })

  try {
    const operator = await prisma.saas_superadmin.update({
      where: { id: operatorId },
      data: { status },
      select: { id: true, username: true, role: true, status: true },
    })
    await logSaasAction({
      admin: access.admin,
      action: status === 'active' ? 'operator.enable' : 'operator.disable',
      page: `/saas-admin/operators/${operatorId}`,
      details: `Operator "${existing.username}" ${status === 'active' ? 'enabled' : 'disabled'}`,
      request,
    })
    return NextResponse.json({
      success: true,
      data: operator,
      message: `Operator ${status === 'active' ? 'enabled' : 'disabled'}`,
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Update failed' },
      { status: 500 }
    )
  }
}