import 'server-only'

import { getUsableLlmProviders } from './store'
import type { UsableLlmProvider } from './store'
import { estimateTokens, getCooldown, getDailyUsage, recordAiUsage, setCooldown } from './usage'

export type LlmMessage = { role: 'system' | 'user' | 'assistant'; content: string }

export type LlmChatOptions = {
  messages: LlmMessage[]
  temperature?: number
  maxTokens?: number
  module: string
}

export type LlmChatResult = {
  content: string
  providerKey: string
  providerLabel: string
  model: string
  fallbackUsed: boolean
  attempts: number
}

export class LlmUnavailableError extends Error {
  code = 'NO_AI_PROVIDER'
  constructor(message: string) {
    super(message)
    this.name = 'LlmUnavailableError'
  }
}

function parseOpenAiContent(data: unknown): string {
  if (!data || typeof data !== 'object') return ''
  const choices = (data as { choices?: unknown }).choices
  if (!Array.isArray(choices) || !choices.length) return ''
  const first = choices[0] as { message?: { content?: unknown }; text?: unknown }
  const content = first.message?.content
  if (typeof content === 'string') return content.trim()
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string' ? (part as { text: string }).text : ''))
      .join('')
      .trim()
  }
  return typeof first.text === 'string' ? first.text.trim() : ''
}

function parseAnthropicContent(data: unknown): string {
  if (!data || typeof data !== 'object') return ''
  const content = (data as { content?: unknown }).content
  if (!Array.isArray(content)) return ''
  return content
    .map((part) => (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string' ? (part as { text: string }).text : ''))
    .join('')
    .trim()
}

async function callProvider(
  provider: UsableLlmProvider,
  options: LlmChatOptions,
  signal: AbortSignal
): Promise<{ ok: true; content: string } | { ok: false; status: number; error: string }> {
  const base = provider.baseUrl.replace(/\/+$/, '')
  if (base.includes('{account_id}')) {
    return { ok: false, status: 0, error: 'Cloudflare Account ID is missing from the saved base URL.' }
  }

  const maxTokens = options.maxTokens ?? 1200
  const temperature = options.temperature ?? 0.4

  try {
    if (provider.kind === 'anthropic') {
      const systemText = options.messages
        .filter((message) => message.role === 'system')
        .map((message) => message.content)
        .join('\n\n')
      const messages = options.messages.filter((message) => message.role !== 'system')
      const response = await fetch(`${base}/messages`, {
        method: 'POST',
        signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': provider.apiKey ?? '',
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: provider.model,
          max_tokens: maxTokens,
          temperature,
          ...(systemText ? { system: systemText } : {}),
          messages,
        }),
      })
      if (!response.ok) {
        const error = await response.text().catch(() => '')
        return { ok: false, status: response.status, error: error.trim().slice(0, 300) || `HTTP ${response.status}` }
      }
      const data = await response.json()
      const content = parseAnthropicContent(data)
      return content ? { ok: true, content } : { ok: false, status: response.status, error: 'Empty response from Anthropic.' }
    }

    const response =
      provider.kind === 'cloudflare'
        ? await fetch(`${base}/chat/completions`, {
            method: 'POST',
            signal,
            headers: {
              'content-type': 'application/json',
              ...(provider.apiKey ? { authorization: `Bearer ${provider.apiKey}` } : {}),
            },
            body: JSON.stringify({
              model: provider.model,
              messages: options.messages,
              temperature,
              max_tokens: maxTokens,
            }),
          })
        : await fetch(`${base}/chat/completions`, {
            method: 'POST',
            signal,
            headers: {
              'content-type': 'application/json',
              ...(provider.apiKey ? { authorization: `Bearer ${provider.apiKey}` } : {}),
            },
            body: JSON.stringify({
              model: provider.model,
              messages: options.messages,
              temperature,
              max_tokens: maxTokens,
            }),
          })

    if (!response.ok) {
      const error = await response.text().catch(() => '')
      return { ok: false, status: response.status, error: error.trim().slice(0, 300) || `HTTP ${response.status}` }
    }
    const data = await response.json()
    const content = parseOpenAiContent(data)
    return content ? { ok: true, content } : { ok: false, status: response.status, error: 'Empty response from AI provider.' }
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError'
    return { ok: false, status: 0, error: aborted ? 'Request timed out.' : error instanceof Error ? error.message : 'Network error.' }
  }
}

/**
 * Call the connected AI providers in free-first order. When a free provider is
 * over its daily allowance, cooling down after a rate-limit/quota response, or
 * returns a server error, the next usable provider is tried automatically.
 *
 * Paid providers are only reached when they are explicitly enabled in the
 * console. If no provider is available the caller receives a typed error so it
 * can fall back to deterministic local logic.
 */
export async function callLlmChat(options: LlmChatOptions): Promise<LlmChatResult> {
  const providers = await getUsableLlmProviders()
  if (!providers.length) {
    throw new LlmUnavailableError(
      'No connected AI provider is available. Connect and enable a provider in AI API Settings.'
    )
  }

  const promptTokens = estimateTokens(...options.messages.map((message) => message.content))
  const failures: string[] = []
  let attempted = 0
  let fallbackUsed = false

  for (const provider of providers) {
    const cooldown = getCooldown(provider.key)
    if (cooldown) {
      failures.push(`${provider.label}: cooling down (${cooldown.reason})`)
      continue
    }

    const daily = getDailyUsage(provider.key)
    if (provider.dailyLimit !== null && daily.requests >= provider.dailyLimit) {
      failures.push(`${provider.label}: free daily limit reached (${daily.requests}/${provider.dailyLimit})`)
      continue
    }

    attempted += 1
    if (attempted > 1) fallbackUsed = true

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 55000)
    try {
      const outcome = await callProvider(provider, options, controller.signal)
      if (outcome.ok) {
        const tokens = promptTokens + estimateTokens(outcome.content)
        recordAiUsage({
          providerKey: provider.key,
          providerLabel: provider.label,
          model: provider.model,
          module: options.module,
          tokens,
          ok: true,
          status: 200,
          fallback: fallbackUsed,
          error: null,
        })
        return {
          content: outcome.content,
          providerKey: provider.key,
          providerLabel: provider.label,
          model: provider.model,
          fallbackUsed,
          attempts: attempted,
        }
      }

      let cooldownMs = 0
      if (outcome.status === 429 || outcome.status === 402) {
        cooldownMs = 15 * 60 * 1000
        setCooldown(provider.key, 'free quota or rate limit reached', cooldownMs)
      } else if (outcome.status === 401 || outcome.status === 403) {
        cooldownMs = 30 * 60 * 1000
        setCooldown(provider.key, 'authentication or permission error', cooldownMs)
      } else if (outcome.status === 0 || outcome.status >= 500) {
        cooldownMs = 2 * 60 * 1000
        setCooldown(provider.key, 'provider unavailable', cooldownMs)
      }

      recordAiUsage({
        providerKey: provider.key,
        providerLabel: provider.label,
        model: provider.model,
        module: options.module,
        tokens: 0,
        ok: false,
        status: outcome.status,
        fallback: fallbackUsed,
        error: outcome.error,
      })
      failures.push(`${provider.label}: ${outcome.error}`)
    } finally {
      clearTimeout(timer)
    }
  }

  throw new LlmUnavailableError(
    `No usable AI provider responded. ${failures.length ? failures.join(' | ') : 'All free providers are cooling down or over their daily limit.'}`
  )
}
