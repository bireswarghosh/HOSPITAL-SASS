'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Database,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react'

type ProviderKey = 'r2' | 's3' | 'local'

type ProviderMeta = {
  key: ProviderKey
  label: string
  tagline: string
  description: string
  isDefault: boolean
  requiresCredentials: boolean
  fields: string[]
}

type PublicConfig = {
  provider: ProviderKey
  bucket: string | null
  region: string | null
  endpoint: string | null
  accessKeyId: string | null
  publicBaseUrl: string | null
  pathPrefix: string | null
  forcePathStyle: boolean
  isActive: boolean
  hasSecret: boolean
  configured: boolean
  lastTestedAt: string | null
  lastTestOk: boolean | null
  lastTestMessage: string | null
}

type Payload = {
  providers: ProviderMeta[]
  configs: PublicConfig[]
  active: { provider: ProviderKey; bucket: string | null; endpoint: string | null; source: string; label: string }
  stats: { total: number; onActive: number; pending: number; bytes: number }
  encryption: { secretsEncrypted: boolean }
  scope: { hospitalId: number }
}

type Draft = {
  bucket: string
  region: string
  endpoint: string
  accessKeyId: string
  secretAccessKey: string
  publicBaseUrl: string
  pathPrefix: string
  forcePathStyle: boolean
}

const EMPTY: Draft = {
  bucket: '',
  region: '',
  endpoint: '',
  accessKeyId: '',
  secretAccessKey: '',
  publicBaseUrl: '',
  pathPrefix: '',
  forcePathStyle: false,
}

