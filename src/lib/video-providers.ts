import 'server-only'

import { prisma } from '@/lib/prisma'
import { decryptSecret, encryptSecret } from '@/lib/ai/crypto'

/**
 * Video consultation provider registry, platform defaults and per-hospital
 * overrides.
 *
 * Credentials live server-side only. Secret fields are encrypted with the
 * existing AES-256-GCM helper before they are written to Postgres and are
 * never returned to a browser; reads expose `has<Field>` flags and a masked
 * tail instead.
 */

export type VideoProviderKey = 'google_meet' | 'jitsi' | 'agora' | 'zego' | 'hundredms'

export type VideoField = {
  key: string
  label: string
  secret?: boolean
  placeholder?: string
  required?: boolean
  help?: string
}

export type VideoProviderDefinition = {
  key: VideoProviderKey
  label: string
  blurb: string
  kind: 'link' | 'sdk'
  /** Link providers can be joined by opening a URL from the Flutter app. */
  autoJoin: boolean
  fields: VideoField[]
}

export const VIDEO_PROVIDERS: readonly VideoProviderDefinition[] = [
  {
    key: 'google_meet',
    label: 'Google Meet',
    blurb: 'Creates a Google Meet space automatically for each confirmed video appointment.',
    kind: 'link',
    autoJoin: true,
    fields: [
      {
        key: 'hostEmail',
        label: 'Workspace host email',
        placeholder: 'doctor@hospital.com',
        required: true,
        help: 'Must be a Google Workspace account on your hospital domain. Personal @gmail.com accounts cannot use the Meet API.',
      },
      { key: 'clientId', label: 'OAuth client ID', placeholder: 'xxxx.apps.googleusercontent.com', required: true },
      { key: 'clientSecret', label: 'OAuth client secret', secret: true, required: true },
      {
        key: 'refreshToken',
        label: 'OAuth refresh token',
        secret: true,
        required: true,
        help: 'Must be a refresh token (normally starts with 1//), not an access token (ya29...). Generate with offline access and the meetings.space.created scope.',
      },
    ],
  },
  {
    key: 'jitsi',
    label: 'Jitsi Meet',
    blurb: 'Link-based fallback. Use JaaS or a self-hosted Jitsi domain; public meet.jit.si is not recommended for PHI.',
    kind: 'link',
    autoJoin: true,
    fields: [
      { key: 'mode', label: 'Mode', placeholder: 'jaas or self_hosted', required: true },
      { key: 'domain', label: 'Domain', placeholder: '8x8.vc or meet.yourdomain.com' },
      { key: 'appId', label: 'JaaS App ID', placeholder: 'vpaas-magic-cookie-...' },
      { key: 'kid', label: 'JaaS Key ID', placeholder: 'vpaas-magic-cookie-.../...' },
      { key: 'privateKey', label: 'JaaS private key (PEM)', secret: true },
    ],
  },
  {
    key: 'agora',
    label: 'Agora',
    blurb: 'Native in-app RTC fallback. Saves App ID and certificate; token issuance is server-side only.',
    kind: 'sdk',
    autoJoin: false,
    fields: [
      { key: 'appId', label: 'Agora App ID', required: true },
      { key: 'appCertificate', label: 'Agora App Certificate', secret: true, required: true },
      {
        key: 'monthlyMinutes',
        label: 'Monthly free minutes',
        placeholder: '10000',
        help: 'Free allowance this provider ships with. When the month\'s reported minutes reach it, meetings switch to the next provider automatically.',
      },
    ],
  },
  {
    key: 'zego',
    label: 'ZegoCloud',
    blurb: 'Native in-app RTC fallback. Saves App ID and server secret; tokens are generated on demand.',
    kind: 'sdk',
    autoJoin: false,
    fields: [
      { key: 'appId', label: 'Zego App ID', required: true },
      { key: 'serverSecret', label: 'Zego Server Secret', secret: true, required: true },
      {
        key: 'monthlyMinutes',
        label: 'Monthly free minutes',
        placeholder: '10000',
        help: 'Free allowance this provider ships with. Meetings switch to another provider when it is used up.',
      },
    ],
  },
  {
    key: 'hundredms',
    label: '100ms',
    blurb:
      'Native in-app RTC from 100ms.live. Creates the room and per-participant auth tokens server-side; the app joins with the 100ms Flutter SDK.',
    kind: 'sdk',
    autoJoin: false,
    fields: [
      {
        key: 'managementToken',
        label: 'Management token',
        secret: true,
        required: true,
        help: 'From dashboard.100ms.live -> Developer -> Management token. Server-side only; never ship it in the app.',
      },
      {
        key: 'appAccessKey',
        label: 'App access key',
        required: true,
        placeholder: '6a3e4f...',
        help: 'From dashboard.100ms.live -> Developer -> Access key. Used to sign participant tokens.',
      },
      {
        key: 'appSecret',
        label: 'App secret',
        secret: true,
        required: true,
        help: 'From dashboard.100ms.live -> Developer -> App secret. Server-side only: it signs the patient/doctor join tokens.',
      },
      {
        key: 'templateId',
        label: 'Template ID',
        required: true,
        placeholder: '6a3e4f...',
        help: 'Rooms are created from this template. Copy it from the 100ms dashboard -> Templates.',
      },
      {
        key: 'apiHost',
        label: 'API host',
        placeholder: 'api.100ms.live',
        help: 'REST API host — normally api.100ms.live. Do not paste the app subdomain (xxxx.app.100ms.live); that serves the web call app, not the API.',
      },
      {
        key: 'patientRole',
        label: 'Patient role name',
        placeholder: 'guest',
        help: 'Template role used for the patient token. Defaults to guest (100ms default template).',
      },
      {
        key: 'doctorRole',
        label: 'Doctor role name',
        placeholder: 'host',
        help: 'Template role used for the doctor token. Defaults to host.',
      },
      {
        key: 'monthlyMinutes',
        label: 'Monthly free minutes',
        placeholder: '10000',
        help: 'Free allowance this provider ships with. Meetings switch to another provider when it is used up.',
      },
    ],
  },
] as const

