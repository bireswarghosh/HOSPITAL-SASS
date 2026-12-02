import 'server-only'

/**
 * AI provider registry and connection tester.
 *
 * All cloud providers below expose either an OpenAI-compatible API or a small
 * connector we can test directly. What is saved in `ai_provider` wins over
 * these defaults at call time. The `free` / `dailyLimit` metadata powers the
 * free-first fallback chain: when a free provider is over its daily allowance
 * or rate-limited, the router moves to the next connected provider.
 */

export type AiProviderKind = 'openai' | 'cloudflare' | 'anthropic'

export type AiProviderDefinition = {
  key: string
  label: string
  kind: AiProviderKind
  home: string
  blurb: string
  tier: string
  defaultBaseUrl: string
  defaultModel: string
  requiresKey: boolean
  /** Free-tier provider (preferred by the router). */
  free: boolean
  /** Approximate daily request allowance for the free tier. null = no guard. */
  dailyLimit: number | null
  /** Approximate requests-per-minute limit, shown in the console. */
  rpm: number | null
}

export const AI_PROVIDERS: AiProviderDefinition[] = [
  {
    key: 'gemini',
    label: 'Google Gemini',
    kind: 'openai',
    home: 'https://aistudio.google.com/apikey',
    blurb: 'OpenAI-compatible endpoint over Gemini models. Generous free tier from Google AI Studio.',
    tier: 'Free tier',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.0-flash-lite',
    requiresKey: true,
    free: true,
    dailyLimit: 1400,
    rpm: 15,
  },
  {
    key: 'groq',
    label: 'Groq',
    kind: 'openai',
    home: 'https://console.groq.com/keys',
    blurb: 'Ultra-fast inference on open models. Always-on free tier with rate limits.',
    tier: 'Free tier',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    requiresKey: true,
    free: true,
    dailyLimit: 14000,
    rpm: 30,
  },
  {
    key: 'mistral',
    label: 'Mistral La Plateforme',
    kind: 'openai',
    home: 'https://console.mistral.ai/api-keys',
    blurb: 'Mistral Small + several open models with a free experiment tier.',
    tier: 'Free tier',
    defaultBaseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    requiresKey: true,
    free: true,
    dailyLimit: 1000,
    rpm: 15,
  },
  {
    key: 'openrouter',
    label: 'OpenRouter',
    kind: 'openai',
    home: 'https://openrouter.ai/keys',
    blurb: 'One key across hundreds of models; many public models carry a :free route.',
    tier: 'Free models',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
    requiresKey: true,
    free: true,
    dailyLimit: 50,
    rpm: 20,
  },
  {
    key: 'ollama',
    label: 'Ollama (local)',
    kind: 'openai',
    home: 'https://ollama.com/',
    blurb: 'Run models entirely on your own machine — no network, no key, no cost.',
    tier: 'Local',
    defaultBaseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
    requiresKey: false,
    free: true,
    dailyLimit: null,
    rpm: null,
  },
  {
    key: 'huggingface',
    label: 'Hugging Face',
    kind: 'openai',
    home: 'https://huggingface.co/settings/tokens',
    blurb: 'OpenAI-compatible Inference Providers router with a free model tier.',
    tier: 'Free tier',
    defaultBaseUrl: 'https://router.huggingface.co/v1',
    defaultModel: 'meta-llama/Meta-Llama-3-8B-Instruct',
    requiresKey: true,
    free: true,
    dailyLimit: 1000,
    rpm: null,
  },
  {
    key: 'cerebras',
    label: 'Cerebras',
    kind: 'openai',
    home: 'https://cloud.cerebras.ai/',
    blurb: 'Fast inference on Llama-class models with a free developer tier.',
    tier: 'Free tier',
    defaultBaseUrl: 'https://api.cerebras.ai/v1',
    defaultModel: 'llama-3.3-70b',
    requiresKey: true,
    free: true,
    dailyLimit: 1000,
    rpm: null,
  },
  {
    key: 'together',
    label: 'Together AI',
    kind: 'openai',
    home: 'https://api.together.xyz/settings/api-keys',
    blurb: 'Open-source model inference with free endpoints on free models.',
    tier: 'Free tier',
    defaultBaseUrl: 'https://api.together.xyz/v1',
    defaultModel: 'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo',
    requiresKey: true,
    free: true,
    dailyLimit: 100,
    rpm: null,
  },
  {
    key: 'cloudflare',
    label: 'Cloudflare Workers AI',
    kind: 'cloudflare',
    home: 'https://dash.cloudflare.com/profile/api-tokens',
    blurb: 'Free Workers AI neurons on Cloudflare’s edge. Requires an Account ID and an API token.',
    tier: 'Free tier',
    defaultBaseUrl: 'https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1',
    defaultModel: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    requiresKey: true,
    free: true,
    dailyLimit: 300,
    rpm: null,
  },
  {
    key: 'deepseek',
    label: 'DeepSeek',
    kind: 'openai',
    home: 'https://platform.deepseek.com/api_keys',
    blurb: 'Very low-cost reasoning and chat models. Paid account required.',
    tier: 'Paid',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    requiresKey: true,
    free: false,
    dailyLimit: null,
    rpm: null,
  },
  {
    key: 'openai',
    label: 'OpenAI',
    kind: 'openai',
    home: 'https://platform.openai.com/api-keys',
    blurb: 'GPT models. Pay-per-token; no free tier.',
    tier: 'Paid',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresKey: true,
    free: false,
    dailyLimit: null,
    rpm: null,
  },
  {
    key: 'anthropic',
    label: 'Anthropic Claude',
    kind: 'anthropic',
    home: 'https://console.anthropic.com/settings/keys',
    blurb: 'Claude models via the native Messages API. Pay-per-token; no free tier.',
    tier: 'Paid',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-5-haiku-20241022',
    requiresKey: true,
    free: false,
    dailyLimit: null,
    rpm: null,
  },
]

