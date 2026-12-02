/**
 * Shared contract for the WhatsApp Settings screen and its endpoints.
 *
 * Legacy context, because most of the shape here is dictated by it:
 *
 *  - `whatsapp_settings` has no `hospital_id`. It is one global row per install
 *    read by every outbound message path in the app (OT billing, test
 *    estimates, case entry, admin alerts), so it is gated on the same
 *    `userManagement` key as Hospital Settings rather than a WhatsApp-specific
 *    permission.
 *  - There are two connection modes. `qr_code` talks to an Appstrice gateway
 *    with an `X-Api-Key` header; `meta_waba` talks to Meta's Cloud API with a
 *    bearer access token. The legacy page hard-coded `meta_waba` in its form
 *    state, so simply opening and saving it replaced a working `qr_code`
 *    configuration with an empty Meta one. This port keeps the saved value
 *    instead, and exposes the mode as an explicit choice.
 *  - Legacy `GET /settings` returned `api_key` and `waba_access_token` in
 *    cleartext to the browser. Secrets are never serialised here: the API
 *    returns `api_keyConfigured` / `wabaAccessTokenConfigured` plus a masked
 *    tail, and writes accept a new value only when one is actually typed.
 *
 * This module is deliberately isomorphic (no `server-only`, no `node:` imports)
 * so the page and the client component can share the types, the placeholder
 * helper and the category tables.
 */

export type WhatsAppConnectionType = 'qr_code' | 'meta_waba'

export const CONNECTION_TYPES: readonly WhatsAppConnectionType[] = ['qr_code', 'meta_waba']

export const DEFAULT_BASE_URL = 'https://bapi.appstrice.com'
export const DEFAULT_WEBHOOK_TOKEN = 'VERIFYTOKEN'

/** Legacy `showApiKey` had no effect on the WABA token, so both are write-only here. */
export type SecretState = {
  configured: boolean
  /** Last 4 characters, or null when the secret is not set. Never the whole value. */
  maskedTail: string | null
}

/**
 * The redacted settings shape the browser receives.
 *
 * `apiKey` and `wabaAccessToken` are booleans, not values. Every other field is
 * the real stored value because the form edits it in place.
 */
export type WhatsAppSettingsView = {
  id: number | null
  connectionType: WhatsAppConnectionType
  baseUrl: string
  phoneId: string
  wabaPhoneNumberId: string
  wabaWhatsappBusinessId: string
  wabaAppId: string
  wabaRegisteredPhoneNumber: string
  wabaBusinessId: string
  webhookVerifyToken: string
  adminPhone: string
  isActive: boolean
  updatedAt: string | null
  apiKey: SecretState
  wabaAccessToken: SecretState
}

/** The mutable part of a save. Absent fields keep their stored value. */
export type WhatsAppSettingsInput = {
  connectionType: WhatsAppConnectionType
  baseUrl: string
  phoneId: string
  wabaPhoneNumberId: string
  wabaWhatsappBusinessId: string
  wabaAppId: string
  wabaRegisteredPhoneNumber: string
  wabaBusinessId: string
  webhookVerifyToken: string
  adminPhone: string
  /**
   * Secrets are write-only. A new value replaces the stored one; omitting the
   * field, sending null, or sending `clearX: true` is what a caller means by
   * "leave it alone" or "wipe it".
   */
  apiKey?: string | null
  wabaAccessToken?: string | null
  clearApiKey?: boolean
  clearWabaAccessToken?: boolean
}

export type WhatsAppTemplate = {
  templateKey: string
  templateName: string
  templateCategory: string
  messageText: string
  pdfFilenamePrefix: string | null
  status: string
  language: string
  isActive: boolean
  updatedAt: string | null
}

export type WhatsAppLog = {
  id: number
  recipientNumber: string
  recipientName: string | null
  recipientRole: string
  templateKey: string | null
  messageType: string
  messageText: string | null
  mediaUrl: string | null
  status: string
  provider: string
  waMessageId: string | null
  createdAt: string
}

export type WhatsAppLogPagination = {
  currentPage: number
  totalPages: number
  totalRecords: number
  limit: number
}

export type WabaPhoneNumber = {
  id: string
  displayPhoneNumber: string
  verifiedName: string
  qualityRating: string
}

