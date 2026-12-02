import { afterEach, describe, expect, it, vi } from 'vitest'
import { refineSummary, type LlmInput } from '@/lib/monitoring/llm'
import type { ActiveLlmProvider } from '@/lib/ai/store'

/**
 * §43 AI + infra. The LLM hook is best-effort by contract: any transport,
 * provider or shape failure degrades to the deterministic summary (null) and
 * never throws, so a dead provider can neither break collection nor invent
 * a diagnosis.
 */
const INPUT: LlmInput = {
  hospital: 'Shared database',
  severity: 'high',
  category: 'database',
  title: 'Database activity spike',
  observations: ['commits/min=500'],
  evidence: ['change +400%'],
  possible_causes: ['batch job'],
  confidence: 'medium',
  recommended_actions: ['investigate'],
}

const PROVIDER: ActiveLlmProvider = {
  baseUrl: 'http://127.0.0.1:9',
  model: 'test-model',
  apiKey: null,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('refineSummary failure behaviour', () => {
  it('returns null (never throws) when the provider is unreachable', async () => {
    await expect(refineSummary(INPUT, PROVIDER)).resolves.toBeNull()
  })

  it('returns null on non-2xx provider responses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })))
    await expect(
      refineSummary(INPUT, { ...PROVIDER, baseUrl: 'http://provider.test' })
    ).resolves.toBeNull()
  })

  it('returns null on empty or malformed provider payloads', async () => {
    for (const payload of [{}, { choices: [] }, { choices: [{ message: {} }] }, { choices: [{ message: { content: '   ' } }] }]) {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => payload })))
      await expect(
        refineSummary(INPUT, { ...PROVIDER, baseUrl: 'http://provider.test' })
      ).resolves.toBeNull()
    }
  })

  it('returns the trimmed summary on success and sends only sanitized telemetry', async () => {
    let sentBody = ''
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: unknown, opts: { body?: string }) => {
        sentBody = opts.body ?? ''
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: '  Spike confirmed.  ' } }] }),
        }
      })
    )
    await expect(
      refineSummary(INPUT, { ...PROVIDER, baseUrl: 'http://provider.test/' })
    ).resolves.toBe('Spike confirmed.')
    // The LLM receives metrics and labels only — no credentials, SQL or PHI keys.
    expect(sentBody).toContain('commits/min=500')
    expect(sentBody).not.toMatch(/api[_-]?key|password|secret|phone|patient/i)
  })

  it('aborts a hanging provider instead of stalling collection', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: unknown, opts: { signal?: AbortSignal }) => {
        await new Promise<void>((resolve, reject) => {
          opts?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
        })
        return { ok: true, json: async () => ({}) }
      })
    )
    await expect(
      refineSummary(INPUT, { ...PROVIDER, baseUrl: 'http://provider.test' })
    ).resolves.toBeNull()
  }, 15000)
})
