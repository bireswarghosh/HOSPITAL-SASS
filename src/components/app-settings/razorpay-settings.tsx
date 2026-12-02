'use client'

import { useCallback, useEffect, useState } from 'react'
import { CreditCard, Eye, EyeOff, RefreshCw, Save, X } from 'lucide-react'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'
const labelClass = 'mb-1 block text-[11px] font-bold tracking-wide text-slate-500 uppercase'

export default function RazorpaySettings() {
  const [form, setForm] = useState({ razorpay_key: '', razorpay_secret: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showSecret, setShowSecret] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const r = await fetch('/api/razorpay-settings', { cache: 'no-store' }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to load settings')
      setForm({
        razorpay_key: r.data?.razorpay_key ?? '',
        razorpay_secret: r.data?.razorpay_secret ?? '',
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load settings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      if (!form.razorpay_key.trim()) throw new Error('Razorpay key is required')
      if (!form.razorpay_secret.trim()) throw new Error('Razorpay secret is required')
      const r = await fetch('/api/razorpay-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to save settings')
      setNotice(r.message ?? 'Razorpay settings saved successfully')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg px-2 hover:bg-red-100">✕</button>
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">
          {notice}
          <button onClick={() => setNotice(null)} className="rounded-lg px-2 hover:bg-emerald-100">✕</button>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 bg-gradient-to-r from-slate-800 to-slate-700 px-4 py-3">
          <span className="rounded-lg bg-white/20 p-1.5 text-white">
            <CreditCard className="h-4 w-4" />
          </span>
          <h2 className="min-w-0 flex-1 text-[11px] font-black tracking-wider text-white uppercase">
            Razorpay Key &amp; Secret
          </h2>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition-all hover:bg-white/20 disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        <div className="p-4">
          {loading ? (
            <div className="space-y-3">
              <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : (
            <form onSubmit={save} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Razorpay Key <span className="text-red-500">*</span></span>
                <input
                  value={form.razorpay_key}
                  onChange={(e) => setForm({ ...form, razorpay_key: e.target.value })}
                  maxLength={255}
                  placeholder="rzp_live_..."
                  autoComplete="off"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Razorpay Secret <span className="text-red-500">*</span></span>
                <span className="relative block">
                  <input
                    type={showSecret ? 'text' : 'password'}
                    value={form.razorpay_secret}
                    onChange={(e) => setForm({ ...form, razorpay_secret: e.target.value })}
                    maxLength={255}
                    placeholder="Enter secret"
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
              </label>
              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] leading-relaxed text-amber-800 sm:col-span-2">
                <X className="hidden" />
                <p>
                  <strong>Note:</strong> These credentials are used by the booking app to collect
                  online payments. Keep the secret private — it is never exposed to patients.
                </p>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-6 py-2.5 text-sm font-black text-white shadow-md transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save Settings'}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  )
}
