'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, LayoutGrid, Loader2, ShieldAlert, X } from 'lucide-react'
import { buttonClass } from '@/components/saas-admin/ui'
import { OPERATOR_ACCESS_SECTIONS, parseOperatorPermissions } from '@/lib/operator-access'

type OperatorAccessTarget = {
  id: number
  username: string
  role: string
  permissions: string | null
}

export default function OperatorAccessPopup({ operator }: { operator: OperatorAccessTarget }) {
  const router = useRouter()
  const fullAccess = operator.role === 'superadmin'
  const initialPermissions = parseOperatorPermissions(operator.permissions)
  const allKeys = OPERATOR_ACCESS_SECTIONS.map((section) => section.key)
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>(initialPermissions ?? allKeys)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function show() {
    setSelected(parseOperatorPermissions(operator.permissions) ?? allKeys)
    setError(null)
    setOpen(true)
  }

  function toggle(key: string) {
    setSelected((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    )
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch(`/api/saas-admin/operators/${operator.id}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ permissions: selected }),
      })
      const json = await response.json().catch(() => null)
      if (!response.ok || !json?.success) throw new Error(json?.message ?? 'Access update failed')
      setOpen(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Access update failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="mt-1 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-black text-slate-600 transition hover:bg-indigo-100 hover:text-indigo-700"
      >
        <LayoutGrid className="h-2.5 w-2.5" /> Sidebar options
      </button>

      {open ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 px-5 py-4 text-white">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 shadow-lg shadow-amber-500/30">
                  <LayoutGrid className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase tracking-[0.18em] text-amber-300">Operator sidebar access</p>
                  <h2 className="truncate text-lg font-black">{operator.username}</h2>
                  <p className="mt-0.5 text-[10px] font-semibold text-slate-300">
                    {fullAccess ? 'Super admin — every section is always available' : 'Only the checked sections appear for this operator'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full p-1.5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Close sidebar access"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-4 py-4 sm:px-5">
              {fullAccess ? (
                <div className="mb-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  A super admin always sees every section. Sidebar restrictions apply to support and read-only operators.
                </div>
              ) : null}

              <div className="grid gap-2 sm:grid-cols-2">
                {OPERATOR_ACCESS_SECTIONS.map((section) => {
                  const checked = fullAccess || selected.includes(section.key)
                  return (
                    <button
                      key={section.key}
                      type="button"
                      disabled={fullAccess}
                      onClick={() => toggle(section.key)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                        checked
                          ? 'border-red-200 bg-gradient-to-r from-red-50 to-white text-red-700'
                          : 'border-slate-200 bg-white text-slate-500 hover:border-red-200'
                      } ${fullAccess ? 'cursor-default opacity-70' : ''}`}
                    >
                      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${checked ? 'bg-red-500 text-white' : 'bg-slate-100 text-slate-400'}`}>
                        {checked ? <Check className="h-3 w-3" /> : null}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[11px] font-black">{section.label}</span>
                        <span className="block truncate text-[9px] font-semibold text-slate-400">{section.description}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                {error ? <p className="text-[11px] font-semibold text-rose-600">{error}</p> : null}
                {!error ? (
                  <p className="text-[10px] font-semibold text-slate-500">
                    Overview is always available as the safe landing page.
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[10px] font-black text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button type="button" onClick={() => void save()} disabled={busy || fullAccess} className={buttonClass}>
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {busy ? 'Saving…' : 'Save access'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
