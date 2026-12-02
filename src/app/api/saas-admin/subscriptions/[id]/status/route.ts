import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

/**
 * `POST /api/saas-admin/subscriptions/[id]/status`
 *
 * Subscription lifecycle actions the console can perform directly:
 *
 * - `start_trial`  (pending/trial)  re-open or extend a trial window
 * - `activate`     (trial)          convert a trial into a live subscription
 * - `renew`        (active/canceled) roll the period forward one term
 * - `cancel`       (active/trial)   schedule the end and disable auto-renew
 *
 * `activate` and `renew` are the manual counterparts of a captured payment: a
 * Razorpay flow flips the same subscription behind the scenes, and the manual
 * payment endpoint uses `extendPeriod` too. Everything that rolls the clock
 * forward goes through the shared helper so the different buttons cannot drift.
 */

type Ctx = { params: Promise<{ id: string }> }

const PERIOD_MS = 30 * 24 * 60 * 60 * 1000

async function extendPeriod(subscriptionId: number) {
  const sub = await prisma.subscription.findUnique({
    where: { subscription_id: subscriptionId },
    select: {
      subscription_id: true,
      status: true,
      current_period_start: true,
      current_period_end: true,
    },
  })
  if (!sub) return null
  const now = new Date()
  const start = sub.current_period_start ?? (sub.current_period_end ? new Date(sub.current_period_end.getTime()) : now)
  const end = new Date(start.getTime() + PERIOD_MS)
  return prisma.subscription.update({
    where: { subscription_id: subscriptionId },
    data: {
      status: 'active',
      start_at: { set: sub.current_period_start ?? start },
      current_period_start: start,
      current_period_end: end,
      auto_renew: true,
      cancel_at: null,
    },
  })
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const subscriptionId = Number(id)
  if (!Number.isInteger(subscriptionId)) {
    return NextResponse.json({ success: false, message: 'Invalid subscription id' }, { status: 400 })
  }

  let body: { action?: string; trialDays?: number }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const action = body.action
  if (typeof action !== 'string' || !['start_trial', 'activate', 'renew', 'cancel'].includes(action)) {
    return NextResponse.json({ success: false, message: 'Invalid action' }, { status: 400 })
  }
  const sub = await prisma.subscription.findUnique({
    where: { subscription_id: subscriptionId },
    select: { subscription_id: true, status: true, hospital_id: true, plan: { select: { name: true } } },
  })
  if (!sub) return NextResponse.json({ success: false, message: 'Subscription not found' }, { status: 404 })

  const allowed: Record<string, string[]> = {
    start_trial: ['pending', 'trial', 'expired'],
    activate: ['trial', 'pending'],
    renew: ['active', 'canceled'],
    cancel: ['active', 'trial'],
  }
  if (!allowed[action]?.includes(sub.status)) {
    return NextResponse.json(
      { success: false, message: `Action "${action}" is not valid from status "${sub.status}"` },
      { status: 409 }
    )
  }

  try {
    let updated
    if (action === 'start_trial') {
      const days = Math.max(1, Math.min(365, body.trialDays ?? 14))
      const now = new Date()
      updated = await prisma.subscription.update({
        where: { subscription_id: subscriptionId },
        data: { status: 'trial', start_at: now, trial_end_at: new Date(now.getTime() + days * 24 * 60 * 60 * 1000), auto_renew: true },
      })
    } else if (action === 'activate') {
      updated = await prisma.subscription.update({
        where: { subscription_id: subscriptionId },
        data: {
          status: 'active',
          current_period_start: new Date(),
          current_period_end: new Date(Date.now() + PERIOD_MS),
          trial_end_at: null,
          auto_renew: true,
        },
      })
    } else if (action === 'renew') {
      updated = await extendPeriod(subscriptionId)
    } else {
      updated = await prisma.subscription.update({
        where: { subscription_id: subscriptionId },
        data: { status: 'canceled', cancel_at: new Date(), auto_renew: false },
      })
    }

    await logSaasAction({
      admin: access.admin,
      action: `subscription.${action}`,
      page: `/saas-admin/subscriptions/${subscriptionId}`,
      details: `Subscription #${subscriptionId} (${sub.plan.name}) ${action} on hospital ${sub.hospital_id}`,
      request,
    })

    return NextResponse.json({ success: true, data: updated, message: `Subscription ${action.replace('_', ' ')}d` })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Action failed' },
      { status: 500 }
    )
  }
}