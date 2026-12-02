import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { toSettingsView, validateSettingsInput } from '@/lib/whatsapp-settings'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * GET /api/whatsapp-settings
 *
 * Port of legacy `GET /api/v1/whatsapp-new/settings`, with the credentials
 * removed from the response.
 *
 * Legacy rewrote `base_url`, `api_key` and `phone_id` on the fly whenever
 * `connection_type = 'meta_waba'`, pointing them at its own
 * `/api/v1/whatsapp` compat shim. Nothing in this port needs that indirection,
 * and doing it would have handed the browser a URL that no longer exists, so the
 * stored values are returned as saved.
 */
export async function GET() {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  // Scoped to the caller's tenant: this row carries the gateway API key, so an
  // unfiltered `findFirst` would hand one hospital's credential to another.
  const row = await prisma.whatsapp_settings.findFirst({
    where: { hospital_id: tenant.hospitalId },
    orderBy: { id: 'asc' },
  })
  return NextResponse.json({ success: true, data: toSettingsView(row) })
}

/**
 * PUT /api/whatsapp-settings
 *
 * Port of legacy `PUT /api/v1/whatsapp-new/settings`, with secrets treated as
 * write-only.
 *
 * `api_key` and `waba_access_token` are merged rather than overwritten: a
 * payload that omits them keeps the stored value, an explicit empty string is
 * ignored, and `clearApiKey` / `clearWabaAccessToken` are the only ways to wipe
 * one. Legacy could not express any of this because it posted back the plaintext
 * it had been served.
 */
export async function PUT(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const current = await prisma.whatsapp_settings.findFirst({
    where: { hospital_id: tenant.hospitalId },
    orderBy: { id: 'asc' },
  })

  const parsed = validateSettingsInput(body, {
    apiKey: current?.api_key ?? '',
    wabaAccessToken: current?.waba_access_token ?? '',
  })
  if (!parsed.ok) {
    return NextResponse.json({ success: false, message: parsed.message }, { status: 400 })
  }

  const input = parsed.data

  // `undefined` means "no change", an empty string means "wipe", a non-empty
  // string is the replacement. `waba_access_token` is a nullable column so a
  // clear writes NULL; `api_key` is NOT NULL, so its clear writes '' instead.
  // Both are falsy, which is what `maskSecret` and the required-credential check
  // already treat as "not configured", so an empty key is genuinely unusable
  // rather than a credential that silently still works.
  const apiKey = input.apiKey === undefined ? undefined : input.apiKey ?? ''
  const wabaAccessToken =
    input.wabaAccessToken === undefined ? undefined : input.wabaAccessToken

  const data = {
    connection_type: input.connectionType,
    base_url: input.baseUrl.trim().replace(/\/+$/, ''),
    phone_id: input.phoneId,
    waba_phone_number_id: input.wabaPhoneNumberId || null,
    waba_whatsapp_business_id: input.wabaWhatsappBusinessId || null,
    waba_app_id: input.wabaAppId || null,
    waba_registered_phone_number: input.wabaRegisteredPhoneNumber || null,
    waba_business_id: input.wabaBusinessId || null,
    webhook_verify_token: input.webhookVerifyToken || null,
    admin_phone: input.adminPhone || null,
    updated_at: new Date(),
    ...(apiKey !== undefined ? { api_key: apiKey } : {}),
    ...(wabaAccessToken !== undefined ? { waba_access_token: wabaAccessToken } : {}),
  }

  try {
    if (current) {
      await prisma.whatsapp_settings.update({ where: { id: current.id }, data })
    } else {
      // `api_key` and `phone_id` are NOT NULL, so a first-ever row carries
      // empty strings when the operator is configuring Meta rather than the
      // gateway. Validation above already guaranteed the credentials for the
      // selected mode, so the unused pair is simply blank.
      await prisma.whatsapp_settings.create({
        data: {
          ...data,
          hospital_id: tenant.hospitalId,
          api_key: apiKey ?? '',
          phone_id: input.phoneId,
          is_active: 1,
        },
      })
    }
  } catch (error) {
    console.error('[whatsapp-settings] save failed:', (error as Error).message)
    return NextResponse.json(
      { success: false, message: 'Could not save the WhatsApp settings.' },
      { status: 500 }
    )
  }

  const saved = await prisma.whatsapp_settings.findFirst({
    where: { hospital_id: tenant.hospitalId },
    orderBy: { id: 'asc' },
  })
  return NextResponse.json({
    success: true,
    message: 'Settings updated successfully',
    data: toSettingsView(saved),
  })
}
