'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Boxes, CheckCircle2, Loader2, X } from 'lucide-react'
import { MODULE_CATALOG, MODULE_GROUPS } from '@/lib/module-catalog'

export type HospitalModuleStatus = { key: string; enabled: boolean }

export default function HospitalModulesModal({
  hospital,
  onClose,
}: {
  hospital: { hospital_id: number; hospital_name: string; modules: HospitalModuleStatus[] }
  onClose: () => void
}) {
  const router = useRouter()
  const [states, setStates] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(hospital.modules.map((module) => [module.key, module.enabled]))
  )
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const enabledCount = MODULE_CATALOG.filter((module) => states[module.key]).length

  async function toggle(moduleKey: string) {
    if (pending) return
    const next = !states[moduleKey]
    setStates((current) => ({ ...current, [moduleKey]: next }))
    setPending(moduleKey)
    setError(null)
    try {
      const response = await fetch(`/api/saas-admin/hospitals/${hospital.hospital_id}/modules`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ moduleKey, enabled: next }),
      })
      const json = await response.json().catch(() => null)
      if (!response.ok || !json?.success) throw new Error(json?.message ?? 'Module update failed')
      router.refresh()
    } catch (err) {
      setStates((current) => ({ ...current, [moduleKey]: !next }))
      setError(err instanceof Error ? err.message : 'Module update failed')
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 px-5 py-4 text-white">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow-lg shadow-violet-500/30">
              <Boxes className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-indigo-300">Module assignment</p>
              <h2 className="truncate text-lg font-black">{hospital.hospital_name}</h2>
              <p className="mt-0.5 text-[10px] font-semibold text-slate-300">
                {enabledCount} of {MODULE_CATALOG.length} modules active · changes apply immediately
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close module manager"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-4 py-4 sm:px-5">
          {error ? (
            <p className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>
          ) : null}

          <div className="space-y-4">
            {MODULE_GROUPS.map((group) => {
              const modules = MODULE_CATALOG.filter((module) => module.group === group)
              const groupActive = modules.filter((module) => states[module.key]).length
              return (
                <section key={group}>
                  <div className="mb-2 flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${group === 'Clinical' ? 'bg-sky-500' : group === 'Operations' ? 'bg-emerald-500' : group === 'Growth' ? 'bg-amber-500' : 'bg-violet-500'}`} />
                    <p className="text-[9px] font-black uppercase tracking-[0.16em] text-slate-500">{group}</p>
                    <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-black text-slate-500">
                      {groupActive}/{modules.length}
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {modules.map((module) => {
                      const enabled = states[module.key] === true
                      const Icon = module.icon
                      const busy = pending === module.key
                      return (
                        <div
                          key={module.key}
                          className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition ${
                            enabled ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-200 bg-slate-50/60'
                          }`}
                        >
                          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${enabled ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/30' : 'bg-white text-slate-400 ring-1 ring-slate-200'}`}>
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className={`truncate text-[11px] font-black ${enabled ? 'text-slate-800' : 'text-slate-500'}`}>{module.label}</p>
                            <p className={`text-[9px] font-bold ${enabled ? 'text-emerald-600' : 'text-slate-400'}`}>{busy ? 'Saving…' : enabled ? 'Active' : 'Inactive'}</p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`${module.label} ${enabled ? 'active' : 'inactive'}`}
                            disabled={pending !== null}
                            onClick={() => void toggle(module.key)}
                            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${enabled ? 'bg-emerald-500' : 'bg-slate-300'} ${pending !== null && !busy ? 'opacity-60' : ''} disabled:cursor-wait`}
                          >
                            <span className={`absolute top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm transition-all ${enabled ? 'left-[22px]' : 'left-0.5'}`}>
                              {busy ? <Loader2 className="h-3 w-3 animate-spin text-slate-500" /> : enabled ? <CheckCircle2 className="h-3 w-3 text-emerald-500" /> : null}
                            </span>
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
          <p className="text-[10px] font-semibold text-slate-500">Assign or deactivate any module for this hospital.</p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-3.5 py-2 text-[10px] font-black text-white transition-colors hover:bg-indigo-600"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