export function providerDefinition(key: string): VideoProviderDefinition | undefined {
  return VIDEO_PROVIDERS.find((p) => p.key === key)
}

export type VideoProviderRow = {
  provider: VideoProviderKey
  enabled: boolean
  priority: number
  config: Record<string, unknown>
  status: string
  last_error: string | null
  last_tested_at: Date | null
  updated_at: Date
  source: 'platform' | 'hospital'
}

export type VideoProviderView = {
  key: VideoProviderKey
  label: string
  blurb: string
  kind: 'link' | 'sdk'
  autoJoin: boolean
  fields: VideoField[]
  enabled: boolean
  priority: number
  status: string
  lastError: string | null
  lastTestedAt: string | null
  updatedAt: string | null
  source: 'platform' | 'hospital'
  hasOverride: boolean
  overriddenFields: string[]
  config: Record<string, string | boolean>
}

function parseConfig(raw: unknown): Record<string, unknown> {
  if (!raw) return {}
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  }
  if (typeof raw !== 'object') return {}
  return raw as Record<string, unknown>
}

function decryptConfig(config: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(config)) {
    if (typeof value !== 'string') continue
    if (value.startsWith('enc:')) {
      const plain = decryptSecret(value.slice(4))
      out[key] = plain ?? ''
    } else {
      out[key] = value
    }
  }
  return out
}

export function maskValue(value: string): string {
  const text = value.trim()
  if (!text) return ''
  return `••••••••${text.slice(-4)}`
}

