'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Brain,
  CheckCircle2,
  Cloud,
  ExternalLink,
  FileText,
  HardDrive,
  Info,
  KeyRound,
  Loader2,
  RefreshCw,
  Route,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Wind,
  X,
  Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { AiHero } from './ai-ui'

type ProviderStatus = 'connected' | 'error' | 'unconfigured'

type Provider = {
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
  status: ProviderStatus
  lastTestedAt: string | null
  lastError: string | null
  free: boolean
  dailyLimit: number | null
  rpm: number | null
  usedToday: number
  tokensToday: number
  cooldown: { until: string; reason: string } | null
}

type ChainItem = {
  key: string
  label: string
  model: string
  free: boolean
  dailyLimit: number | null
  usedToday: number
  cooldown: { until: string; reason: string } | null
}

type UsageEntry = {
  id: string
  at: string
  providerKey: string
  providerLabel: string
  model: string
  module: string
  tokens: number
  ok: boolean
  status: number
  fallback: boolean
  error: string | null
}

type Snapshot = {
  providers: Provider[]
  chain: ChainItem[]
  usage: UsageEntry[]
}

type ConnectForm = {
  apiKey: string
  accountId: string
  baseUrl: string
  model: string
  enabled: boolean
}

const providerIcons: Record<string, LucideIcon> = {
  gemini: Brain,
  groq: Zap,
  mistral: Wind,
  openrouter: Route,
  ollama: HardDrive,
  huggingface: Sparkles,
  cerebras: Zap,
  together: Users,
  cloudflare: Cloud,
  deepseek: Search,
  openai: Brain,
  anthropic: FileText,
}

const inputClass =
  'h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'

function providerTone(provider: Provider): { label: string; classes: string } {
  if (provider.cooldown) return { label: 'Cooling down', classes: 'bg-amber-50 text-amber-700 ring-amber-200' }
  if (provider.status === 'error') return { label: 'Error', classes: 'bg-rose-50 text-rose-700 ring-rose-200' }
  if (provider.enabled && (provider.hasKey || !provider.requiresKey)) return { label: 'Active', classes: 'bg-emerald-50 text-emerald-700 ring-emerald-200' }
  if (provider.hasKey || !provider.requiresKey) return { label: 'Ready', classes: 'bg-indigo-50 text-indigo-700 ring-indigo-200' }
  return { label: 'Not connected', classes: 'bg-slate-100 text-slate-600 ring-slate-200' }
}

function accountIdFromBaseUrl(baseUrl: string): string {
  const match = baseUrl.match(/\/accounts\/([^/]+)\/ai/i)
  return match ? decodeURIComponent(match[1]) : ''
}

