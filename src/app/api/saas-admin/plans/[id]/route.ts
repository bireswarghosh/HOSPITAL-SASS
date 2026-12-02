import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { parseJsonField } from '@/lib/saas-plan-json'
import type { Prisma } from '@prisma/client'

/**
 * `PUT /api/saas-admin/plans/[id]`
 *
 * Edit a plan: pricing, description, feature/limit JSON. The code is only
 * writable when no subscription references the plan (it is the stable key the
 * hospital side will route on); price changes apply to the next cycle, not to
 * an already-paid one.
 */

type Ctx = { params: Promise<{ id: string }> }

function str(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === '' ? null : s
}

function money(v: unknown): number | null {
  const s = str(v)
  if (s === null) return null
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const planId = Number(id)
  if (!Number.isInteger(planId)) {
    return NextResponse.json({ success: false, message: 'Invalid plan id' }, { status: 400 })
  }

  const plan = await prisma.plan.findUnique({
    where: { plan_id: planId },
    select: { plan_id: true, code: true, name: true },
  })
  if (!plan) return NextResponse.json({ success: false, message: 'Plan not found' }, { status: 404 })

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const name = str(body.name)
  if (name === null) return NextResponse.json({ success: false, message: 'Plan name cannot be empty' }, { status: 400 })

  let features: Record<string, unknown> | undefined
  let limits: Record<string, unknown> | undefined
  try {
    if (body.feature_json !== undefined) features = await parseJsonField(body.feature_json)
    if (body.limits_json !== undefined) limits = await parseJsonField(body.limits_json)
  } catch {
    return NextResponse.json({ success: false, message: 'feature_json / limits_json must be valid JSON' }, { status: 400 })
  }

  const data: Record<string, unknown> = { name }
  if (body.description !== undefined) data.description = str(body.description)
  if (body.currency !== undefined) data.currency = str(body.currency) ?? 'INR'
  if (body.price_monthly !== undefined) {
    const v = money(body.price_monthly)
    if (v === null) return NextResponse.json({ success: false, message: 'Invalid monthly price' }, { status: 400 })
    data.price_monthly = v
  }
  if (body.price_yearly !== undefined) {
    const v = money(body.price_yearly)
    if (v === null) return NextResponse.json({ success: false, message: 'Invalid yearly price' }, { status: 400 })
    data.price_yearly = v
  }
  if (features) data.feature_json = features as Prisma.InputJsonValue
  if (limits) data.limits_json = limits as Prisma.InputJsonValue

  const subscriptionCount = await prisma.subscription.count({ where: { plan_id: planId } })
  if (body.code !== undefined) {
    const code = str(body.code)
    if (code && code !== plan.code) {
      if (subscriptionCount > 0) {
        return NextResponse.json(
          { success: false, message: 'Code is locked while subscriptions reference this plan' },
          { status: 409 }
        )
      }
      const duplicate = await prisma.plan.findUnique({ where: { code }, select: { plan_id: true } })
      if (duplicate) return NextResponse.json({ success: false, message: `Code "${code}" is already in use` }, { status: 409 })
      data.code = code
    }
  }

  try {
    const updated = await prisma.plan.update({ where: { plan_id: planId }, data: data as { name: string } })
    await logSaasAction({
      admin: access.admin,
      action: 'plan.update',
      page: `/saas-admin/plans/${planId}`,
      details: `Updated plan "${plan.name}" (${Object.keys(data).join(', ')})`,
      request,
    })
    return NextResponse.json({ success: true, data: updated, message: 'Plan updated' })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Update failed' },
      { status: 500 }
    )
  }
}