'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, Loader2, Plug, RefreshCw, ShieldCheck, Video, XCircle } from 'lucide-react'

type Field = {
  key: string
  label: string
  secret?: boolean
  placeholder?: string
  required?: boolean
  help?: string
}

type Provider = {
  key: string
  label: string
  blurb: string
  kind: 'link' | 'sdk'
  autoJoin: boolean
  fields: Field[]
  enabled: boolean
  priority: number
  status: string
  lastError: string | null
  lastTestedAt: string | null
  source: string
  config: Record<string, string | boolean>
  usage?: {
    period: string
    minutes: number
    limit: number
    remaining: number
    percent: number
    exhausted: boolean
  }
}

type FormState = {
  enabled: boolean
  priority: number
  values: Record<string, string>
}

function formFrom(provider: Provider): FormState {
  const values: Record<string, string> = {}
  for (const field of provider.fields) {
    values[field.key] = field.secret ? '' : String(provider.config[field.key] ?? '')
  }
  return { enabled: provider.enabled, priority: provider.priority, values }
}

export default function VideoSettings() {
  const [providers, setProviders] = useState<Provider[]>([])
  const [forms, setForms] = useState<Record<string, FormState>>({})
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  async function load() {
    setLoading(true)
    try {
      const res = await fetch('/api/saas-admin/settings/video', { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message ?? 'Could not load providers')
      const list = (json.data?.providers ?? []) as Provider[]
      setProviders(list)
      setForms(Object.fromEntries(list.map((p) => [p.key, formFrom(p)])))
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load providers' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // Defer so load()'s first setState happens outside the effect body.
    const timer = setTimeout(() => void load(), 0)
    return () => clearTimeout(timer)
  }, [])

  async function save(provider: Provider, testOnly = false) {
    const form = forms[provider.key]
    if (!form) return
    setBusy(provider.key)
    setNotice(null)
    try {
      const res = await fetch('/api/saas-admin/settings/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          testOnly
            ? { action: 'test', provider: provider.key }
            : {
                action: 'save',
                provider: provider.key,
                enabled: form.enabled,
                priority: form.priority,
                config: form.values,
              }
        ),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message ?? 'Save failed')
      if (json.data?.providers) {
        const list = json.data.providers as Provider[]
        setProviders(list)
        setForms(Object.fromEntries(list.map((p) => [p.key, formFrom(p)])))
      } else {
        await load()
      }
      setNotice({
        ok: json.data?.ok !== false,
        text: json.message ?? (testOnly ? 'Connection OK' : 'Saved'),
      })
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Save failed' })
    } finally {
      setBusy(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-xs font-bold text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading video providers…
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 via-white to-violet-50 p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
            <Video className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-black text-slate-900">Video Consultations</h2>
            <p className="mt-0.5 max-w-2xl text-[11px] font-semibold text-slate-500">
              Platform defaults are inherited by every hospital. Hospitals can override any provider in
              App Settings. Meetings are created automatically in priority order; a failing provider falls
              through to the next one.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[10px] font-black text-slate-600 hover:border-indigo-300 hover:text-indigo-600"
        >
          <RefreshCw className="h-3 w-3" /> Refresh
        </button>
      </div>

      {notice ? (
        <div
          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] font-bold ${
            notice.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {notice.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5" /> : <XCircle className="mt-0.5 h-3.5 w-3.5" />}
          {notice.text}
        </div>
      ) : null}

      <div className="grid gap-3 xl:grid-cols-2">
        {providers.map((provider) => {
          const form = forms[provider.key] ?? formFrom(provider)
          const isBusy = busy === provider.key
          return (
            <section key={provider.key} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg ${
                      provider.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    <Plug className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-xs font-black text-slate-900">{provider.label}</h3>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-slate-500">
                        {provider.kind === 'link' ? 'Link' : 'SDK'} · P{provider.priority}
                      </span>
                      {provider.status === 'error' ? (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[9px] font-black text-rose-700">Error</span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{provider.blurb}</p>
                  </div>
                </div>
                <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[10px] font-black text-slate-600">
                  <input
                    type="checkbox"
                    checked={form.enabled}
                    onChange={(e) =>
                      setForms((prev) => ({
                        ...prev,
                        [provider.key]: { ...form, enabled: e.target.checked },
                      }))
                    }
                    className="h-3.5 w-3.5 accent-indigo-600"
                  />
                  Enabled
                </label>
              </div>

              {provider.usage && provider.kind === 'sdk' ? (
                <div className={`mt-3 rounded-xl border px-3 py-2 ${provider.usage.exhausted ? 'border-rose-200 bg-rose-50' : 'border-slate-200 bg-slate-50'}`}>
                  <div className="flex items-center justify-between gap-2 text-[9.5px] font-black uppercase tracking-wide text-slate-500">
                    <span>Free minutes · {provider.usage.period}</span>
                    <span className="tabular-nums">
                      {Math.round(provider.usage.minutes).toLocaleString()} / {provider.usage.limit.toLocaleString()} min
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full ${provider.usage.exhausted ? 'bg-rose-500' : 'bg-gradient-to-r from-indigo-500 to-violet-500'}`}
                      style={{ width: `${provider.usage.percent}%` }}
                    />
                  </div>
                  <p className={`mt-1 text-[9.5px] font-semibold ${provider.usage.exhausted ? 'text-rose-700' : 'text-slate-500'}`}>
                    {provider.usage.exhausted
                      ? 'Quota exhausted — new meetings automatically switch to the next enabled provider.'
                      : `${provider.usage.remaining.toLocaleString()} minutes left this month`}
                  </p>
                </div>
              ) : null}

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {provider.fields.map((field) => {
                  const hasValue = Boolean(provider.config[`has_${field.key}`])
                  return (
                    <label key={field.key} className={field.secret || field.key === 'privateKey' ? 'sm:col-span-2' : ''}>
                      <span className="mb-1 block text-[9px] font-black uppercase tracking-wide text-slate-500">
                        {field.label}
                        {field.required ? <span className="text-rose-500"> *</span> : null}
                      </span>
                      <input
                        type={field.secret ? 'password' : 'text'}
                        value={form.values[field.key] ?? ''}
                        placeholder={
                          field.secret && hasValue
                            ? `Stored ${String(provider.config[field.key] ?? '')} — type to replace`
                            : field.placeholder ?? field.label
                        }
                        onChange={(e) =>
                          setForms((prev) => ({
                            ...prev,
                            [provider.key]: {
                              ...form,
                              values: { ...form.values, [field.key]: e.target.value },
                            },
                          }))
                        }
                        className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 text-[11px] font-semibold text-slate-800 outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
                      />
                      {field.help ? <span className="mt-0.5 block text-[9px] text-slate-400">{field.help}</span> : null}
                    </label>
                  )
                })}
                <label>
                  <span className="mb-1 block text-[9px] font-black uppercase tracking-wide text-slate-500">Priority</span>
                  <input
                    type="number"
                    value={form.priority}
                    onChange={(e) =>
                      setForms((prev) => ({
                        ...prev,
                        [provider.key]: { ...form, priority: Number(e.target.value) || 100 },
                      }))
                    }
                    className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 text-[11px] font-semibold text-slate-800 outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
                  />
                </label>
              </div>

              {provider.lastError ? (
                <p className="mt-2 rounded-lg bg-rose-50 px-2 py-1.5 text-[10px] font-semibold text-rose-700">
                  {provider.lastError}
                </p>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void save(provider)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-[10px] font-black text-white shadow-sm disabled:opacity-50"
                >
                  {isBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldCheck className="h-3 w-3" />}
                  Save
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void save(provider, true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-black text-slate-600 disabled:opacity-50"
                >
                  Test connection
                </button>
                {provider.lastTestedAt ? (
                  <span className="text-[9px] font-semibold text-slate-400">
                    Tested {new Date(provider.lastTestedAt).toLocaleString()}
                  </span>
                ) : null}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
