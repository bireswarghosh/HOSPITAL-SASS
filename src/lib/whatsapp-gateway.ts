import 'server-only'

import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { normalisePhone, type WhatsAppConnectionType } from '@/lib/whatsapp-settings'

/**
 * Server-side WhatsApp dispatch.
 *
 * The legacy page called the gateway straight from the browser, which meant the
 * Appstrice API key shipped in client JS and was readable by anyone who opened
 * devtools. Everything that touches a credential or the network therefore lives
 * here, and the browser only ever passes message content.
 *
 * The two connection modes are the legacy ones:
 *  - `meta_waba` posts to `graph.facebook.com` with a bearer access token,
 *  - `qr_code` posts to the Appstrice gateway with an `X-Api-Key` header.
 *
 * Sending is irreversible and reaches a real handset, so `sendEnabled` gates
 * every entry point. That mirrors the ot-billing and test-estimate routes, which
 * are also off unless `WHATSAPP_SEND_ENABLED=true`.
 */

const GATEWAY_TIMEOUT_MS = 45_000
const GRAPH_VERSION = 'v20.0'

export class WhatsAppGatewayError extends Error {
  constructor(
    message: string,
    readonly status = 502
  ) {
    super(message)
  }
}

type StoredSettings = {
  hospital_id: number | null
  base_url: string
  api_key: string
  phone_id: string
  connection_type: string | null
  waba_phone_number_id: string | null
  waba_whatsapp_business_id: string | null
  waba_access_token: string | null
  admin_phone: string | null
}

/**
 * The calling tenant's settings row, or null when there is no tenant.
 *
 * This is where the tenant filter has to live. `whatsapp_settings` holds the
 * gateway API key and the Meta WABA access token, so before migration 0009 the
 * single global row meant one hospital's WhatsApp business was used for every
 * other hospital's OT bills and result alerts, and its credentials were readable
 * from any tenant's settings screen.
 *
 * Resolved from the caller's session rather than accepted as an argument,
 * because every send path funnels through here: a caller that forgot to filter
 * would get null - no message, no credential - instead of another tenant's
 * number.
 */
export async function loadActiveSettings(): Promise<StoredSettings | null> {
  const tenant = await getTenant()
  if (!tenant) return null

  const active = await prisma.whatsapp_settings.findFirst({
    where: { hospital_id: tenant.hospitalId, is_active: 1 },
    orderBy: { id: 'asc' },
  })
  if (active) return active
  // An inactive row is still that tenant's row, and reporting it is more useful
  // than pretending the tenant has never configured anything.
  return prisma.whatsapp_settings.findFirst({
    where: { hospital_id: tenant.hospitalId },
    orderBy: { id: 'asc' },
  })
}

/**
 * Settings for an explicit hospital, for sessionless callers (cron, scripts).
 * `loadActiveSettings` resolves the tenant from the caller's session; this
 * takes the id directly so scheduled work runs as the owning hospital rather
 * than failing closed on a missing session.
 */
export async function loadSettingsForHospital(hospitalId: number): Promise<StoredSettings | null> {
  const active = await prisma.whatsapp_settings.findFirst({
    where: { hospital_id: hospitalId, is_active: 1 },
    orderBy: { id: 'asc' },
  })
  if (active) return active
  return prisma.whatsapp_settings.findFirst({
    where: { hospital_id: hospitalId },
    orderBy: { id: 'asc' },
  })
}

export function sendEnabled(): boolean {
  return process.env.WHATSAPP_SEND_ENABLED === 'true'
}

export function connectionTypeOf(settings: StoredSettings | null): WhatsAppConnectionType {
  return settings?.connection_type === 'meta_waba' ? 'meta_waba' : 'qr_code'
}

/**
 * Reconstructs the rendered message for the log.
 *
 * Logs written before the full-text upgrade stored a `Template: <key>` marker,
 * so those rows cannot be recovered; anything else is stored verbatim.
 */
export async function buildFullMessageText(params: {
  templateName?: string | null
  templateComponents?: unknown
  rawMessage?: string | null
  /** Owning hospital: template bodies are per-tenant since migration 0055. */
  hospitalId?: number | null
}): Promise<string> {
  const { templateName, templateComponents, rawMessage, hospitalId } = params
  if (rawMessage && rawMessage.trim() !== '' && !rawMessage.startsWith('Template:')) {
    return rawMessage.trim()
  }

  if (templateName) {
    const row = await prisma.whatsapp_templates.findFirst({
      where: {
        template_key: templateName,
        ...(hospitalId !== undefined && hospitalId !== null ? { hospital_id: hospitalId } : {}),
      },
      select: { message_text: true },
    })
    if (row?.message_text) {
      const body = Array.isArray(templateComponents)
        ? templateComponents.find(
            (c): c is { type: string; parameters?: Array<{ text?: unknown }> } =>
              typeof c === 'object' && c !== null && (c as { type?: string }).type === 'body'
          )
        : undefined
      const values = (body?.parameters ?? []).map((p) => String(p.text ?? '').trim())

      let index = 0
      return row.message_text.replace(/\{(\d+|\w+)\}/g, (match) => {
        if (index < values.length) {
          const value = values[index++]
          return value !== '' ? value : match
        }
        return match
      })
    }
  }

  return rawMessage || (templateName ? `Template: ${templateName}` : 'WhatsApp Message')
}

