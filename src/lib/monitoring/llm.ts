import 'server-only'

import { callLlmChat } from '@/lib/ai/llm'
import type { ActiveLlmProvider } from '@/lib/ai/store'

/**
 * LLM refinement hook.
 *
 * Called ONLY for newly created incidents, when the operator has enabled an AI
 * provider and `monitoring_settings.ai_analysis_enabled` is true. The hook
 * receives ONLY the deterministic, sanitized diagnosis — numeric metrics and
 * labels, never credentials, raw SQL, PHI or activity_log contents (§45). It
 * returns a plain-text refinement of the summary; on any failure it returns
 * null and the deterministic summary stands. Never throws.
 *
 * Runtime calls go through the shared free-first fallback chain. The optional
 * provider parameter is retained for the unit tests and callers that want to
 * probe one explicit provider.
 */

export type LlmInput = {
  hospital: string
  severity: string
  category: string
  title: string
  observations: string[]
  evidence: string[]
  possible_causes: string[]
  confidence: string
  recommended_actions: string[]
}

const SYSTEM = [
  'You are a senior database and application observability engineer in a READ-ONLY monitoring system.',
  'You analyze only the telemetry provided. Never invent queries, endpoints, deployments or infrastructure events.',
  'If the evidence is insufficient, say clearly that it is insufficient rather than guessing.',
  'Never claim a change was made; the system is read-only and automation never modifies anything.',
  'Reply with a concise 2-4 sentence plain-text summary of the finding, the strength of the evidence, and the recommended manual investigation. Do not use markdown headings.',
].join(' ')

function bodyFor(input: LlmInput, model: string) {
  return {
    model,
    temperature: 0.2,
    messages: [
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        content: JSON.stringify({
          hospital: input.hospital,
          severity: input.severity,
          category: input.category,
          title: input.title,
          observations: input.observations,
          evidence: input.evidence,
          possible_causes: input.possible_causes,
          confidence: input.confidence,
          recommended_actions: input.recommended_actions,
        }),
      },
    ],
  }
}

async function refineWithProvider(input: LlmInput, provider: ActiveLlmProvider): Promise<string | null> {
  const base = provider.baseUrl.replace(/\/+$/, '')
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10_000)
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: provider.apiKey
        ? { 'content-type': 'application/json', authorization: `Bearer ${provider.apiKey}` }
        : { 'content-type': 'application/json' },
      body: JSON.stringify(bodyFor(input, provider.model)),
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!res.ok) return null
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    const content = data.choices?.[0]?.message?.content
    return content && content.trim().length > 0 ? content.trim() : null
  } catch {
    return null
  }
}

export async function refineSummary(input: LlmInput, provider?: ActiveLlmProvider): Promise<string | null> {
  if (provider) return refineWithProvider(input, provider)
  try {
    const result = await callLlmChat({
      temperature: 0.2,
      maxTokens: 500,
      module: 'Monitoring AI Summary',
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: JSON.stringify({
          hospital: input.hospital,
          severity: input.severity,
          category: input.category,
          title: input.title,
          observations: input.observations,
          evidence: input.evidence,
          possible_causes: input.possible_causes,
          confidence: input.confidence,
          recommended_actions: input.recommended_actions,
        }) },
      ],
    })
    return result.content.trim() || null
  } catch {
    return null
  }
}
