import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { parseJsonField } from '@/lib/saas-plan-json'
import type { Prisma } from '@prisma/client'

/**
 * `POST /api/saas-admin/plans`
 *
 * Create a subscription plan. `feature_json` and `limits_json` are primitive-to-
 * primitive maps that the hospital dashboard reads when deciding what it may
 * do under this plan (`at most N outdoor bills`, `whatsapp allowed`, ...). The
 * schema stores them as JSON, so the API accepts either a raw object or a JSON
 * string and stores the parsed object - a string is passed through JSON.parse
 * so a browser form cannot smuggle a value-shaped-but-odd payload in.
 */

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

function slugifyCode(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return base || 'plan'
}

export async function POST(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const name = str(body.name)
  if (!name) return NextResponse.json({ success: false, message: 'Plan name is required' }, { status: 400 })

  const code = str(body.code) ?? slugifyCode(name)
  const duplicate = await prisma.plan.findUnique({ where: { code }, select: { plan_id: true } })
  if (duplicate) return NextResponse.json({ success: false, message: `Code "${code}" is already in use` }, { status: 409 })

  let features: Record<string, unknown>
  let limits: Record<string, unknown>
  try {
    features = await parseJsonField(body.feature_json)
    limits = await parseJsonField(body.limits_json)
  } catch {
    return NextResponse.json({ success: false, message: 'feature_json / limits_json must be valid JSON' }, { status: 400 })
  }

  const data: Prisma.planUncheckedCreateInput = {
    name,
    code,
    description: str(body.description),
    price_monthly: money(body.price_monthly) ?? 0,
    price_yearly: money(body.price_yearly) ?? 0,
    currency: str(body.currency) ?? 'INR',
    feature_json: features as Prisma.InputJsonValue,
    limits_json: limits as Prisma.InputJsonValue,
    is_active: body.is_active === undefined ? true : Boolean(body.is_active),
  }

  try {
    const plan = await prisma.plan.create({ data })
    await logSaasAction({
      admin: access.admin,
      action: 'plan.create',
      page: '/saas-admin/plans',
      details: `Created plan "${plan.name}" (${plan.code})`,
      request,
    })
    return NextResponse.json({ success: true, data: plan, message: 'Plan created' }, { status: 201 })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to create plan' },
      { status: 500 }
    )
  }
}