import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { razorpayWebhookConfigured, verifyRazorpayWebhookSignature } from '@/lib/razorpay'

/**
 * `POST /api/webhooks/razorpay`
 *
 * Reconciliation endpoint called by Razorpay when subscription events happen.
 * This is a public route by design - Razorpay does not carry a session - so the
 * request body is verified by HMAC-SHA256 against `RAZORPAY_WEBHOOK_SECRET`
 * before anything is trusted. Every non-verification failure is logged but still
 * returns 200, so Razorpay does not retry a permanent error.
 *
 * Events handled:
 *   payment.captured     -> insert the paid row (resolved via
 *                           subscription.razorpay_sub_id) and renew the term
 *   subscription.charged / subscription.activated -> subscription becomes active
 *   subscription.completed -> mark the term complete
 *   subscription.cancelled -> schedule cancellation and stop auto-renew
 *
 * The captured-payment row uses the same shape as the manual payment endpoint
 * so the revenue report and ledger stay on one canonical format regardless of
 * how the money moved.
 */

function asObj(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : null
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text()

  if (!razorpayWebhookConfigured()) {
    // No secret configured: the console is in manual-billing mode. Acknowledge
    // the event without acting on it so the provider stops retrying.
    return NextResponse.json({ ok: true, note: 'billing-mode' })
  }

  const signature = request.headers.get('x-razorpay-signature')
  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ success: false, message: 'Invalid signature' }, { status: 401 })
  }

  let root: { event?: unknown; payload?: unknown }
  try {
    root = JSON.parse(rawBody) as { event?: unknown; payload?: unknown }
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON' }, { status: 400 })
  }

  const type = typeof root.event === 'string' ? root.event : ''
  const payload = asObj(root.payload)

  const subscriptionEntity = asObj(asObj(payload?.subscription)?.entity)
  const paymentEntity = asObj(asObj(payload?.payment)?.entity)
  const razSubId =
    (subscriptionEntity && typeof subscriptionEntity.id === 'string' ? subscriptionEntity.id : null) ??
    (paymentEntity && typeof paymentEntity.id === 'string' ? (asObj(asObj(payload?.subscription)?.notes)?.rzp_subscription_id as string) ?? null : null) ??
    null

  if (!razSubId) return NextResponse.json({ ok: true })

  try {
    const subscription = await prisma.subscription.findFirst({
      where: { razorpay_sub_id: razSubId },
      select: { subscription_id: true, hospital_id: true, plan_id: true },
    })

    if (!subscription) {
      console.error(`[razorpay-webhook] ${type} for unknown subscription ${razSubId}`)
      return NextResponse.json({ ok: true })
    }

    if (type === 'payment.captured') {
      const amount = Number(paymentEntity?.amount ?? 0) / 100
      const currency = typeof paymentEntity?.currency === 'string' ? paymentEntity.currency : 'INR'
      const rzpPaymentId = typeof paymentEntity?.id === 'string' ? paymentEntity.id : null
      const rzpOrderId = typeof paymentEntity?.order_id === 'string' ? paymentEntity.order_id : null

      await prisma.$transaction([
        prisma.subscription_payment.create({
          data: {
            subscription_id: subscription.subscription_id,
            hospital_id: subscription.hospital_id,
            amount,
            currency,
            status: 'paid',
            payment_method: 'razorpay',
            razorpay_payment_id: rzpPaymentId,
            razorpay_order_id: rzpOrderId,
            paid_at: new Date(),
            payload_json: (JSON.parse(JSON.stringify(paymentEntity ?? {})) as Prisma.InputJsonValue) ?? undefined,
          },
        }),
        prisma.subscription.update({
          where: { subscription_id: subscription.subscription_id },
          data: {
            status: 'active',
            trial_end_at: null,
            current_period_start: { set: new Date() },
            current_period_end: { set: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
            auto_renew: true,
            cancel_at: null,
          },
        }),
      ])
    } else if (type === 'subscription.charged' || type === 'subscription.activated') {
      await prisma.subscription.update({
        where: { subscription_id: subscription.subscription_id },
        data: { status: 'active', cancel_at: null },
      })
    } else if (type === 'subscription.completed') {
      await prisma.subscription.update({
        where: { subscription_id: subscription.subscription_id },
        data: { status: 'completed', auto_renew: false },
      })
    } else if (type === 'subscription.cancelled') {
      await prisma.subscription.update({
        where: { subscription_id: subscription.subscription_id },
        data: { status: 'canceled', cancel_at: new Date(), auto_renew: false },
      })
    }

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error(`[razorpay-webhook] ${type} failed:`, e)
    return NextResponse.json({ ok: true })
  }
}