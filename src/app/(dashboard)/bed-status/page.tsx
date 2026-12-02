'use client'

import { useEffect, useMemo, useState } from 'react'
import { BedDouble, CheckCircle2, ChevronRight, RefreshCw, Sparkles, XCircle, Search, ArrowUpDown, RotateCcw, Building2, SlidersHorizontal, X } from 'lucide-react'

type DeptSummary = { DepartmentId: number; Department: string | null; total: number; occupied: number; vacant: number }
type Bed = {
  BedId: number
  Bed: string | null
  ShortName: string | null
  Vacant: string | null
  TotalCh: number | null
  CurrentAdmitionId: string | null
  CurrentPatient: string | null
  CurrentAdmitionNo: string | null
  CurrentAdmitionDate: string | null
  CurrentPhone: string | null
  BookingCount: number | null
  TotalFlow: number | null
}

type SortField = 'Bed' | 'Status' | 'BookingCount' | 'TotalFlow'

const AVATAR_GRADIENTS = [
  'from-indigo-500 to-violet-600',
  'from-sky-500 to-cyan-500',
  'from-emerald-500 to-teal-600',
  'from-violet-500 to-fuchsia-600',
  'from-blue-500 to-indigo-600',
  'from-cyan-500 to-blue-600',
  'from-teal-500 to-green-600',
  'from-purple-500 to-pink-600',
]

