import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import { createRazorpaySubscription, razorpayConfigured } from '@/lib/razorpay'

/**
 * `POST /api/saas-admin/subscriptions/[id]/razorpay`
 *
 * Open a live Razorpay subscription for the hospital. Requires
 * `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET`; without them the console operates
 * in manual-billing mode and this answers 409 with a coded message the UI can
 * surface instead of a hard failure.
 *
 * The amount is the plan price for the chosen period. The generated
 * `razorpay_sub_id` is stored on the subscription and reconciled by
 * `/api/webhooks/razorpay` when the payment lands.
 */

type Ctx = { params: Promise<{ id: string }> }

export async function POST(request: NextRequest, { params }: Ctx) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  if (!razorpayConfigured()) {
    return NextResponse.json(
      {
        success: false,
        message: 'Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or record the payment manually.',
        code: 'RAZORPAY_NOT_CONFIGURED',
      },
      { status: 409 }
    )
  }

  const { id } = await params
  const subscriptionId = Number(id)
  if (!Number.isInteger(subscriptionId)) {
    return NextResponse.json({ success: false, message: 'Invalid subscription id' }, { status: 400 })
  }

  let body: { period?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }
  const period = body.period === 'yearly' ? 'yearly' : 'monthly'

  const sub = await prisma.subscription.findUnique({
    where: { subscription_id: subscriptionId },
    select: {
      subscription_id: true,
      hospital_id: true,
      plan: { select: { name: true, price_monthly: true, price_yearly: true, currency: true } },
      hospital: { select: { hospital_name: true } },
    },
  })
  if (!sub) return NextResponse.json({ success: false, message: 'Subscription not found' }, { status: 404 })

  const amount = Number(period === 'yearly' ? sub.plan.price_yearly : sub.plan.price_monthly)
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json(
      { success: false, message: `This plan has no ${period} price to charge` },
      { status: 400 }
    )
  }

  try {
    const { razorpaySubId } = await createRazorpaySubscription({
      planName: sub.plan.name,
      amount,
      currency: sub.plan.currency,
      period,
      subscriptionId: sub.subscription_id,
      hospitalId: sub.hospital_id,
      hospitalName: sub.hospital.hospital_name,
    })
    await prisma.subscription.update({
      where: { subscription_id: subscriptionId },
      data: { razorpay_sub_id: razorpaySubId },
    })
    await logSaasAction({
      admin: access.admin,
      action: 'razorpay.subscription_create',
      page: `/saas-admin/subscriptions/${subscriptionId}`,
      details: `Opened Razorpay subscription ${razorpaySubId} (${period}, ${amount} ${sub.plan.currency}) for ${sub.hospital.hospital_name}`,
      request,
    })
    return NextResponse.json({
      success: true,
      data: { razorpaySubId },
      message: `Razorpay subscription ${razorpaySubId} opened for ${amount} ${sub.plan.currency}/${period}`,
    })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'Razorpay request failed' },
      { status: 502 }
    )
  }
}