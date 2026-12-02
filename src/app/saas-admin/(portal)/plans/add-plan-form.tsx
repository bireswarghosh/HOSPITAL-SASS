'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { X, ReceiptText } from 'lucide-react'
import { inputClass, labelClass, buttonClass, ghostButtonClass } from '@/components/saas-admin/ui'

export default function AddPlanForm({ trigger }: { trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  function set(key: string, value: string) {
    setValues((v) => ({ ...v, [key]: value }))
  }

  async function submit() {
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/saas-admin/plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: values.name,
          code: values.code,
          description: values.description || null,
          price_monthly: values.price_monthly ? Number(values.price_monthly) : 0,
          price_yearly: values.price_yearly ? Number(values.price_yearly) : 0,
          currency: values.currency || 'INR',
          feature_json: values.feature_json || {},
          limits_json: values.limits_json || {},
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message ?? 'Request failed')
      setOpen(false)
      setValues({})
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger}</span>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="-mx-5 -mt-5 mb-4 flex items-center justify-between gap-2 rounded-t-2xl border-b border-white/15 bg-gradient-to-r from-indigo-600 to-cyan-500 px-5 py-3">
              <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-white">
                <ReceiptText size={15} aria-hidden />
                New plan
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-1 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
                aria-label="Close"
              >
                <X size={16} aria-hidden />
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              A plan is a catalog entry, not a subscription. Assign it to a
              hospital on the Subscriptions screen.
            </p>

            <form
              className="mt-4 grid grid-cols-2 gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              <div>
                <label className={labelClass} htmlFor="name">
                  Name <span className="text-red-500">*</span>
                </label>
                <input id="name" required value={values.name ?? ''} onChange={(e) => set('name', e.target.value)} className={`${inputClass} mt-1.5`} />
              </div>
              <div>
                <label className={labelClass} htmlFor="code">
                  Code <span className="text-red-500">*</span>
                </label>
                <input id="code" required placeholder="starter" value={values.code ?? ''} onChange={(e) => set('code', e.target.value)} className={`${inputClass} mt-1.5`} />
              </div>
              <div className="col-span-2">
                <label className={labelClass} htmlFor="description">
                  Description
                </label>
                <input id="description" value={values.description ?? ''} onChange={(e) => set('description', e.target.value)} className={`${inputClass} mt-1.5`} />
              </div>
              <div>
                <label className={labelClass} htmlFor="price_monthly">
                  Monthly price (₹)
                </label>
                <input id="price_monthly" type="number" min="0" step="0.01" value={values.price_monthly ?? ''} onChange={(e) => set('price_monthly', e.target.value)} className={`${inputClass} mt-1.5`} />
              </div>
              <div>
                <label className={labelClass} htmlFor="price_yearly">
                  Yearly price (₹)
                </label>
                <input id="price_yearly" type="number" min="0" step="0.01" value={values.price_yearly ?? ''} onChange={(e) => set('price_yearly', e.target.value)} className={`${inputClass} mt-1.5`} />
              </div>
              <div className="col-span-2">
                <label className={labelClass} htmlFor="currency">
                  Currency
                </label>
                <input id="currency" value={values.currency ?? 'INR'} onChange={(e) => set('currency', e.target.value)} className={`${inputClass} mt-1.5`} />
              </div>
              <div className="col-span-2">
                <label className={labelClass} htmlFor="feature_json">
                  Features (JSON)
                </label>
                <textarea id="feature_json" rows={3} className={`${inputClass} mt-1.5 resize-none font-mono text-[11px]`} placeholder='["billing", "reports"]' value={values.feature_json ?? ''} onChange={(e) => set('feature_json', e.target.value)} />
              </div>
              <div className="col-span-2">
                <label className={labelClass} htmlFor="limits_json">
                  Limits (JSON)
                </label>
                <textarea id="limits_json" rows={3} className={`${inputClass} mt-1.5 resize-none font-mono text-[11px]`} placeholder='{"max_users": 10}' value={values.limits_json ?? ''} onChange={(e) => set('limits_json', e.target.value)} />
              </div>

              {error ? <p className="col-span-2 text-xs text-red-600">{error}</p> : null}

              <div className="col-span-2 flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button type="button" className={ghostButtonClass} disabled={saving} onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className={buttonClass} disabled={saving}>
                  {saving ? 'Creating…' : 'Create plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}