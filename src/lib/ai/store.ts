import 'server-only'

import { prisma } from '@/lib/prisma'
import { AI_PROVIDERS, findProvider, testConnection } from './providers'
import type { AiProviderDefinition } from './providers'
import { decryptSecret, encryptSecret } from './crypto'

/**
 * Data access for `ai_provider`. Always returns the full registry merged with
 * any saved rows, so the Settings screen shows every free-tier connector even
 * before it has been configured. API keys never leave the server: reads only
 * expose a `hasKey` flag plus the last four characters.
 */

export type AiProviderStatus = 'connected' | 'error' | 'unconfigured'

export type AiProviderView = {
  key: string
  label: string
  kind: string
  home: string
  blurb: string
  tier: string
  baseUrl: string
  model: string
  requiresKey: boolean
  enabled: boolean
  hasKey: boolean
  keyMask: string
  status: AiProviderStatus
  lastTestedAt: string | null
  lastError: string | null
  free: boolean
  dailyLimit: number | null
  rpm: number | null
}

function maskKey(raw: string): string {
  const t = raw.trim()
  if (t.length === 0) return ''
  if (t.length <= 6) return `••••${t.slice(-4)}`
  return `••••••••${t.slice(-4)}`
}

export type SavedAiProvider = {
  providerKey: string
  apiKey?: string
  baseUrl?: string
  model?: string
  enabled?: boolean
}

function toView(
  def: AiProviderDefinition,
  row: {
    base_url: string
    model: string
    api_key_encrypted: string | null
    key_masked: string
    requires_key: boolean
    enabled: boolean
    status: string
    last_tested_at: Date | null
    last_error: string | null
  } | null
): AiProviderView {
  return {
    key: def.key,
    label: def.label,
    kind: def.kind,
    home: def.home,
    blurb: def.blurb,
    tier: def.tier,
    baseUrl: row?.base_url ?? def.defaultBaseUrl,
    model: row?.model || def.defaultModel,
    requiresKey: def.requiresKey,
    enabled: row?.enabled ?? false,
    hasKey: Boolean(row?.api_key_encrypted),
    keyMask: row?.key_masked ?? '',
    status: (row?.status as AiProviderStatus) ?? 'unconfigured',
    lastTestedAt: row?.last_tested_at ? new Date(row.last_tested_at).toISOString() : null,
    lastError: row?.last_error ?? null,
    free: def.free,
    dailyLimit: def.dailyLimit,
    rpm: def.rpm,
  }
}

export async function listAiProviders(): Promise<AiProviderView[]> {
  const rows = await prisma.ai_provider.findMany()
  const byKey = new Map(rows.map((r) => [r.provider_key, r]))
  return AI_PROVIDERS.map((def) => toView(def, byKey.get(def.key) ?? null))
}

export async function saveAiProvider(
  input: SavedAiProvider,
  adminId: number
): Promise<AiProviderView> {
  const def = findProvider(input.providerKey)
  if (!def) throw new Error('Unknown AI provider')

  const baseUrl = (input.baseUrl ?? def.defaultBaseUrl).trim().replace(/\/+$/, '')
  if (!/^https?:\/\/.+/i.test(baseUrl)) throw new Error('Base URL must start with http(s)://')
  const model = (input.model ?? def.defaultModel).trim()
  if (!model) throw new Error('Model name is required')

  const existing = await prisma.ai_provider.findUnique({ where: { provider_key: def.key } })
  const incomingKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
  const keyChanged = incomingKey.length > 0

  const data: {
    base_url: string
    model: string
    label: string
    kind: string
    requires_key: boolean
    enabled?: boolean
    api_key_encrypted?: string | null
    key_masked?: string
    last_error?: string | null
    status?: string
    updated_by: number
    updated_at: Date
  } = {
    base_url: baseUrl,
    model,
    label: def.label,
    kind: def.kind,
    requires_key: def.requiresKey,
    last_error: null,
    status: existing?.status === 'connected' ? 'connected' : 'unconfigured',
    updated_by: adminId,
    updated_at: new Date(),
  }
  if (typeof input.enabled === 'boolean') data.enabled = input.enabled
  if (keyChanged) {
    data.api_key_encrypted = encryptSecret(incomingKey)
    data.key_masked = maskKey(incomingKey)
    data.last_error = null
  } else if (existing && !existing.api_key_encrypted) {
    data.status = 'unconfigured'
  }

  await prisma.ai_provider.upsert({
    where: { provider_key: def.key },
    create: {
      provider_key: def.key,
      label: def.label,
      kind: def.kind,
      base_url: baseUrl,
      model,
      requires_key: def.requiresKey,
      enabled: typeof input.enabled === 'boolean' ? input.enabled : false,
      api_key_encrypted: data.api_key_encrypted,
      key_masked: data.key_masked,
    },
    update: data,
  })

  const view = await listAiProviders()
  const updated = view.find((p) => p.key === def.key)
  if (!updated) throw new Error('Provider not found after save')
  return updated
}