type TemplateComponent = { type: string; parameters?: Array<{ type: string; text?: string }> }

export type SendInput = {
  contactNo: string
  messageType: 'text' | 'document' | 'template'
  message?: string | null
  mediaUrl?: string | null
  fileName?: string | null
  templateName?: string | null
  languageCode?: string | null
  templateComponents?: TemplateComponent[] | null
}

export type SendResult = {
  provider: 'meta_waba' | 'qr_code'
  waMessageId: string | null
  response: unknown
}

/**
 * Dispatches one message. Throws `WhatsAppGatewayError` on an upstream refusal;
 * the caller turns that into a status code.
 */
export async function dispatchWhatsAppMessage(
  settings: StoredSettings,
  input: SendInput
): Promise<SendResult> {
  const contact = normalisePhone(input.contactNo)
  if (contact.length < 8) {
    throw new WhatsAppGatewayError('Recipient phone number is not a usable number', 400)
  }

  const type = input.messageType
  const mediaUrl = input.mediaUrl?.trim() || null
  const fileName = input.fileName?.trim() || 'document.pdf'

  if (connectionTypeOf(settings) === 'meta_waba') {
    return sendViaMeta(settings, contact, type, input, mediaUrl, fileName)
  }
  return sendViaGateway(settings, contact, type, input, mediaUrl)
}

