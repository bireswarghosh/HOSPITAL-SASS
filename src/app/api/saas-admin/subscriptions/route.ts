import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

/**
 * `POST /api/saas-admin/subscriptions`
 *
 * Put a hospital on a plan. Two entry modes:
 *
 * - `trial`: status `trial`, `trial_end_at` = now + `trialDays` (default 14).
 *   The hospital can't be charged until the operator converts it.
 * - `paid`: status `active` immediately, period starts now.
 *
 * `subscription` is unique per (hospital_id, plan_id): re-assigning the same
 * plan to a hospital that is already on it is a 409 rather than a silent
 * second row. Switching a hospital to a different plan creates a parallel
 * row; the previous one is left as history and consolidated by the operator.
 */

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export async function POST(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  let body: { hospitalId?: unknown; planId?: unknown; mode?: string; trialDays?: unknown; startAt?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const hospitalId = num(body.hospitalId)
  const planId = num(body.planId)
  if (!hospitalId || !planId) {
    return NextResponse.json({ success: false, message: 'Hospital and plan are required' }, { status: 400 })
  }

  const mode = body.mode === 'paid' ? 'paid' : 'trial'
  const trialDays = Math.max(1, Math.min(365, num(body.trialDays) ?? 14))

  const [hospital, plan] = await Promise.all([
    prisma.hospital.findUnique({ where: { hospital_id: hospitalId }, select: { hospital_id: true, hospital_name: true } }),
    prisma.plan.findUnique({ where: { plan_id: planId }, select: { plan_id: true, name: true, is_active: true } }),
  ])
  if (!hospital) return NextResponse.json({ success: false, message: 'Hospital not found' }, { status: 404 })
  if (!plan) return NextResponse.json({ success: false, message: 'Plan not found' }, { status: 404 })

  const existing = await prisma.subscription.findFirst({
    where: { hospital_id: hospitalId, plan_id: planId },
    select: { subscription_id: true },
  })
  if (existing) {
    return NextResponse.json(
      { success: false, message: `${hospital.hospital_name} is already on this plan` },
      { status: 409 }
    )
  }

  try {
    const now = new Date()
    const created = await prisma.subscription.create({
      data:
        mode === 'paid'
          ? {
              hospital_id: hospitalId,
              plan_id: planId,
              status: 'active',
              start_at: now,
              current_period_start: now,
              current_period_end: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
              auto_renew: true,
            }
          : {
              hospital_id: hospitalId,
              plan_id: planId,
              status: 'trial',
              start_at: now,
              trial_end_at: new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000),
              auto_renew: true,
            },
    })

    await logSaasAction({
      admin: access.admin,
      action: 'subscription.assign',
      page: '/saas-admin/subscriptions',
      details: `${hospital.hospital_name} -> plan "${plan.name}" (${
        mode === 'paid' ? 'paid' : `${trialDays}-day trial`
      })`,
      request,
    })

    return NextResponse.json(
      { success: true, data: created, message: `${hospital.hospital_name} assigned to "${plan.name}" (${mode})` },
      { status: 201 }
    )
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Failed to assign plan' },
      { status: 500 }
    )
  }
}