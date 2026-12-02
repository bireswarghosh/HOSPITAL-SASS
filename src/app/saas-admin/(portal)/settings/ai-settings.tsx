'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Bot,
  Cpu,
  Heart,
  KeyRound,
  Layers,
  Network,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Wind,
  Zap,
} from 'lucide-react'
import {
  buttonClass,
  Card,
  EmptyState,
  ghostButtonClass,
  inputClass,
  labelClass,
  PageHeader,
} from '@/components/saas-admin/ui'
import { fmt } from '@/components/saas-admin/monitoring'

/**
 * Platform Settings → AI providers.
 *
 * Every free-tier OpenAI-compatible connector is listed before it is
 * configured, each with its live connection status (connected / error / not
 * configured), a save form for the API key / base URL / model in use, and a
 * "Test connection" probe. Keys are AES-encrypted at rest on the server and
 * only their last four characters are ever shown back.
 */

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
  status: string
  lastTestedAt: string | null
  lastError: string | null
}

type Edit = { apiKey: string; baseUrl: string; model: string; dirty: boolean }

const ICONS: Record<string, typeof Bot> = {
  gemini: Sparkles,
  groq: Zap,
  mistral: Wind,
  openrouter: Network,
  ollama: Server,
  huggingface: Heart,
  cerebras: Cpu,
  together: Layers,
}

function iconFor(key: string) {
  return ICONS[key] ?? Bot
}

async function fetchProviders() {
  const res = await fetch('/api/saas-admin/settings/ai', { cache: 'no-store' })
  const json = await res.json()
  if (!res.ok || !json.success) throw new Error(json.message ?? 'AI providers load failed')
  return json.data as Provider[]
}

