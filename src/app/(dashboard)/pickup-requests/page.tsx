'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Ambulance,
  ArrowRight,
  BadgeCheck,
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Truck,
  UserRound,
  X,
} from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type PickupRequest = {
  id: number
  ambulance_id: number | null
  patient_id: number | null
  name: string
  phone: string
  pickupArea: string
  pickupLandmark: string | null
  destinationArea: string
  destinationLandmark: string | null
  status: string | null
  ambulance_name: string | null
  patient_name: string | null
}

type AmbulanceRow = { id: number; name: string }
type PatientOption = {
  id: string
  name: string
  phone: string
  source: 'app' | 'opd' | 'ipd' | 'diagnostic'
  sourceLabel: string
  uhid: string | null
  patientId: number | null
}

const EMPTY_FORM = {
  ambulance_id: '',
  patient_id: '',
  name: '',
  phone: '',
  pickupArea: '',
  pickupLandmark: '',
  destinationArea: '',
  destinationLandmark: '',
  status: 'pending',
}

type StatusKey = 'pending' | 'confirmed' | 'completed' | 'cancelled'

const STATUS_META: Record<StatusKey, { label: string; pill: string; dot: string; icon: string; chipActive: string }> = {
  pending: {
    label: 'Pending',
    pill: 'border-amber-300 bg-amber-50 text-amber-700',
    dot: 'bg-amber-500',
    icon: 'text-amber-300',
    chipActive: 'border-amber-400/70 bg-amber-400/15 shadow-lg shadow-amber-500/20',
  },
  confirmed: {
    label: 'Confirmed',
    pill: 'border-sky-300 bg-sky-50 text-sky-700',
    dot: 'bg-sky-500',
    icon: 'text-sky-300',
    chipActive: 'border-sky-400/70 bg-sky-400/15 shadow-lg shadow-sky-500/20',
  },
  completed: {
    label: 'Completed',
    pill: 'border-emerald-300 bg-emerald-50 text-emerald-700',
    dot: 'bg-emerald-500',
    icon: 'text-emerald-300',
    chipActive: 'border-emerald-400/70 bg-emerald-400/15 shadow-lg shadow-emerald-500/20',
  },
  cancelled: {
    label: 'Cancelled',
    pill: 'border-red-300 bg-red-50 text-red-600',
    dot: 'bg-red-500',
    icon: 'text-red-300',
    chipActive: 'border-red-400/70 bg-red-400/15 shadow-lg shadow-red-500/20',
  },
}

const STATUS_ICON: Record<StatusKey, typeof Clock> = {
  pending: Clock,
  confirmed: CheckCircle2,
  completed: BadgeCheck,
  cancelled: Ban,
}