/** `varchar(255)` for every one of these, so the column is the real bound. */
const MAX_FIELD_LENGTH = 255
/** Meta's `Base URL`/`phone_id` columns are narrower in practice but declared 255. */
const MAX_SECRET_LENGTH = 255

export class WhatsAppSettingsError extends Error {}

/**
 * Legacy seeded `whatsapp_settings` with a hard-coded API key and phone id when
 * the table was empty. That is a credential in source code, so the empty state
 * here is genuinely empty and the operator must supply their own.
 */
export function emptySettings(): WhatsAppSettingsView {
  return {
    id: null,
    connectionType: 'qr_code',
    baseUrl: DEFAULT_BASE_URL,
    phoneId: '',
    wabaPhoneNumberId: '',
    wabaWhatsappBusinessId: '',
    wabaAppId: '',
    wabaRegisteredPhoneNumber: '',
    wabaBusinessId: '',
    webhookVerifyToken: DEFAULT_WEBHOOK_TOKEN,
    adminPhone: '',
    isActive: true,
    updatedAt: null,
    apiKey: { configured: false, maskedTail: null },
    wabaAccessToken: { configured: false, maskedTail: null },
  }
}

export function maskSecret(value: string | null | undefined): SecretState {
  const trimmed = value?.trim() ?? ''
  if (trimmed.length === 0) return { configured: false, maskedTail: null }
  return { configured: true, maskedTail: trimmed.slice(-4) }
}

type SettingsRow = {
  id: number
  base_url: string
  api_key: string
  phone_id: string
  connection_type: string | null
  waba_phone_number_id: string | null
  waba_whatsapp_business_id: string | null
  waba_app_id: string | null
  waba_registered_phone_number: string | null
  waba_business_id: string | null
  waba_access_token: string | null
  webhook_verify_token: string | null
  admin_phone: string | null
  is_active: number | null
  updated_at: Date | null
}

/**
 * Projects a stored row into the redacted view. The two secret columns are
 * reduced to booleans here and nowhere else, so no caller can leak them by
 * passing a raw row to `NextResponse.json`.
 */
export function toSettingsView(row: SettingsRow | null): WhatsAppSettingsView {
  if (!row) return emptySettings()

  return {
    id: row.id,
    // `qr_code` is the column default and the value the legacy seed wrote, so an
    // unknown or missing value means QR rather than silently switching to Meta.
    connectionType: row.connection_type === 'meta_waba' ? 'meta_waba' : 'qr_code',
    baseUrl: row.base_url,
    phoneId: row.phone_id ?? '',
    wabaPhoneNumberId: row.waba_phone_number_id ?? '',
    wabaWhatsappBusinessId: row.waba_whatsapp_business_id ?? '',
    wabaAppId: row.waba_app_id ?? '',
    wabaRegisteredPhoneNumber: row.waba_registered_phone_number ?? '',
    wabaBusinessId: row.waba_business_id ?? '',
    webhookVerifyToken: row.webhook_verify_token || DEFAULT_WEBHOOK_TOKEN,
    adminPhone: row.admin_phone ?? '',
    isActive: row.is_active !== 0,
    updatedAt: row.updated_at ? row.updated_at.toISOString() : null,
    apiKey: maskSecret(row.api_key),
    wabaAccessToken: maskSecret(row.waba_access_token),
  }
}

/** Meta's three approval categories, which is how the page splits the template list. */
const META_CATEGORIES = ['UTILITY', 'MARKETING', 'AUTHENTICATION'] as const

export function isMetaCategory(category: string): boolean {
  return (META_CATEGORIES as readonly string[]).includes(category)
}

/**
 * Legacy filtered the template list by connection type: Meta shows the three
 * Meta categories, the QR gateway shows everything else. Same rule, but driven
 * by the value actually stored rather than the hard-coded `meta_waba`.
 */
export function templatesForConnection(
  templates: WhatsAppTemplate[],
  connectionType: WhatsAppConnectionType
): WhatsAppTemplate[] {
  return templates.filter((t) =>
    connectionType === 'meta_waba' ? isMetaCategory(t.templateCategory) : !isMetaCategory(t.templateCategory)
  )
}