function viewFrom(
  def: VideoProviderDefinition,
  row: VideoProviderRow | null,
  platformRaw?: Record<string, unknown>
): VideoProviderView {
  const merged = { ...(platformRaw ?? {}), ...(row?.config ?? {}) }
  const plain = decryptConfig(merged)
  const config: Record<string, string | boolean> = {}
  for (const field of def.fields) {
    const value = plain[field.key] ?? ''
    if (field.secret) {
      config[field.key] = maskValue(value)
      config[`has_${field.key}`] = Boolean(value)
    } else {
      config[field.key] = value
    }
  }
  const configuredFields = def.fields.filter((f) => f.required).every((f) => {
    const value = plain[f.key] ?? ''
    return Boolean(value)
  })
  const status = row?.status ?? (configuredFields ? 'configured' : 'unconfigured')
  return {
    key: def.key,
    label: def.label,
    blurb: def.blurb,
    kind: def.kind,
    autoJoin: def.autoJoin,
    fields: def.fields,
    enabled: row?.enabled ?? false,
    priority: row?.priority ?? 100,
    status,
    lastError: row?.last_error ?? null,
    lastTestedAt: row?.last_tested_at ? new Date(row.last_tested_at).toISOString() : null,
    updatedAt: row?.updated_at ? new Date(row.updated_at).toISOString() : null,
    source: row?.source ?? 'platform',
    hasOverride: row?.source === 'hospital',
    overriddenFields: row?.source === 'hospital' ? Object.keys(row.config ?? {}) : [],
    config,
  }
}

async function platformRows(): Promise<Map<string, VideoProviderRow>> {
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      provider: string
      enabled: boolean
      priority: number
      config: unknown
      status: string
      last_error: string | null
      last_tested_at: Date | null
      updated_at: Date
    }>
  >(`SELECT provider, enabled, priority, config, status, last_error, last_tested_at, updated_at
      FROM platform_video_provider`)

  const map = new Map<string, VideoProviderRow>()
  for (const row of rows) {
    map.set(row.provider, {
      provider: row.provider as VideoProviderKey,
      enabled: row.enabled,
      priority: Number(row.priority ?? 100),
      config: parseConfig(row.config),
      status: row.status ?? 'unconfigured',
      last_error: row.last_error,
      last_tested_at: row.last_tested_at,
      updated_at: row.updated_at,
      source: 'platform',
    })
  }
  return map
}

async function hospitalRows(hospitalId: number): Promise<Map<string, VideoProviderRow>> {
  const rows = await prisma.$queryRawUnsafe<
    Array<{
      provider: string
      enabled: boolean
      priority: number | null
      config: unknown
      status: string
      last_error: string | null
      last_tested_at: Date | null
      updated_at: Date
    }>
  >(
    `SELECT provider, enabled, priority, config, status, last_error, last_tested_at, updated_at
     FROM hospital_video_provider WHERE hospital_id = $1`,
    hospitalId
  )
  const map = new Map<string, VideoProviderRow>()
  for (const row of rows) {
    map.set(row.provider, {
      provider: row.provider as VideoProviderKey,
      enabled: row.enabled,
      priority: row.priority == null ? 100 : Number(row.priority),
      config: parseConfig(row.config),
      status: row.status ?? 'unconfigured',
      last_error: row.last_error,
      last_tested_at: row.last_tested_at,
      updated_at: row.updated_at,
      source: 'hospital',
    })
  }
  return map
}

export async function listPlatformVideoProviders(): Promise<VideoProviderView[]> {
  const rows = await platformRows()
  return VIDEO_PROVIDERS.map((def) => {
    const row = rows.get(def.key) ?? null
    return viewFrom(def, row)
  })
}

