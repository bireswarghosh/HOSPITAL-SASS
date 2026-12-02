'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { X, CreditCard } from 'lucide-react'
import { inputClass, labelClass, buttonClass, ghostButtonClass } from '@/components/saas-admin/ui'

export default function AssignSubscription({
  hospitals,
  plans,
  trigger,
}: {
  hospitals: { id: number; name: string }[]
  plans: { id: number; name: string }[]
  trigger: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [hospitalId, setHospitalId] = useState('')
  const [planId, setPlanId] = useState('')
  const [mode, setMode] = useState<'trial' | 'paid'>('trial')
  const [trialDays, setTrialDays] = useState('14')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function submit() {
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/saas-admin/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalId: Number(hospitalId),
          planId: Number(planId),
          mode,
          trialDays: mode === 'trial' ? Number(trialDays) : undefined,
          note: note || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message ?? 'Request failed')
      setOpen(false)
      setHospitalId('')
      setPlanId('')
      setNote('')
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
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="-mx-5 -mt-5 mb-4 flex items-center justify-between gap-2 rounded-t-2xl border-b border-white/15 bg-gradient-to-r from-indigo-600 to-cyan-500 px-5 py-3">
              <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-white">
                <CreditCard size={15} aria-hidden />
                Assign plan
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
              One active subscription per hospital per plan. Trial starts the
              clock immediately; paid starts on the first successful payment.
            </p>

            <form
              className="mt-4 space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              <div>
                <label className={labelClass} htmlFor="as-hospital">
                  Hospital <span className="text-red-500">*</span>
                </label>
                <select id="as-hospital" required value={hospitalId} onChange={(e) => setHospitalId(e.target.value)} className={`${inputClass} mt-1.5`}>
                  <option value="" disabled>
                    Select hospital
                  </option>
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="as-plan">
                  Plan <span className="text-red-500">*</span>
                </label>
                <select id="as-plan" required value={planId} onChange={(e) => setPlanId(e.target.value)} className={`${inputClass} mt-1.5`}>
                  <option value="" disabled>
                    Select plan
                  </option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelClass} htmlFor="as-mode">
                  Mode
                </label>
                <div className="mt-1.5 flex gap-2">
                  {(['trial', 'paid'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={
                        mode === m
                          ? 'flex-1 rounded-lg border border-indigo-500 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700'
                          : 'flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50'
                      }
                    >
                      {m === 'trial' ? 'Trial' : 'Paid (manual)'}
                    </button>
                  ))}
                </div>
              </div>

              {mode === 'trial' ? (
                <div>
                  <label className={labelClass} htmlFor="as-days">
                    Trial length (days)
                  </label>
                  <input id="as-days" type="number" min="1" value={trialDays} onChange={(e) => setTrialDays(e.target.value)} className={`${inputClass} mt-1.5`} />
                </div>
              ) : (
                <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] text-sky-700">
                  In manual billing the term activates when you record a payment.
                  If Razorpay keys are configured, create the subscription through
                  the detail screen instead.
                </p>
              )}

              <div>
                <label className={labelClass} htmlFor="as-note">
                  Note
                </label>
                <input id="as-note" value={note} onChange={(e) => setNote(e.target.value)} className={`${inputClass} mt-1.5`} />
              </div>

              {error ? <p className="text-xs text-red-600">{error}</p> : null}

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button type="button" className={ghostButtonClass} disabled={saving} onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className={buttonClass} disabled={saving}>
                  {saving ? 'Assigning…' : 'Assign plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}