import 'server-only'

import { prisma } from '@/lib/prisma'
import {
  dispatchWhatsAppMessage,
  loadActiveSettings,
  loadSettingsForHospital,
  recordMessageLog,
  WhatsAppGatewayError,
} from '@/lib/whatsapp-gateway'
import { getPlaceholders, normalisePhone } from '@/lib/whatsapp-settings'

/**
 * Shared contract for the WhatsApp Broadcast screens and their endpoints.
 *
 * The Prisma model `whatsapp_campaigns` predates the broadcast feature: it only
 * has room for a name, a template and a recipient *count* (`total_recipients`),
 * with no column for the audience, the recipient list, the festival or the
 * banner. Rather than migrate a table that the rest of the app already reads,
 * the broadcast-only fields are packed as JSON into the unused `variables_mapping`
 * column (TEXT in Postgres) and unpacked by `toCampaignView`.
 *
 * What lives where:
 *   campaign_name     -> name
 *   template_name     -> template key (matches `whatsapp_templates.template_key`)
 *   waba_id           -> template key (legacy column, kept in sync)
 *   recipient_type    -> audience key (`all` | `opd` | `indoor` | `camping` | `custom`)
 *   total_recipients  -> recipient count
 *   sent_count/failed_count/status/scheduled_at/is_scheduled -> as named
 *   variables_mapping -> JSON meta (see `CampaignMeta`): variables, recipients,
 *                        campaign type, festival, banner, template display name
 *   media_url         -> banner URL (duplicated for convenience)
 */

export type CampaignRecipient = { phone: string; name: string }

export type CampaignTest = {
  sent_at: string
  to: string
  approved_at: string | null
  approved_by: string | null
}

export type CampaignMeta = {
  campaign_type: string
  target_group: string
  description: string
  festival_name: string | null
  banner_url: string | null
  template_key: string
  template_display: string
  language: string
  variables: Record<string, string>
  recipients: CampaignRecipient[]
  /** Index of the next recipient to send - makes stop/resume possible. */
  dispatch_cursor?: number
  /** Gateway pacing for this campaign, 1..100 messages per second. */
  rate_per_second?: number
  /** Test message sent to the admin; approval is required before dispatch. */
  test?: CampaignTest | null
  stopped_at?: string | null
  done_at?: string | null
}

export type CampaignRow = {
  id: number
  campaign_name: string
  waba_id: string | null
  template_name: string
  recipient_type: string
  total_recipients: number | null
  sent_count: number | null
  failed_count: number | null
  status: string | null
  variables_mapping: string | null
  media_url: string | null
  coupon_code: string | null
  is_scheduled: number | null
  scheduled_at: Date | null
  created_at: Date | null
  updated_at: Date | null
}

export type CampaignView = {
  id: number
  name: string
  campaign_type: string
  target_group: string
  description: string
  template_key: string
  template_name: string
  status: string
  recipient_count: number
  sent_count: number
  failed_count: number
  festival_name: string | null
  banner_url: string | null
  variables: Record<string, string>
  is_scheduled: boolean
  scheduled_at: string | null
  scheduled_date: string | null
  scheduled_time: string | null
  created_at: string | null
  updated_at: string | null
  /** Dispatch progress for stop/resume. */
  cursor: number
  rate_per_second: number
  /** Test-message gate. */
  test_sent_at: string | null
  test_to: string | null
  approved_at: string | null
  approved_by: string | null
  approved: boolean
  stopped_at: string | null
  done_at: string | null
}

export function emptyCampaignMeta(): CampaignMeta {
  return {
    campaign_type: 'custom',
    target_group: 'all',
    description: '',
    festival_name: null,
    banner_url: null,
    template_key: '',
    template_display: '',
    language: 'en',
    variables: {},
    recipients: [],
    dispatch_cursor: 0,
    rate_per_second: DEFAULT_RATE_PER_SECOND,
    test: null,
    stopped_at: null,
    done_at: null,
  }
}

/** WhatsApp gateway pacing: messages per second, hard ceiling 100. */
export const DEFAULT_RATE_PER_SECOND = 10
export const MAX_RATE_PER_SECOND = 100

export function clampRate(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return DEFAULT_RATE_PER_SECOND
  return Math.min(MAX_RATE_PER_SECOND, Math.max(1, Math.round(n)))
}

