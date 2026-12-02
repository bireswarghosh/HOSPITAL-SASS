'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  RefreshCw,
  Save,
  ShieldCheck,
  Wifi,
  X,
} from 'lucide-react'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-100'
const labelClass = 'mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase'

type CloudinaryForm = {
  cloud_name: string
  api_key: string
  api_secret: string
  upload_preset: string
}

const EMPTY: CloudinaryForm = {
  cloud_name: '',
  api_key: '',
  api_secret: '',
  upload_preset: '',
}

export default function CloudinarySettings() {
  const [form, setForm] = useState<CloudinaryForm>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [showSecret, setShowSecret] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [source, setSource] = useState<string>('database')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const r = await fetch('/api/cloudinary-settings', { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load Cloudinary settings')
      setForm({
        cloud_name: r.data?.cloud_name ?? '',
        api_key: r.data?.api_key ?? '',
        api_secret: r.data?.api_secret ?? '',
        upload_preset: r.data?.upload_preset ?? '',
      })
      setSource(r.source ?? 'database')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load Cloudinary settings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const validate = () => {
    if (!form.cloud_name.trim()) throw new Error('Cloud Name is required')
    if (!form.api_key.trim()) throw new Error('API Key is required')
    if (!form.api_secret.trim()) throw new Error('API Secret is required')
  }

  const testConnection = async () => {
    if (testing) return
    setTesting(true)
    setError(null)
    setNotice(null)
    try {
      validate()
      const r = await fetch('/api/cloudinary-settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cloud_name: form.cloud_name.trim(),
          api_key: form.api_key.trim(),
          api_secret: form.api_secret.trim(),
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Cloudinary connection failed')
      setNotice(r.message ?? 'Cloudinary connection verified successfully!')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cloudinary connection failed')
    } finally {
      setTesting(false)
    }
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      validate()
      const r = await fetch('/api/cloudinary-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cloud_name: form.cloud_name.trim(),
          api_key: form.api_key.trim(),
          api_secret: form.api_secret.trim(),
          upload_preset: form.upload_preset.trim(),
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to save Cloudinary settings')
      setNotice(r.message ?? 'Cloudinary settings saved and verified successfully!')
      setSource('database')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save Cloudinary settings')
    } finally {
      setSaving(false)
    }
  }

  const busy = loading || saving || testing

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg px-2 hover:bg-red-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
          </span>
          <button onClick={() => setNotice(null)} className="rounded-lg px-2 hover:bg-emerald-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="relative flex flex-wrap items-center gap-3 overflow-hidden bg-gradient-to-r from-slate-900 via-sky-900 to-cyan-800 px-4 py-3">
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(rgba(255,255,255,0.25)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.25)_1px,transparent_1px)] [background-size:28px_28px]" />
          <span className="relative rounded-lg bg-white/15 p-1.5 text-white ring-1 ring-inset ring-white/20">
            <Cloud className="h-4 w-4" />
          </span>
          <div className="relative min-w-0 flex-1">
            <h2 className="text-[11px] font-black tracking-wider text-white uppercase">
              Cloudinary CDN &amp; Media Storage
            </h2>
            <p className="text-[10px] font-semibold text-sky-100/80">
              Credentials for package images, banners and app assets
            </p>
          </div>
          <span
            className={`relative inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase ${
              source === 'database'
                ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-200'
                : 'border-amber-300/40 bg-amber-400/15 text-amber-200'
            }`}
          >
            <ShieldCheck className="h-3 w-3" />
            {source === 'database' ? 'Database' : 'Environment'}
          </span>
          <button
            type="button"
            onClick={() => void load()}
            disabled={busy}
            className="relative inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition-all hover:bg-white/20 disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        <div className="p-4">
          {loading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : (
            <form onSubmit={save} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>
                  Cloud Name <span className="text-red-500">*</span>
                </span>
                <span className="relative block">
                  <Cloud className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={form.cloud_name}
                    onChange={(e) => setForm({ ...form, cloud_name: e.target.value })}
                    maxLength={255}
                    placeholder="e.g. n0iwrjiu"
                    autoComplete="off"
                    className={`${inputClass} pl-9`}
                  />
                </span>
                <span className="mt-1 block text-[11px] text-slate-400">
                  Found on the Cloudinary Console dashboard
                </span>
              </label>

              <label className="block">
                <span className={labelClass}>
                  API Key <span className="text-red-500">*</span>
                </span>
                <span className="relative block">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={form.api_key}
                    onChange={(e) => setForm({ ...form, api_key: e.target.value })}
                    maxLength={255}
                    placeholder="e.g. 975315868546977"
                    autoComplete="off"
                    className={`${inputClass} pl-9`}
                  />
                </span>
                <span className="mt-1 block text-[11px] text-slate-400">
                  Your 15-digit Cloudinary API key
                </span>
              </label>

              <label className="block">
                <span className={labelClass}>
                  API Secret <span className="text-red-500">*</span>
                </span>
                <span className="relative block">
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={form.api_secret}
                    onChange={(e) => setForm({ ...form, api_secret: e.target.value })}
                    maxLength={255}
                    placeholder="Enter Cloudinary API Secret"
                    autoComplete="new-password"
                    className={`${inputClass} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((v) => !v)}
                    title={showSecret ? 'Hide secret' : 'Show secret'}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </span>
                <span className="mt-1 block text-[11px] text-slate-400">
                  Used to sign uploads and manage media files
                </span>
              </label>

              <label className="block">
                <span className={labelClass}>Upload Preset (Optional)</span>
                <span className="relative block">
                  <ImageIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={form.upload_preset}
                    onChange={(e) => setForm({ ...form, upload_preset: e.target.value })}
                    maxLength={255}
                    placeholder="e.g. lords_unsigned_preset"
                    autoComplete="off"
                    className={`${inputClass} pl-9`}
                  />
                </span>
                <span className="mt-1 block text-[11px] text-slate-400">
                  Only needed for client-side unsigned uploads
                </span>
              </label>

              <div className="grid gap-2 rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50 to-cyan-50 p-4 text-[12px] leading-relaxed text-slate-600 sm:col-span-2 sm:grid-cols-3">
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 rounded-lg bg-white p-1.5 text-sky-600 shadow-sm">
                    <Cloud className="h-4 w-4" />
                  </span>
                  <p>
                    Package images and app assets are served through Cloudinary&apos;s global CDN over
                    HTTPS.
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 rounded-lg bg-white p-1.5 text-cyan-600 shadow-sm">
                    <Wifi className="h-4 w-4" />
                  </span>
                  <p>
                    Rotate keys here any time without redeploying the backend or app.
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 rounded-lg bg-white p-1.5 text-emerald-600 shadow-sm">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <p>
                    Credentials are validated against Cloudinary before they are saved.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => void load()}
                  disabled={busy}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => void testConnection()}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-4 py-2 text-sm font-bold text-sky-700 transition-colors hover:bg-sky-100 disabled:opacity-40"
                >
                  {testing ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" /> Testing…
                    </>
                  ) : (
                    <>
                      <Wifi className="h-4 w-4" /> Test Credentials
                    </>
                  )}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 px-4 py-2 text-sm font-black text-white shadow-md transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving…' : 'Save Cloudinary Settings'}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  )
}