export function toTemplateView(row: {
  template_key: string
  template_name: string
  template_category: string
  message_text: string
  pdf_filename_prefix: string | null
  status: string | null
  language: string | null
  is_active: number | null
  updated_at: Date | null
}): WhatsAppTemplate {
  return {
    templateKey: row.template_key,
    templateName: row.template_name,
    templateCategory: row.template_category,
    messageText: row.message_text,
    pdfFilenamePrefix: row.pdf_filename_prefix,
    status: row.status || 'APPROVED',
    language: row.language || 'en',
    isActive: row.is_active !== 0,
    updatedAt: row.updated_at ? row.updated_at.toISOString() : null,
  }
}

export function toLogView(row: {
  id: number
  recipient_number: string
  recipient_name: string | null
  recipient_role: string | null
  template_key: string | null
  message_type: string | null
  message_text: string | null
  media_url: string | null
  status: string | null
  provider: string | null
  wa_message_id: string | null
  created_at: Date | null
}): WhatsAppLog {
  return {
    id: row.id,
    recipientNumber: row.recipient_number,
    recipientName: row.recipient_name,
    recipientRole: row.recipient_role || 'patient',
    templateKey: row.template_key,
    messageType: row.message_type || 'template',
    messageText: row.message_text,
    mediaUrl: row.media_url,
    status: row.status || 'SENT',
    provider: row.provider || 'business_api',
    waMessageId: row.wa_message_id,
    createdAt: (row.created_at ?? new Date(0)).toISOString(),
  }
}

/**
 * Extracts the placeholder names a template body expects.
 *
 * Legacy preferred Meta's `{{1}}` form and only fell back to the local `{Name}`
 * form when none were present, which is why the page shows `{{1}}` labels for
 * synced templates and `{Name}` labels for locally written ones. Same order,
 * de-duplicated, in first-seen order.
 */
export function getPlaceholders(text: string | null | undefined): string[] {
  if (!text) return []
  const metaRegex = /\{\{([^{}]+)\}\}/g
  const localRegex = /\{([^{}]+)\}/g
  const matches = new Set<string>()
  let match: RegExpExecArray | null

  while ((match = metaRegex.exec(text)) !== null) matches.add(match[1])
  if (matches.size === 0) {
    while ((match = localRegex.exec(text)) !== null) {
      if (!match[1].startsWith('{') && !match[1].endsWith('}')) matches.add(match[1])
    }
  }
  return Array.from(matches)
}

/** A Meta placeholder is purely numeric; legacy used this to pick the label shape. */
export function isNumericPlaceholder(placeholder: string): boolean {
  return !Number.isNaN(Number(placeholder))
}

export function placeholderLabel(placeholder: string): string {
  return isNumericPlaceholder(placeholder) ? `{{${placeholder}}}` : `{${placeholder}}`
}

/** Suggested variables per category, so the editor offers the right chips. */
export const CATEGORY_PLACEHOLDERS: Record<string, string[]> = {
  OPD: ['{PatientName}', '{RegistrationId}', '{DoctorName}', '{Department}', '{RegDate}', '{RegTime}', '{Amount}'],
  IPD: ['{PatientName}', '{AdmissionId}', '{AdmissionDate}', '{DischargeDate}', '{Ward}', '{Bed}', '{DoctorName}', '{Amount}', '{ReceiptDate}'],
  Lab: ['{PatientName}', '{CaseId}', '{TestDate}', '{ReportDate}'],
  Booking: ['{PatientName}', '{DoctorName}', '{Department}', '{Date}', '{Time}', '{BookingId}'],
  General: ['{PatientName}', '{Date}', '{Amount}'],
}

/**
 * Border colour per category, as a literal so it can be used in an inline
 * `borderLeft` style. Tailwind cannot generate these at runtime.
 */
export const CATEGORY_COLORS: Record<string, string> = {
  OPD: '#10b981',
  IPD: '#3b82f6',
  Lab: '#8b5cf6',
  Booking: '#f59e0b',
  General: '#6b7280',
  UTILITY: '#10b981',
  MARKETING: '#f59e0b',
  AUTHENTICATION: '#3b82f6',
}

export function placeholdersForCategory(category: string): string[] {
  return CATEGORY_PLACEHOLDERS[category] ?? CATEGORY_PLACEHOLDERS.General
}

/**
 * Renders a log row for display.
 *
 * Legacy returned the stored text when it was not a `Template:` marker, and
 * otherwise fell back to a dispatch summary for rows written before the
 * full-text logging upgrade. Preserved, including the fact that it means older
 * rows show a placeholder line rather than the real message.
 */
