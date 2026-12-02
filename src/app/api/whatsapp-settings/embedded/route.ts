import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { toSettingsView } from '@/lib/whatsapp-settings'
import { getEmbeddedCredentials } from '@/lib/saas-whatsapp'

export const dynamic = 'force-dynamic'

/**
 * POST /api/whatsapp-settings/embedded
 *
 * Completes a hospital's Meta Embedded Signup using the platform's shared
 * Meta App (super-admin control plane owns the app id + secret; the hospital
 * only ever holds the short-lived `code` from the FB login popup).
 *
 * Body: `{ code, signupData: { waba_id, phone_number_id, business_id } }`.
 * Mirrors the wapi-crm `embedded-signup/connection` flow: exchange the code
 * for an access token, subscribe the WABA to the app, read the phone display
 * number, then store everything on the tenant's `whatsapp_settings` row as
 * `connection_type = 'meta_waba'` so every existing send path (OT billing,
 * test estimates, templates, logs) works unchanged.
 *
 * Codes are single-use (5-minute replay guard). Requires the hospital
 * `userManagement` edit grant; platform sessions have no tenant and are
 * refused.
 */

const GRAPH_TIMEOUT_MS = 45_000

/** Single-use auth codes, mirroring wapi-crm's `processedAuthCodes`. */
const seenCodes = new Map<string, number>()
const CODE_TTL_MS = 5 * 60 * 1000

function claimCode(code: string): boolean {
  const now = Date.now()
  for (const [c, at] of seenCodes) {
    if (now - at > CODE_TTL_MS) seenCodes.delete(c)
  }
  if (seenCodes.has(code)) return false
  seenCodes.set(code, now)
  return true
}

async function graphGet<T>(url: string, token?: string): Promise<T> {
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(GRAPH_TIMEOUT_MS),
  })
  const body = (await res.json().catch(() => null)) as {
    error?: { message?: string; code?: number }
  } & T
  if (!res.ok) {
    throw new Error(
      body?.error?.message ?? `Meta Graph request failed (HTTP ${res.status})`
    )
  }
  return body as T
}

async function graphPost(url: string, token: string): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(GRAPH_TIMEOUT_MS),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
    throw new Error(body?.error?.message ?? `Meta subscribe failed (HTTP ${res.status})`)
  }
}

export async function POST(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as {
    code?: unknown
    signupData?: { waba_id?: unknown; phone_number_id?: unknown; business_id?: unknown }
  } | null

  const code = typeof body?.code === 'string' ? body.code.trim() : ''
  const wabaId =
    typeof body?.signupData?.waba_id === 'string' ? body.signupData.waba_id.trim() : ''
  const phoneNumberId =
    typeof body?.signupData?.phone_number_id === 'string'
      ? body.signupData.phone_number_id.trim()
      : ''
  const businessId =
    typeof body?.signupData?.business_id === 'string' ? body.signupData.business_id.trim() : ''

  if (!code || !wabaId || !phoneNumberId || !businessId) {
    return NextResponse.json(
      { success: false, message: 'Invalid signup payload. Re-run the Meta connect step.' },
      { status: 400 }
    )
  }
  if (!claimCode(code)) {
    return NextResponse.json(
      { success: false, message: 'This authorization code was already used.' },
      { status: 400 }
    )
  }

  const creds = await getEmbeddedCredentials()
  if (!creds) {
    return NextResponse.json(
      {
        success: false,
        message:
          'Embedded Signup is not enabled on the platform. Ask the super-admin to configure the shared Meta App.',
      },
      { status: 503 }
    )
  }

  try {
    // 1. Code → access token with the platform's shared Meta App.
    const tokenRes = await graphGet<{ access_token?: string }>(
      `https://graph.facebook.com/${creds.apiVersion}/oauth/access_token?` +
        new URLSearchParams({
          client_id: creds.appId,
          client_secret: creds.appSecret,
          code,
        }).toString()
    )
    const accessToken = tokenRes.access_token
    if (!accessToken) throw new Error('Meta did not return an access token.')

    // 2. Subscribe the WABA to the platform app (enables webhooks/delivery).
    await graphPost(
      `https://graph.facebook.com/${creds.apiVersion}/${wabaId}/subscribed_apps`,
      accessToken
    )

    // 3. Read the connected number's display details.
    const phone = await graphGet<{
      display_phone_number?: string
      verified_name?: string
    }>(
      `https://graph.facebook.com/${creds.apiVersion}/${phoneNumberId}?` +
        new URLSearchParams({
          fields: 'display_phone_number,verified_name',
        }).toString(),
      accessToken
    )

    // 4. Store on the tenant row in the same shape the manual form writes, so
    // every downstream reader (`loadActiveSettings`, templates sync, logs)
    // works without branching.
    const current = await prisma.whatsapp_settings.findFirst({
      where: { hospital_id: tenant.hospitalId },
      orderBy: { id: 'asc' },
    })
    const data = {
      connection_type: 'meta_waba',
      waba_phone_number_id: phoneNumberId,
      waba_whatsapp_business_id: wabaId,
      waba_registered_phone_number: phone.display_phone_number ?? null,
      waba_business_id: businessId,
      waba_access_token: accessToken,
      is_active: 1,
      updated_at: new Date(),
    }
    if (current) {
      await prisma.whatsapp_settings.update({ where: { id: current.id }, data })
    } else {
      // `api_key` / `phone_id` are NOT NULL: blank because this tenant uses
      // Meta rather than the legacy gateway (same convention as the PUT route).
      await prisma.whatsapp_settings.create({
        data: { ...data, hospital_id: tenant.hospitalId, api_key: '', phone_id: '' },
      })
    }

    const saved = await prisma.whatsapp_settings.findFirst({
      where: { hospital_id: tenant.hospitalId },
      orderBy: { id: 'asc' },
    })
    return NextResponse.json({
      success: true,
      message: 'WhatsApp connected via Meta.',
      data: toSettingsView(saved),
    })
  } catch (error) {
    console.error('[whatsapp-settings] embedded connect failed:', (error as Error).message)
    return NextResponse.json(
      { success: false, message: (error as Error).message || 'Meta connect failed.' },
      { status: 502 }
    )
  }
}