function normStatus(s: string | null | undefined): StatusKey {
  const v = (s ?? 'pending').toLowerCase()
  return (['pending', 'confirmed', 'completed', 'cancelled'] as const).includes(v as StatusKey)
    ? (v as StatusKey)
    : 'pending'
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function PickupRequestsPage() {
  const [rows, setRows] = useState<PickupRequest[]>([])
  const [ambulances, setAmbulances] = useState<AmbulanceRow[]>([])
  const [patients, setPatients] = useState<PatientOption[]>([])
  const [patientQuery, setPatientQuery] = useState('')
  const [patientPicked, setPatientPicked] = useState(false)
  const patientTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | StatusKey>('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<PickupRequest | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async (from?: string, to?: string) => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (from && to) {
        params.set('fromDate', from)
        params.set('toDate', to)
      }
      const q = params.toString()
      const [r, a] = await Promise.all([
        fetch(`/api/pickup-requests${q ? `?${q}` : ''}`, { cache: 'no-store' }).then((x) => x.json()),
        fetch('/api/ambulances', { cache: 'no-store' }).then((x) => x.json()),
      ])
      if (!r.success) throw new Error(r.message ?? 'Failed to load pickup requests')
      setRows((r.pickupRequests ?? []) as PickupRequest[])
      if (a.success) setAmbulances((a.ambulances ?? []) as AmbulanceRow[])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load pickup requests')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const counts = useMemo(() => {
    const c: Record<StatusKey, number> = { pending: 0, confirmed: 0, completed: 0, cancelled: 0 }
    for (const r of rows) c[normStatus(r.status)] += 1
    return c
  }, [rows])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (statusFilter !== 'all' && normStatus(r.status) !== statusFilter) return false
      if (!q) return true
      return [r.name, r.phone, r.pickupArea, r.destinationArea, r.ambulance_name ?? '', r.patient_name ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [rows, search, statusFilter])

  const applyFilter = () => {
    if ((fromDate && !toDate) || (!fromDate && toDate)) {
      setError('Select both From and To dates, or clear them')
      return
    }
    void load(fromDate || undefined, toDate || undefined)
  }

  const clearFilter = () => {
    setFromDate('')
    setToDate('')
    setStatusFilter('all')
    void load()
  }

  const searchPatients = useCallback(async (q: string) => {
    try {
      const r = await fetch(`/api/v1/ambulance/patients/search?limit=8&q=${encodeURIComponent(q)}`, {
        cache: 'no-store',
      }).then((x) => x.json())
      if (r.success) setPatients((r.patients ?? []) as PatientOption[])
    } catch {
      /* keep previous */
    }
  }, [])

  const schedulePatientSearch = (q: string) => {
    if (patientTimer.current) clearTimeout(patientTimer.current)
    patientTimer.current = setTimeout(() => void searchPatients(q), 300)
  }

  const pickPatient = (p: PatientOption) => {
    setPatientPicked(true)
    setPatientQuery(p.name)
    setForm((f) => ({ ...f, patient_id: p.patientId ? String(p.patientId) : '', name: p.name, phone: p.phone }))
  }

  const openAdd = () => {
    setEditItem(null)
    setForm(EMPTY_FORM)
    setPatientQuery('')
    setPatientPicked(false)
    setModalOpen(true)
    void searchPatients('')
  }

  const openEdit = (r: PickupRequest) => {
    setEditItem(r)
    setForm({
      ambulance_id: r.ambulance_id === null ? '' : String(r.ambulance_id),
      patient_id: r.patient_id === null ? '' : String(r.patient_id),
      name: r.name,
      phone: r.phone,
      pickupArea: r.pickupArea,
      pickupLandmark: r.pickupLandmark ?? '',
      destinationArea: r.destinationArea,
      destinationLandmark: r.destinationLandmark ?? '',
      status: normStatus(r.status),
    })
    setPatientQuery(r.patient_name || r.name)
    setPatientPicked(Boolean(r.patient_id || r.patient_name))
    setModalOpen(true)
    void searchPatients('')
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const payload = {
        ambulance_id: form.ambulance_id ? Number(form.ambulance_id) : null,
        patient_id: form.patient_id ? Number(form.patient_id) : null,
        name: form.name.trim(),
        phone: form.phone.trim(),
        pickupArea: form.pickupArea.trim(),
        pickupLandmark: form.pickupLandmark.trim(),
        destinationArea: form.destinationArea.trim(),
        destinationLandmark: form.destinationLandmark.trim(),
        status: form.status,
      }
      const url = editItem ? `/api/pickup-requests/${editItem.id}` : '/api/pickup-requests'
      const r = await fetch(url, {
        method: editItem ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message ?? 'Failed to save')
      setNotice('Saved successfully')
      setModalOpen(false)
      await load(fromDate || undefined, toDate || undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (r: PickupRequest) => {
    if (!(await swalConfirm('Delete this pickup request?'))) return
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(`/api/pickup-requests/${r.id}`, { method: 'DELETE' }).then((x) => x.json())
      if (!res.success) throw new Error(res.message ?? 'Delete failed')
      setNotice('Deleted')
      await load(fromDate || undefined, toDate || undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  return (
    <div className="space-y-5" style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}>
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

      {/* Hero header */}
      <div className="relative overflow-hidden rounded-3xl bg-[#140607] p-6 text-white shadow-xl shadow-rose-950/30 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-rose-600/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-amber-500/30" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-rose-400/70 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-center gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 via-red-500 to-orange-400 shadow-lg shadow-rose-500/40">
              <Ambulance className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-rose-300">Booking App</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">
                Ambulance{' '}
                <span className="bg-gradient-to-r from-rose-300 via-orange-300 to-amber-300 bg-clip-text text-transparent">
                  Booking Requests
                </span>
              </h1>
              <p className="mt-1 text-[13px] text-slate-300">
                {loading ? 'Syncing…' : `${rows.length} request(s) · ${counts.pending} pending`}
              </p>
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-stretch gap-2">
            {(Object.keys(STATUS_META) as StatusKey[]).map((key) => {
              const meta = STATUS_META[key]
              const Icon = STATUS_ICON[key]
              const isActive = statusFilter === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(isActive ? 'all' : key)}
                  title={`Show only ${meta.label} requests`}
                  className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-left backdrop-blur transition-all active:scale-[0.98] ${
                    isActive
                      ? meta.chipActive
                      : 'border-white/10 bg-white/[0.06] hover:bg-white/[0.10]'
                  }`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] ${meta.icon}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block text-lg leading-none font-black tabular-nums text-white">
                      {loading ? '…' : counts[key].toLocaleString('en-IN')}
                    </span>
                    <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">
                      {meta.label}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, area, ambulance…"
              className="w-full rounded-xl border border-white/10 bg-white/[0.06] py-2 pl-10 pr-3 text-[13px] font-medium text-white shadow-sm outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/20"
            />
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur transition focus-within:border-rose-400 focus-within:ring-4 focus-within:ring-rose-500/20">
            <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="text-[11px] font-black uppercase text-slate-400">From</span>
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-transparent text-[12px] font-bold text-white outline-none [color-scheme:dark]"
            />
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur transition focus-within:border-rose-400 focus-within:ring-4 focus-within:ring-rose-500/20">
            <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="text-[11px] font-black uppercase text-slate-400">To</span>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-transparent text-[12px] font-bold text-white outline-none [color-scheme:dark]"
            />
          </label>
          <button
            type="button"
            onClick={applyFilter}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.08] px-3.5 py-2 text-xs font-black text-white ring-1 ring-inset ring-white/20 transition-all hover:bg-white/[0.16] active:scale-[0.97]"
          >
            <Search className="h-3.5 w-3.5" /> Search
          </button>
          <button
            type="button"
            onClick={clearFilter}
            className="rounded-xl border border-white/20 bg-transparent px-3.5 py-2 text-xs font-bold text-slate-200 transition-colors hover:bg-white/10"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 px-4 py-2 text-xs font-black text-white shadow-lg shadow-rose-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Plus className="h-4 w-4" /> New Request
          </button>
        </div>
      </div>

      {/* Requests table */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-100" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-14 text-center">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-rose-500 to-orange-400 text-white shadow-lg shadow-rose-500/30">
                <Truck className="h-8 w-8" />
              </span>
              <p className="mt-3 text-sm font-black text-slate-800">No requests found</p>
              <p className="mt-0.5 text-xs text-slate-400">
                {statusFilter !== 'all' ? `No ${STATUS_META[statusFilter].label.toLowerCase()} requests — try another status or ` : 'Try a different filter, or '}
                <button type="button" onClick={openAdd} className="font-bold text-rose-600 hover:underline">
                  create a new request
                </button>
                .
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[980px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] uppercase tracking-[0.14em] text-slate-400">
                  <th className="px-5 py-3.5 font-black">No</th>
                  <th className="px-4 py-3.5 font-black">Ambulance</th>
                  <th className="px-4 py-3.5 font-black">Patient</th>
                  <th className="px-4 py-3.5 font-black">Route</th>
                  <th className="px-4 py-3.5 font-black">Status</th>
                  <th className="px-4 py-3.5 text-center font-black">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, i) => {
                  const st = normStatus(r.status)
                  const meta = STATUS_META[st]
                  return (
                    <tr key={r.id} className="group border-b border-slate-50 transition-colors last:border-0 hover:bg-rose-50/50">
                      <td className="px-5 py-3.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-xs font-black tabular-nums text-slate-500 transition-colors group-hover:bg-rose-100 group-hover:text-rose-700">
                          {i + 1}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-2 rounded-xl bg-slate-800/[0.04] px-2.5 py-1.5 font-bold whitespace-nowrap text-slate-800 ring-1 ring-inset ring-slate-900/5">
                          <Ambulance className="h-4 w-4 text-rose-500" />
                          {r.ambulance_name ?? (r.ambulance_id === null ? 'Unassigned' : `#${r.ambulance_id}`)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 via-red-500 to-orange-400 text-[11px] font-black text-white shadow-md">
                            {initialsOf(r.patient_name || r.name)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-slate-900">{r.patient_name || r.name}</span>
                            <span className="flex items-center gap-1 text-xs text-slate-400">
                              <Phone className="h-3 w-3" />
                              <span className="font-mono">{r.phone}</span>
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="flex min-w-0 items-start gap-1.5">
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1 font-bold text-slate-800">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                              <span className="truncate">{r.pickupArea}</span>
                            </span>
                            {r.pickupLandmark ? (
                              <span className="block truncate pl-5 text-[11px] text-slate-400">{r.pickupLandmark}</span>
                            ) : null}
                          </span>
                          <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1 font-bold text-slate-800">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                              <span className="truncate">{r.destinationArea}</span>
                            </span>
                            {r.destinationLandmark ? (
                              <span className="block truncate pl-5 text-[11px] text-slate-400">{r.destinationLandmark}</span>
                            ) : null}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase ${meta.pill}`}>
                          <span className={`relative flex h-1.5 w-1.5`}>
                            {st === 'pending' ? (
                              <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${meta.dot}`} />
                            ) : null}
                            <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                          </span>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openEdit(r)}
                            title="Edit"
                            className="rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => void remove(r)}
                            title="Delete"
                            className="rounded-lg bg-gradient-to-r from-red-500 to-rose-500 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-[13px]">
          <span className="flex items-center gap-1.5 font-semibold text-slate-500">
            <UserRound className="h-4 w-4 text-slate-400" />
            Showing <span className="font-black text-slate-800">{filtered.length}</span> of{' '}
            <span className="font-black text-slate-800">{rows.length}</span> request(s)
            {statusFilter !== 'all' ? (
              <span className="ml-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-black text-rose-700">
                {STATUS_META[statusFilter].label}
                <button type="button" onClick={() => setStatusFilter('all')} className="ml-1 hover:text-rose-900" title="Clear status filter">
                  ✕
                </button>
              </span>
            ) : null}
          </span>
        </div>
      </div>

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <form onSubmit={save} className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-gradient-to-r from-red-500 to-red-600 px-4 py-3 text-white">
              <div>
                <h2 className="text-[13px] font-black">{editItem ? 'Edit Pickup Request' : 'New Emergency Ambulance Request'}</h2>
                <p className="text-[10px] font-medium text-red-100">
                  {editItem ? `Update dispatch details for request #${editItem.id}.` : 'Log a dispatch request and auto-fill registered patient details.'}
                </p>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close" className="rounded-lg p-1.5 transition hover:bg-white/20"><X className="h-4 w-4" /></button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Select Registered Patient (Auto-fills Details)</label>
                  <div className="relative">
                    <div className="flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] shadow-sm">
                      <UserRound className="h-4 w-4 shrink-0 text-slate-400" />
                      <input
                        value={patientQuery}
                        onChange={(e) => {
                          setPatientQuery(e.target.value)
                          setPatientPicked(false)
                          setForm((f) => ({ ...f, patient_id: '' }))
                          schedulePatientSearch(e.target.value)
                        }}
                        placeholder="Search all patients by name, phone or UHID…"
                        className="min-w-0 flex-1 bg-transparent font-semibold text-slate-800 outline-none placeholder:text-slate-400"
                      />
                      {patientPicked ? (
                        <>
                          <BadgeCheck className="h-4 w-4 text-emerald-500" />
                          <button type="button" onClick={() => { setPatientQuery(''); setPatientPicked(false); setForm((f) => ({ ...f, patient_id: '' })) }} className="rounded-full p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Clear selection"><X className="h-3.5 w-3.5" /></button>
                        </>
                      ) : null}
                    </div>
                    {!patientPicked ? (
                      <div className="absolute z-10 mt-1 max-h-44 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                        {patients.length === 0 ? (
                          <p className="px-2 py-2 text-[11px] text-slate-400">No matching patient</p>
                        ) : patients.map((p) => (
                          <button key={p.id} type="button" onClick={() => pickPatient(p)} className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-red-50">
                            <span className="min-w-0">
                              <span className="block truncate font-bold text-slate-800">{p.name}</span>
                              <span className="text-[9.5px] text-slate-500">{p.phone || 'No phone'}{p.uhid ? ` · #${p.uhid}` : ''}</span>
                            </span>
                            <span className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[8.5px] font-black uppercase ${
                              p.source === 'app' ? 'border-sky-200 bg-sky-50 text-sky-700'
                                : p.source === 'opd' ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : p.source === 'ipd' ? 'border-violet-200 bg-violet-50 text-violet-700'
                                    : 'border-amber-200 bg-amber-50 text-amber-700'
                            }`}>{p.sourceLabel}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Caller / Patient Name <span className="text-red-500">*</span></span>
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100} required className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none focus:border-red-400 focus:bg-white focus:ring-2 focus:ring-red-100" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Emergency Mobile Number <span className="text-red-500">*</span></span>
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} maxLength={20} required inputMode="tel" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none focus:border-red-400 focus:bg-white focus:ring-2 focus:ring-red-100" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Ambulance Service Type</span>
                  <select value={form.ambulance_id} onChange={(e) => setForm({ ...form, ambulance_id: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none focus:border-red-400 focus:bg-white">
                    <option value="">Select Vehicle</option>
                    {ambulances.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Initial Status</span>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none focus:border-red-400 focus:bg-white">
                    <option value="pending">Pending Dispatch</option>
                    <option value="confirmed">Confirmed / En Route</option>
                    <option value="completed">Completed / Dropped</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Pickup Location / Area <span className="text-red-500">*</span></span>
                  <input value={form.pickupArea} onChange={(e) => setForm({ ...form, pickupArea: e.target.value })} maxLength={100} required placeholder="e.g. Park Circus 7-point crossing" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none placeholder:text-slate-400 focus:border-red-400 focus:bg-white focus:ring-2 focus:ring-red-100" />
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-600">Destination Hospital <span className="text-red-500">*</span></span>
                  <input value={form.destinationArea} onChange={(e) => setForm({ ...form, destinationArea: e.target.value })} maxLength={100} required placeholder="e.g. Lords Hospital Main Trauma Center" className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11.5px] font-semibold text-slate-800 outline-none focus:border-red-400 focus:bg-white focus:ring-2 focus:ring-red-100" />
                </label>
              </div>
            </div>

            <div className="flex shrink-0 justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-bold text-slate-600 transition hover:bg-slate-100">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-full bg-gradient-to-r from-red-500 to-red-600 px-4 py-2 text-[11px] font-black text-white shadow-sm transition hover:brightness-110 disabled:opacity-50">
                {saving ? 'Saving…' : editItem ? 'Save Changes' : 'Log Pickup Request'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