export function renderLogMessage(log: Pick<WhatsAppLog, 'messageText' | 'templateKey'>): string {
  const text = log.messageText
  if (text && !text.startsWith('Template:')) return text

  const key = log.templateKey || (text ? text.replace('Template:', '').trim() : '')
  if (key) return `[Template Dispatch: ${key}] Outbound alert sent to recipient phone.`

  return text || 'WhatsApp Message'
}

export const LOG_ROLES = [
  { value: 'all', label: 'All Recipient Roles' },
  { value: 'patient', label: 'Patient Alerts (Type 1)' },
  { value: 'doctor', label: 'Doctor / RMO Alerts (Type 2)' },
  { value: 'admin', label: 'Admin Audit Alerts (Type 3)' },
] as const

export const LOG_STATUSES = [
  { value: 'all', label: 'All Statuses' },
  { value: 'SUCCESS', label: 'SUCCESS / SENT' },
  { value: 'FAILED', label: 'FAILED' },
] as const

function readField(
  input: Record<string, unknown>,
  field: string,
  required: boolean,
  maxLength: number
): string | null {
  const raw = input[field]
  if (raw === undefined || raw === null) return null
  if (typeof raw !== 'string') throw new WhatsAppSettingsError(`${field} must be text`)
  const trimmed = raw.trim()
  if (required && trimmed.length === 0) {
    throw new WhatsAppSettingsError(`${field} is required`)
  }
  if (trimmed.length > maxLength) {
    throw new WhatsAppSettingsError(`${field} must be ${maxLength} characters or fewer`)
  }
  return trimmed
}

function readSecret(
  input: Record<string, unknown>,
  field: string,
  clearField: string
): string | null | undefined {
  const clear = input[clearField] === true
  if (clear) return null
  const raw = input[field]
  // Omitted or null means "keep what is stored", which is what makes the
  // write-only secret model work: the form submits nothing until an admin
  // actually types a replacement.
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'string') throw new WhatsAppSettingsError(`${field} must be text`)
  const trimmed = raw.trim()
  if (trimmed.length === 0) return undefined
  if (trimmed.length > MAX_SECRET_LENGTH) {
    throw new WhatsAppSettingsError(`${field} must be ${MAX_SECRET_LENGTH} characters or fewer`)
  }
  return trimmed
}

export type SettingsValidation =
  | { ok: true; data: WhatsAppSettingsInput }
  | { ok: false; message: string }

/**
 * Validates a settings save.
 *
 * Legacy validated `api_key`+`phone_id` for QR and
 * `waba_phone_number_id`+`waba_access_token` for Meta, but because the browser
 * was sent the real secrets the form re-posted whatever it already had. Here the
 * secrets are absent on a typical save, so the required check consults the
 * values that will exist *after* the merge (stored-or-new), which is what stops
 * a connection-type switch from being rejected for a credential the admin
 * cannot see.
 */