/** Probe a provider endpoint and persist the outcome. Requires no key for Ollama. */
export async function testAiProvider(providerKey: string): Promise<AiProviderView> {
  const def = findProvider(providerKey)
  if (!def) throw new Error('Unknown AI provider')

  const existing = await prisma.ai_provider.findUnique({ where: { provider_key: def.key } })
  const baseUrl = existing?.base_url ?? def.defaultBaseUrl
  const apiKey = existing?.api_key_encrypted ? decryptSecret(existing.api_key_encrypted) : null

  if (def.requiresKey && !apiKey) {
    await prisma.ai_provider.upsert({
      where: { provider_key: def.key },
      create: {
        provider_key: def.key,
        label: def.label,
        kind: def.kind,
        base_url: baseUrl,
        model: existing?.model || def.defaultModel,
        requires_key: true,
        status: 'unconfigured',
        last_error: 'Save an API key before testing',
      },
      update: {
        status: 'unconfigured',
        last_error: 'Save an API key before testing',
        updated_at: new Date(),
      },
    })
    return (await listAiProviders()).find((p) => p.key === def.key)!
  }

  let model = existing?.model || def.defaultModel
  let outcome = await testConnection({
    baseUrl,
    apiKey,
    model,
    kind: def.kind,
  })

  // Cloudflare retires models periodically. If the saved model is deprecated,
  // transparently try the current recommended models and persist the one that
  // works instead of leaving the connection in a permanent error state.
  let repairedModel: string | null = null
  if (!outcome.ok && def.key === 'cloudflare' && /deprecated/i.test(outcome.error ?? '')) {
    const candidates = [
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      '@cf/meta/llama-3.1-8b-instruct-fp8',
      '@cf/meta/llama-3.2-3b-instruct',
      '@cf/mistralai/mistral-small-3.1-24b-instruct',
    ].filter((candidate) => candidate !== model)
    for (const candidate of candidates) {
      const retry = await testConnection({ baseUrl, apiKey, model: candidate, kind: def.kind })
      if (retry.ok) {
        outcome = retry
        model = candidate
        repairedModel = candidate
        break
      }
    }
  }

  const status: AiProviderStatus = outcome.ok ? 'connected' : 'error'
  const lastError = outcome.ok ? null : (outcome.error ?? `HTTP ${outcome.status}`)
  const now = new Date()

  await prisma.ai_provider.upsert({
    where: { provider_key: def.key },
    create: {
      provider_key: def.key,
      label: def.label,
      kind: def.kind,
      base_url: baseUrl,
      model,
      requires_key: def.requiresKey,
      status,
      last_error: lastError,
      last_tested_at: now,
      updated_at: now,
    },
    update: {
      status,
      last_error: lastError,
      last_tested_at: now,
      updated_at: now,
      ...(repairedModel ? { model: repairedModel } : {}),
    },
  })

  const view = (await listAiProviders()).find((p) => p.key === def.key)
  if (!view) throw new Error('Provider not found after test')
  return view
}

export type ActiveLlmProvider = {
  baseUrl: string
  model: string
  /** null only for key-less local engines (Ollama). */
  apiKey: string | null
  key?: string
  label?: string
  kind?: string
  free?: boolean
}

