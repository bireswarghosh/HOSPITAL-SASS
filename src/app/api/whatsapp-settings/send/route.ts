import { NextResponse, type NextRequest } from 'next/server'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'
import { rateLimit, clientIp } from '@/lib/rate-limit'
import {
  buildFullMessageText,
  connectionTypeOf,
  dispatchWhatsAppMessage,
  loadActiveSettings,
  recordMessageLog,
  sendEnabled,
  WhatsAppGatewayError,
} from '@/lib/whatsapp-gateway'
import { normalisePhone } from '@/lib/whatsapp-settings'

export const dynamic = 'force-dynamic'

const MESSAGE_TYPES = ['text', 'document', 'template'] as const
type MessageType = (typeof MESSAGE_TYPES)[number]

/**
 * POST /api/whatsapp-settings/send
 *
 * Port of legacy `POST /api/v1/whatsapp-new/send`, which the Testing Center and
 * the per-template "Send Test Message" button both called.
 *
 * Three deliberate differences from legacy:
 *
 *  1. **Secrets stay server-side.** Legacy had the browser hold the API key and
 *     post straight to the provider, so the key was readable in devtools and in
 *     any proxy log. Here the stored row is read on the server and the browser
 *     only ever supplies content.
 *  2. **Off unless opted in.** A send is an irreversible real-world effect on a
 *     real handset, so this is gated on `WHATSAPP_SEND_ENABLED=true` like the
 *     ot-billing and test-estimate WhatsApp routes. It returns 503 with the
 *     reason rather than silently failing at the provider.
 *  3. **Rate limited.** Legacy had none, so a double-click could bill a patient
 *     twice. The limit is per session and per IP, both of which must pass.
 *
 * The log write still happens on failure, because that audit trail is the point
 * of the Logs tab: a refused send is exactly the row someone needs to see.
 */
export async function POST(request: NextRequest) {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canEdit) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  if (!sendEnabled()) {
    return NextResponse.json(
      {
        success: false,
        code: 'WHATSAPP_DISABLED',
        message:
          'WhatsApp sending is turned off. Set WHATSAPP_SEND_ENABLED=true to enable it, then try again.',
      },
      { status: 503 }
    )
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ success: false, message: 'Request body must be a JSON object' }, { status: 400 })
  }

  const rawContact = String(body.contactNo ?? body.contact_no ?? '').trim()
  if (!rawContact) {
    return NextResponse.json({ success: false, message: 'Recipient phone number is required' }, { status: 400 })
  }

  const rawType = String(body.messageType ?? 'text')
  if (!MESSAGE_TYPES.includes(rawType as MessageType)) {
    return NextResponse.json(
      { success: false, message: `messageType must be one of: ${MESSAGE_TYPES.join(', ')}` },
      { status: 400 }
    )
  }
  const messageType = rawType as MessageType

  const settings = await loadActiveSettings()
  if (!settings) {
    return NextResponse.json(
      { success: false, message: 'WhatsApp is not configured yet. Save credentials first.' },
      { status: 400 }
    )
  }

  const contact = normalisePhone(rawContact)
  if (contact.length < 8) {
    return NextResponse.json({ success: false, message: 'That recipient number is not usable.' }, { status: 400 })
  }

  // Both buckets must pass: a shared session should not bypass the per-IP
  // bound, and several users behind one NAT should not bypass the per-session
  // bound. The longer wait wins so a client that retries early is not throttled
  // again by the bucket that has not reset yet.
  const sessionLimit = rateLimit(`wa-send:${access.userId}`, 20, 60_000)
  const ipLimit = rateLimit(`wa-send-ip:${clientIp(request)}`, 20, 60_000)
  if (!sessionLimit.allowed || !ipLimit.allowed) {
    const retryAfter = Math.max(
      sessionLimit.allowed ? 0 : sessionLimit.retryAfter,
      ipLimit.allowed ? 0 : ipLimit.retryAfter
    )
    return NextResponse.json(
      { success: false, message: 'Too many test messages. Wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } }
    )
  }

  const templateName = body.templateName ? String(body.templateName) : null
  const message = body.message ? String(body.message) : ''
  const mediaUrl = body.mediaUrl ? String(body.mediaUrl) : null

  if (messageType === 'document' && !mediaUrl) {
    return NextResponse.json(
      { success: false, message: 'A PDF URL is required to send a document.' },
      { status: 400 }
    )
  }
  if (messageType === 'template' && !templateName) {
    return NextResponse.json(
      { success: false, message: 'A template name is required to send a template.' },
      { status: 400 }
    )
  }
  if (messageType === 'text' && !message.trim()) {
    return NextResponse.json({ success: false, message: 'Message text is required' }, { status: 400 })
  }

  const components = Array.isArray(body.templateComponents)
    ? (body.templateComponents as Array<{ type: string; parameters?: Array<{ type: string; text?: string }> }>)
    : null
  const logText = await buildFullMessageText({ templateName, templateComponents: components, rawMessage: message, hospitalId: settings.hospital_id })

  // Computed once, before the try, so the success and failure log rows agree.
  // Inferring the role from the admin number keeps the Logs tab's `role` filter
  // meaningful for a test message sent to the hospital's own line.
  const recipientRole = body.recipientRole
    ? String(body.recipientRole)
    : contact === normalisePhone(settings.admin_phone)
      ? 'admin'
      : 'patient'

  try {
    const result = await dispatchWhatsAppMessage(settings, {
      contactNo: contact,
      messageType,
      message,
      mediaUrl,
      fileName: body.fileName ? String(body.fileName) : null,
      templateName,
      languageCode: body.languageCode ? String(body.languageCode) : null,
      templateComponents: components,
    })

    await recordMessageLog({
      hospitalId: settings.hospital_id,
      recipientNumber: contact,
      recipientName: body.recipientName ? String(body.recipientName) : null,
      recipientRole,
      templateKey: templateName,
      messageType,
      messageText: logText,
      mediaUrl,
      status: 'SUCCESS',
      provider: result.provider,
      waMessageId: result.waMessageId,
    })

    return NextResponse.json({
      success: true,
      message:
        result.provider === 'meta_waba'
          ? 'Message sent via Meta Cloud API'
          : 'Message sent via the QR gateway',
      data: result.response,
    })
  } catch (error) {
    const status = error instanceof WhatsAppGatewayError ? error.status : 500
    const message =
      error instanceof WhatsAppGatewayError ? error.message : 'Failed to send the message.'

    if (!(error instanceof WhatsAppGatewayError)) {
      console.error('[whatsapp-settings] send failed:', (error as Error).message)
    }

    await recordMessageLog({
      hospitalId: settings.hospital_id,
      recipientNumber: contact,
      recipientRole,
      templateKey: templateName,
      messageType,
      messageText: logText,
      mediaUrl,
      status: 'FAILED',
      provider: connectionTypeOf(settings),
      waMessageId: null,
    })

    return NextResponse.json({ success: false, message }, { status })
  }
}
