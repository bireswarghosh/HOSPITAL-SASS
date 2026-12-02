import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'

/**
 * `POST /api/saas-admin/subscriptions/[id]/payments`
 *
 * Record a payment against a subscription. The console's manual-billing mode:
 * an operator logs an off-platform payment (cheque, bank transfer, "paid in
 * hand") and the subscription clock rolls forward one term.
 *
 * When `mode` is `razorpay`, the ids come from the Razorpay flow instead of an
 * operator's keyboard - the amount is still accepted so a partial first payment
 * (e.g. the pro-rated remainder of a trial) stays representable. Everything
 * ends in the same `subscription_payment` row and the same `renew` effect, so
 * the revenue report needs no `mode` column to be correct.
 */

type Ctx = { params: Promise<{ id: string }> }

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  const { id } = await params
  const subscriptionId = Number(id)
  if (!Number.isInteger(subscriptionId)) {
    return NextResponse.json({ success: false, message: 'Invalid subscription id' }, { status: 400 })
  }

  let body: { amount?: unknown; currency?: unknown; paymentMethod?: unknown; notes?: unknown; mode?: unknown; razorpayPaymentId?: unknown; razorpayOrderId?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const amount = num(body.amount)
  if (amount === null) return NextResponse.json({ success: false, message: 'A valid amount is required' }, { status: 400 })

  const sub = await prisma.subscription.findUnique({
    where: { subscription_id: subscriptionId },
    select: { subscription_id: true, hospital_id: true, plan: { select: { name: true } } },
  })
  if (!sub) return NextResponse.json({ success: false, message: 'Subscription not found' }, { status: 404 })

  try {
    const [payment] = await prisma.$transaction([
      prisma.subscription_payment.create({
        data: {
          subscription_id: subscriptionId,
          hospital_id: sub.hospital_id,
          amount,
          currency: String(body.currency ?? 'INR').slice(0, 3).toUpperCase(),
          status: 'paid',
          payment_method: body.paymentMethod ? String(body.paymentMethod).slice(0, 50) : null,
          razorpay_payment_id: body.razorpayPaymentId ? String(body.razorpayPaymentId).slice(0, 100) : null,
          razorpay_order_id: body.razorpayOrderId ? String(body.razorpayOrderId).slice(0, 100) : null,
          paid_at: new Date(),
          payload_json: body.notes
            ? (JSON.parse(JSON.stringify({ notes: body.notes })) as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      }),
      prisma.subscription.update({
        where: { subscription_id: subscriptionId },
        data: {
          status: 'active',
          trial_end_at: null,
          current_period_start: { set: new Date() },
          current_period_end: { set: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
          start_at: { set: new Date() },
          auto_renew: true,
          cancel_at: null,
        },
      }),
    ])

    const mode = body.mode === 'razorpay' ? 'via Razorpay' : 'manually'
    await logSaasAction({
      admin: access.admin,
      action: 'subscription.payment',
      page: `/saas-admin/subscriptions/${subscriptionId}`,
      details: `Recorded ${amount} ${String(body.currency ?? 'INR')} ${mode} for subscription #${subscriptionId} (${sub.plan.name})`,
      request,
    })

    return NextResponse.json(
      { success: true, data: payment, message: `Payment of ${amount} recorded and subscription renewed` },
      { status: 201 }
    )
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Payment could not be recorded' },
      { status: 500 }
    )
  }
}