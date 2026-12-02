'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { X, UserCog } from 'lucide-react'
import { inputClass, labelClass, buttonClass, ghostButtonClass } from '@/components/saas-admin/ui'

const FALLBACK_ROLES = [
  { value: 'superadmin', label: 'Super admin' },
  { value: 'support', label: 'Support' },
  { value: 'readonly', label: 'Read only' },
]

export default function AddOperatorForm({ trigger }: { trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<Record<string, string>>({ role: 'superadmin' })
  const [roleOptions, setRoleOptions] = useState(FALLBACK_ROLES)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  // Platform roles are DB-driven; fall back to the historic trio if the
  // fetch fails so the form never renders without options.
  useEffect(() => {
    if (!open) return
    let cancelled = false
    fetch('/api/saas-admin/roles')
      .then((r) => r.json())
      .then((data) => {
        if (cancelled || !data.success || !Array.isArray(data.data)) return
        const names = data.data.map((r: { name: string }) => r.name).filter(Boolean)
        if (names.length > 0) {
          setRoleOptions(names.map((n: string) => ({ value: n, label: n })))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [open ])

  function set(key: string, value: string) {
    setValues((v) => ({ ...v, [key]: value }))
  }

  async function submit() {
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/saas-admin/operators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: values.username,
          password: values.password,
          fullName: values.fullName || null,
          email: values.email || null,
          role: values.role,
          allowedIp: values.allowedIp || null,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message ?? 'Request failed')
      setOpen(false)
      setValues({ role: 'superadmin' })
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
                <UserCog size={15} aria-hidden />
                Add operator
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
              A platform account can sign in to this console. It is never a
              hospital member. Read-only accounts cannot make changes.
            </p>

            <form
              className="mt-4 space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              {[
                { key: 'username', label: 'Username *', required: true },
                { key: 'password', label: 'Password (min 8 chars) *', type: 'password', required: true },
                { key: 'fullName', label: 'Full name' },
                { key: 'email', label: 'Email', type: 'email' },
              ].map((f) => (
                <div key={f.key}>
                  <label className={labelClass} htmlFor={`op-${f.key}`}>
                    {f.label}
                  </label>
                  <input
                    id={`op-${f.key}`}
                    type={f.type ?? 'text'}
                    required={f.required}
                    value={values[f.key] ?? ''}
                    onChange={(e) => set(f.key, e.target.value)}
                    className={`${inputClass} mt-1.5`}
                  />
                </div>
              ))}
              <div>
                <label className={labelClass} htmlFor="op-role">
                  Role
                </label>
                <select id="op-role" value={values.role} onChange={(e) => set('role', e.target.value)} className={`${inputClass} mt-1.5`}>
                  {roleOptions.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="op-ip">
                  Allowed IP
                </label>
                <input
                  id="op-ip"
                  placeholder="* for any, or comma-separated"
                  value={values.allowedIp ?? ''}
                  onChange={(e) => set('allowedIp', e.target.value)}
                  className={`${inputClass} mt-1.5`}
                />
              </div>

              {error ? <p className="text-xs text-red-600">{error}</p> : null}

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button type="button" className={ghostButtonClass} disabled={saving} onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className={buttonClass} disabled={saving}>
                  {saving ? 'Creating…' : 'Create operator'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}