/** Reads the packed JSON, tolerating rows written before this feature existed. */
export function parseCampaignMeta(raw: string | null | undefined): CampaignMeta {
  const base = emptyCampaignMeta()
  if (!raw) return base
  try {
    const parsed = JSON.parse(raw) as Partial<CampaignMeta> & { variables?: unknown }
    return {
      campaign_type: typeof parsed.campaign_type === 'string' ? parsed.campaign_type : base.campaign_type,
      target_group: typeof parsed.target_group === 'string' ? parsed.target_group : base.target_group,
      description: typeof parsed.description === 'string' ? parsed.description : '',
      festival_name: typeof parsed.festival_name === 'string' ? parsed.festival_name : null,
      banner_url: typeof parsed.banner_url === 'string' ? parsed.banner_url : null,
      template_key: typeof parsed.template_key === 'string' ? parsed.template_key : base.template_key,
      template_display: typeof parsed.template_display === 'string' ? parsed.template_display : base.template_display,
      language: typeof parsed.language === 'string' ? parsed.language : base.language,
      variables:
        parsed.variables && typeof parsed.variables === 'object' && !Array.isArray(parsed.variables)
          ? (parsed.variables as Record<string, string>)
          : {},
      recipients: Array.isArray(parsed.recipients)
        ? (parsed.recipients as CampaignRecipient[]).filter(
            (r) => r && typeof r.phone === 'string' && r.phone.length > 0
          )
        : [],
      dispatch_cursor: Number.isFinite(Number(parsed.dispatch_cursor))
        ? Math.max(0, Math.trunc(Number(parsed.dispatch_cursor)))
        : 0,
      rate_per_second: clampRate(parsed.rate_per_second),
      test:
        parsed.test && typeof parsed.test === 'object' && typeof parsed.test.sent_at === 'string'
          ? {
              sent_at: parsed.test.sent_at,
              to: String(parsed.test.to ?? ''),
              approved_at: parsed.test.approved_at ?? null,
              approved_by: parsed.test.approved_by ?? null,
            }
          : null,
      stopped_at: typeof parsed.stopped_at === 'string' ? parsed.stopped_at : null,
      done_at: typeof parsed.done_at === 'string' ? parsed.done_at : null,
    }
  } catch {
    return base
  }
}

/** True once an admin has sent and approved the campaign's test message. */
export function isCampaignApproved(meta: CampaignMeta): boolean {
  return Boolean(meta.test?.sent_at && meta.test?.approved_at)
}

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null
}

/** Splits a `scheduled_at` timestamp into the date/time strings the UI binds to. */
function scheduleParts(value: Date | null): { date: string | null; time: string | null } {
  if (!value) return { date: null, time: null }
  const date = `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(
    value.getDate()
  ).padStart(2, '0')}`
  const time = `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`
  return { date, time }
}

export function toCampaignView(row: CampaignRow): CampaignView {
  const meta = parseCampaignMeta(row.variables_mapping)
  const parts = scheduleParts(row.scheduled_at)
  return {
    id: row.id,
    name: row.campaign_name,
    campaign_type: meta.campaign_type,
    target_group: meta.target_group || row.recipient_type,
    description: meta.description,
    template_key: meta.template_key || row.template_name,
    template_name: meta.template_display || row.template_name,
    status: row.status || 'pending',
    recipient_count: row.total_recipients ?? 0,
    sent_count: row.sent_count ?? 0,
    failed_count: row.failed_count ?? 0,
    festival_name: meta.festival_name,
    banner_url: meta.banner_url || row.media_url,
    variables: meta.variables,
    is_scheduled: row.is_scheduled === 1,
    scheduled_at: iso(row.scheduled_at),
    scheduled_date: parts.date,
    scheduled_time: parts.time,
    created_at: iso(row.created_at),
    updated_at: iso(row.updated_at),
    cursor: meta.dispatch_cursor ?? 0,
    rate_per_second: clampRate(meta.rate_per_second),
    test_sent_at: meta.test?.sent_at ?? null,
    test_to: meta.test?.to ?? null,
    approved_at: meta.test?.approved_at ?? null,
    approved_by: meta.test?.approved_by ?? null,
    approved: isCampaignApproved(meta),
    stopped_at: meta.stopped_at ?? null,
    done_at: meta.done_at ?? null,
  }
}

/** Normalises + de-duplicates a recipient list by phone, keeping the first name seen. */
export function normalizeRecipients(
  input: Array<{ phone?: unknown; name?: unknown }> | null | undefined
): CampaignRecipient[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  const out: CampaignRecipient[] = []
  for (const item of input) {
    const phone = normalisePhone(String(item?.phone ?? ''))
    if (phone.length < 8 || seen.has(phone)) continue
    seen.add(phone)
    out.push({ phone, name: String(item?.name ?? 'Valued Patient').trim() || 'Valued Patient' })
  }
  return out
}

type TemplateComponent = { type: string; parameters?: Array<{ type: string; text?: string }> }

/**
 * Turns a template body's placeholders into Meta/gateway body parameters.
 *
 * The value for each placeholder is looked up under its exact label
 * (`{{1}}` / `{PatientName}`) first, then under the bare name, so the wizard can
 * key values either way.
 */
export function buildTemplateComponents(
  messageText: string | null | undefined,
  variables: Record<string, string>
): TemplateComponent[] {
  const placeholders = getPlaceholders(messageText)
  if (placeholders.length === 0) return []
  const parameters = placeholders.map((placeholder) => {
    const bare = placeholder.replace(/[{}]/g, '').trim()
    const value = variables[placeholder] ?? variables[bare] ?? ''
    return { type: 'text', text: value }
  })
  return [{ type: 'body', parameters }]
}

