import 'server-only'
import { createHmac } from 'node:crypto'

/**
 * Platform-level Razorpay billing.
 *
 * This is a thin HTTP client over the Razorpay API (no SDK dependency). Every
 * function is gated on `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` being present,
 * so the console works end-to-end in an offline "manual billing" mode before
 * keys exist: administrators record payments directly against a subscription,
 * which is what the subscription detail screen falls back to when
 * `razorpayConfigured()` is false.
 *
 * Getting keys live changes nothing structurally - a subscription carries its
 * `razorpay_sub_id`, payments store the Razorpay ids, and `/api/webhooks/razorpay`
 * reconciles the two sides. The pieces are built now; they just stay dormant
 * until an operator sets the environment.
 */

const RAZORPAY_BASE = 'https://api.razorpay.com'

export function razorpayKeyId(): string {
  return process.env.RAZORPAY_KEY_ID?.trim() ?? ''
}

export function razorpayKeySecret(): string {
  return process.env.RAZORPAY_KEY_SECRET?.trim() ?? ''
}

export function razorpayWebhookSecret(): string {
  return process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? ''
}

/** True when the live API can be called (both credentials present). */
export function razorpayConfigured(): boolean {
  return Boolean(razorpayKeyId() && razorpayKeySecret())
}

/** True when webhook events can be verified. */
export function razorpayWebhookConfigured(): boolean {
  return Boolean(razorpayWebhookSecret())
}

function amountInPaise(amount: number, currency = 'INR'): number {
  const scale = currency === 'INR' ? 100 : 100
  return Math.round(amount * scale)
}

async function razorpayFetch(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<Record<string, unknown>> {
  const auth = `Basic ${Buffer.from(`${razorpayKeyId()}:${razorpayKeySecret()}`).toString('base64')}`
  const res = await fetch(RAZORPAY_BASE + path, {
    method: init.method ?? 'GET',
    headers: {
      Authorization: auth,
      'Content-Type': 'application/json',
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const text = await res.text()
  let data: Record<string, unknown> | null = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { raw: text }
  }
  if (!res.ok || data === null) {
    throw new Error(`Razorpay ${path} failed (${res.status}): ${text.slice(0, 300)}`)
  }
  return data
}

/**
 * Create a recurring (or single-charge) subscription on Razorpay.
 *
 * Uses the Subscriptions API: a plan is created for the invoice item, then a
 * subscription of `total_count` payments is opened and immediately charged when
 * `total_count` is 1. The returned `id` is stored on `subscription.razorpay_sub_id`
 * and reconciled by the webhook.
 */
export async function createRazorpaySubscription(input: {
  planName: string
  amount: number
  currency?: string
  period: 'monthly' | 'yearly'
  renterId?: string
  subscriptionId: number
  hospitalId: number
  hospitalName: string
  totalCount?: number
}): Promise<{ razorpaySubId: string }> {
  if (!razorpayConfigured()) {
    throw new Error('Razorpay is not configured')
  }
  const currency = input.currency ?? 'INR'
  const plan = await razorpayFetch('/v1/plans', {
    method: 'POST',
    body: {
      period: input.period,
      interval: 1,
      item: {
        name: input.planName,
        amount: amountInPaise(input.amount, currency),
        currency,
      },
      notes: {
        hospital_id: String(input.hospitalId),
        subscription_id: String(input.subscriptionId),
      },
    },
  })
  const planId = String(plan.id)

  const subscription = await razorpayFetch('/v1/subscriptions', {
    method: 'POST',
    body: {
      plan_id: planId,
      total_count: input.totalCount ?? 1,
      customer_notify: 1,
      notes: {
        hospital_id: String(input.hospitalId),
        subscription_id: String(input.subscriptionId),
        hospital: input.hospitalName,
        renter_id: input.renterId ?? '',
      },
    },
  })
  return { razorpaySubId: String(subscription.id) }
}

/** Verify a webhook payload against its `x-razorpay-signature`. */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string | null
): boolean {
  const secret = razorpayWebhookSecret()
  if (!secret || !signature) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex')
  return expected === signature
}