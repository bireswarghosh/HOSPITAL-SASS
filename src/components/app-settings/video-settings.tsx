'use client'

import { useEffect, useState } from 'react'
import { Building2, CheckCircle2, Loader2, RotateCcw, ShieldCheck, Video, XCircle } from 'lucide-react'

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
  source: 'platform' | 'hospital'
  hasOverride: boolean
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

type GlobalVideoPolicy = {
  enabled: boolean
  default_provider: string
  fallback_provider: string | null
  max_call_duration_minutes: number
  join_before_minutes: number
  waiting_timeout_seconds: number
  recording_enabled: boolean
}

type AdminSessionSummary = {
  session_id: string
  appointment_id: number
  provider: string
  status: string
  duration_seconds: number
  created_at: string
}

export default function VideoSettings() {
  const [hospitalName, setHospitalName] = useState<string | null>(null)
  const [providers, setProviders] = useState<Provider[]>([])
  const [forms, setForms] = useState<Record<string, FormState>>({})
  const [policy, setPolicy] = useState<GlobalVideoPolicy>({
    enabled: true,
    default_provider: 'jitsi',
    fallback_provider: '100ms',
    max_call_duration_minutes: 30,
    join_before_minutes: 5,
    waiting_timeout_seconds: 120,
    recording_enabled: false,
  })
  const [sessions, setSessions] = useState<AdminSessionSummary[]>([])
  const [savingPolicy, setSavingPolicy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  async function load() {
    setLoading(true)
    try {
      const [res, polRes, sessRes] = await Promise.all([
        fetch('/api/video-providers', { cache: 'no-store' }),
        fetch('/api/v1/admin/video-settings', { cache: 'no-store' }),
        fetch('/api/v1/admin/video-sessions?limit=10', { cache: 'no-store' }),
      ])
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message ?? 'Could not load providers')
      const list = (json.data?.providers ?? []) as Provider[]
      setHospitalName(json.data?.hospitalName ?? null)
      setProviders(list)
      setForms(Object.fromEntries(list.map((p) => [p.key, formFrom(p)])))
      if (polRes.ok) {
        const pJson = await polRes.json().catch(() => null)
        if (pJson?.success && pJson.data) {
          setPolicy({
            enabled: Boolean(pJson.data.enabled),
            default_provider: String(pJson.data.default_provider || 'jitsi'),
            fallback_provider: pJson.data.fallback_provider ? String(pJson.data.fallback_provider) : null,
            max_call_duration_minutes: Number(pJson.data.max_call_duration_minutes || 30),
            join_before_minutes: Number(pJson.data.join_before_minutes ?? 5),
            waiting_timeout_seconds: Number(pJson.data.waiting_timeout_seconds || 120),
            recording_enabled: Boolean(pJson.data.recording_enabled),
          })
        }
      }
      if (sessRes.ok) {
        const sJson = await sessRes.json().catch(() => null)
        if (sJson?.success && Array.isArray(sJson.sessions)) {
          setSessions(sJson.sessions)
        }
      }
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load providers' })
    } finally {
      setLoading(false)
    }
  }

  async function savePolicy() {
    setSavingPolicy(true)
    setNotice(null)
    try {
      const res = await fetch('/api/v1/admin/video-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(policy),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) throw new Error(json?.message ?? 'Failed to save global settings')
      setNotice({ ok: true, text: json.message ?? 'Video consultation settings saved.' })
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Failed to save global settings' })
    } finally {
      setSavingPolicy(false)
    }
  }

  useEffect(() => {
    // Defer so the first setState inside load() happens outside the effect body.
    const timer = setTimeout(() => void load(), 0)
    return () => clearTimeout(timer)
  }, [])

  async function post(provider: Provider, payload: Record<string, unknown>) {
    setBusy(provider.key)
    setNotice(null)
    try {
      const res = await fetch('/api/video-providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: provider.key, ...payload }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message ?? 'Save failed')
      if (json.data?.providers) {
        setProviders(json.data.providers)
        setHospitalName(json.data.hospitalName ?? hospitalName)
        setForms(Object.fromEntries(json.data.providers.map((p: Provider) => [p.key, formFrom(p)])))
      }
      setNotice({ ok: true, text: json.message ?? 'Saved' })
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Save failed' })
    } finally {
      setBusy(null)
    }
  }

  async function save(provider: Provider, testOnly = false) {
    const form = forms[provider.key]
    if (!form) return
    await post(
      provider,
      testOnly
        ? { action: 'test' }
        : {
            action: 'save',
            enabled: form.enabled,
            priority: form.priority,
            config: form.values,
          }
    )
  }

  async function reset(provider: Provider) {
    setBusy(provider.key)
    setNotice(null)
    try {
      const res = await fetch(`/api/video-providers?provider=${encodeURIComponent(provider.key)}`, {
        method: 'DELETE',
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message ?? 'Could not reset')
      if (json.data?.providers) {
        setProviders(json.data.providers)
        setForms(Object.fromEntries(json.data.providers.map((p: Provider) => [p.key, formFrom(p)])))
      }
      setNotice({ ok: true, text: 'Platform default restored for this hospital.' })
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not reset' })
    } finally {
      setBusy(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-indigo-100 bg-white p-6 text-xs font-bold text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading video settings…
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 via-white to-violet-50 p-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
          <Video className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            Video Consultations
            {hospitalName ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[9px] font-black text-indigo-600 ring-1 ring-indigo-100">
                <Building2 className="h-2.5 w-2.5" /> {hospitalName}
              </span>
            ) : null}
          </h2>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
            Platform credentials are inherited automatically. Override only when this hospital needs its own
            account, host, or fallback priority.
          </p>
        </div>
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

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-xs font-black text-slate-900">Hospital Dynamic Video Policy & Runtime Limits</h3>
            <p className="text-[11px] text-slate-500">
              Switch providers dynamically without updating the mobile apps. Applies to new consultations only.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-800">
            <input
              type="checkbox"
              checked={policy.enabled}
              onChange={(e) => setPolicy((p) => ({ ...p, enabled: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Video Consultation Enabled
          </label>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-[11px] font-bold text-slate-700">
            Default Active Provider
            <select
              value={policy.default_provider}
              onChange={(e) => setPolicy((p) => ({ ...p, default_provider: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
            >
              <option value="zegocloud">ZEGOCLOUD</option>
              <option value="100ms">100ms</option>
              <option value="jitsi">Jitsi Meet</option>
              <option value="google_meet">Google Meet</option>
              <option value="agora">Agora</option>
            </select>
          </label>

          <label className="block text-[11px] font-bold text-slate-700">
            Optional Fallback Provider
            <select
              value={policy.fallback_provider ?? ''}
              onChange={(e) => setPolicy((p) => ({ ...p, fallback_provider: e.target.value || null }))}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
            >
              <option value="">None</option>
              <option value="100ms">100ms</option>
              <option value="jitsi">Jitsi Meet</option>
              <option value="zegocloud">ZEGOCLOUD</option>
            </select>
          </label>

          <label className="block text-[11px] font-bold text-slate-700">
            Max Call Duration (minutes)
            <input
              type="number"
              min={1}
              max={240}
              value={policy.max_call_duration_minutes}
              onChange={(e) => setPolicy((p) => ({ ...p, max_call_duration_minutes: Number(e.target.value) || 30 }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
            />
          </label>

          <label className="block text-[11px] font-bold text-slate-700">
            Join Before Window (minutes)
            <input
              type="number"
              min={0}
              max={60}
              value={policy.join_before_minutes}
              onChange={(e) => setPolicy((p) => ({ ...p, join_before_minutes: Number(e.target.value) || 0 }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
            />
          </label>

          <label className="block text-[11px] font-bold text-slate-700">
            Waiting Timeout (seconds)
            <input
              type="number"
              min={15}
              max={600}
              value={policy.waiting_timeout_seconds}
              onChange={(e) => setPolicy((p) => ({ ...p, waiting_timeout_seconds: Number(e.target.value) || 120 }))}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
            />
          </label>

          <div className="flex items-end justify-between gap-2 pb-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] font-bold text-slate-700">
              <input
                type="checkbox"
                checked={policy.recording_enabled}
                onChange={(e) => setPolicy((p) => ({ ...p, recording_enabled: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Recording Enabled
            </label>
            <button
              type="button"
              disabled={savingPolicy}
              onClick={savePolicy}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {savingPolicy ? 'Saving…' : 'Save Policy'}
            </button>
          </div>
        </div>

        {sessions.length > 0 ? (
          <div className="mt-3 border-t border-slate-100 pt-3">
            <p className="text-[11px] font-black text-slate-700">Recent Video Consultation Sessions ({sessions.length})</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {sessions.slice(0, 6).map((s) => (
                <span key={s.session_id} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700">
                  Appt #{s.appointment_id} · {s.provider} · {s.status} ({Math.round((s.duration_seconds || 0) / 60)}m)
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {!loading && providers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
          <p className="text-[13px] font-black text-slate-700">Video consultations are not enabled</p>
          <p className="mx-auto mt-1 max-w-md text-[11.5px] font-semibold text-slate-500">
            The platform has not activated any video provider. Once it does, the providers appear here
            automatically and can be overridden per hospital.
          </p>
        </div>
      ) : (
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
                    <Video className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-xs font-black text-slate-900">{provider.label}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide ${
                          provider.hasOverride
                            ? 'bg-violet-100 text-violet-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {provider.hasOverride ? 'Hospital override' : 'Platform default'}
                      </span>
                      {provider.status === 'error' ? (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[9px] font-black text-rose-700">Error</span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[10px] leading-relaxed text-slate-500">{provider.blurb}</p>
                    {provider.usage && provider.kind === 'sdk' ? (
                      <p
                        className={`mt-1 text-[9.5px] font-bold ${
                          provider.usage.exhausted ? 'text-rose-600' : 'text-slate-400'
                        }`}
                      >
                        {provider.usage.exhausted
                          ? 'Platform free minutes exhausted — meetings switch to the next provider'
                          : `Platform free minutes: ${Math.round(provider.usage.minutes).toLocaleString()} / ${provider.usage.limit.toLocaleString()} used this month`}
                      </p>
                    ) : null}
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
                            ? 'Inherited / stored — type to replace'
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
                  Save override
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void save(provider, true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-black text-slate-600 disabled:opacity-50"
                >
                  Test connection
                </button>
                {provider.hasOverride ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void reset(provider)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[10px] font-black text-amber-700 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" /> Use platform default
                  </button>
                ) : null}
              </div>
            </section>
          )
        })}
      </div>
      )}

      <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[10px] font-semibold text-slate-500">
        Meetings are created automatically for confirmed video appointments, in priority order. If a provider
        fails, the next enabled provider is tried. Agora and ZegoCloud join payloads require the native call
        screen; when it is unavailable they are skipped automatically and the link providers take over.
      </p>
    </div>
  )
}