export async function listHospitalVideoProviders(hospitalId: number): Promise<{
  hospitalId: number
  hospitalName: string | null
  providers: VideoProviderView[]
}> {
  const [platform, overrides, hospital] = await Promise.all([
    platformRows(),
    hospitalRows(hospitalId),
    prisma.hospital.findUnique({
      where: { hospital_id: hospitalId },
      select: { hospital_name: true },
    }),
  ])

  return {
    hospitalId,
    hospitalName: hospital?.hospital_name ?? null,
    // Platform-first: a provider the platform has not enabled is not offered to
    // any hospital, even if the hospital has an old override row for it.
    providers: VIDEO_PROVIDERS.flatMap((def) => {
      const platformRow = platform.get(def.key) ?? null
      if (platformRow?.enabled !== true) return []
      const override = overrides.get(def.key) ?? null
      const merged: VideoProviderRow = {
        provider: def.key,
        enabled: override?.enabled ?? platformRow?.enabled ?? false,
        priority: override?.priority ?? platformRow?.priority ?? 100,
        config: { ...(platformRow?.config ?? {}), ...(override?.config ?? {}) },
        status: override?.status ?? platformRow?.status ?? 'unconfigured',
        last_error: override?.last_error ?? platformRow?.last_error ?? null,
        last_tested_at: override?.last_tested_at ?? platformRow?.last_tested_at ?? null,
        updated_at: override?.updated_at ?? platformRow?.updated_at ?? new Date(),
        source: override ? 'hospital' : 'platform',
      }
      const view = viewFrom(def, merged, platformRow?.config)
      return [
        {
          ...view,
          hasOverride: Boolean(override),
          overriddenFields: override ? Object.keys(override.config ?? {}) : [],
          config: {
            ...view.config,
            _inherited: !override,
          },
        },
      ]
    }),
  }
}

function encodeSecrets(
  def: VideoProviderDefinition,
  incoming: Record<string, unknown> | undefined,
  previous: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...previous }
  if (!incoming) return result
  for (const [key, value] of Object.entries(incoming)) {
    const field = def.fields.find((f) => f.key === key)
    if (!field) continue
    if (typeof value !== 'string') continue
    const text = value.trim()
    if (text === '') continue
    result[key] = field.secret ? `enc:${encryptSecret(text)}` : text
  }
  return result
}

export async function savePlatformVideoProvider(
  provider: string,
  input: { enabled?: boolean; priority?: number; config?: Record<string, unknown>; clearSecrets?: string[] }
): Promise<VideoProviderView[]> {
  const def = providerDefinition(provider)
  if (!def) throw new Error('Unknown video provider')

  const existing = await platformRows()
  const previous = existing.get(provider)?.config ?? {}
  const next = encodeSecrets(def, input.config, previous)
  for (const key of input.clearSecrets ?? []) {
    if (def.fields.some((f) => f.key === key && f.secret)) delete next[key]
  }
  const priority = Number.isFinite(input.priority) ? Math.trunc(input.priority as number) : 100

  await prisma.$executeRawUnsafe(
    `INSERT INTO platform_video_provider (provider, enabled, priority, config, status, last_error, updated_at)
     VALUES ($1, $2, $3, $4::jsonb, $5, NULL, now())
     ON CONFLICT (provider) DO UPDATE SET
       enabled = EXCLUDED.enabled,
       priority = EXCLUDED.priority,
       config = EXCLUDED.config,
       status = EXCLUDED.status,
       last_error = NULL,
       updated_at = now()`,
    provider,
    input.enabled === true,
    priority,
    JSON.stringify(next),
    input.enabled === true ? 'configured' : 'unconfigured'
  )
  return listPlatformVideoProviders()
}

export async function saveHospitalVideoProvider(
  hospitalId: number,
  provider: string,
  input: {
    enabled?: boolean
    priority?: number | null
    config?: Record<string, unknown>
    clearSecrets?: string[]
    reset?: boolean
  }
): Promise<void> {
  const def = providerDefinition(provider)
  if (!def) throw new Error('Unknown video provider')

  if (input.reset) {
    await prisma.$executeRawUnsafe(
      `DELETE FROM hospital_video_provider WHERE hospital_id = $1 AND provider = $2`,
      hospitalId,
      provider
    )
    return
  }

  const existingRows = await hospitalRows(hospitalId)
  const previous = existingRows.get(provider)?.config ?? {}
  const next = encodeSecrets(def, input.config, previous)
  for (const key of input.clearSecrets ?? []) {
    if (def.fields.some((f) => f.key === key && f.secret)) delete next[key]
  }

  await prisma.$executeRawUnsafe(
    `INSERT INTO hospital_video_provider (hospital_id, provider, enabled, priority, config, status, last_error, updated_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, NULL, now())
     ON CONFLICT (hospital_id, provider) DO UPDATE SET
       enabled = EXCLUDED.enabled,
       priority = EXCLUDED.priority,
       config = EXCLUDED.config,
       status = EXCLUDED.status,
       last_error = NULL,
       updated_at = now()`,
    hospitalId,
    provider,
    input.enabled !== false,
    input.priority == null ? 100 : Math.trunc(input.priority),
    JSON.stringify(next),
    input.enabled !== false ? 'configured' : 'unconfigured'
  )
}

