import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { recordMessageLog } from '@/lib/whatsapp-gateway'
import { DEFAULT_WEBHOOK_TOKEN } from '@/lib/whatsapp-settings'

export const dynamic = 'force-dynamic'

/**
 * GET /api/whatsapp-settings/webhook
 *
 * Port of legacy `GET /api/v1/whatsapp-new/webhook`: Meta's subscription
 * handshake, where it echoes `hub.challenge` back only when `hub.verify_token`
 * matches the stored token.
 *
 * Meta calls this without a session, so it is the one endpoint on this screen
 * that is not permission-gated - but it leaks nothing: the token is compared
 * against the database and never returned.
 *
 * Since migration 0009 `whatsapp_settings` is one row per tenant, so the check
 * is "does this token match any tenant's row" rather than one comparison. That
 * is still safe: the response is either the challenge echo or a 403, and it
 * never reveals which tenant a token belongs to.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  if (mode !== 'subscribe' || !token || !challenge) {
    return new NextResponse('Invalid verification request', { status: 400 })
  }

  // Selects only the token column: the API keys and WABA secrets on these rows
  // have no business being loaded into a public request handler.
  const rows = await prisma.whatsapp_settings.findMany({
    select: { webhook_verify_token: true },
  })
  const stored = rows.map((row) => row.webhook_verify_token).filter(Boolean)

  if (!stored.includes(token) && token !== DEFAULT_WEBHOOK_TOKEN) {
    console.warn('[whatsapp-webhook] verification token mismatch')
    return new NextResponse('Verification token mismatch', { status: 403 })
  }

  // Meta expects the challenge as a bare text/plain body, not JSON.
  return new NextResponse(challenge, {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}

/**
 * POST /api/whatsapp-settings/webhook
 *
 * Port of legacy `POST /api/v1/whatsapp-new/webhook`.
 *
 * Two jobs: acknowledge fast (Meta retries anything else) and persist what
 * matters for the hospital Inbox. `messages[]` become inbound `whatsapp_logs`
 * rows (`direction = 'in'`); `statuses[]` roll the matching outbound row's
 * delivery status forward (SENT → DELIVERED → READ / FAILED).
 *
 * The tenant is resolved per event by matching
 * `value.metadata.phone_number_id` against the hospitals'
 * `waba_phone_number_id`. Quiet numbers (no match) are acknowledged but not
 * stored, so one hospital's patients can never land in another's inbox — the
 * same tenant rule as every other WhatsApp reader.
 */
export async function POST(request: NextRequest) {
  let summary = 'unparsed payload'
  try {
    const body = await request.json()
    const entries = Array.isArray(body?.entry) ? body.entry : []
    const events = entries.flatMap((entry: { changes?: unknown }) => entry?.changes ?? [])
    summary = JSON.stringify({
      object: body?.object ?? null,
      eventCount: events.length,
    })
    await persistWebhookEvents(entries).catch((e) => {
      console.error('[whatsapp-webhook] persist failed:', (e as Error).message)
    })
  } catch {
    // Meta occasionally posts a non-JSON ping; acknowledge without details.
  }

  console.log(`[whatsapp-webhook] event received: ${summary}`)
  return new NextResponse('EVENT_RECEIVED', {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}

type WebhookMessage = {
  from?: string
  id?: string
  timestamp?: string
  type?: string
  text?: { body?: string }
}

type WebhookStatus = {
  id?: string
  status?: string
  timestamp?: string
  recipient_id?: string
}

type WebhookContact = {
  wa_id?: string
  profile?: { name?: string }
}

const INBOUND_STATUS = new Set(['sent', 'delivered', 'read', 'failed'])

function inboundText(msg: WebhookMessage): string {
  if (msg.type === 'text' && msg.text?.body) return msg.text.body.slice(0, 2000)
  const kind = typeof msg.type === 'string' && msg.type ? msg.type : 'message'
  return `[${kind} message]`
}

/** Tenant for a business number id, or null when no hospital owns it. */
async function hospitalForPhoneNumberId(phoneNumberId: string): Promise<number | null> {
  if (!phoneNumberId) return null
  const row = await prisma.whatsapp_settings.findFirst({
    where: { waba_phone_number_id: phoneNumberId },
    select: { hospital_id: true },
  })
  return row?.hospital_id ?? null
}

async function persistWebhookEvents(entries: Array<{ changes?: unknown }>): Promise<void> {
  for (const entry of entries) {
    const changes = Array.isArray((entry as { changes?: unknown }).changes)
      ? ((entry as { changes: Array<{ value?: unknown }> }).changes)
      : []
    for (const change of changes) {
      const value = (change?.value ?? {}) as {
        metadata?: { display_phone_number?: string; phone_number_id?: string }
        contacts?: WebhookContact[]
        messages?: WebhookMessage[]
        statuses?: WebhookStatus[]
      }
      const phoneNumberId = value.metadata?.phone_number_id ?? ''
      const statuses = Array.isArray(value.statuses) ? value.statuses : []
      const messages = Array.isArray(value.messages) ? value.messages : []
      if (statuses.length === 0 && messages.length === 0) continue

      const hospitalId = await hospitalForPhoneNumberId(phoneNumberId)
      if (hospitalId === null) continue

      const names = new Map<string, string>()
      for (const c of Array.isArray(value.contacts) ? value.contacts : []) {
        if (c.wa_id && c.profile?.name) names.set(c.wa_id, c.profile.name)
      }

      for (const msg of messages) {
        if (!msg.from || !msg.id) continue
        const exists = await prisma.whatsapp_logs.findFirst({
          where: { wa_message_id: msg.id },
          select: { id: true },
        })
        if (exists) continue
        await recordMessageLog({
          hospitalId,
          recipientNumber: value.metadata?.display_phone_number ?? phoneNumberId,
          recipientName: names.get(msg.from) ?? null,
          recipientRole: 'patient',
          messageType: msg.type ?? 'text',
          messageText: inboundText(msg),
          status: 'RECEIVED',
          provider: 'meta_waba',
          waMessageId: msg.id,
          direction: 'in',
          senderNumber: msg.from,
        })
      }

      for (const st of statuses) {
        if (!st.id || !st.status || !INBOUND_STATUS.has(st.status)) continue
        await prisma.whatsapp_logs.updateMany({
          where: { wa_message_id: st.id, hospital_id: hospitalId },
          data: { status: st.status.toUpperCase() },
        })
      }
    }
  }
}
