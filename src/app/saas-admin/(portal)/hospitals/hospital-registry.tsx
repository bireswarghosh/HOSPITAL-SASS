'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Boxes,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  Grid,
  List,
  MapPin,
  Pencil,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import AddHospitalForm from './add-hospital-form'
import HospitalModulesModal, { type HospitalModuleStatus } from './hospital-modules-modal'
import { MODULE_CATALOG } from '@/lib/module-catalog'

export type HospitalRegistryRow = {
  hospital_id: number
  hospital_name: string
  slug: string
  /** Short operator id (Booking App alias). Null until backfilled/assigned. */
  hospital_code: string | null
  logo: string | null
  status: string
  city: string | null
  state: string | null
  hospital_type: string | null
  plan: string | null
  members: number
  hasSuperAdmin: boolean
  viaPublic: boolean
  created_at: string
  modules: HospitalModuleStatus[]
}

const STATUS_TONE: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  suspended: 'bg-rose-50 text-rose-700 ring-rose-200',
}

const CARD_GRADIENTS = [
  'from-violet-500 via-indigo-500 to-blue-500',
  'from-sky-500 via-cyan-500 to-teal-500',
  'from-emerald-500 via-teal-500 to-cyan-500',
  'from-amber-500 via-orange-500 to-rose-500',
  'from-fuchsia-500 via-pink-500 to-rose-500',
  'from-indigo-500 via-purple-500 to-fuchsia-500',
]

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'H'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function StatusPill({ status }: { status: string }) {
  const tone = STATUS_TONE[status] ?? 'bg-slate-100 text-slate-600 ring-slate-200'
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-black lowercase ring-1 ${tone}`}>{status}</span>
}

/**
 * Inline Hospital ID editor for the registry cards/table.
 *
 * The code is the Booking App hospital alias, so it is validated client-side
 * (2–10 uppercase letters/digits, matching the API) before the PUT, and the
 * parent revalidates from the server afterwards.
 */
function HospitalCodeEditor({
  hospitalId,
  code,
  compact = false,
  onSaved,
}: {
  hospitalId: number
  code: string | null
  compact?: boolean
  onSaved: (code: string | null) => void
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(code ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    const next = value.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (next !== '' && !/^[A-Z0-9]{2,10}$/.test(next)) {
      setError('2–10 letters/digits')
      return
    }
    setSaving(true)
    setError('')
    try {
      const res = await fetch(`/api/saas-admin/hospitals/${hospitalId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hospital_code: next === '' ? null : next }),
      })
      const json = (await res.json().catch(() => null)) as { success?: boolean; message?: string } | null
      if (!res.ok || !json?.success) throw new Error(json?.message ?? 'Save failed')
      onSaved(next === '' ? null : next)
      setEditing(false)
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  if (!editing) {
    return (
      <span className={`inline-flex items-center gap-1 ${compact ? '' : 'mt-1'}`}>
        <span
          className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-mono font-black tracking-wide ring-1 ${
            code
              ? 'bg-violet-50 text-violet-700 ring-violet-200'
              : 'bg-slate-100 text-slate-400 ring-slate-200'
          } ${compact ? 'text-[10px]' : 'text-[9px]'}`}
          title={code ? `Hospital ID ${code}` : 'No Hospital ID assigned yet'}
        >
          ID {code ?? '—'}
        </span>
        <button
          type="button"
          onClick={() => {
            setValue(code ?? '')
            setError('')
            setEditing(true)
          }}
          className="inline-flex items-center gap-0.5 rounded-md px-1 py-0.5 text-slate-400 transition hover:bg-violet-50 hover:text-violet-700"
          title="Edit Hospital ID"
        >
          <Pencil className="h-2.5 w-2.5" />
          <span className={`${compact ? 'text-[10px]' : 'text-[8px]'} font-black`}>Edit</span>
        </button>
      </span>
    )
  }

  return (
    <span className={`inline-flex flex-col gap-1 ${compact ? '' : 'mt-1'}`}>
      <span className="inline-flex items-center gap-1">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))}
          placeholder="LORDS"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') void save()
            if (e.key === 'Escape') setEditing(false)
          }}
          className="h-6 w-20 rounded-md border border-violet-300 bg-white px-1.5 font-mono text-[10px] font-black tracking-wide text-slate-900 outline-none focus:ring-2 focus:ring-violet-200"
        />
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-violet-600 text-white transition hover:bg-violet-700 disabled:opacity-50"
          title="Save Hospital ID"
        >
          <Check className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          disabled={saving}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-400 transition hover:bg-slate-50"
          title="Cancel"
        >
          <X className="h-3 w-3" />
        </button>
      </span>
      {error ? <span className="text-[8px] font-bold text-rose-600">{error}</span> : null}
    </span>
  )
}

const MODULE_BY_KEY = new Map(MODULE_CATALOG.map((module) => [module.key, module]))

function EnabledModuleIcons({
  modules,
  limit = 6,
  onManage,
  compact = false,
}: {
  modules: HospitalModuleStatus[]
  limit?: number
  onManage: () => void
  compact?: boolean
}) {
  const enabled = modules.flatMap((module) => {
    if (!module.enabled) return []
    const meta = MODULE_BY_KEY.get(module.key)
    return meta ? [meta] : []
  })
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {enabled.length === 0 ? (
        <span className="text-[9px] font-semibold text-slate-400">No modules assigned</span>
      ) : (
        enabled.slice(0, limit).map((module) => {
          const Icon = module.icon
          return (
            <span
              key={module.key}
              title={module.label}
              className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100"
            >
              <Icon className="h-3 w-3" />
            </span>
          )
        })
      )}
      {enabled.length > limit ? <span className="text-[9px] font-black text-slate-500">+{enabled.length - limit}</span> : null}
      <button
        type="button"
        onClick={onManage}
        className={`ml-auto inline-flex shrink-0 items-center gap-1 rounded-md font-black text-indigo-600 transition hover:bg-indigo-50 hover:text-indigo-800 ${compact ? 'px-1.5 py-0.5 text-[8px]' : 'px-2 py-1 text-[9px]'}`}
      >
        <Boxes className="h-2.5 w-2.5" /> Manage
      </button>
    </div>
  )
}

export default function HospitalRegistry({ hospitals }: { hospitals: HospitalRegistryRow[] }) {
  const [view, setView] = useState<'card' | 'list'>('card')
  const [query, setQuery] = useState('')
  const [moduleHospital, setModuleHospital] = useState<HospitalRegistryRow | null>(null)
  // Local Hospital ID overrides so an edit reflects instantly; the server
  // revalidation from router.refresh() converges afterwards.
  const [codeOverrides, setCodeOverrides] = useState<Record<number, string | null>>({})

  const withCodes = useMemo(
    () =>
      hospitals.map((h) =>
        h.hospital_id in codeOverrides ? { ...h, hospital_code: codeOverrides[h.hospital_id] } : h
      ),
    [hospitals, codeOverrides]
  )

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return withCodes
    return withCodes.filter((h) =>
      `${h.hospital_name} ${h.slug} ${h.hospital_code ?? ''} ${h.city ?? ''} ${h.state ?? ''} ${h.plan ?? ''}`.toLowerCase().includes(term)
    )
  }, [withCodes, query])

  function handleCodeSaved(hospitalId: number, code: string | null) {
    setCodeOverrides((prev) => ({ ...prev, [hospitalId]: code }))
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-violet-50/40 px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-md shadow-violet-500/20"><Building2 className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-black text-slate-900">Hospital registry</h2>
          <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400">{hospitals.length} tenants · card or list view</p>
        </div>

        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search hospitals…" className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-[11px] outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button type="button" onClick={() => setView('card')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[10px] font-black transition ${view === 'card' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}><Grid className="h-3 w-3" /> Cards</button>
          <button type="button" onClick={() => setView('list')} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[10px] font-black transition ${view === 'list' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}><List className="h-3 w-3" /> List</button>
        </div>

        <AddHospitalForm
          trigger={
            <button type="button" className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-[10px] font-black text-white shadow-sm transition hover:bg-indigo-600">
              <Building2 className="h-3 w-3" /> Add hospital
            </button>
          }
        />
      </div>

      {rows.length === 0 ? (
        <div className="px-4 py-12 text-center">
          <Building2 className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-xs font-black text-slate-600">No hospitals match this search.</p>
        </div>
      ) : view === 'card' ? (
        <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {rows.map((hospital, index) => {
            const gradient = CARD_GRADIENTS[index % CARD_GRADIENTS.length]
            return (
              <div key={hospital.hospital_id} className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl">
                <div className={`h-1.5 bg-gradient-to-r ${gradient}`} />
                <div className="p-3.5">
                  <div className="flex items-start gap-3">
                    {hospital.logo ? (
                      <img src={hospital.logo} alt={hospital.hospital_name} className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-slate-200" />
                    ) : (
                      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${gradient} text-[12px] font-black text-white shadow-md`}>{initialsOf(hospital.hospital_name)}</span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-1.5">
                        <Link href={`/saas-admin/hospitals/${hospital.hospital_id}`} className="line-clamp-2 text-[12px] font-black leading-snug text-slate-900 hover:text-indigo-600">{hospital.hospital_name}</Link>
                        {hospital.viaPublic ? <span className="shrink-0 rounded-full bg-violet-100 px-1.5 py-0.5 text-[8px] font-black text-violet-700">public</span> : null}
                      </div>
                      <p className="mt-0.5 truncate text-[9px] font-semibold text-slate-400">{hospital.slug}</p>
                      <HospitalCodeEditor
                        hospitalId={hospital.hospital_id}
                        code={hospital.hospital_code}
                        onSaved={(code) => handleCodeSaved(hospital.hospital_id, code)}
                      />
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <StatusPill status={hospital.status} />
                        {hospital.plan ? <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[8px] font-black text-indigo-700 ring-1 ring-indigo-100">{hospital.plan}</span> : <span className="text-[8px] font-bold text-slate-400">No plan</span>}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-1.5 text-[9px]">
                    <div className="rounded-lg bg-slate-50 px-2 py-1.5 text-slate-600"><span className="flex items-center gap-1 font-bold text-slate-400"><MapPin className="h-2.5 w-2.5" /> Location</span><span className="mt-0.5 block truncate font-black text-slate-700">{hospital.city || '—'}{hospital.state ? `, ${hospital.state}` : ''}</span></div>
                    <div className="rounded-lg bg-slate-50 px-2 py-1.5 text-slate-600"><span className="flex items-center gap-1 font-bold text-slate-400"><Users className="h-2.5 w-2.5" /> Members</span><span className="mt-0.5 block font-black text-slate-700">{hospital.members}</span></div>
                  </div>

                  <div className="mt-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2 py-1.5">
                    <p className="mb-1 flex items-center gap-1 text-[8px] font-black uppercase tracking-wide text-slate-400">
                      <Boxes className="h-2.5 w-2.5" /> Modules
                    </p>
                    <EnabledModuleIcons modules={hospital.modules} onManage={() => setModuleHospital(hospital)} />
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <div className="flex items-center gap-1.5 text-[9px] text-slate-400">
                      {hospital.hasSuperAdmin ? <span className="inline-flex items-center gap-1 font-black text-emerald-600"><CheckCircle2 className="h-2.5 w-2.5" /> Super admin</span> : <span className="font-semibold">No super admin</span>}
                      <span className="text-slate-300">·</span>
                      <span className="inline-flex items-center gap-1"><CalendarDays className="h-2.5 w-2.5" /> {new Date(hospital.created_at).toLocaleDateString('en-IN')}</span>
                    </div>
                    <Link href={`/saas-admin/hospitals/${hospital.hospital_id}`} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[9px] font-black text-white transition hover:bg-indigo-600">Open <ArrowRight className="h-2.5 w-2.5" /></Link>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gradient-to-r from-slate-50 via-slate-50 to-indigo-50/40 text-[9px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-black">Hospital</th>
                <th className="px-3 py-3 font-black">Hospital ID</th>
                <th className="px-3 py-3 font-black">Status</th>
                <th className="px-3 py-3 font-black">Plan</th>
                <th className="px-3 py-3 font-black">Modules</th>
                <th className="px-3 py-3 font-black">Members</th>
                <th className="px-3 py-3 font-black">Super admin</th>
                <th className="px-3 py-3 font-black">Created</th>
                <th className="px-4 py-3 text-right font-black">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((hospital) => (
                <tr key={hospital.hospital_id} className="group transition-colors hover:bg-indigo-50/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      {hospital.logo ? <img src={hospital.logo} alt={hospital.hospital_name} className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-slate-200" /> : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-[10px] font-black text-white shadow-sm">{initialsOf(hospital.hospital_name)}</span>}
                      <div className="min-w-0">
                        <Link href={`/saas-admin/hospitals/${hospital.hospital_id}`} className="font-black text-slate-900 hover:text-indigo-600">{hospital.hospital_name}</Link>
                        {hospital.viaPublic ? <span className="ml-1.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-[8px] font-black text-violet-700">public</span> : null}
                        <p className="mt-0.5 text-[10px] text-slate-500">{hospital.slug} · {hospital.city || '—'}{hospital.state ? `, ${hospital.state}` : ''}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <HospitalCodeEditor
                      hospitalId={hospital.hospital_id}
                      code={hospital.hospital_code}
                      compact
                      onSaved={(code) => handleCodeSaved(hospital.hospital_id, code)}
                    />
                  </td>
                  <td className="px-3 py-3"><StatusPill status={hospital.status} /></td>
                  <td className="px-3 py-3">{hospital.plan ? <span className="inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[9px] font-black text-indigo-700 ring-1 ring-indigo-100">{hospital.plan}</span> : <span className="text-[10px] text-slate-400">No plan</span>}</td>
                  <td className="px-3 py-3"><EnabledModuleIcons modules={hospital.modules} limit={4} onManage={() => setModuleHospital(hospital)} compact /></td>
                  <td className="px-3 py-3"><span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-600"><Users className="h-2.5 w-2.5" /> {hospital.members}</span></td>
                  <td className="px-3 py-3">{hospital.hasSuperAdmin ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-black text-emerald-700 ring-1 ring-emerald-100"><ShieldCheck className="h-2.5 w-2.5" /> Yes</span> : <span className="text-[10px] font-semibold text-slate-400">None</span>}</td>
                  <td className="px-3 py-3 text-[10px] text-slate-500">{new Date(hospital.created_at).toLocaleDateString('en-IN')}</td>
                  <td className="px-4 py-3 text-right"><Link href={`/saas-admin/hospitals/${hospital.hospital_id}`} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[9px] font-black text-white transition hover:bg-indigo-600">Open <ArrowRight className="h-2.5 w-2.5" /></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {moduleHospital ? (
        <HospitalModulesModal
          hospital={{
            hospital_id: moduleHospital.hospital_id,
            hospital_name: moduleHospital.hospital_name,
            modules: moduleHospital.modules,
          }}
          onClose={() => setModuleHospital(null)}
        />
      ) : null}
    </section>
  )
}