/** Fully resolved provider credentials, including decrypted secrets. Server-only. */
export type ResolvedVideoProvider = {
  key: VideoProviderKey
  label: string
  kind: 'link' | 'sdk'
  autoJoin: boolean
  enabled: boolean
  priority: number
  config: Record<string, string>
}

/**
 * Resolve one provider for the "Test connection" button even when it is
 * currently disabled. Testing credentials before enabling a provider is a
 * normal setup step; the test response still says the provider is disabled.
 */
export async function resolveVideoProviderForTest(
  hospitalId: number,
  key: VideoProviderKey
): Promise<{ provider: ResolvedVideoProvider | null; missing: string[]; enabled: boolean }> {
  const def = VIDEO_PROVIDERS.find((p) => p.key === key)
  if (!def) return { provider: null, missing: [], enabled: false }
  const [platform, overrides] = await Promise.all([platformRows(), hospitalRows(hospitalId)])
  const platformRow = platform.get(key) ?? null
  const override = overrides.get(key) ?? null
  const mergedRaw = { ...(platformRow?.config ?? {}), ...(override?.config ?? {}) }
  const config = decryptConfig(mergedRaw)
  const enabled = override?.enabled ?? platformRow?.enabled ?? false
  const missing = def.fields.filter((f) => f.required && !config[f.key]).map((f) => f.label)
  return {
    provider: {
      key: def.key,
      label: def.label,
      kind: def.kind,
      autoJoin: def.autoJoin,
      enabled,
      priority: override?.priority ?? platformRow?.priority ?? 100,
      config,
    },
    missing,
    enabled,
  }
}

export async function resolveVideoProviders(hospitalId: number): Promise<ResolvedVideoProvider[]> {
  const [platform, overrides] = await Promise.all([platformRows(), hospitalRows(hospitalId)])
  const out: ResolvedVideoProvider[] = []
  for (const def of VIDEO_PROVIDERS) {
    const platformRow = platform.get(def.key) ?? null
    const override = overrides.get(def.key) ?? null
    const mergedRaw = { ...(platformRow?.config ?? {}), ...(override?.config ?? {}) }
    const config = decryptConfig(mergedRaw)
    const enabled = override?.enabled ?? platformRow?.enabled ?? false
    const priority = override?.priority ?? platformRow?.priority ?? 100
    const configured = def.fields.filter((f) => f.required).every((f) => Boolean(config[f.key]))
    if (!enabled || !configured) continue
    out.push({
      key: def.key,
      label: def.label,
      kind: def.kind,
      autoJoin: def.autoJoin,
      enabled,
      priority,
      config,
    })
  }
  return out.sort((a, b) => a.priority - b.priority)
}

export async function markProviderHealth(
  provider: string,
  ok: boolean,
  message: string | null,
  hospitalId?: number
): Promise<void> {
  const status = ok ? 'connected' : 'error'
  if (hospitalId) {
    await prisma
      .$executeRawUnsafe(
        `UPDATE hospital_video_provider
         SET status = $1, last_error = $2, last_tested_at = now(), updated_at = now()
         WHERE hospital_id = $3 AND provider = $4`,
        status,
        message,
        hospitalId,
        provider
      )
      .catch(() => undefined)
  }
  await prisma
    .$executeRawUnsafe(
      `UPDATE platform_video_provider
       SET status = $1, last_error = $2, last_tested_at = now(), updated_at = now()
       WHERE provider = $3`,
      status,
      message,
      provider
    )
    .catch(() => undefined)
}