function initialsOf(name: string | null | undefined) {
  const clean = String(name || '').trim()
  if (!clean) return '–'
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const filterCls =
  'w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm outline-none transition-all placeholder:font-normal placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100'
const filterLabel = 'mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400'

export default function BedStatusPage() {
  const [summaries, setSummaries] = useState<DeptSummary[]>([])
  const [selectedDept, setSelectedDept] = useState('')
  const [selectedName, setSelectedName] = useState('')
  const [beds, setBeds] = useState<Bed[]>([])
  const [loading, setLoading] = useState(false)

  const [statusFilter, setStatusFilter] = useState('All')
  const [bedSearch, setBedSearch] = useState('')
  const [patientSearch, setPatientSearch] = useState('')
  const [admissionSearch, setAdmissionSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [minBooking, setMinBooking] = useState('')
  const [maxBooking, setMaxBooking] = useState('')
  const [sortBy, setSortBy] = useState<SortField>('Bed')
  const [sortDir, setSortDir] = useState<'asc'|'desc'>('asc')
  const [globalSearch, setGlobalSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)

  useEffect(() => {
    fetch('/api/bed-status/summary').then(r=>r.json()).then(r=> setSummaries(r.data || [])).catch(()=>{})
  }, [])
  // Green page scrollbar while this screen is mounted (removed on leave).
  useEffect(() => {
    document.documentElement.classList.add('bs-green-scroll')
    return () => document.documentElement.classList.remove('bs-green-scroll')
  }, [])

  const occupiedAll = useMemo(()=> summaries.reduce((s,d)=> s + d.occupied, 0), [summaries])
  const vacantAll = useMemo(()=> summaries.reduce((s,d)=> s + d.vacant, 0), [summaries])
  const totalAll = useMemo(()=> summaries.reduce((s,d)=> s + d.total, 0), [summaries])
  const occRate = useMemo(()=> totalAll ? Math.round((occupiedAll / totalAll) * 100) : 0, [occupiedAll, totalAll])

  const loadBeds = (dept: string) => {
    if (!dept) { setBeds([]); return }
    setLoading(true)
    fetch(`/api/bed-status/beds?DepartmentId=${dept}`)
      .then(r=>r.json())
      .then(r=> setBeds(Array.isArray(r.data) ? r.data : []))
      .catch(()=> setBeds([]))
      .finally(()=> setLoading(false))
  }

  const selectDept = (id: number, name: string) => {
    const dept = String(id)
    setSelectedDept(dept)
    setSelectedName(name)
    setStatusFilter('All'); setBedSearch(''); setPatientSearch(''); setAdmissionSearch('')
    setDateFrom(''); setDateTo(''); setMinBooking(''); setMaxBooking('')
    setSortBy('Bed'); setSortDir('asc'); setGlobalSearch('')
    loadBeds(dept)
  }

  const filtered = beds
    .filter(b => {
      if (!globalSearch) return true
      const s = globalSearch.toLowerCase()
      return (b.Bed||'').toLowerCase().includes(s) ||
        (b.ShortName||'').toLowerCase().includes(s) ||
        (b.CurrentPatient||'').toLowerCase().includes(s) ||
        (b.CurrentAdmitionNo||'').toLowerCase().includes(s) ||
        (b.CurrentPhone||'').toLowerCase().includes(s)
    })
    .filter(b => {
      if (statusFilter === 'Occupied') return !!b.CurrentAdmitionId
      if (statusFilter === 'Vacant') return !b.CurrentAdmitionId
      return true
    })
    .filter(b => !bedSearch || (b.Bed||'').toLowerCase().includes(bedSearch.toLowerCase()))
    .filter(b => !patientSearch || (b.CurrentPatient||'').toLowerCase().includes(patientSearch.toLowerCase()))
    .filter(b => !admissionSearch || (b.CurrentAdmitionNo||'').toLowerCase().includes(admissionSearch.toLowerCase()))
    .filter(b => {
      if (!dateFrom && !dateTo) return true
      if (!b.CurrentAdmitionDate) return false
      const d = new Date(b.CurrentAdmitionDate)
      if (dateFrom && d < new Date(dateFrom)) return false
      if (dateTo && d > new Date(dateTo + 'T23:59:59')) return false
      return true
    })
    .filter(b => {
      if (minBooking !== '' && (b.BookingCount||0) < Number(minBooking)) return false
      if (maxBooking !== '' && (b.BookingCount||0) > Number(maxBooking)) return false
      return true
    })
    .sort((a, b) => {
      let va: number | string, vb: number | string
      switch (sortBy) {
        case 'Status': va = a.CurrentAdmitionId ? 1 : 0; vb = b.CurrentAdmitionId ? 1 : 0; break
        case 'BookingCount': va = a.BookingCount||0; vb = b.BookingCount||0; break
        case 'TotalFlow': va = Number(a.TotalFlow)||0; vb = Number(b.TotalFlow)||0; break
        default: va = (a.Bed||'').toLowerCase(); vb = (b.Bed||'').toLowerCase()
      }
      if (va < vb) return sortDir === 'asc' ? -1 : 1
      if (va > vb) return sortDir === 'asc' ? 1 : -1
      return 0
    })

  const totalBookings = filtered.reduce((s, b) => s + (b.BookingCount || 0), 0)
  const totalFlow = filtered.reduce((s, b) => s + (Number(b.TotalFlow) || 0), 0)

  const clearFilters = () => {
    setStatusFilter('All'); setBedSearch(''); setPatientSearch(''); setAdmissionSearch('')
    setDateFrom(''); setDateTo(''); setMinBooking(''); setMaxBooking('')
    setSortBy('Bed'); setSortDir('asc')
  }

  const activeFilterCount = useMemo(() => {
    let n = 0
    if (statusFilter !== 'All') n += 1
    if (bedSearch.trim()) n += 1
    if (patientSearch.trim()) n += 1
    if (admissionSearch.trim()) n += 1
    if (dateFrom) n += 1
    if (dateTo) n += 1
    if (minBooking !== '') n += 1
    if (maxBooking !== '') n += 1
    if (sortBy !== 'Bed' || sortDir !== 'asc') n += 1
    return n
  }, [statusFilter, bedSearch, patientSearch, admissionSearch, dateFrom, dateTo, minBooking, maxBooking, sortBy, sortDir])

  const fmtDate = (v: string | null) => v ? new Date(v).toLocaleDateString('en-IN') : '-'

  return (
    <div className="space-y-5" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-indigo-600/50" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-fuchsia-500/30" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-cyan-400/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 shadow-lg shadow-indigo-500/40">
                <BedDouble className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 ring-4 ring-[#070a16]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" /> Live occupancy
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Bed Status{' '}
                <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-fuchsia-300 bg-clip-text text-transparent">
                  and Occupancy
                </span>
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                {selectedDept
                  ? `${selectedName} selected · ${filtered.length} beds shown`
                  : 'Tap a department card to see live occupancy'}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-2.5 xl:w-auto">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] px-2.5 py-2 backdrop-blur">
                <span className="text-sm font-black tabular-nums">{totalAll}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Beds</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] px-2.5 py-2 backdrop-blur">
                <span className="text-sm font-black tabular-nums text-red-300">{occupiedAll}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Occ</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] px-2.5 py-2 backdrop-blur">
                <span className="text-sm font-black tabular-nums text-emerald-300">{vacantAll}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Vac</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-2xl border border-indigo-400/25 bg-indigo-400/10 px-2.5 py-2 backdrop-blur">
                <span className="text-sm font-black tabular-nums text-indigo-200">{occRate}%</span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-200/60">Occ</span>
              </div>
              {searchOpen ? (
                <div className="fade-in relative min-w-[200px] flex-1 sm:min-w-[240px]">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    autoFocus
                    className="h-10 w-full rounded-2xl border border-indigo-300/60 bg-white/[0.1] pl-10 pr-8 text-[13px] font-medium text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:ring-4 focus:ring-indigo-400/20"
                    placeholder="Search bed, patient, adm no, phone…"
                    value={globalSearch}
                    onChange={e => setGlobalSearch(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Escape') { setGlobalSearch(''); setSearchOpen(false) } }}
                  />
                  <button
                    onClick={() => { setGlobalSearch(''); setSearchOpen(false) }}
                    title="Close search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-1 py-0.5 text-xs font-bold text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setSearchOpen(true)}
                  title="Search beds"
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl shadow-lg backdrop-blur transition-all hover:scale-105 active:scale-95 ${
                    globalSearch
                      ? 'bg-gradient-to-br from-indigo-400 to-violet-500 text-white shadow-indigo-500/40 ring-2 ring-white/40'
                      : 'border border-white/15 bg-white/[0.07] text-slate-300 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  <Search className="h-4 w-4" />
                </button>
              )}
              {selectedDept && (
                <button
                  onClick={() => loadBeds(selectedDept)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-white px-4 text-xs font-black text-indigo-700 shadow-lg transition-all hover:bg-indigo-50 active:scale-[0.98]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              )}
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-400 via-amber-300 to-emerald-400 transition-all duration-700"
                style={{ width: `${occRate}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ── Department cards ── */}
      <div>
        <div className="mb-2.5 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-500" />
          <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">Select Department</h2>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7">
          {summaries.map((d) => {
            const active = selectedDept === String(d.DepartmentId)
            const full = d.occupied > 0 && d.vacant === 0
            const pct = d.total > 0 ? Math.round((d.occupied / d.total) * 100) : 0
            return (
              <button
                key={d.DepartmentId}
                onClick={() => selectDept(d.DepartmentId, d.Department || '')}
                title={d.Department || ''}
                className={`group relative overflow-hidden rounded-2xl border bg-white p-3 text-left transition-all duration-200 hover:-translate-y-0.5 ${
                  active
                    ? 'border-indigo-400 shadow-[0_16px_40px_-16px_rgba(99,102,241,0.55)] ring-2 ring-indigo-200'
                    : 'border-slate-100 shadow-sm hover:border-indigo-200 hover:shadow-[0_14px_36px_-18px_rgba(99,102,241,0.45)]'
                }`}
              >
                {active && (
                  <div aria-hidden className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-indigo-400/20 blur-2xl" />
                )}
                <span className="relative flex items-center gap-2">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-[11px] font-black text-white shadow-md ${active ? 'from-indigo-600 to-violet-600 shadow-indigo-500/30' : AVATAR_GRADIENTS[d.DepartmentId % AVATAR_GRADIENTS.length]}`}>
                    {initialsOf(d.Department)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-black text-slate-800">{d.Department}</span>
                    <span className="mt-0.5 flex items-center gap-1 text-[10px] font-bold tabular-nums">
                      <span className="text-red-500">{d.occupied} occ</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-emerald-600">{d.vacant} vac</span>
                    </span>
                  </span>
                  {active
                    ? <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-500" />
                    : full
                      ? <span className="shrink-0 rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-black text-red-600">FULL</span>
                      : <span className={`h-2 w-2 shrink-0 rounded-full ${d.vacant > 0 ? 'bg-emerald-400' : 'bg-slate-300'}`} />}
                </span>
                <span className="relative mt-2 flex items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <span
                      className={`block h-full rounded-full transition-all duration-500 ${full ? 'bg-gradient-to-r from-rose-500 to-red-500' : pct > 70 ? 'bg-gradient-to-r from-amber-400 to-orange-500' : 'bg-gradient-to-r from-indigo-500 to-violet-500'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                  <span className="text-[10px] font-black tabular-nums text-slate-400">{d.total}</span>
                </span>
              </button>
            )
          })}
          {summaries.length === 0 && (
            <div className="col-span-full grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex animate-pulse items-center gap-2 rounded-2xl border border-white bg-white p-3">
                  <div className="h-9 w-9 rounded-xl bg-slate-200" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-2.5 w-3/4 rounded bg-slate-200" />
                    <div className="h-2 w-1/2 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {selectedDept && (
        <>
          {/* ── Floating filter FAB ── */}
          <button
            onClick={() => setFilterOpen(true)}
            title="Open filters"
            className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-xl shadow-indigo-500/40 transition-all hover:scale-105 hover:brightness-110 active:scale-95"
          >
            <SlidersHorizontal className="h-6 w-6" />
            {activeFilterCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-red-500 px-1 text-[11px] font-black text-white shadow-md ring-2 ring-white tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* ── Table ── */}
          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex animate-pulse items-center gap-3 rounded-2xl border border-white bg-white p-4">
                  <div className="h-9 w-9 rounded-xl bg-slate-200" />
                  <div className="h-3 flex-1 rounded bg-slate-100" />
                  <div className="h-6 w-20 rounded-full bg-slate-200" />
                </div>
              ))}
            </div>
          ) : beds.length > 0 ? (
            <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
              <div className="scroll-green max-h-[60vh] overflow-auto">
                <table className="w-full min-w-[980px] text-left text-[13px]">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-gradient-to-r from-emerald-950 via-green-900 to-emerald-950 text-[10px] uppercase tracking-[0.14em] text-white shadow-[0_2px_0_0_rgba(52,211,153,0.55)]">
                      <th className="px-4 py-3.5 font-black">#</th>
                      <th className="px-4 py-3.5 font-black">Bed</th>
                      <th className="px-4 py-3.5 font-black">Status</th>
                      <th className="px-4 py-3.5 font-black">Current Patient</th>
                      <th className="px-4 py-3.5 font-black">Admission No</th>
                      <th className="px-4 py-3.5 font-black">Admission Date</th>
                      <th className="px-4 py-3.5 font-black">Phone</th>
                      <th className="px-4 py-3.5 text-center font-black">Bookings</th>
                      <th className="px-4 py-3.5 text-right font-black">Total Flow</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((b, i) => {
                      const isOccupied = !!b.CurrentAdmitionId
                      return (
                        <tr
                          key={`${b.BedId}-${i}`}
                          className={`group border-b border-slate-50 transition-colors last:border-0 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'} ${isOccupied ? 'bg-amber-50/50 hover:bg-amber-50' : 'hover:bg-indigo-50/60'}`}
                        >
                          <td className="px-4 py-2.5">
                            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-slate-100 px-1.5 text-[10px] font-black tabular-nums text-slate-500">
                              {i + 1}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="flex items-center gap-2">
                              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-md ${isOccupied ? 'bg-gradient-to-br from-rose-400 to-red-500 shadow-red-500/25' : 'bg-gradient-to-br from-emerald-400 to-teal-600 shadow-emerald-500/25'}`}>
                                <BedDouble className="h-3.5 w-3.5" />
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate font-mono text-[12px] font-black text-slate-900">{b.Bed}</span>
                                <span className="block truncate text-[10px] font-semibold text-slate-400">{b.ShortName || '—'}</span>
                              </span>
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            {isOccupied
                              ? <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-rose-500 to-red-500 px-2.5 py-1 text-[10px] font-black text-white shadow-md shadow-red-500/25"><XCircle className="h-3 w-3" />Occupied</span>
                              : <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 py-1 text-[10px] font-black text-white shadow-md shadow-emerald-500/25"><CheckCircle2 className="h-3 w-3" />Vacant</span>}
                          </td>
                          <td className="px-4 py-2.5 font-bold text-slate-800">{b.CurrentPatient || <span className="font-medium text-slate-300">—</span>}</td>
                          <td className="px-4 py-2.5">
                            {b.CurrentAdmitionNo
                              ? <span className="rounded-lg bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-indigo-700 ring-1 ring-indigo-100">{b.CurrentAdmitionNo}</span>
                              : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="px-4 py-2.5 font-semibold tabular-nums text-slate-500">{fmtDate(b.CurrentAdmitionDate)}</td>
                          <td className="px-4 py-2.5 font-mono text-[11px] font-semibold tabular-nums text-slate-500">{b.CurrentPhone || '—'}</td>
                          <td className="px-4 py-2.5 text-center">
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-black tabular-nums text-indigo-700">
                              {b.BookingCount || 0}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-black tabular-nums text-emerald-700">
                            ₹{(Number(b.TotalFlow) || 0).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot className="sticky bottom-0">
                    <tr className="bg-gradient-to-r from-emerald-950 via-green-900 to-emerald-950 text-white shadow-[0_-2px_0_0_rgba(52,211,153,0.55)]">
                      <td colSpan={7} className="px-4 py-3 text-right text-[11px] font-black uppercase tracking-[0.14em] text-emerald-100/80">
                        Grand Total
                      </td>
                      <td className="px-4 py-3 text-center text-sm font-black tabular-nums text-teal-200">{totalBookings}</td>
                      <td className="px-4 py-3 text-right text-sm font-black tabular-nums text-emerald-300">
                        ₹{totalFlow.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
              <BedDouble className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-600">No beds found for this department.</p>
              <p className="mt-0.5 text-xs text-slate-400">Try clearing the filters.</p>
            </div>
          )}

          {/* ── Filter popup ── */}
          {filterOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div className="fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setFilterOpen(false)} />
              <div className="rise-in relative w-full max-w-2xl overflow-hidden rounded-3xl bg-white shadow-2xl">
                <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-4 text-white">
                  <div aria-hidden className="pointer-events-none absolute inset-0">
                    <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-indigo-500/30 blur-3xl" />
                  </div>
                  <div className="relative flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 shadow-lg shadow-indigo-500/30">
                        <SlidersHorizontal className="h-5 w-5" />
                      </span>
                      <div>
                        <h3 className="text-base font-black tracking-tight">Table Filters</h3>
                        <p className="flex items-center gap-1.5 text-[11px] text-slate-300">
                          <Building2 className="h-3 w-3" /> {selectedName} · {filtered.length} shown
                          {activeFilterCount > 0 && (
                            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-black tabular-nums">
                              {activeFilterCount} active
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => setFilterOpen(false)}
                      aria-label="Close filters"
                      className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                <div className="theme-scroll max-h-[62vh] overflow-y-auto p-5">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div>
                      <label className={filterLabel}>Status</label>
                      <select className={`${filterCls} cursor-pointer`} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                        <option>All</option><option>Occupied</option><option>Vacant</option>
                      </select>
                    </div>
                    <div>
                      <label className={filterLabel}>Bed</label>
                      <input className={filterCls} placeholder="Search bed…" value={bedSearch} onChange={e => setBedSearch(e.target.value)} />
                    </div>
                    <div>
                      <label className={filterLabel}>Patient</label>
                      <input className={filterCls} placeholder="Search patient…" value={patientSearch} onChange={e => setPatientSearch(e.target.value)} />
                    </div>
                    <div>
                      <label className={filterLabel}>Admission No</label>
                      <input className={filterCls} placeholder="Search adm no…" value={admissionSearch} onChange={e => setAdmissionSearch(e.target.value)} />
                    </div>
                    <div>
                      <label className={filterLabel}>Date From</label>
                      <input type="date" className={`${filterCls} tabular-nums`} value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
                    </div>
                    <div>
                      <label className={filterLabel}>Date To</label>
                      <input type="date" className={`${filterCls} tabular-nums`} value={dateTo} onChange={e => setDateTo(e.target.value)} />
                    </div>
                    <div>
                      <label className={filterLabel}>Min Book</label>
                      <input type="number" className={`${filterCls} tabular-nums`} value={minBooking} onChange={e => setMinBooking(e.target.value)} />
                    </div>
                    <div>
                      <label className={filterLabel}>Max Book</label>
                      <input type="number" className={`${filterCls} tabular-nums`} value={maxBooking} onChange={e => setMaxBooking(e.target.value)} />
                    </div>
                  </div>
                  <div className="mt-3">
                    <label className={filterLabel}>Sort By</label>
                    <div className="flex gap-1.5">
                      <select className={`${filterCls} cursor-pointer`} value={sortBy} onChange={e => setSortBy(e.target.value as SortField)}>
                        <option value="Bed">Bed</option><option value="Status">Status</option><option value="BookingCount">Booking Count</option><option value="TotalFlow">Total Flow</option>
                      </select>
                      <button
                        onClick={() => setSortDir(d => d === 'asc' ? 'desc' : 'asc')}
                        title="Toggle sort direction"
                        className="inline-flex items-center gap-1 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-600 shadow-sm transition-all hover:border-indigo-300 hover:text-indigo-600"
                      >
                        <ArrowUpDown className="h-3.5 w-3.5" /> {sortDir === 'asc' ? 'Asc' : 'Desc'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2.5 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
                  <button
                    onClick={clearFilters}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-red-200 bg-white px-4 py-2.5 text-xs font-black text-red-600 transition-all hover:bg-red-500 hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Clear all
                  </button>
                  <button
                    onClick={() => setFilterOpen(false)}
                    className="flex-[2] rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-black text-white shadow-lg transition-all hover:bg-gradient-to-r hover:from-indigo-600 hover:to-violet-600 active:scale-[0.98]"
                  >
                    Show {filtered.length} result{filtered.length === 1 ? '' : 's'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {!selectedDept && (
        <div className="flex items-center justify-center gap-2 rounded-3xl border border-dashed border-indigo-200 bg-indigo-50/50 p-6 text-sm font-bold text-indigo-500">
          <ChevronRight className="h-4 w-4" /> Select a department card above to view its occupancy
        </div>
      )}
    </div>
  )
}