async function postProvider(body: Record<string, unknown>) {
  const res = await fetch('/api/saas-admin/settings/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await res.json()
  if (!res.ok || !json.success) throw new Error(json.message ?? 'Request failed')
  return json.data as Provider
}

export default function AiSettings() {
  const [providers, setProviders] = useState<Provider[] | null>(null)
  const [edits, setEdits] = useState<Record<string, Edit>>({})
  const [busy, setBusy] = useState<Record<string, 'saving' | 'testing'>>({})
  const [msgs, setMsgs] = useState<Record<string, { ok: boolean; text: string } | undefined>>({})
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetchProviders()
      .then((list) => {
        if (cancelled) return
        setProviders(list)
        setLoadError(null)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setLoadError(e instanceof Error ? e.message : 'Load failed')
      })
    return () => {
      cancelled = true
    }
  }, [])

  function edit(p: Provider, patch: Partial<Edit>) {
    setEdits((prev) => {
      const cur = prev[p.key] ?? { apiKey: '', baseUrl: p.baseUrl, model: p.model, dirty: false }
      return { ...prev, [p.key]: { ...cur, ...patch, dirty: true } }
    })
  }

  function setMsg(key: string, ok: boolean, text: string) {
    setMsgs((prev) => ({ ...prev, [key]: { ok, text } }))
  }

  async function save(p: Provider, toggleEnabled?: boolean) {
    setBusy((prev) => ({ ...prev, [p.key]: 'saving' }))
    setMsgs((prev) => ({ ...prev, [p.key]: undefined }))
    try {
      const e = edits[p.key]
      const saved = await postProvider({
        provider_key: p.key,
        api_key: e?.apiKey || undefined,
        base_url: e?.baseUrl?.trim() || p.baseUrl,
        model: e?.model?.trim() || p.model,
        enabled: typeof toggleEnabled === 'boolean' ? toggleEnabled : p.enabled,
      })
      setProviders((prev) => (prev ? prev.map((x) => (x.key === p.key ? saved : x)) : prev))
      setEdits((prev) => ({ ...prev, [p.key]: { apiKey: '', baseUrl: saved.baseUrl, model: saved.model, dirty: false } }))
      setMsg(p.key, true, 'Provider saved')
    } catch (e) {
      setMsg(p.key, false, e instanceof Error ? e.message : 'Save failed')
    } finally {
      setBusy((prev) => {
        const next = { ...prev }
        delete next[p.key]
        return next
      })
    }
  }

  async function test(p: Provider) {
    setBusy((prev) => ({ ...prev, [p.key]: 'testing' }))
    try {
      const saved = await postProvider({ action: 'test', provider_key: p.key })
      setProviders((prev) => (prev ? prev.map((x) => (x.key === p.key ? saved : x)) : prev))
      setMsg(p.key, saved.status === 'connected', saved.status === 'connected' ? 'Connected' : saved.lastError ?? 'Connection failed')
    } catch (e) {
      setMsg(p.key, false, e instanceof Error ? e.message : 'Test failed')
    } finally {
      setBusy((prev) => {
        const next = { ...prev }
        delete next[p.key]
        return next
      })
    }
  }

  async function testAll() {
    if (!providers) return
    const eligible = providers.filter((p) => p.hasKey || !p.requiresKey)
    for (const p of eligible) await test(p)
  }

  const usableCount = providers?.filter((p) => p.enabled && (p.hasKey || !p.requiresKey)).length ?? 0
  const testingAny = Object.values(busy).some((b) => b === 'testing')
  const hasTestable = Boolean(providers?.some((p) => p.hasKey || !p.requiresKey))

  return (
    <div className="flex flex-col gap-2.5">
      <PageHeader
        title="AI providers"
        subtitle="Free-tier OpenAI-compatible connectors for the monitoring LLM refinement hook"
        icon={<Sparkles className="h-5 w-5" />}
        gradient="linear-gradient(135deg,#8b5cf6,#06b6d4)"
        actions={
          hasTestable ? (
            <button type="button" className={buttonClass} onClick={() => void testAll()} disabled={testingAny}>
              {testingAny ? 'Testing…' : 'Test all configured'}
            </button>
          ) : undefined
        }
      />

      {loadError ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{loadError}</div> : null}

      <Card title="How keys and the LLM hook work" icon={<ShieldCheck className="h-4 w-4" />}>
        <div className="grid gap-3 text-[12px] font-medium leading-relaxed text-slate-600 lg:grid-cols-3">
          <p>
            <span className="font-black text-slate-800">Encrypted at rest.</span> API keys are AES-256-GCM encrypted
            before they hit the database and never returned to this screen — only the last four characters are shown.
            Set keys in the{' '}
            <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">.env</code> file, never in the browser.
          </p>
          <p>
            <span className="font-black text-slate-800">Connection status.</span> Test connection performs a
            read-only <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">GET /models</code> call against
            the saved base URL. A 2xx marks the provider connected (and the key accepted).
          </p>
          <p>
            <span className="font-black text-slate-800">Active provider.</span> When an incident is created the
            collector first produces the deterministic diagnosis, then asks the most recently updated{' '}
            <span className="font-black text-slate-800">enabled</span> provider with a usable key to refine the summary
            into <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">ai_summary</code>. The{' '}
            <Link href="/saas-admin/monitoring/system" className="font-bold text-indigo-600 hover:underline">
              Monitoring System
            </Link>{' '}
            toggle controls whether that refinement runs at all.
          </p>
        </div>
      </Card>

      {providers === null ? (
        <Card title="AI providers" icon={<Sparkles className="h-4 w-4" />}>
          <EmptyState message="Loading providers…" />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2">
          {providers.map((p) => {
            const Icon = iconFor(p.key)
            const e = edits[p.key]
            const isBusy = busy[p.key] === 'saving' || busy[p.key] === 'testing'
            const eligible = p.enabled && (p.hasKey || !p.requiresKey)
            const msg = msgs[p.key]
            return (
              <Card
                key={p.key}
                title={p.label}
                icon={<Icon className="h-4 w-4" />}
                badge={p.tier}
                actions={<StatusPill status={busy[p.key] === 'testing' ? 'testing' : p.status} />}
              >
                <div className="flex flex-col gap-3">
                  <p className="text-[12px] font-medium leading-relaxed text-slate-600">{p.blurb}</p>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-3">
                      <span className={`h-2.5 w-2.5 rounded-full ${eligible ? 'bg-violet-500' : 'bg-slate-300'}`} />
                      <div>
                        <div className="text-[13px] font-bold text-slate-800">Enable for the LLM hook</div>
                        <div className="text-[11px] font-semibold text-slate-400">
                          {eligible ? 'Eligible when the hook is on' : p.requiresKey && !p.hasKey ? 'Save an API key first' : 'Turned off'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void save(p, !p.enabled)}
                      disabled={isBusy}
                      aria-pressed={p.enabled}
                      className={`relative h-6 w-11 rounded-full transition-colors disabled:opacity-50 ${p.enabled ? 'bg-violet-500' : 'bg-slate-300'}`}
                    >
                      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${p.enabled ? 'left-[22px]' : 'left-0.5'}`} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className={labelClass}>Base URL</span>
                      <input
                        type="url"
                        value={(e?.baseUrl ?? p.baseUrl) || ''}
                        onChange={(ev) => edit(p, { baseUrl: ev.target.value })}
                        placeholder="https://api.example.com/v1"
                        className={`${inputClass} mt-1 font-mono text-[12px]`}
                      />
                    </label>
                    <label className="block">
                      <span className={labelClass}>Model</span>
                      <input
                        type="text"
                        value={(e?.model ?? p.model) || ''}
                        onChange={(ev) => edit(p, { model: ev.target.value })}
                        placeholder="model-name"
                        className={`${inputClass} mt-1 font-mono text-[12px]`}
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className={labelClass}>
                      API key {p.requiresKey ? (p.hasKey ? `· saved (${p.keyMask})` : '· not saved yet') : '· not required'}
                    </span>
                    <span className="mt-1 flex items-center gap-1.5">
                      <KeyRound className="h-4 w-4 shrink-0 text-slate-300" />
                      <input
                        type="password"
                        value={e?.apiKey ?? ''}
                        onChange={(ev) => edit(p, { apiKey: ev.target.value })}
                        placeholder={p.requiresKey ? (p.hasKey ? `Leave blank to keep the saved key ${p.keyMask}` : 'Paste API key') : 'No key needed (local model)'}
                        autoComplete="new-password"
                        className={`${inputClass} font-mono text-[12px]`}
                      />
                    </span>
                  </label>

                  {p.lastTestedAt ? (
                    <p className="text-[11px] font-semibold text-slate-400">
                      Last tested {fmt(p.lastTestedAt)} · <Link href={p.home} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">{p.home.replace(/^https?:\/\//, '')}</Link>
                    </p>
                  ) : (
                    <p className="text-[11px] font-semibold text-slate-400">
                      Get a free key at <Link href={p.home} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">{p.home.replace(/^https?:\/\//, '')}</Link>
                    </p>
                  )}

                  {msg ? (
                    <p className={`rounded-lg px-3 py-2 text-[11px] font-bold ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                      {msg.text}
                    </p>
                  ) : null}

                  <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
                    <button type="button" className={buttonClass} onClick={() => void save(p)} disabled={isBusy || !(e?.dirty)}>
                      {busy[p.key] === 'saving' ? 'Saving…' : 'Save'}
                    </button>
                    <button type="button" className={ghostButtonClass} onClick={() => void test(p)} disabled={isBusy}>
                      <RefreshCw className={`h-3.5 w-3.5 ${busy[p.key] === 'testing' ? 'animate-spin' : ''}`} />
                      {busy[p.key] === 'testing' ? 'Testing…' : 'Test connection'}
                    </button>
                    <p className="ml-auto text-[11px] font-semibold text-slate-400">{p.kind} · /v1</p>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <p className="text-[11px] font-semibold text-slate-400">
        {usableCount === 0
          ? 'No provider is enabled with a saved key yet — the collector stays fully deterministic until one is.'
          : `${usableCount} provider${usableCount === 1 ? ' is' : 's are'} enabled and ready for LLM refinement.`}
      </p>
    </div>
  )
}

function StatusPill({ status }: { status: string }) {
  const tone: Record<string, string> = {
    connected: 'bg-emerald-50 text-emerald-700 border-emerald-300',
    error: 'bg-red-50 text-red-700 border-red-300',
    unconfigured: 'bg-slate-100 text-slate-600 border-slate-300',
    testing: 'bg-amber-50 text-amber-700 border-amber-300',
  }
  const label: Record<string, string> = {
    connected: 'Connected',
    error: 'Error',
    unconfigured: 'Not configured',
    testing: 'Testing',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold ${tone[status] ?? tone.unconfigured}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${status === 'connected' ? 'bg-emerald-500' : status === 'error' ? 'bg-red-500' : status === 'testing' ? 'animate-pulse bg-amber-500' : 'bg-slate-300'}`} />
      {label[status] ?? status}
    </span>
  )
}