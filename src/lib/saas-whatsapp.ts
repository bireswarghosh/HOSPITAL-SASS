import 'server-only'

import { prisma } from '@/lib/prisma'
import { decryptSecret, encryptSecret } from '@/lib/ai/crypto'

/**
 * Data access for the singleton `saas_whatsapp_config` row (id = 1).
 *
 * This is the super-admin side of the WhatsApp SaaS split: one shared Meta
 * App (app id + secret + Embedded Signup configuration id) that every
 * hospital connects through, plus the connection-method allow-list the
 * hospital connect page renders (`manual` / `embedded` / legacy `qr`).
 * Hospitals only ever see the masked/non-secret half via `getPublicConfig`;
 * secrets stay AES-256-GCM encrypted at rest and are write-only from the UI.
 */

export type PlatformConnectionMethod = 'manual' | 'embedded' | 'qr_legacy'

export const ALL_METHODS: readonly PlatformConnectionMethod[] = [
  'manual',
  'embedded',
  'qr_legacy',
]

export const METHOD_LABELS: Record<PlatformConnectionMethod, string> = {
  manual: 'Manual Cloud API',
  embedded: 'Embedded Signup',
  qr_legacy: 'QR Gateway (legacy)',
}

export type SaasWhatsAppView = {
  metaAppId: string
  hasAppSecret: boolean
  appSecretMask: string
  metaConfigurationId: string
  whatsappApiVersion: string
  hasWebhookVerifyToken: boolean
  allowManual: boolean
  allowEmbedded: boolean
  allowQrLegacy: boolean
  isActive: boolean
  updatedAt: string | null
  /** Method ids the hospital connect page may offer, in stable order. */
  enabledMethods: PlatformConnectionMethod[]
}

export type SaasWhatsAppPublic = {
  embeddedSignupEnabled: boolean
  /** Meta App ID is public by design: the browser FB SDK init needs it. */
  metaAppId: string
  metaConfigurationId: string
  whatsappApiVersion: string
  enabledMethods: PlatformConnectionMethod[]
  isActive: boolean
}

function maskSecret(raw: string): string {
  const t = raw.trim()
  if (t.length === 0) return ''
  return `••••••••${t.slice(-4)}`
}

type Row = {
  meta_app_id: string | null
  meta_app_secret_encrypted: string | null
  meta_app_secret_masked: string
  meta_configuration_id: string | null
  whatsapp_api_version: string
  webhook_verify_token_encrypted: string | null
  allow_manual: boolean
  allow_embedded: boolean
  allow_qr_legacy: boolean
  is_active: boolean
  updated_at: Date
}

function enabledMethodsOf(row: Row | null): PlatformConnectionMethod[] {
  if (!row || !row.is_active) return []
  const out: PlatformConnectionMethod[] = []
  if (row.allow_manual) out.push('manual')
  if (row.allow_embedded) out.push('embedded')
  if (row.allow_qr_legacy) out.push('qr_legacy')
  return out
}

function toView(row: Row | null): SaasWhatsAppView {
  return {
    metaAppId: row?.meta_app_id ?? '',
    hasAppSecret: Boolean(row?.meta_app_secret_encrypted),
    appSecretMask: row?.meta_app_secret_masked ?? '',
    metaConfigurationId: row?.meta_configuration_id ?? '',
    whatsappApiVersion: row?.whatsapp_api_version ?? 'v25.0',
    hasWebhookVerifyToken: Boolean(row?.webhook_verify_token_encrypted),
    allowManual: row?.allow_manual ?? true,
    allowEmbedded: row?.allow_embedded ?? true,
    allowQrLegacy: row?.allow_qr_legacy ?? true,
    isActive: row?.is_active ?? true,
    updatedAt: row ? row.updated_at.toISOString() : null,
    enabledMethods: enabledMethodsOf(row),
  }
}

/** Full platform view for the super-admin console. Never contains secrets. */
export async function getSaasWhatsAppConfig(): Promise<SaasWhatsAppView> {
  const row = await prisma.saas_whatsapp_config
    .findUnique({ where: { id: 1 } })
    .catch(() => null)
  return toView(row as Row | null)
}

/**
 * Public slice for hospital connect pages: the shared Embedded Signup
 * configuration id, API version and enabled methods. No secret material.
 */
export async function getPublicWhatsAppConfig(): Promise<SaasWhatsAppPublic> {
  const row = await prisma.saas_whatsapp_config
    .findUnique({ where: { id: 1 } })
    .catch(() => null)
  const r = row as Row | null
  return {
    embeddedSignupEnabled: Boolean(r?.is_active && r?.allow_embedded && r?.meta_configuration_id && r?.meta_app_id),
    metaAppId: r?.meta_app_id ?? '',
    metaConfigurationId: r?.meta_configuration_id ?? '',
    whatsappApiVersion: r?.whatsapp_api_version ?? 'v25.0',
    enabledMethods: enabledMethodsOf(r),
    isActive: r?.is_active ?? true,
  }
}

export type SaveSaasWhatsAppInput = {
  metaAppId?: string
  /** Write-only: omit/empty keeps the stored secret; `clearAppSecret` wipes. */
  appSecret?: string | null
  clearAppSecret?: boolean
  metaConfigurationId?: string
  whatsappApiVersion?: string
  /** Write-only, same semantics as appSecret. */
  webhookVerifyToken?: string | null
  clearWebhookVerifyToken?: boolean
  allowManual?: boolean
  allowEmbedded?: boolean
  allowQrLegacy?: boolean
  isActive?: boolean
}