const ACCENT: Record<ProviderKey, { icon: typeof Cloud; gradient: string; ring: string; chip: string }> = {
  r2: {
    icon: Cloud,
    gradient: 'from-orange-500 via-amber-500 to-yellow-400',
    ring: 'focus:ring-orange-200 focus:border-orange-400',
    chip: 'bg-orange-50 text-orange-700 ring-orange-100',
  },
  s3: {
    icon: Database,
    gradient: 'from-amber-600 via-orange-600 to-yellow-500',
    ring: 'focus:ring-amber-200 focus:border-amber-400',
    chip: 'bg-amber-50 text-amber-700 ring-amber-100',
  },
  local: {
    icon: Server,
    gradient: 'from-slate-600 via-slate-700 to-slate-900',
    ring: 'focus:ring-slate-200 focus:border-slate-400',
    chip: 'bg-slate-100 text-slate-700 ring-slate-200',
  },
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index += 1
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`
}

export default function MrdSettingsPage() {
  const [data, setData] = useState<Payload | null>(null)
  const [drafts, setDrafts] = useState<Record<ProviderKey, Draft>>({
    r2: { ...EMPTY },
    s3: { ...EMPTY },
    local: { ...EMPTY },
  })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [testResults, setTestResults] = useState<Partial<Record<ProviderKey, { ok: boolean; message: string }>>>({})
  const [syncing, setSyncing] = useState(false)

  const hydrate = useCallback((payload: Payload) => {
    setData(payload)
    setDrafts((current) => {
      const next = { ...current }
      for (const config of payload.configs) {
        next[config.provider] = {
          bucket: config.bucket ?? '',
          region: config.region ?? '',
          endpoint: config.endpoint ?? '',
          accessKeyId: config.accessKeyId ?? '',
          secretAccessKey: '',
          publicBaseUrl: config.publicBaseUrl ?? '',
          pathPrefix: config.pathPrefix ?? '',
          forcePathStyle: config.forcePathStyle,
        }
      }
      return next
    })
  }, [])

  const load = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/mrd/settings/storage', { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) {
        setError(json.message ?? 'Could not load storage settings.')
        return
      }
      hydrate(json.data as Payload)
    } catch {
      setError('Could not load storage settings.')
    } finally {
      setLoading(false)
    }
  }, [hydrate])

  useEffect(() => {
    // Kick the load off in a microtask so the effect never calls setState
    // synchronously (React recommends this for data fetching on mount).
    let active = true
    void Promise.resolve().then(() => {
      if (active) void load()
    })
    return () => {
      active = false
    }
  }, [load])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3500)
    return () => window.clearTimeout(timer)
  }, [toast])

  const update = (provider: ProviderKey, patch: Partial<Draft>) =>
    setDrafts((current) => ({ ...current, [provider]: { ...current[provider], ...patch } }))

  const save = async (provider: ProviderKey, active: boolean) => {
    setBusy(`save:${provider}`)
    setError(null)
    try {
      const response = await fetch('/api/mrd/settings/storage', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ provider, ...drafts[provider], active }),
      })
      const json = await response.json()
      if (!response.ok || !json.success) {
        setError(json.message ?? 'Could not save storage settings.')
        return
      }
      hydrate({ ...(data as Payload), configs: json.data.configs as PublicConfig[] })
      setToast(json.message ?? 'Saved.')
      await load()
    } catch {
      setError('Could not save storage settings.')
    } finally {
      setBusy(null)
    }
  }

  const test = async (provider: ProviderKey) => {
    setBusy(`test:${provider}`)
    setError(null)
    try {
      const response = await fetch('/api/mrd/settings/storage', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'test', provider }),
      })
      const json = await response.json()
      setTestResults((current) => ({
        ...current,
        [provider]: { ok: Boolean(json.success), message: json.message ?? 'Test finished.' },
      }))
      if (json.data?.configs) hydrate({ ...(data as Payload), configs: json.data.configs as PublicConfig[] })
    } catch {
      setTestResults((current) => ({ ...current, [provider]: { ok: false, message: 'Test request failed.' } }))
    } finally {
      setBusy(null)
    }
  }

  const activate = async (provider: ProviderKey) => {
    setBusy(`activate:${provider}`)
    setError(null)
    try {
      const response = await fetch('/api/mrd/settings/storage', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'activate', provider }),
      })
      const json = await response.json()
      if (!response.ok || !json.success) {
        setError(json.message ?? 'Could not activate storage.')
        return
      }
      setToast(json.message ?? 'Storage activated.')
      await load()
    } catch {
      setError('Could not activate storage.')
    } finally {
      setBusy(null)
    }
  }

  const sync = async () => {
    setSyncing(true)
    setError(null)
    let moved = 0
    try {
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const response = await fetch('/api/mrd/settings/storage/sync', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ limit: 20 }),
        })
        const json = await response.json()
        if (!response.ok) {
          setError(json.message ?? 'Sync failed.')
          break
        }
        moved += Number(json.data?.migrated ?? 0)
        if (Number(json.data?.remaining ?? 0) <= 0) break
      }
      setToast(moved > 0 ? `Synced ${moved} file(s) to the active storage.` : 'Everything is already on the active storage.')
      await load()
    } catch {
      setError('Sync failed.')
    } finally {
      setSyncing(false)
    }
  }

  const activeConfig = useMemo(
    () => data?.configs.find((config) => config.provider === data?.active.provider) ?? null,
    [data]
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-20 text-sm font-semibold text-slate-500 shadow-sm">
        <Loader2 className="h-5 w-5 animate-spin" /> Loading MRD settings…
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {toast ? (
        <div className="fixed right-4 top-4 z-50 flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">
          <CheckCircle2 className="h-4 w-4" /> {toast}
        </div>
      ) : null}

      <div className="relative overflow-hidden rounded-3xl bg-[#0b1026] p-5 text-white shadow-xl shadow-indigo-950/25 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="absolute right-[-4rem] top-[-5rem] h-56 w-56 rounded-full bg-indigo-500/30 blur-3xl" />
          <div className="absolute bottom-[-6rem] left-[30%] h-48 w-48 rounded-full bg-cyan-500/20 blur-3xl" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-blue-600 to-cyan-400 shadow-lg shadow-indigo-500/40">
              <HardDrive className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.26em] text-cyan-300">MRD Documents</p>
              <h1 className="mt-0.5 text-xl font-black tracking-tight">Settings</h1>
              <p className="mt-0.5 text-[11.5px] font-medium text-slate-300">
                Connect Cloudflare R2, Amazon S3 or local disk. New documents are saved to the active storage and
                existing files can be synced.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2.5 py-1 text-emerald-200 ring-1 ring-emerald-400/30">
              <ShieldCheck className="h-3 w-3" /> Active: {data?.active.label ?? '—'}
            </span>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-slate-200 ring-1 ring-white/15">
              {data?.stats.total ?? 0} files
            </span>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-slate-200 ring-1 ring-white/15">
              {formatBytes(data?.stats.bytes ?? 0)}
            </span>
            {data?.stats.pending ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 text-amber-200 ring-1 ring-amber-400/30">
                <RefreshCw className="h-3 w-3" /> {data.stats.pending} pending sync
              </span>
            ) : null}
          </div>
        </div>

        <div className="relative mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow">
            <CloudUpload className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-black text-white">
              {activeConfig?.bucket ?? (data?.active.provider === 'local' ? 'Server local disk' : 'No bucket yet')}
            </p>
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {data?.stats.onActive ?? 0} of {data?.stats.total ?? 0} files on active storage · hospital #{data?.scope.hospitalId}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void sync()}
            disabled={syncing || !data?.stats.pending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[11px] font-black text-indigo-900 shadow transition hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            {syncing ? 'Syncing…' : 'Sync now'}
          </button>
        </div>
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-3">
        {(data?.providers ?? []).map((meta) => {
          const config = data?.configs.find((item) => item.provider === meta.key) ?? null
          const draft = drafts[meta.key]
          const accent = ACCENT[meta.key]
          const Icon = accent.icon
          const isActive = Boolean(config?.isActive)
          const result = testResults[meta.key]
          const needsCredentials = meta.requiresCredentials

          return (
            <div
              key={meta.key}
              className={`flex min-w-0 flex-col gap-3 rounded-2xl border bg-white p-3 shadow-sm transition ${
                isActive ? 'border-emerald-300 ring-2 ring-emerald-200/70' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${accent.gradient} text-white shadow`}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <p className="text-xs font-black text-slate-900">{meta.label}</p>
                    {meta.isDefault ? (
                      <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-indigo-700 ring-1 ring-indigo-100">
                        Default
                      </span>
                    ) : null}
                    {isActive ? (
                      <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-100">
                        Active
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[9.5px] font-semibold text-slate-400">{meta.tagline}</p>
                </div>
              </div>

              <p className="text-[10.5px] leading-relaxed text-slate-500">{meta.description}</p>

              <div className="space-y-2">
                {needsCredentials ? (
                  <>
                    <Field label="Bucket" value={draft.bucket} onChange={(value) => update(meta.key, { bucket: value })} placeholder="mrd-documents" ring={accent.ring} />
                    {meta.key === 'r2' ? (
                      <Field
                        label="Endpoint"
                        value={draft.endpoint}
                        onChange={(value) => update(meta.key, { endpoint: value })}
                        placeholder="https://<account-id>.r2.cloudflarestorage.com"
                        ring={accent.ring}
                      />
                    ) : (
                      <>
                        <Field label="Region" value={draft.region} onChange={(value) => update(meta.key, { region: value })} placeholder="ap-south-1" ring={accent.ring} />
                        <Field
                          label="Custom endpoint (optional)"
                          value={draft.endpoint}
                          onChange={(value) => update(meta.key, { endpoint: value })}
                          placeholder="https://s3.ap-south-1.amazonaws.com"
                          ring={accent.ring}
                        />
                      </>
                    )}
                    <Field
                      label="Access key ID"
                      value={draft.accessKeyId}
                      onChange={(value) => update(meta.key, { accessKeyId: value })}
                      placeholder="AKIA…"
                      ring={accent.ring}
                      icon={<KeyRound className="h-3 w-3 text-slate-400" />}
                    />
                    <Field
                      label="Secret access key"
                      value={draft.secretAccessKey}
                      onChange={(value) => update(meta.key, { secretAccessKey: value })}
                      placeholder={config?.hasSecret ? '•••••••• saved — leave blank to keep' : 'Paste the secret key'}
                      ring={accent.ring}
                      password
                      icon={<Lock className="h-3 w-3 text-slate-400" />}
                    />
                    <Field
                      label="Path prefix (optional)"
                      value={draft.pathPrefix}
                      onChange={(value) => update(meta.key, { pathPrefix: value })}
                      placeholder="hospital-docs"
                      ring={accent.ring}
                    />
                  </>
                ) : (
                  <>
                    <Field
                      label="Path prefix (optional)"
                      value={draft.pathPrefix}
                      onChange={(value) => update(meta.key, { pathPrefix: value })}
                      placeholder="hospital-docs"
                      ring={accent.ring}
                    />
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[10px] font-semibold text-slate-500">
                      Files are kept privately under <span className="font-mono text-slate-700">private-uploads/mrd</span> on
                      this server. No credentials required.
                    </div>
                  </>
                )}
              </div>

              <div className="mt-auto space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void save(meta.key, !config?.configured)}
                    disabled={busy === `save:${meta.key}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-[11px] font-black text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {busy === `save:${meta.key}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    {config?.configured ? 'Save changes' : 'Save & connect'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void test(meta.key)}
                    disabled={busy === `test:${meta.key}` || !config?.configured}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[11px] font-black text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    {busy === `test:${meta.key}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CloudUpload className="h-3.5 w-3.5" />}
                    Test
                  </button>
                  <button
                    type="button"
                    onClick={() => void activate(meta.key)}
                    disabled={isActive || busy === `activate:${meta.key}` || (needsCredentials && !config?.configured)}
                    className={`ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-black transition ${
                      isActive
                        ? 'cursor-default bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                        : 'bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40'
                    }`}
                  >
                    {isActive ? <CheckCircle2 className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    {isActive ? 'In use' : 'Use this'}
                  </button>
                </div>

                {result ? (
                  <div
                    className={`flex items-start gap-1.5 rounded-lg px-2 py-1.5 text-[10px] font-semibold ${
                      result.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {result.ok ? <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" /> : <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />}
                    <span className="min-w-0 break-words">{result.message}</span>
                  </div>
                ) : config?.lastTestMessage ? (
                  <p className={`text-[9.5px] font-semibold ${config.lastTestOk ? 'text-emerald-600' : 'text-rose-600'}`}>
                    Last test: {config.lastTestMessage}
                  </p>
                ) : (
                  <p className="text-[9.5px] font-semibold text-slate-400">
                    {config?.configured ? 'Connected — run a test anytime.' : 'Not connected yet.'}
                  </p>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid gap-2 rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-3 shadow-sm sm:grid-cols-3">
        {[
          {
            icon: ShieldCheck,
            title: 'Per-hospital storage',
            body: 'Each hospital connects its own bucket. Documents never leave your tenant scope.',
          },
          {
            icon: KeyRound,
            title: data?.encryption.secretsEncrypted ? 'Secrets encrypted at rest' : 'Secrets not encrypted',
            body: data?.encryption.secretsEncrypted
              ? 'Access keys are stored with AES-256-GCM and never returned to the browser.'
              : 'Set MRD_FILE_ENCRYPTION_KEY or SESSION_SECRET so credentials are encrypted at rest.',
          },
          {
            icon: RefreshCw,
            title: 'Automatic document sync',
            body: 'New uploads go to the active storage; “Sync now” moves older files across providers.',
          },
        ].map((item) => (
          <div key={item.title} className="flex items-start gap-2 rounded-xl border border-slate-100 bg-white px-2.5 py-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <item.icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[10.5px] font-black text-slate-800">{item.title}</p>
              <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-500">{item.body}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  ring,
  password = false,
  icon,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ring: string
  password?: boolean
  icon?: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-[9px] font-black uppercase tracking-[0.14em] text-slate-400">{label}</span>
      <span className="relative block">
        {icon ? <span className="absolute left-2 top-1/2 -translate-y-1/2">{icon}</span> : null}
        <input
          type={password ? 'password' : 'text'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          className={`h-8 w-full rounded-lg border border-slate-200 bg-white ${icon ? 'pl-7' : 'pl-2.5'} pr-2 text-[11px] font-semibold text-slate-700 outline-none transition focus:ring-2 ${ring}`}
        />
      </span>
    </label>
  )
}
