'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { X, Building2 } from 'lucide-react'
import { inputClass, labelClass, buttonClass, ghostButtonClass } from '@/components/saas-admin/ui'

const FIELDS: { key: string; label: string; type?: string; required?: boolean; spanFull?: boolean }[] = [
  { key: 'hospital_name', label: 'Hospital name', required: true, spanFull: true },
  { key: 'hospital_email', label: 'Email', type: 'email' },
  { key: 'phone', label: 'Phone', type: 'tel' },
  { key: 'hospital_type', label: 'Type' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'pin_code', label: 'PIN code' },
  { key: 'no_of_beds', label: 'Beds', type: 'number' },
]

export default function AddHospitalForm({ trigger }: { trigger: React.ReactNode }) {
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
      const res = await fetch('/api/saas-admin/hospitals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospital_name: values.hospital_name,
          hospital_email: values.hospital_email || null,
          phone: values.phone || null,
          hospital_type: values.hospital_type || 'private',
          city: values.city || null,
          state: values.state || null,
          pin_code: values.pin_code || null,
          no_of_beds: values.no_of_beds ? Number(values.no_of_beds) : null,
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
                <Building2 size={15} aria-hidden />
                Register hospital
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
              The tenant is created in <span className="text-slate-700">pending</span> status. Verify it, then
              designate its hospital-only super admin.
            </p>

            <form
              className="mt-4 grid grid-cols-2 gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              {FIELDS.map((f) => (
                <div key={f.key} className={f.spanFull ? 'col-span-2' : ''}>
                  <label className={labelClass} htmlFor={f.key}>
                    {f.label} {f.required ? <span className="text-red-500">*</span> : null}
                  </label>
                  <input
                    id={f.key}
                    type={f.type ?? 'text'}
                    required={f.required}
                    value={values[f.key] ?? ''}
                    onChange={(e) => set(f.key, e.target.value)}
                    className={`${inputClass} mt-1.5 ${f.spanFull ? '' : ''}`}
                  />
                </div>
              ))}
              <div className="col-span-2">
                <label className={labelClass} htmlFor="address">
                  Address
                </label>
                <textarea
                  id="address"
                  rows={2}
                  value={values.address ?? ''}
                  onChange={(e) => set('address', e.target.value)}
                  className={`${inputClass} mt-1.5 resize-none`}
                />
              </div>

              {error ? <p className="col-span-2 text-xs text-red-600">{error}</p> : null}

              <div className="col-span-2 flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button type="button" onClick={() => setOpen(false)} className={ghostButtonClass} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className={buttonClass} disabled={saving}>
                  {saving ? 'Registering…' : 'Register hospital'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}