export type UsableLlmProvider = ActiveLlmProvider & {
  key: string
  label: string
  kind: string
  free: boolean
  dailyLimit: number | null
  rpm: number | null
}

/**
 * All enabled providers that can actually be called, free providers first.
 * The fallback chain tries these in order, so an exhausted or rate-limited free
 * provider never blocks the request while another connected provider is usable.
 */
export async function getUsableLlmProviders(): Promise<UsableLlmProvider[]> {
  const rows = await prisma.ai_provider.findMany({
    where: { enabled: true },
    orderBy: { updated_at: 'desc' },
  })

  const usable: UsableLlmProvider[] = []
  for (const row of rows) {
    const def = findProvider(row.provider_key)
    if (!def) continue
    let apiKey: string | null = null
    if (def.requiresKey) {
      if (!row.api_key_encrypted) continue
      apiKey = decryptSecret(row.api_key_encrypted)
      if (!apiKey) continue
    }
    usable.push({
      key: def.key,
      label: def.label,
      kind: def.kind,
      baseUrl: row.base_url,
      model: row.model || def.defaultModel,
      apiKey,
      free: def.free,
      dailyLimit: def.dailyLimit,
      rpm: def.rpm,
    })
  }

  // Free providers are always preferred over paid ones. Within each group the
  // most recently updated connection is tried first.
  usable.sort((a, b) => Number(b.free) - Number(a.free))

  if (usable.length) return usable

  const envKey = process.env.MONITORING_LLM_API_KEY
  if (!envKey) return []
  return [
    {
      key: 'env-openai',
      label: 'Environment AI provider',
      kind: 'openai',
      baseUrl: process.env.MONITORING_LLM_BASE_URL ?? 'https://api.openai.com/v1',
      model: process.env.MONITORING_LLM_MODEL ?? 'gpt-4o-mini',
      apiKey: envKey,
      free: false,
      dailyLimit: null,
      rpm: null,
    },
  ]
}

/**
 * The provider the collector should use for LLM refinement. Returns the first
 * usable provider from the free-first chain, or null when nothing is configured.
 */
export async function getActiveLlmProvider(): Promise<ActiveLlmProvider | null> {
  const providers = await getUsableLlmProviders()
  const first = providers[0]
  if (!first) return null
  return {
    baseUrl: first.baseUrl,
    model: first.model,
    apiKey: first.apiKey,
    key: first.key,
    label: first.label,
    kind: first.kind,
    free: first.free,
  }
}

/** Enable or disable a saved provider without changing its key. */
export async function setAiProviderEnabled(providerKey: string, enabled: boolean): Promise<AiProviderView> {
  const def = findProvider(providerKey)
  if (!def) throw new Error('Unknown AI provider')
  const existing = await prisma.ai_provider.findUnique({ where: { provider_key: def.key } })
  if (!existing) throw new Error('Save the provider connection first')
  await prisma.ai_provider.update({
    where: { provider_key: def.key },
    data: { enabled, updated_at: new Date() },
  })
  const view = (await listAiProviders()).find((p) => p.key === def.key)
  if (!view) throw new Error('Provider not found after update')
  return view
}

/** Remove a stored API key and disable the provider. */
export async function clearAiProviderKey(providerKey: string): Promise<AiProviderView> {
  const def = findProvider(providerKey)
  if (!def) throw new Error('Unknown AI provider')
  await prisma.ai_provider.upsert({
    where: { provider_key: def.key },
    create: {
      provider_key: def.key,
      label: def.label,
      kind: def.kind,
      base_url: def.defaultBaseUrl,
      model: def.defaultModel,
      requires_key: def.requiresKey,
      enabled: false,
      status: 'unconfigured',
      key_masked: '',
      api_key_encrypted: null,
    },
    update: {
      enabled: false,
      status: 'unconfigured',
      key_masked: '',
      api_key_encrypted: null,
      last_error: null,
      updated_at: new Date(),
    },
  })
  const view = (await listAiProviders()).find((p) => p.key === def.key)
  if (!view) throw new Error('Provider not found after removal')
  return view
}