export type DispatchOutcome = {
  sent: number
  failed: number
  errors: string[]
  disabled: boolean
  /** Where the next chunk resumes; equal to the recipient count when finished. */
  nextIndex?: number
  done?: boolean
  stopped?: boolean
}

/**
 * Sends one campaign to its stored recipients.
 *
 * Best-effort and sequential: one bad number must not abort the run, and the
 * gateway is rate-sensitive, so messages go out one at a time. Every attempt is
 * written to `whatsapp_logs` by `recordMessageLog`, succes or failure, which is
 * what the Logs tab reads.
 *
 * `hospitalId` is explicit rather than session-derived so the scheduler (no
 * session) sends as the owning hospital with its own settings and templates.
 */
export async function dispatchCampaign(params: {
  recipients: CampaignRecipient[]
  templateKey: string
  language: string
  variables: Record<string, string>
  mediaUrl?: string | null
  recipientRole?: string
  hospitalId?: number | null
  /** Resume point - recipients before this index were already attempted. */
  startIndex?: number
  /** How many recipients this call may attempt (keeps the HTTP call short). */
  chunkSize?: number
  /** Gateway pacing, clamped to 100/s. */
  ratePerSecond?: number
  /** Polled between sends so an admin can stop the run mid-flight. */
  shouldStop?: () => Promise<boolean>
}): Promise<DispatchOutcome> {
  const { recipients, templateKey, variables, mediaUrl, recipientRole = 'patient' } = params
  const language = params.language || 'en'
  const startIndex = Math.max(0, Math.trunc(params.startIndex ?? 0))
  const chunkSize = Math.max(1, Math.trunc(params.chunkSize ?? recipients.length))
  const rate = clampRate(params.ratePerSecond)
  const gapMs = Math.ceil(1000 / rate)

  const settings =
    params.hospitalId !== undefined && params.hospitalId !== null
      ? await loadSettingsForHospital(params.hospitalId)
      : await loadActiveSettings()
  if (!settings) {
    return { sent: 0, failed: recipients.length, errors: ['WhatsApp is not configured'], disabled: false }
  }

  const template = await prisma.whatsapp_templates.findFirst({
    where: { template_key: templateKey, hospital_id: settings.hospital_id },
    select: { message_text: true, template_name: true, language: true },
  })

  const components = template
    ? buildTemplateComponents(template.message_text, variables)
    : buildTemplateComponents(null, variables)
  const languageCode = template?.language || language

  let sent = 0
  let failed = 0
  const errors: string[] = []

  const slice = recipients.slice(startIndex, startIndex + chunkSize)
  let index = startIndex
  let stopped = false

  for (const recipient of slice) {
    // Between sends: honour a stop request and pace the gateway.
    if (params.shouldStop && (index === startIndex || (index - startIndex) % 5 === 0)) {
      if (await params.shouldStop()) {
        stopped = true
        break
      }
    }
    if (index > startIndex) await new Promise((resolve) => setTimeout(resolve, gapMs))
    index += 1
    try {
      const result = await dispatchWhatsAppMessage(settings, {
        contactNo: recipient.phone,
        messageType: 'template',
        templateName: templateKey,
        languageCode,
        templateComponents: components,
        mediaUrl: mediaUrl || null,
      })
      sent += 1
      await recordMessageLog({
        hospitalId: settings.hospital_id,
        recipientNumber: recipient.phone,
        recipientName: recipient.name,
        recipientRole,
        templateKey,
        messageType: 'template',
        messageText: template?.message_text ?? `Template: ${templateKey}`,
        mediaUrl: mediaUrl || null,
        status: 'SUCCESS',
        provider: result.provider,
        waMessageId: result.waMessageId,
      })
    } catch (error) {
      failed += 1
      const reason =
        error instanceof WhatsAppGatewayError ? error.message : (error as Error).message || 'send failed'
      if (errors.length < 5) errors.push(`${recipient.phone}: ${reason}`)
      await recordMessageLog({
        hospitalId: settings.hospital_id,
        recipientNumber: recipient.phone,
        recipientName: recipient.name,
        recipientRole,
        templateKey,
        messageType: 'template',
        messageText: template?.message_text ?? `Template: ${templateKey}`,
        mediaUrl: mediaUrl || null,
        status: 'FAILED',
      })
    }
  }

  return {
    sent,
    failed,
    errors,
    disabled: false,
    nextIndex: stopped ? index - 1 : index,
    done: !stopped && startIndex + chunkSize >= recipients.length,
    stopped,
  }
}

/** Combines a `YYYY-MM-DD` date and `HH:mm` time into a local `Date`, or null. */
export function combineSchedule(date?: string | null, time?: string | null): Date | null {
  if (!date) return null
  const [y, m, d] = date.split('-').map((part) => Number.parseInt(part, 10))
  if (!y || !m || !d) return null
  const [hh, mm] = (time || '00:00').split(':').map((part) => Number.parseInt(part, 10))
  return new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 0, Number.isFinite(mm) ? mm : 0, 0, 0)
}
