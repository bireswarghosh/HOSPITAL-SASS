import { NextResponse, type NextRequest } from 'next/server'
import { requireSaasAccess } from '@/lib/saas-access'
import { logSaasAction } from '@/lib/saas-log'
import {
  getSaasWhatsAppConfig,
  getWhatsAppFleetSummary,
  saveSaasWhatsAppConfig,
} from '@/lib/saas-whatsapp'

/**
 * GET /api/saas-admin/settings/whatsapp — platform WhatsApp SaaS config.
 *
 * Super-admin control plane for the shared Meta App (app id,
 * Embedded Signup configuration id, API version) plus the connection-method
 * allow-list hospitals may use. Never contains secrets: only `hasX` flags
 * and masked tails, with a fleet summary (hospitals per connection type).
 */
export async function GET(request: NextRequest) {
  const access = await requireSaasAccess({ request })
  if (access instanceof NextResponse) return access

  try {
    const [config, fleet] = await Promise.all([
      getSaasWhatsAppConfig(),
      getWhatsAppFleetSummary(),
    ])
    return NextResponse.json({ success: true, data: { ...config, fleet } })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'WhatsApp config read failed' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/saas-admin/settings/whatsapp — save the platform WhatsApp config.
 *
 * Body: `{ metaAppId?, appSecret?, clearAppSecret?, metaConfigurationId?,
 * whatsappApiVersion?, webhookVerifyToken?, clearWebhookVerifyToken?,
 * allowManual?, allowEmbedded?, allowQrLegacy?, isActive? }`.
 * Secrets are write-only: omitting one keeps the stored value, an explicit
 * non-empty string replaces it, and `clear*` wipes it. Write role required;
 * the mutation is audited in `saas_activity_log`.
 */
export async function POST(request: NextRequest) {
  const access = await requireSaasAccess({ write: true, request })
  if (access instanceof NextResponse) return access

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 })
  }

  const bool = (v: unknown): boolean | undefined =>
    typeof v === 'boolean' ? v : undefined

  try {
    const data = await saveSaasWhatsAppConfig(
      {
        metaAppId: typeof body.metaAppId === 'string' ? body.metaAppId : undefined,
        appSecret: typeof body.appSecret === 'string' ? body.appSecret : undefined,
        clearAppSecret: body.clearAppSecret === true,
        metaConfigurationId:
          typeof body.metaConfigurationId === 'string' ? body.metaConfigurationId : undefined,
        whatsappApiVersion:
          typeof body.whatsappApiVersion === 'string' ? body.whatsappApiVersion : undefined,
        webhookVerifyToken:
          typeof body.webhookVerifyToken === 'string' ? body.webhookVerifyToken : undefined,
        clearWebhookVerifyToken: body.clearWebhookVerifyToken === true,
        allowManual: bool(body.allowManual),
        allowEmbedded: bool(body.allowEmbedded),
        allowQrLegacy: bool(body.allowQrLegacy),
        isActive: bool(body.isActive),
      },
      access.admin.id
    )
    await logSaasAction({
      admin: access.admin,
      action: 'whatsapp.config.update',
      page: '/saas-admin/settings',
      details: `Updated WhatsApp SaaS config (methods: ${data.enabledMethods.join(',') || 'none'})`,
      request,
    })
    return NextResponse.json({ success: true, data, message: 'WhatsApp platform config saved' })
  } catch (e) {
    return NextResponse.json(
      { success: false, message: e instanceof Error ? e.message : 'WhatsApp config save failed' },
      { status: 400 }
    )
  }
}