export function findProvider(key: string): AiProviderDefinition | null {
  return AI_PROVIDERS.find((p) => p.key === key) ?? null
}

export type ConnectionTest = {
  ok: boolean
  status: number
  latencyMs: number
  error: string | null
}

const TEST_TIMEOUT_MS = 10000

/**
 * Test a provider connection. OpenAI-compatible providers are probed with
 * `GET /models`; Cloudflare and Anthropic use a tiny chat request because they
 * do not expose a usable model-list endpoint for this purpose.
 */
export async function testConnection(options: {
  baseUrl: string
  apiKey: string | null
  model?: string
  kind?: AiProviderKind
}): Promise<ConnectionTest> {
  const base = options.baseUrl.replace(/\/+$/, '')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS)
  const startedAt = Date.now()

  if (base.includes('{account_id}')) {
    clearTimeout(timer)
    return {
      ok: false,
      status: 0,
      latencyMs: 0,
      error: 'Enter your Cloudflare Account ID — the base URL still contains {account_id}.',
    }
  }

  try {
    let res: Response
    if (options.kind === 'anthropic') {
      res = await fetch(`${base}/messages`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': options.apiKey ?? '',
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: options.model || 'claude-3-5-haiku-20241022',
          max_tokens: 4,
          messages: [{ role: 'user', content: 'Reply OK' }],
        }),
      })
    } else if (options.kind === 'cloudflare') {
      res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'content-type': 'application/json',
          ...(options.apiKey ? { authorization: `Bearer ${options.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: options.model || '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
          max_tokens: 4,
          messages: [{ role: 'user', content: 'Reply OK' }],
        }),
      })
    } else {
      res = await fetch(`${base}/models`, {
        headers: options.apiKey ? { authorization: `Bearer ${options.apiKey}` } : undefined,
        signal: controller.signal,
      })
    }

    const latencyMs = Date.now() - startedAt
    if (res.ok) return { ok: true, status: res.status, latencyMs, error: null }
    const text = await res.text().catch(() => '')
    return {
      ok: false,
      status: res.status,
      latencyMs,
      error: text.trim().slice(0, 300) || `HTTP ${res.status}`,
    }
  } catch (e) {
    const latencyMs = Date.now() - startedAt
    const reason = e instanceof Error ? (e.name === 'AbortError' ? 'Timed out' : e.message) : 'Request failed'
    return { ok: false, status: 0, latencyMs, error: reason }
  } finally {
    clearTimeout(timer)
  }
}