async function sendViaMeta(
  settings: StoredSettings,
  contact: string,
  type: SendInput['messageType'],
  input: SendInput,
  mediaUrl: string | null,
  fileName: string
): Promise<SendResult> {
  const token = settings.waba_access_token?.trim()
  const phoneId = settings.waba_phone_number_id?.trim()

  if (!token || !phoneId) {
    throw new WhatsAppGatewayError(
      'Meta WABA is selected but the phone number ID or access token is missing. Save the Meta credentials on this screen first.',
      400
    )
  }

  let payload: Record<string, unknown>

  if (type === 'template' && input.templateName) {
    const components: TemplateComponent[] = (input.templateComponents ?? []).map((component) =>
      component.parameters
        ? {
            ...component,
            parameters: component.parameters.map((p) => ({
              ...p,
              // Meta rejects an empty body parameter, and legacy substituted
              // 'N/A' at send time rather than failing the whole message.
              text: String(p.text ?? '').trim() || 'N/A',
            })),
          }
        : component
    )
    if (mediaUrl && !components.some((c) => c.type === 'header')) {
      components.push({
        type: 'header',
        parameters: [{ type: 'document', document: { link: mediaUrl, filename: fileName } } as never],
      })
    }
    payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: contact,
      type: 'template',
      template: {
        name: input.templateName,
        language: { code: input.languageCode || 'en' },
        components,
      },
    }
  } else if (type === 'document' && mediaUrl) {
    payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: contact,
      type: 'document',
      document: { link: mediaUrl, caption: input.message || 'Document', filename: fileName },
    }
  } else {
    payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: contact,
      type: 'text',
      text: { body: input.message || '' },
    }
  }

  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${phoneId}/messages`
  const response = await postJson(url, payload, { Authorization: `Bearer ${token}` })

  const messages = (response as { messages?: Array<{ id?: string }> } | null)?.messages
  return { provider: 'meta_waba', waMessageId: messages?.[0]?.id ?? null, response }
}

/** The QR gateway payload carries the media URL inline, so the filename is unused here. */
async function sendViaGateway(
  settings: StoredSettings,
  contact: string,
  type: SendInput['messageType'],
  input: SendInput,
  mediaUrl: string | null
): Promise<SendResult> {
  const apiKey = settings.api_key?.trim()
  if (!apiKey) {
    throw new WhatsAppGatewayError('The Appstrice API key is not configured.', 400)
  }

  const base = (settings.base_url || 'https://bapi.appstrice.com').trim().replace(/\/+$/, '')
  const payload: Record<string, unknown> = {
    contact_no: contact,
    whatsapp_phone_number_id: settings.phone_id,
    messageType: type,
    message: input.message || '',
    mediaUrl,
  }
  if (type === 'template' && input.templateName) {
    payload.templateName = input.templateName
    payload.languageCode = input.languageCode || 'en'
    payload.templateComponents = input.templateComponents ?? []
  }

  const response = await postJson(`${base}/api/whatsapp/send`, payload, { 'X-Api-Key': apiKey })
  // The gateway returns the id either at the top level or nested under `data`.
  const shape = (response ?? {}) as { data?: { id?: string }; id?: string }
  return {
    provider: 'qr_code',
    waMessageId: shape.data?.id ?? shape.id ?? null,
    response,
  }
}

async function postJson(
  url: string,
  body: unknown,
  headers: Record<string, string>
): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
      cache: 'no-store',
    })
  } catch (error) {
    const err = error as Error
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError'
    throw new WhatsAppGatewayError(
      timedOut ? 'The WhatsApp gateway did not respond in time.' : err.message || 'Gateway request failed',
      timedOut ? 504 : 502
    )
  }

  const raw = await response.text()
  let parsed: unknown = raw
  try {
    parsed = JSON.parse(raw)
  } catch {
    // Non-JSON upstream; surfaced as text in the error body.
  }

  if (!response.ok) {
    throw new WhatsAppGatewayError(
      `The WhatsApp gateway rejected the message (HTTP ${response.status})`,
      response.status
    )
  }
  return parsed
}

/**
 * Records one row in `whatsapp_logs`.
 *
 * Legacy truncated `message_text` to 2,000 characters and never let a logging
 * failure break a send, so the same slice and the same swallow are kept: the
 * message went out either way.
 */
export async function recordMessageLog(params: {
  recipientNumber: string
  recipientName?: string | null
  recipientRole?: string | null
  templateKey?: string | null
  messageType?: string | null
  messageText?: string | null
  mediaUrl?: string | null
  status?: string | null
  provider?: string | null
  waMessageId?: string | null
  /** Tenant owner. Defaults to the caller's session tenant (null when none). */
  hospitalId?: number | null
  /** 'out' for sends, 'in' for webhook-received patient messages. */
  direction?: string | null
  /** Patient number for inbound rows. */
  senderNumber?: string | null
}): Promise<void> {
  try {
    const tenant = await getTenant().catch(() => null)
    await prisma.whatsapp_logs.create({
      data: {
        hospital_id: params.hospitalId ?? tenant?.hospitalId ?? null,
        recipient_number: normalisePhone(params.recipientNumber),
        recipient_name: params.recipientName || null,
        recipient_role: params.recipientRole || 'patient',
        template_key: params.templateKey || null,
        message_type: params.messageType || 'template',
        message_text: params.messageText ? String(params.messageText).slice(0, 2000) : null,
        media_url: params.mediaUrl || null,
        status: params.status || 'SENT',
        provider: params.provider || 'business_api',
        wa_message_id: params.waMessageId || null,
        direction: params.direction || 'out',
        sender_number: params.senderNumber ? normalisePhone(params.senderNumber) : null,
      },
    })
  } catch (error) {
    console.error('[whatsapp] failed to record message log:', (error as Error).message)
  }
}

/** Fetches registered numbers, from Meta for WABA and the gateway otherwise. */
export async function fetchPhoneNumbers(
  settings: StoredSettings
): Promise<Array<{ id: string; display_phone_number?: string; verified_name?: string; quality_rating?: string }>> {
  if (connectionTypeOf(settings) === 'meta_waba') {
    const token = settings.waba_access_token?.trim()
    const wabaId = settings.waba_whatsapp_business_id?.trim()
    if (!token || !wabaId) {
      throw new WhatsAppGatewayError(
        'Meta WABA is selected but the Business ID or access token is missing.',
        400
      )
    }
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/${wabaId}/phone_numbers`
    let response: Response
    try {
      response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
        cache: 'no-store',
      })
    } catch (error) {
      const err = error as Error
      throw new WhatsAppGatewayError(err.message || 'Meta did not respond', 502)
    }
    const raw = await response.text()
    let parsed: { data?: unknown[] } | null = null
    try {
      parsed = JSON.parse(raw)
    } catch {
      parsed = null
    }
    if (!response.ok) {
      throw new WhatsAppGatewayError(`Meta rejected the phone number request (HTTP ${response.status})`, response.status)
    }
    return Array.isArray(parsed?.data) ? (parsed!.data as Array<{ id: string }>) : []
  }

  const apiKey = settings.api_key?.trim()
  if (!apiKey) {
    throw new WhatsAppGatewayError('The Appstrice API key is not configured.', 400)
  }
  const base = (settings.base_url || 'https://bapi.appstrice.com').trim().replace(/\/+$/, '')
  let response: Response
  try {
    response = await fetch(`${base}/api/whatsapp/phone-numbers`, {
      headers: { 'X-Api-Key': apiKey },
      signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
      cache: 'no-store',
    })
  } catch (error) {
    const err = error as Error
    throw new WhatsAppGatewayError(err.message || 'The gateway did not respond', 502)
  }
  const raw = await response.text()
  let parsed: unknown = raw
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = []
  }
  if (!response.ok) {
    throw new WhatsAppGatewayError(`The gateway rejected the phone number request (HTTP ${response.status})`, response.status)
  }
  if (Array.isArray(parsed)) return parsed as Array<{ id: string }>
  const inner = (parsed as { data?: unknown[] }).data
  return Array.isArray(inner) ? (inner as Array<{ id: string }>) : []
}