export default function AiApiSettingsPage() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState<'providers' | 'routing' | 'usage' | 'limits'>('providers')
  const [filter, setFilter] = useState<'all' | 'free' | 'paid' | 'connected'>('all')
  const [busy, setBusy] = useState<Record<string, boolean>>({})
  const [connectKey, setConnectKey] = useState<string | null>(null)
  const [form, setForm] = useState<ConnectForm>({ apiKey: '', accountId: '', baseUrl: '', model: '', enabled: true })

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true)
    else setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/ai/providers', { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not load AI providers')
      setSnapshot(json.data as Snapshot)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load AI providers')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 3200)
    return () => window.clearTimeout(timer)
  }, [message])

  const provider = useMemo(() => snapshot?.providers.find((item) => item.key === connectKey) ?? null, [snapshot, connectKey])

  const openConnect = (item: Provider) => {
    setConnectKey(item.key)
    setForm({
      apiKey: '',
      accountId: accountIdFromBaseUrl(item.baseUrl),
      baseUrl: item.baseUrl,
      model: item.model,
      enabled: item.enabled,
    })
    setError('')
  }

  const mutate = async (action: string, providerKey: string, extra: Record<string, unknown> = {}) => {
    setBusy((current) => ({ ...current, [providerKey]: true }))
    setError('')
    try {
      const response = await fetch('/api/ai/providers', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, providerKey, ...extra }),
      })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'AI provider action failed')
      if (json.data) setSnapshot(json.data as Snapshot)
      if (json.tested) {
        setMessage(json.tested.status === 'connected' ? `${json.tested.label} connected successfully.` : `${json.tested.label}: ${json.tested.lastError ?? 'test failed'}`)
      } else {
        setMessage(json.message ?? 'AI provider updated.')
      }
      return json
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI provider action failed')
      return null
    } finally {
      setBusy((current) => ({ ...current, [providerKey]: false }))
    }
  }

  const saveConnection = async (testAfter: boolean) => {
    if (!provider) return
    const payload: Record<string, unknown> = {
      action: 'save',
      providerKey: provider.key,
      model: form.model.trim(),
      enabled: form.enabled,
    }
    if (form.apiKey.trim()) payload.apiKey = form.apiKey.trim()
    if (provider.key === 'cloudflare') {
      payload.accountId = form.accountId.trim()
    } else if (form.baseUrl.trim()) {
      payload.baseUrl = form.baseUrl.trim()
    }

    const saved = await mutate('save', provider.key, payload)
    if (saved) {
      setConnectKey(null)
      setForm({ apiKey: '', accountId: '', baseUrl: '', model: '', enabled: true })
      if (testAfter) await mutate('test', provider.key)
    }
  }

  const toggleProvider = async (item: Provider) => {
    await mutate(item.enabled ? 'disable' : 'enable', item.key)
  }

  const removeKey = async (item: Provider) => {
    if (!window.confirm(`Remove the saved API key for ${item.label}? The provider will be disabled.`)) return
    await mutate('remove-key', item.key)
  }

  const providers = snapshot?.providers ?? []
  const usage = snapshot?.usage ?? []
  const chain = snapshot?.chain ?? []
  const connectedCount = providers.filter((item) => item.hasKey || !item.requiresKey).length
  const enabledCount = providers.filter((item) => item.enabled).length
  const freeConnected = providers.filter((item) => item.free && (item.hasKey || !item.requiresKey)).length
  const requestsToday = providers.reduce((sum, item) => sum + item.usedToday, 0)
  const tokensToday = providers.reduce((sum, item) => sum + item.tokensToday, 0)
  const cooldownCount = providers.filter((item) => item.cooldown).length

  const filtered = providers.filter((item) => {
    if (filter === 'free') return item.free
    if (filter === 'paid') return !item.free
    if (filter === 'connected') return item.hasKey || !item.requiresKey
    return true
  })

  const tabs = [
    { key: 'providers', label: 'AI Providers', icon: Brain },
    { key: 'routing', label: 'Fallback & Routing', icon: Route },
    { key: 'usage', label: 'Usage Log', icon: Sparkles },
    { key: 'limits', label: 'Free Limits & Safety', icon: ShieldCheck },
  ] as const

  return (
    <div className="space-y-4">
      {message ? (
        <div className="fixed right-4 top-4 z-50 flex max-w-md items-start gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {message}
        </div>
      ) : null}

      <AiHero
        icon={Settings}
        title="AI API Settings"
        subtitle="Connect providers, review every AI path, enforce free-tier limits and keep automatic fallback running."
        tone="from-slate-900 via-indigo-950 to-slate-950"
        badges={['Server-side keys', 'Free-first routing', 'Automatic fallback']}
        actions={
          <div className="flex gap-2">
            <button type="button" onClick={() => void load(true)} disabled={refreshing} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20 disabled:opacity-50">
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <Link href="/ai/dashboard" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20">
              <ArrowLeft className="h-3.5 w-3.5" /> AI Dashboard
            </Link>
          </div>
        }
      />

      {error ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          <span className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</span>
          <button type="button" onClick={() => void load(true)} className="rounded-full bg-rose-600 px-2.5 py-1 text-[10px] font-black text-white">Retry</button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          ['Connected', connectedCount, 'text-emerald-600', 'from-emerald-500 to-teal-600'],
          ['Enabled', enabledCount, 'text-indigo-600', 'from-indigo-500 to-violet-600'],
          ['Free Connected', freeConnected, 'text-cyan-600', 'from-cyan-500 to-sky-600'],
          ['Requests Today', requestsToday, 'text-violet-600', 'from-violet-500 to-purple-600'],
          ['Tokens Today', tokensToday > 1000 ? `${(tokensToday / 1000).toFixed(1)}K` : tokensToday, 'text-amber-600', 'from-amber-400 to-orange-500'],
          ['Cooling Down', cooldownCount, cooldownCount ? 'text-rose-600' : 'text-slate-500', 'from-rose-500 to-red-600'],
        ].map(([label, value, tone, gradient]) => (
          <div key={String(label)} className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${String(gradient)}`} />
            <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{String(label)}</p>
            <p className={`mt-1 text-2xl font-black ${String(tone)}`}>{String(value)}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        {tabs.map((tab) => {
          const Icon = tab.icon
          return (
            <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)} className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-black transition ${activeTab === tab.key ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
              <Icon className="h-3.5 w-3.5" /> {tab.label}
            </button>
          )
        })}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading AI provider settings…
        </div>
      ) : null}

      {!loading && activeTab === 'providers' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'all', label: 'All Providers', count: providers.length },
              { key: 'free', label: 'Free', count: providers.filter((item) => item.free).length },
              { key: 'paid', label: 'Paid', count: providers.filter((item) => !item.free).length },
              { key: 'connected', label: 'Connected', count: providers.filter((item) => item.hasKey || !item.requiresKey).length },
            ].map((item) => (
              <button key={item.key} type="button" onClick={() => setFilter(item.key as typeof filter)} className={`rounded-full px-3 py-1.5 text-[10px] font-black transition ${filter === item.key ? 'bg-indigo-100 text-indigo-700 ring-1 ring-indigo-200' : 'bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
                {item.label} <span className="ml-1 rounded-full bg-white/70 px-1.5 py-0.5 text-[9px]">{item.count}</span>
              </button>
            ))}
          </div>

          <div className="grid gap-3 xl:grid-cols-2">
            {filtered.map((item) => {
              const Icon = providerIcons[item.key] ?? Bot
              const tone = providerTone(item)
              const quota = item.dailyLimit ? Math.min(100, Math.round((item.usedToday / item.dailyLimit) * 100)) : 0
              const online = item.hasKey || !item.requiresKey
              return (
                <div key={item.key} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 bg-slate-50/70 p-4">
                    <div className="flex items-start gap-3">
                      <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.free ? 'bg-emerald-50 text-emerald-600' : 'bg-indigo-50 text-indigo-600'}`}>
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-xs font-black text-slate-900">{item.label}</h3>
                          <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase ${item.free ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{item.free ? 'Free' : 'Paid'}</span>
                        </div>
                        <p className="text-[10px] text-slate-500">{item.tier} · {item.kind === 'anthropic' ? 'Claude API' : item.kind === 'cloudflare' ? 'Workers AI' : 'OpenAI-compatible'}</p>
                      </div>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black ring-1 ring-inset ${tone.classes}`}>{tone.label}</span>
                  </div>

                  <div className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                      <span>Model: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">{item.model}</code></span>
                      <span>Key: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">{item.hasKey ? item.keyMask || 'saved' : item.requiresKey ? 'not set' : 'not required'}</code></span>
                    </div>

                    {item.dailyLimit ? (
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[10px] text-slate-500">
                          <span>Free daily guard</span>
                          <span className="font-bold">{item.usedToday} / {item.dailyLimit}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full ${quota >= 90 ? 'bg-rose-500' : quota >= 65 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.max(2, quota)}%` }} />
                        </div>
                      </div>
                    ) : (
                      <p className="text-[10px] font-semibold text-slate-500">{item.free ? 'No daily request guard (local/unlimited).' : 'Paid — used only when explicitly enabled.'}</p>
                    )}

                    {item.rpm ? <p className="text-[10px] font-semibold text-slate-500">⚡ {item.rpm} requests/minute free-tier limit</p> : null}
                    <p className="text-[10px] leading-relaxed text-slate-400">{item.blurb}</p>

                    {item.lastError && item.status === 'error' ? (
                      <div className="rounded-lg bg-rose-50 px-2.5 py-2 text-[10px] text-rose-700 ring-1 ring-inset ring-rose-100">
                        <strong>Last error:</strong> {item.lastError}
                      </div>
                    ) : null}
                    {item.cooldown ? (
                      <div className="rounded-lg bg-amber-50 px-2.5 py-2 text-[10px] text-amber-800 ring-1 ring-inset ring-amber-100">
                        <strong>Cooling down:</strong> {item.cooldown.reason}. Router is using another provider.
                      </div>
                    ) : null}

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button type="button" onClick={() => openConnect(item)} className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-bold text-slate-600 hover:bg-slate-200">
                        <KeyRound className="mr-1 inline h-3 w-3" /> {online ? 'Edit connection' : 'Connect'}
                      </button>
                      {online ? (
                        <>
                          <button type="button" onClick={() => void mutate('test', item.key)} disabled={busy[item.key]} className="rounded-lg bg-indigo-500 px-2.5 py-1.5 text-[10px] font-black text-white shadow disabled:opacity-60">
                            {busy[item.key] ? 'Testing…' : 'Test'}
                          </button>
                          <button type="button" onClick={() => void toggleProvider(item)} disabled={busy[item.key]} className={`rounded-lg px-2.5 py-1.5 text-[10px] font-bold ring-1 ring-inset disabled:opacity-60 ${item.enabled ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'}`}>
                            {item.enabled ? 'Disable' : 'Enable'}
                          </button>
                          {item.hasKey ? (
                            <button type="button" onClick={() => void removeKey(item)} disabled={busy[item.key]} className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[10px] font-bold text-rose-600 ring-1 ring-inset ring-rose-200 disabled:opacity-60">
                              <Trash2 className="mr-1 inline h-3 w-3" /> Remove key
                            </button>
                          ) : null}
                        </>
                      ) : null}
                      {item.home ? <a href={item.home} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1.5 text-[10px] font-bold text-indigo-600 hover:underline">Get key <ExternalLink className="h-3 w-3" /></a> : null}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : null}

      {!loading && activeTab === 'routing' ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Route className="h-4 w-4" /> Automatic Free-First Fallback Chain</h2>
            <p className="mt-1 text-[11px] text-slate-500">Every AI feature below tries the next connected provider when the current one is over its free allowance, rate-limited, cooling down, or unavailable. Paid providers are only reached if you explicitly enabled them.</p>
            <div className="mt-3 space-y-2">
              {chain.length ? chain.map((item, index) => (
                <div key={item.key} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-black text-white">{index + 1}</span>
                  <span className="text-xs font-bold text-slate-800">{item.label}</span>
                  <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-black ${item.free ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{item.free ? 'FREE' : 'PAID'}</span>
                  <span className="text-[10px] text-slate-500">{item.model}</span>
                  {item.dailyLimit ? <span className="text-[10px] text-slate-500">· {item.usedToday}/{item.dailyLimit} today</span> : null}
                  {item.cooldown ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9px] font-bold text-amber-700">cooling down</span> : <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold text-emerald-700">ready</span>}
                </div>
              )) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  No active provider is in the chain. Connect and enable at least one provider in the AI Providers tab.
                </div>
              )}
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-[10px] text-blue-800">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              The router always prefers free providers. When a free provider returns quota/rate-limit errors it is put into a short cooldown, and the next available provider answers the request instead.
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><Bot className="h-4 w-4" /> AI Features Review</h2>
            <div className="mt-3 grid gap-2 md:grid-cols-2">
              {[
                ['AI Doctor Chat', 'Connected AI with free-first fallback', true],
                ['AI Risk Assessment', 'Connected AI narrative + local clinical engine', true],
                ['Voice AI', 'Connected AI intent parsing with fallback', true],
                ['Monitoring AI summaries', 'Connected AI refinement with fallback', true],
                ['AI Assistance / AI Chat', 'Local rules + live hospital records (no provider quota)', false],
                ['Treatment Plan, Drug Interaction, Medical Imaging, Health Analytics', 'Local clinical/risk engines (no provider quota)', false],
              ].map(([title, description, usesProvider]) => (
                <div key={String(title)} className={`rounded-xl border p-3 ${usesProvider ? 'border-indigo-100 bg-indigo-50' : 'border-slate-100 bg-slate-50'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-black text-slate-900">{String(title)}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-[8px] font-black ${usesProvider ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-600'}`}>{usesProvider ? 'AI PROVIDER' : 'LOCAL'}</span>
                  </div>
                  <p className="mt-1 text-[10px] text-slate-500">{String(description)}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {!loading && activeTab === 'usage' ? (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            {providers.filter((item) => item.usedToday > 0).map((item) => (
              <div key={item.key} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{item.label}</p>
                <p className="text-lg font-black text-slate-900">{item.usedToday} <span className="text-[10px] font-semibold text-slate-400">requests</span></p>
                <p className="text-[10px] text-slate-500">{item.tokensToday.toLocaleString('en-IN')} tokens · {item.dailyLimit ? `${Math.max(0, item.dailyLimit - item.usedToday)} free left` : 'no free daily guard'}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900">AI Usage Log</h2>
              <button type="button" onClick={() => void load(true)} disabled={refreshing} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-bold text-slate-600"><RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} /> Refresh</button>
            </div>
            {usage.length === 0 ? (
              <div className="py-12 text-center">
                <Sparkles className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-xs font-bold text-slate-500">No AI calls logged in this server process yet.</p>
                <p className="text-[10px] text-slate-400">Calls from Doctor Chat, Risk Assessment, Voice AI and monitoring appear here.</p>
              </div>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-[11px]">
                  <thead><tr className="border-b border-slate-200 bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500"><th className="px-3 py-2 font-black">Time</th><th className="px-3 py-2 font-black">Provider</th><th className="px-3 py-2 font-black">Module</th><th className="px-3 py-2 font-black">Tokens</th><th className="px-3 py-2 font-black">Fallback</th><th className="px-3 py-2 font-black">Status</th></tr></thead>
                  <tbody>
                    {usage.map((entry) => (
                      <tr key={entry.id} className="border-b border-slate-50 last:border-0">
                        <td className="px-3 py-2 text-slate-500">{new Date(entry.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</td>
                        <td className="px-3 py-2"><span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[9px] font-bold text-indigo-700">{entry.providerLabel}</span></td>
                        <td className="px-3 py-2 text-slate-600">{entry.module}</td>
                        <td className="px-3 py-2 font-mono text-slate-600">{entry.tokens || '-'}</td>
                        <td className="px-3 py-2 text-slate-500">{entry.fallback ? 'Yes' : 'No'}</td>
                        <td className="px-3 py-2">
                          <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${entry.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{entry.ok ? 'OK' : `Error${entry.status ? ` ${entry.status}` : ''}`}</span>
                          {entry.error ? <p className="mt-1 max-w-xs truncate text-[9px] text-rose-500" title={entry.error}>{entry.error}</p> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {!loading && activeTab === 'limits' ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><ShieldCheck className="h-4 w-4" /> Free-Tier Guard</h2>
            <p className="mt-1 text-[11px] text-slate-500">These are the approximate free allowances used by the router. The guard stops sending requests to a free provider after its daily count, and a 429/quota response puts it into cooldown automatically.</p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-[11px]">
                <thead><tr className="border-b border-slate-200 bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500"><th className="px-3 py-2 font-black">Provider</th><th className="px-3 py-2 font-black">Tier</th><th className="px-3 py-2 font-black">Daily Guard</th><th className="px-3 py-2 font-black">Used Today</th><th className="px-3 py-2 font-black">Remaining</th><th className="px-3 py-2 font-black">RPM</th></tr></thead>
                <tbody>
                  {providers.map((item) => (
                    <tr key={item.key} className="border-b border-slate-50 last:border-0">
                      <td className="px-3 py-2 font-semibold text-slate-700">{item.label}</td>
                      <td className="px-3 py-2"><span className={`rounded-full px-1.5 py-0.5 text-[8px] font-black ${item.free ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{item.free ? 'FREE' : 'PAID'}</span></td>
                      <td className="px-3 py-2 text-slate-600">{item.dailyLimit ?? 'No daily guard'}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">{item.usedToday}</td>
                      <td className="px-3 py-2 text-slate-600">{item.dailyLimit ? Math.max(0, item.dailyLimit - item.usedToday) : '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{item.rpm ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-2 md:grid-cols-3">
            {[
              ['Free first', 'The router always tries connected free providers before any paid provider.'],
              ['No silent overage', 'When a free provider reaches its guard or returns 429/quota errors, it is skipped or cooled down.'],
              ['Automatic fallback', 'The next available connected provider answers, so AI features keep working without manual intervention.'],
            ].map(([title, description]) => (
              <div key={title} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex items-center gap-1.5 text-xs font-black text-slate-900"><CheckCircle2 className="h-4 w-4 text-emerald-500" /> {title}</div>
                <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{description}</p>
              </div>
            ))}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Daily counters are kept for the current server process. A provider’s real quota still applies at the vendor; cooldown and free-first fallback keep traffic on another connected provider when a limit is reached.
          </div>
        </div>
      ) : null}

      {connectKey && provider ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setConnectKey(null)} />
          <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900"><KeyRound className="mr-1 inline h-4 w-4 text-indigo-500" /> Connect {provider.label}</h2>
              <button type="button" onClick={() => setConnectKey(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>

            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-[10px] text-slate-500 ring-1 ring-inset ring-slate-100">
              <p><strong className="text-slate-600">Free allowance:</strong> {provider.dailyLimit ? `${provider.dailyLimit} requests/day` : provider.free ? 'No daily request guard' : 'Paid only'}{provider.rpm ? ` · ${provider.rpm} RPM` : ''}</p>
              <p className="mt-1"><strong className="text-slate-600">Get credentials:</strong> {provider.home ? <a href={provider.home} target="_blank" rel="noreferrer" className="text-indigo-600 underline">{provider.home}</a> : 'N/A'}</p>
            </div>

            <div className="mt-4 space-y-3">
              {provider.key === 'cloudflare' ? (
                <>
                  <label className="block">
                    <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Cloudflare Account ID *</span>
                    <input value={form.accountId} onChange={(event) => setForm((current) => ({ ...current, accountId: event.target.value }))} placeholder="e.g. 023e105f4ecef8ad9ca31a8372d0c353" className={`${inputClass} font-mono`} />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Cloudflare API Token *</span>
                    <input type="password" value={form.apiKey} onChange={(event) => setForm((current) => ({ ...current, apiKey: event.target.value }))} placeholder={provider.hasKey ? 'Saved — leave blank to keep it' : 'Enter Workers AI API token'} className={`${inputClass} font-mono`} />
                  </label>
                </>
              ) : (
                <label className="block">
                  <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">{provider.requiresKey ? 'API Key' : 'API Key (not required)'}</span>
                  <input type="password" value={form.apiKey} onChange={(event) => setForm((current) => ({ ...current, apiKey: event.target.value }))} placeholder={provider.hasKey ? 'Saved — leave blank to keep it' : provider.requiresKey ? `Enter ${provider.label} API key` : 'Not required for local Ollama'} className={`${inputClass} font-mono`} />
                </label>
              )}

              <label className="block">
                <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Model</span>
                <input value={form.model} onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))} placeholder={provider.model} className={`${inputClass} font-mono`} />
              </label>

              {provider.kind !== 'cloudflare' ? (
                <label className="block">
                  <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Base URL (advanced)</span>
                  <input value={form.baseUrl} onChange={(event) => setForm((current) => ({ ...current, baseUrl: event.target.value }))} placeholder={provider.baseUrl} className={`${inputClass} font-mono`} />
                </label>
              ) : null}

              <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="text-[11px] font-semibold text-slate-700">Enable in free-first routing</span>
                <button type="button" onClick={() => setForm((current) => ({ ...current, enabled: !current.enabled }))} className={`h-5 w-9 rounded-full p-0.5 ${form.enabled ? 'bg-emerald-500' : 'bg-slate-300'}`}><span className={`block h-4 w-4 rounded-full bg-white shadow ${form.enabled ? 'translate-x-4' : ''}`} /></button>
              </label>

              {!form.apiKey.trim() && !provider.hasKey && provider.requiresKey ? (
                <p className="rounded-lg bg-amber-50 px-2.5 py-2 text-[10px] text-amber-800 ring-1 ring-inset ring-amber-100">Enter credentials before enabling this cloud provider. You can save the connection first and test it next.</p>
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setConnectKey(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button>
              <button type="button" onClick={() => void saveConnection(false)} disabled={busy[provider.key]} className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-black text-indigo-700 disabled:opacity-50">Save</button>
              <button type="button" onClick={() => void saveConnection(true)} disabled={busy[provider.key]} className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2 text-xs font-black text-white shadow disabled:opacity-50">
                {busy[provider.key] ? 'Working…' : 'Save & Test'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