export function validateSettingsInput(
  body: unknown,
  current: { apiKey: string; wabaAccessToken: string }
): SettingsValidation {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, message: 'Request body must be a JSON object' }
  }
  const input = body as Record<string, unknown>

  const rawType = input.connectionType
  if (rawType !== undefined && rawType !== null && !CONNECTION_TYPES.includes(rawType as WhatsAppConnectionType)) {
    return { ok: false, message: `connectionType must be one of: ${CONNECTION_TYPES.join(', ')}` }
  }
  const connectionType = (rawType as WhatsAppConnectionType | undefined) ?? 'qr_code'

  try {
    const baseUrl = readField(input, 'baseUrl', false, MAX_FIELD_LENGTH)
    if (baseUrl !== null && !/^https?:\/\/[^\s]+$/.test(baseUrl)) {
      return { ok: false, message: 'baseUrl must be an http(s) URL' }
    }

    const data: WhatsAppSettingsInput = {
      connectionType,
      baseUrl: baseUrl ?? DEFAULT_BASE_URL,
      phoneId: '',
      wabaPhoneNumberId: '',
      wabaWhatsappBusinessId: '',
      wabaAppId: '',
      wabaRegisteredPhoneNumber: '',
      wabaBusinessId: '',
      webhookVerifyToken: DEFAULT_WEBHOOK_TOKEN,
      adminPhone: '',
    }

    const phoneId = readField(input, 'phoneId', false, MAX_FIELD_LENGTH)
    if (phoneId !== null) data.phoneId = phoneId
    const wabaPhoneNumberId = readField(input, 'wabaPhoneNumberId', false, MAX_FIELD_LENGTH)
    if (wabaPhoneNumberId !== null) data.wabaPhoneNumberId = wabaPhoneNumberId
    const wabaWabaId = readField(input, 'wabaWhatsappBusinessId', false, MAX_FIELD_LENGTH)
    if (wabaWabaId !== null) data.wabaWhatsappBusinessId = wabaWabaId
    const wabaAppId = readField(input, 'wabaAppId', false, MAX_FIELD_LENGTH)
    if (wabaAppId !== null) data.wabaAppId = wabaAppId
    const registered = readField(input, 'wabaRegisteredPhoneNumber', false, MAX_FIELD_LENGTH)
    if (registered !== null) data.wabaRegisteredPhoneNumber = registered
    const businessId = readField(input, 'wabaBusinessId', false, MAX_FIELD_LENGTH)
    if (businessId !== null) data.wabaBusinessId = businessId
    const verifyToken = readField(input, 'webhookVerifyToken', false, MAX_FIELD_LENGTH)
    if (verifyToken !== null) data.webhookVerifyToken = verifyToken
    const adminPhone = readField(input, 'adminPhone', false, MAX_FIELD_LENGTH)
    if (adminPhone !== null) data.adminPhone = adminPhone

    const apiKey = readSecret(input, 'apiKey', 'clearApiKey')
    if (apiKey !== undefined) data.apiKey = apiKey
    const token = readSecret(input, 'wabaAccessToken', 'clearWabaAccessToken')
    if (token !== undefined) data.wabaAccessToken = token

  // Required-credential check against the post-merge state, not the payload.
  // `undefined` is the only "unchanged" sentinel, so an explicit clear (`null`)
  // must NOT fall back to the stored value: clearing the credential the active
  // connection actually uses has to fail, or the save would leave the app
  // pointed at a gateway it can no longer authenticate against.
  const effectiveApiKey = data.apiKey === undefined ? current.apiKey : data.apiKey
  const effectiveToken =
    data.wabaAccessToken === undefined ? current.wabaAccessToken : data.wabaAccessToken

    if (connectionType === 'qr_code') {
      if (!data.phoneId) {
        return { ok: false, message: 'phoneId is required for the QR gateway connection' }
      }
      if (!effectiveApiKey) {
        return { ok: false, message: 'An API key is required for the QR gateway connection' }
      }
    } else {
      if (!data.wabaPhoneNumberId) {
        return { ok: false, message: 'WABA Phone Number ID is required for the Meta WABA connection' }
      }
      if (!effectiveToken) {
        return { ok: false, message: 'A WABA access token is required for the Meta WABA connection' }
      }
    }

    return { ok: true, data }
  } catch (error) {
    if (error instanceof WhatsAppSettingsError) return { ok: false, message: error.message }
    throw error
  }
}

export type TemplateValidation =
  | { ok: true; messageText: string }
  | { ok: false; message: string }

/**
 * Validates a template body edit.
 *
 * Legacy accepted any non-empty `message_text` and left the other columns
 * alone (`COALESCE`), so only the body is writable here. The bound is not
 * arbitrary: `message_text` is a TEXT column but every rendered copy in the
 * UI is a `<pre>`, and the sender slices log text to 2,000 characters anyway.
 */
export function validateTemplateBody(body: unknown): TemplateValidation {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, message: 'Request body must be a JSON object' }
  }
  const input = body as Record<string, unknown>
  const text = input.messageText ?? input.message_text
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { ok: false, message: 'Message text is required' }
  }
  if (text.length > 20_000) {
    return { ok: false, message: 'Message text must be 20000 characters or fewer' }
  }
  return { ok: true, messageText: text }
}

/**
 * Normalises a phone number the way the legacy send path did: strip formatting
 * characters, then prefix a bare 10-digit number with the Indian code.
 */
export function normalisePhone(raw: string | null | undefined): string {
  const cleaned = (raw ?? '').replace(/[+\s-]/g, '').trim()
  return cleaned.length === 10 ? `91${cleaned}` : cleaned
}
