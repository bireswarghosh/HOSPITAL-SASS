import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

/**
 * `POST /api/saas-admin/plans/[id]/status`
 *
 * Toggle `is_active`. Deactivating a plan stops it being sold to hospitals but
 * does not disturb existing subscriptions.
 */

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const planId = Number(id)
  if (!Number.isInteger(planId)) {
    return NextResponse.json({ success: false, message: 'Invalid plan id' }, { status: 400 })
  }

  let body: { isActive?: boolean }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  const isActive = Boolean(body.isActive)

  const plan = await prisma.plan.findUnique({ where: { plan_id: planId }, select: { plan_id: true, name: true } })
  if (!plan) return NextResponse.json({ success: false, message: 'Plan not found' }, { status: 404 })

  try {
    const updated = await prisma.plan.update({ where: { plan_id: planId }, data: { is_active: isActive } })
    await logSaasAction({
      admin: access.admin,
      action: isActive ? 'plan.activate' : 'plan.deactivate',
      page: `/saas-admin/plans/${planId}`,
      details: `Plan "${plan.name}" ${isActive ? 'activated' : 'deactivated'}`,
      request,
    })
    return NextResponse.json({ success: true, data: updated, message: isActive ? 'Plan activated' : 'Plan deactivated' })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Update failed' },
      { status: 500 }
    )
  }
}