const API_VERSION_RE = /^v\d+\.\d+$/

function cleanVersion(raw: string | undefined, fallback: string): string {
  const v = (raw ?? '').trim()
  if (!v) return fallback
  if (!API_VERSION_RE.test(v)) throw new Error('WhatsApp API version must look like v25.0')
  return v
}

/** Upsert the singleton row. Secrets are encrypted; reads never echo them. */
export async function saveSaasWhatsAppConfig(
  input: SaveSaasWhatsAppInput,
  updatedBy: number
): Promise<SaasWhatsAppView> {
  const current = (await prisma.saas_whatsapp_config
    .findUnique({ where: { id: 1 } })
    .catch(() => null)) as Row | null

  let appSecretEncrypted: string | null | undefined
  let appSecretMasked: string | undefined
  if (input.clearAppSecret) {
    appSecretEncrypted = null
    appSecretMasked = ''
  } else if (typeof input.appSecret === 'string' && input.appSecret.trim() !== '') {
    appSecretEncrypted = encryptSecret(input.appSecret.trim())
    appSecretMasked = maskSecret(input.appSecret)
  }

  let webhookEncrypted: string | null | undefined
  if (input.clearWebhookVerifyToken) {
    webhookEncrypted = null
  } else if (typeof input.webhookVerifyToken === 'string' && input.webhookVerifyToken.trim() !== '') {
    webhookEncrypted = encryptSecret(input.webhookVerifyToken.trim())
  }

  const data = {
    ...(input.metaAppId !== undefined ? { meta_app_id: input.metaAppId.trim() || null } : {}),
    ...(appSecretEncrypted !== undefined
      ? { meta_app_secret_encrypted: appSecretEncrypted, meta_app_secret_masked: appSecretMasked ?? '' }
      : {}),
    ...(input.metaConfigurationId !== undefined
      ? { meta_configuration_id: input.metaConfigurationId.trim() || null }
      : {}),
    ...(input.whatsappApiVersion !== undefined
      ? { whatsapp_api_version: cleanVersion(input.whatsappApiVersion, current?.whatsapp_api_version ?? 'v25.0') }
      : {}),
    ...(webhookEncrypted !== undefined ? { webhook_verify_token_encrypted: webhookEncrypted } : {}),
    ...(input.allowManual !== undefined ? { allow_manual: input.allowManual } : {}),
    ...(input.allowEmbedded !== undefined ? { allow_embedded: input.allowEmbedded } : {}),
    ...(input.allowQrLegacy !== undefined ? { allow_qr_legacy: input.allowQrLegacy } : {}),
    ...(input.isActive !== undefined ? { is_active: input.isActive } : {}),
    updated_by: updatedBy,
    updated_at: new Date(),
  }

  const saved = current
    ? await prisma.saas_whatsapp_config.update({ where: { id: 1 }, data })
    : await prisma.saas_whatsapp_config.create({ data: { id: 1, ...data } })
  return toView(saved as Row)
}

/** Server-side only: decrypt the stored Meta app secret for token exchange. */
export async function getMetaAppSecret(): Promise<string | null> {
  const row = await prisma.saas_whatsapp_config
    .findUnique({ where: { id: 1 } })
    .catch(() => null)
  const enc = (row as Row | null)?.meta_app_secret_encrypted
  if (!enc) return null
  return decryptSecret(enc)
}

/** Server-side only: decrypt the stored webhook verify token. */
export async function getWebhookVerifyToken(): Promise<string | null> {
  const row = await prisma.saas_whatsapp_config
    .findUnique({ where: { id: 1 } })
    .catch(() => null)
  const enc = (row as Row | null)?.webhook_verify_token_encrypted
  if (!enc) return null
  return decryptSecret(enc)
}

export type PlatformCredentials = {
  appId: string
  appSecret: string
  apiVersion: string
}

/**
 * Server-side only: everything the Embedded Signup token exchange needs.
 * Returns null unless the platform is active, Embedded Signup is allowed, and
 * the shared Meta App is fully configured — so the hospital endpoint can
 * fail closed with a single check.
 */
export async function getEmbeddedCredentials(): Promise<PlatformCredentials | null> {
  const row = (await prisma.saas_whatsapp_config
    .findUnique({ where: { id: 1 } })
    .catch(() => null)) as Row | null
  if (!row?.is_active || !row.allow_embedded) return null
  if (!row.meta_app_id || !row.meta_app_secret_encrypted || !row.meta_configuration_id) return null
  const secret = decryptSecret(row.meta_app_secret_encrypted)
  if (!secret) return null
  return { appId: row.meta_app_id, appSecret: secret, apiVersion: row.whatsapp_api_version || 'v25.0' }
}

/** Fleet counts for the console: hospitals per connection type, no secrets. */
export async function getWhatsAppFleetSummary(): Promise<{
  totalHospitals: number
  configured: number
  byType: { connectionType: string; count: number }[]
}> {
  const [totalHospitals, rows] = await Promise.all([
    prisma.hospital.count().catch(() => 0),
    prisma.whatsapp_settings
      .findMany({ select: { connection_type: true } })
      .catch(() => []),
  ])
  const byType = new Map<string, number>()
  for (const r of rows) {
    const key = r.connection_type ?? 'unknown'
    byType.set(key, (byType.get(key) ?? 0) + 1)
  }
  return {
    totalHospitals,
    configured: rows.length,
    byType: [...byType.entries()].map(([connectionType, count]) => ({ connectionType, count })),
  }
}
