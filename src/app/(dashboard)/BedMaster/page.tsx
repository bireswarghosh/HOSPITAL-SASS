'use client'

import { useEffect, useState } from 'react'
import { Search, Plus, PencilLine, BedDouble, Building2, BedSingle, CircleOff, LayoutGrid, Sparkles, X, IndianRupee } from 'lucide-react'
import { swalError } from '@/lib/swal'

type Bed = {
  BedId: number
  Bed: string | null
  DepartmentId: number | null
  BedCh: number | null
  AtttndantCh: number | null
  RMOCh: number | null
  TotalCh: number | null
  ServiceCh: string | null
  ShowInFinal: string | null
  Vacant: string | null
  ShortName: string | null
  BP: number | null
}
type Department = { DepartmentId: number; Department: string | null }
type Stats = { total: number; vacant: number; occupied: number; departments: number; totalDepartments: number }
const ITEMS = 15

const money = (v: number | null | undefined) =>
  `₹${(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export default function BedMasterPage() {
  const [beds, setBeds] = useState<Bed[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterDept, setFilterDept] = useState('all')
  const [sortBy, setSortBy] = useState('BedId')
  const [sortDir, setSortDir] = useState<'asc'|'desc'>('asc')
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [stats, setStats] = useState<Stats>({ total: 0, vacant: 0, occupied: 0, departments: 0, totalDepartments: 0 })
  const [statsLoading, setStatsLoading] = useState(false)
  // ON by default: the master lists chargeable beds unless the user opts out.
  const [excludeZeroCh, setExcludeZeroCh] = useState(true)

  const [showModal, setShowModal] = useState(false)
  const [selectedBed, setSelectedBed] = useState<Bed | null>(null)
  const [isEditMode, setIsEditMode] = useState(false)
  const [form, setForm] = useState({
    DepartmentId: '', Bed: '', ShortName: '', BedCh: 0, AtttndantCh: 0, RMOCh: 0, TotalCh: 0,
    ServiceCh: 'Y', ShowInFinal: 'Y', Vacant: 'Y',
  })

  const fetchBeds = async (page = 1, search = '', dept = filterDept, sb = sortBy, sd = sortDir, exclCh = excludeZeroCh) => {
    try {
      setLoading(true)
      let url = `/api/bed?page=${page}&limit=${ITEMS}&sortBy=${encodeURIComponent(sb)}&sortDir=${sd}`
      if (search && search.trim() !== '') url += `&search=${encodeURIComponent(search.trim())}`
      if (dept && dept !== 'all') url += `&departmentId=${encodeURIComponent(dept)}`
      if (exclCh) url += `&excludeZeroCh=1`
      const r = await fetch(url).then(x=>x.json())
      if (r.success) {
        setBeds(r.data)
        setTotalPages(r.pagination?.totalPages || 1)
        setCurrentPage(page)
      }
    } catch {
      setError('Failed to fetch beds')
    } finally {
      setLoading(false)
    }
  }

  const handleSort = (field: string) => {
    const dir: 'asc'|'desc' = (sortBy===field && sortDir==='asc') ? 'desc' : 'asc'
    setSortBy(field)
    setSortDir(dir)
    setCurrentPage(1)
    fetchBeds(1, searchQuery, filterDept, field, dir)
  }

  const fetchDepartments = async () => {
    try {
      const r = await fetch('/api/subdepartments').then(x=>x.json())
      if (r.success) setDepartments(r.data)
    } catch {
      /* ignore */
    }
  }

  const fetchStats = async (search = '', dept = filterDept, exclCh = excludeZeroCh) => {
    setStatsLoading(true)
    try {
      const url = '/api/bed/stats?'
      const qs = []
      if (search && search.trim() !== '') qs.push(`search=${encodeURIComponent(search.trim())}`)
      if (dept && dept !== 'all') qs.push(`departmentId=${encodeURIComponent(dept)}`)
      if (exclCh) qs.push('excludeZeroCh=1')
      const r = await fetch(url + qs.join('&')).then(x=>x.json())
      if (r.success) setStats(r.data)
    } catch { /* ignore */ } finally { setStatsLoading(false) }
  }

  // Initial load only; refreshes are triggered by the actions below.
  useEffect(() => {
    fetchBeds(); fetchDepartments(); fetchStats()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Green page scrollbar while this screen is mounted (removed on leave).
  useEffect(() => {
    document.documentElement.classList.add('bm-green-scroll')
    return () => document.documentElement.classList.remove('bm-green-scroll')
  }, [])

  const getDepartmentName = (id: number | null) => {
    const d = departments.find(x=> x.DepartmentId===id)
    return d ? d.Department : 'Unknown'
  }

  const handleInputChange = (field: string, value: string | number) => {
    setForm(p => {
      const next = { ...p, [field]: value }
      if (['BedCh','AtttndantCh','RMOCh'].includes(field)) {
        const bedCh = field==='BedCh' ? Number(value) : Number(p.BedCh)
        const att = field==='AtttndantCh' ? Number(value) : Number(p.AtttndantCh)
        const rmo = field==='RMOCh' ? Number(value) : Number(p.RMOCh)
        next.TotalCh = bedCh + att + rmo
      }
      return next
    })
  }

  const resetForm = () => setForm({
    DepartmentId: '', Bed: '', ShortName: '', BedCh: 0, AtttndantCh: 0, RMOCh: 0, TotalCh: 0,
    ServiceCh: 'Y', ShowInFinal: 'Y', Vacant: 'Y',
  })

  const handleAddNew = () => {
    resetForm(); setSelectedBed(null); setIsEditMode(false); setShowModal(true)
  }

  const handleEdit = (bed: Bed) => {
    setForm({
      DepartmentId: bed.DepartmentId != null ? String(bed.DepartmentId) : '',
      Bed: bed.Bed || '',
      ShortName: bed.ShortName || '',
      BedCh: bed.BedCh || 0,
      AtttndantCh: bed.AtttndantCh || 0,
      RMOCh: bed.RMOCh || 0,
      TotalCh: bed.TotalCh || 0,
      ServiceCh: bed.ServiceCh || 'Y',
      ShowInFinal: bed.ShowInFinal || 'Y',
      Vacant: bed.Vacant || 'Y',
    })
    setSelectedBed(bed); setIsEditMode(true); setShowModal(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const payload = {
        DepartmentId: form.DepartmentId ? Number(form.DepartmentId) : null,
        Bed: form.Bed, ShortName: form.ShortName,
        BedCh: Number(form.BedCh), AtttndantCh: Number(form.AtttndantCh), RMOCh: Number(form.RMOCh),
        ServiceCh: form.ServiceCh, ShowInFinal: form.ShowInFinal, Vacant: form.Vacant,
      }
      const r = isEditMode && selectedBed
        ? await fetch(`/api/bed/${selectedBed.BedId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
        : await fetch('/api/bed', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
      if (r.success) {
        fetchBeds(currentPage, searchQuery, filterDept); fetchStats(searchQuery, filterDept, excludeZeroCh); setShowModal(false)
      } else swalError('Error saving bed.')
    } catch { swalError('Error saving bed') }
  }

  const handleSearch = () => { setCurrentPage(1); fetchBeds(1, searchQuery, filterDept); fetchStats(searchQuery, filterDept, excludeZeroCh) }
  const handleClearSearch = () => { setSearchQuery(''); setCurrentPage(1); fetchBeds(1, '', filterDept); fetchStats('', filterDept, excludeZeroCh) }

  const goToPage = (page: number) => {
    if (page < 1 || page > totalPages || page === currentPage) return
    fetchBeds(page, searchQuery, filterDept)
  }

  const occupancyPct = stats.total > 0 ? Math.round((stats.occupied / stats.total) * 100) : 0

  const renderPagination = () => {
    if (totalPages <= 1) return null
    const maxPages = 5
    let start = Math.max(1, currentPage - Math.floor(maxPages/2))
    const end = Math.min(totalPages, start + maxPages - 1)
    if (end - start + 1 < maxPages) start = Math.max(1, end - maxPages + 1)
    const pages = []
    for (let i = start; i <= end; i++) pages.push(i)
    return (
      <div key={currentPage} className="floating-pager sticky bottom-4 z-20 mt-4 flex items-center justify-center">
        <div className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-xl shadow-indigo-900/10 backdrop-blur">
          <span className="mr-2 hidden text-xs font-bold text-slate-500 sm:inline">Page</span>
          <PagerBtn onClick={()=>goToPage(1)} disabled={currentPage===1} label="«" title="First" />
          <PagerBtn onClick={()=>goToPage(currentPage-1)} disabled={currentPage===1} label="‹" title="Previous" />
          {pages.map(p=>(
            <button
              key={p}
              onClick={()=>goToPage(p)}
              className={`min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold transition-all ${p===currentPage ? 'scale-110 bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/40' : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'}`}
            >{p}</button>
          ))}
          <PagerBtn onClick={()=>goToPage(currentPage+1)} disabled={currentPage===totalPages} label="›" title="Next" />
          <PagerBtn onClick={()=>goToPage(totalPages)} disabled={currentPage===totalPages} label="»" title="Last" />
          <span className="ml-2 hidden rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-500 sm:inline tabular-nums">{currentPage} / {totalPages}</span>
        </div>
      </div>
    )
  }

  const PagerBtn = ({ onClick, disabled, label, title }: { onClick: ()=>void; disabled: boolean; label: string; title: string }) => (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-600 transition-all hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-30 disabled:hover:bg-transparent"
    >{label}</button>
  )

  const SortBtn = ({ field='', label, align, sortBy, sortDir, onClick }: { field?: string; label: string; align: 'left'|'right'|'center'; sortBy: string; sortDir: 'asc'|'desc'; onClick: (f: string)=>void }) => {
    const active = sortBy===field
    return (
      <button
        onClick={()=>onClick(field)}
        className={`group inline-flex items-center gap-1 font-bold uppercase tracking-wide transition-colors hover:text-cyan-300 ${align==='right' ? 'w-full justify-end' : align==='center' ? 'w-full justify-center' : ''} ${active ? 'text-amber-300' : 'text-white'}`}
        title={`Sort by ${label}`}
      >
        {label}
        <span className={`flex flex-col leading-none transition-opacity ${active ? 'opacity-100' : 'opacity-40 group-hover:opacity-100'}`}>
          <svg width="8" height="4" viewBox="0 0 8 4" className={`${active && sortDir==='asc' ? 'text-amber-300' : 'text-white/50'}`} fill="currentColor"><path d="M0 4h8L4 0z" /></svg>
          <svg width="8" height="4" viewBox="0 0 8 4" className={`mt-0.5 ${active && sortDir==='desc' ? 'text-amber-300' : 'text-white/30'}`} fill="currentColor"><path d="M0 0h8L4 4z" /></svg>
        </span>
      </button>
    )
  }
  const Th = ({ field, label, align, sortBy, sortDir, onClick }: { field: string; label: string; align: 'left'|'right'|'center'; sortBy: string; sortDir: 'asc'|'desc'; onClick: (f: string)=>void }) => (
    <th className={`px-4 py-3 ${align==='right' ? 'text-right' : align==='center' ? 'text-center' : ''}`}><SortBtn field={field} label={label} align={align} sortBy={sortBy} sortDir={sortDir} onClick={onClick} /></th>
  )

  const statCards = [
    { label: 'Total Beds', value: stats.total, sub: filterDept === 'all' ? 'All departments' : (getDepartmentName(Number(filterDept)) || ''), icon: BedSingle, gradient: 'from-indigo-500 to-violet-600 shadow-indigo-500/30' },
    { label: 'Vacant', value: stats.vacant, sub: 'Available beds', icon: BedDouble, gradient: 'from-emerald-400 to-teal-600 shadow-emerald-500/30' },
    { label: 'Occupied', value: stats.occupied, sub: `${occupancyPct}% occupancy`, icon: CircleOff, gradient: 'from-rose-500 to-red-500 shadow-rose-500/30' },
    { label: 'Departments', value: stats.departments, sub: `of ${stats.totalDepartments} total`, icon: Building2, gradient: 'from-amber-400 to-orange-500 shadow-amber-500/30' },
  ]

  return (
    <div className="space-y-5">
      {error && (
        <div className="rise-in flex items-center gap-3 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white shadow-md shadow-red-500/30">
            <X className="h-4 w-4" />
          </span>
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-black text-red-500 hover:bg-red-100">
            Dismiss
          </button>
        </div>
      )}

      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-indigo-600/50" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-violet-500/40" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-cyan-400/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-500 shadow-lg shadow-indigo-500/40">
                <BedDouble className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 ring-4 ring-[#070a16]">
                <Sparkles className="h-2.5 w-2.5 text-emerald-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-indigo-300">
                <LayoutGrid className="h-3.5 w-3.5" /> Indoor inventory
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Bed{' '}
                <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-fuchsia-300 bg-clip-text text-transparent">
                  Master
                </span>
              </h1>
              <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-300">
                {loading ? 'Syncing bed inventory…' : `${beds.length} beds on this page · ${stats.total} total · ${occupancyPct}% occupied`}
              </p>
              {!loading && stats.total > 0 && (
                <div className="mt-2.5 h-1.5 w-56 max-w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-400 via-amber-300 to-emerald-400 transition-all duration-700"
                    style={{ width: `${occupancyPct}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex w-full flex-col gap-2.5 sm:w-auto">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterDept}
                onChange={e => { const v = e.target.value; setFilterDept(v); setCurrentPage(1); fetchBeds(1, searchQuery, v); fetchStats(searchQuery, v, excludeZeroCh) }}
                className="h-10 cursor-pointer rounded-2xl border border-white/15 bg-white/[0.07] px-3 text-xs font-bold text-white shadow-inner outline-none backdrop-blur transition-all [color-scheme:dark] focus:border-indigo-300/60 focus:ring-4 focus:ring-indigo-400/15"
                title="Filter by department"
              >
                <option value="all">All Departments</option>
                {departments.map(d => <option key={d.DepartmentId} value={d.DepartmentId}>{d.Department}</option>)}
              </select>
              <button
                onClick={() => { const v = !excludeZeroCh; setExcludeZeroCh(v); setCurrentPage(1); fetchBeds(1, searchQuery, filterDept, sortBy, sortDir, v); fetchStats(searchQuery, filterDept, v) }}
                title="Count only beds with Bed Ch. > 0"
                className={`inline-flex h-10 items-center gap-1.5 rounded-2xl border px-3 text-xs font-black backdrop-blur transition-all ${
                  excludeZeroCh
                    ? 'border-amber-300/50 bg-amber-400/20 text-amber-200'
                    : 'border-white/15 bg-white/[0.07] text-slate-300 hover:bg-white/15 hover:text-white'
                }`}
              >
                <span className={`flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${excludeZeroCh ? 'justify-end bg-amber-400' : 'justify-start bg-white/20'}`}>
                  <span className="h-3 w-3 rounded-full bg-white shadow" />
                </span>
                Bed Ch. &gt; 0
              </button>
              <div className="relative min-w-[160px] flex-1 sm:w-48 sm:flex-none">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleSearch() }}
                  placeholder="Search bed…"
                  className="h-10 w-full rounded-2xl border border-white/15 bg-white/[0.07] pl-10 pr-8 text-[13px] font-medium text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-indigo-300/60 focus:ring-4 focus:ring-indigo-400/15"
                />
                {searchQuery && (
                  <button onClick={handleClearSearch} title="Clear" className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-0.5 text-slate-400 transition-colors hover:text-red-300">
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                onClick={handleSearch}
                className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.07] px-4 text-xs font-black text-slate-200 backdrop-blur transition-all hover:bg-white/15 hover:text-white"
              >
                <Search className="h-3.5 w-3.5" /> Search
              </button>
              <button
                onClick={handleAddNew}
                className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 text-xs font-black text-white shadow-lg shadow-indigo-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={3} /> Add Bed
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Stat tiles · all 4 on one line, content stacked in 2 lines ── */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCards.map((s) => {
          const Icon = s.icon
          return (
            <div key={s.label} className={`rise-in relative overflow-hidden rounded-3xl bg-gradient-to-br p-4 text-white shadow-lg sm:p-5 ${s.gradient}`}>
              <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/20 blur-2xl" />
              <div className="relative flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20 ring-1 ring-white/30 backdrop-blur">
                  <Icon className="h-4 w-4" />
                </span>
                <p className="truncate text-[10px] font-black uppercase tracking-[0.14em] text-white/85">{s.label}</p>
              </div>
              <div className="relative mt-2 flex items-baseline gap-2">
                <p className="text-2xl font-black tabular-nums tracking-tight sm:text-3xl">
                  {statsLoading ? '…' : s.value.toLocaleString('en-IN')}
                </p>
                <p className="min-w-0 flex-1 truncate text-[11px] font-medium text-white/75">{s.sub}</p>
              </div>
            </div>
          )
        })}
      </div>

      {/* ── Table ── */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="scroll-green max-h-[60vh] overflow-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gradient-to-r from-emerald-950 via-green-900 to-emerald-950 text-[11px] uppercase tracking-[0.14em] text-white shadow-[0_2px_0_0_rgba(52,211,153,0.55)]">
                <Th field="Department" label="Department" align="left" sortBy={sortBy} sortDir={sortDir} onClick={handleSort} />
                <Th field="Bed" label="Bed No" align="left" sortBy={sortBy} sortDir={sortDir} onClick={handleSort} />
                <Th field="BedCh" label="Bed Ch." align="right" sortBy={sortBy} sortDir={sortDir} onClick={handleSort} />
                <Th field="Nursing" label="Nursing" align="right" sortBy={sortBy} sortDir={sortDir} onClick={handleSort} />
                <Th field="RMO" label="RMO" align="right" sortBy={sortBy} sortDir={sortDir} onClick={handleSort} />
                <Th field="Total" label="Total" align="right" sortBy={sortBy} sortDir={sortDir} onClick={handleSort} />
                <Th field="Status" label="Status" align="center" sortBy={sortBy} sortDir={sortDir} onClick={handleSort} />
                <th className="px-4 py-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [0, 1, 2, 3, 4].map((i) => (
                  <tr key={i} className="border-b border-slate-50 last:border-0">
                    <td className="px-4 py-3.5">
                      <div className="flex animate-pulse items-center gap-3">
                        <div className="h-10 w-10 rounded-2xl bg-slate-200" />
                        <div className="space-y-1.5">
                          <div className="h-3 w-28 rounded bg-slate-200" />
                          <div className="h-2 w-16 rounded bg-slate-100" />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5"><div className="h-3.5 w-16 animate-pulse rounded bg-slate-100" /></td>
                    <td className="px-4 py-3.5"><div className="ml-auto h-5 w-16 animate-pulse rounded-lg bg-slate-100" /></td>
                    <td className="px-4 py-3.5"><div className="ml-auto h-5 w-16 animate-pulse rounded-lg bg-slate-100" /></td>
                    <td className="px-4 py-3.5"><div className="ml-auto h-5 w-16 animate-pulse rounded-lg bg-slate-100" /></td>
                    <td className="px-4 py-3.5"><div className="ml-auto h-5 w-20 animate-pulse rounded-lg bg-slate-100" /></td>
                    <td className="px-4 py-3.5"><div className="mx-auto h-5 w-16 animate-pulse rounded-full bg-slate-100" /></td>
                    <td className="px-4 py-3.5"><div className="mx-auto h-7 w-16 animate-pulse rounded-xl bg-slate-100" /></td>
                  </tr>
                ))
              ) : beds.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center">
                    <BedDouble className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-bold text-slate-600">No beds found</p>
                    <p className="mt-0.5 text-xs text-slate-400">Add your first bed or clear the filters.</p>
                  </td>
                </tr>
              ) : beds.map((bed, i) => {
                const vacant = bed.Vacant === 'Y' || bed.Vacant === 'V'
                const dept = getDepartmentName(bed.DepartmentId) || 'Unknown'
                return (
                  <tr
                    key={bed.BedId || i}
                    className={`group border-b border-slate-50 transition-colors last:border-0 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-indigo-50/60`}
                  >
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-3">
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-md ${vacant ? 'bg-gradient-to-br from-emerald-400 to-teal-600 shadow-emerald-500/25' : 'bg-gradient-to-br from-rose-400 to-red-500 shadow-red-500/25'}`}>
                          <BedDouble className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-bold text-slate-900">{dept}</span>
                          <span className="block font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
                            Bed ID {bed.BedId}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-[13px] font-black text-indigo-700">{bed.Bed || '-'}</span>
                      {bed.ShortName && (
                        <span className="ml-1.5 rounded-md bg-slate-100 px-1.5 py-px text-[10px] font-bold text-slate-500">
                          {bed.ShortName}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-600 tabular-nums">{money(bed.BedCh)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-600 tabular-nums">{money(bed.AtttndantCh)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-600 tabular-nums">{money(bed.RMOCh)}</td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-block rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-2.5 py-1 text-[13px] font-black text-white shadow-md shadow-indigo-500/25 tabular-nums">
                        {money(bed.TotalCh)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-black ${
                        vacant
                          ? 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200'
                          : 'bg-red-100 text-red-700 ring-1 ring-red-200'
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${vacant ? 'bg-emerald-500' : 'bg-red-500'}`} />
                        {vacant ? 'Vacant' : 'Occupied'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => handleEdit(bed)}
                        title="Edit bed"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-[11px] font-black text-slate-500 ring-1 ring-slate-200/60 transition-all hover:bg-indigo-600 hover:text-white hover:shadow-md hover:shadow-indigo-500/30 hover:ring-transparent"
                      >
                        <PencilLine className="h-3.5 w-3.5" /> Edit
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {renderPagination()}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="rise-in relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-indigo-500/30 blur-3xl" />
                <div className="absolute -left-6 bottom-[-3rem] h-28 w-28 rounded-full bg-cyan-400/20 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 shadow-lg shadow-indigo-500/30">
                    <BedDouble className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black tracking-tight">{isEditMode ? 'Edit Bed' : 'Add Bed'}</h3>
                    <p className="text-xs text-slate-300">
                      {isEditMode
                        ? `Bed ID ${selectedBed?.BedId ?? '—'} · ${form.Bed || '—'}`
                        : 'Create a new bed in the inventory.'}
                    </p>
                  </div>
                </div>
                <button onClick={() => setShowModal(false)} aria-label="Close" className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSave} className="theme-scroll min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Department</span>
                  <select
                    value={form.DepartmentId}
                    onChange={e => handleInputChange('DepartmentId', e.target.value)}
                    className="mt-1.5 w-full cursor-pointer rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                  >
                    <option value="">Select Department</option>
                    {departments.map(d => <option key={d.DepartmentId} value={d.DepartmentId}>{d.Department}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Bed No</span>
                  <input
                    type="text"
                    value={form.Bed}
                    onChange={e => handleInputChange('Bed', e.target.value)}
                    placeholder="e.g. G-12"
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 font-mono text-sm font-bold text-slate-900 shadow-sm outline-none transition-all placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                  />
                </label>
                {[
                  { k: 'BedCh', label: 'Bed Charges' },
                  { k: 'AtttndantCh', label: 'Nursing' },
                  { k: 'RMOCh', label: 'RMO' },
                ].map((f) => (
                  <label key={f.k} className="block">
                    <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">{f.label}</span>
                    <div className="relative mt-1.5">
                      <IndianRupee className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="number"
                        value={form[f.k as 'BedCh' | 'AtttndantCh' | 'RMOCh']}
                        onChange={e => handleInputChange(f.k, Number(e.target.value))}
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm font-bold tabular-nums text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                      />
                    </div>
                  </label>
                ))}
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Short Name</span>
                  <input
                    type="text"
                    value={form.ShortName}
                    onChange={e => handleInputChange('ShortName', e.target.value)}
                    placeholder="Optional tag"
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50 to-violet-50 px-4 py-3">
                <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.14em] text-indigo-500">
                  <IndianRupee className="h-3.5 w-3.5" /> Auto total
                </span>
                <span className="text-lg font-black tabular-nums text-indigo-700">
                  {money(form.TotalCh)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { k: 'Vacant', label: 'Vacant', on: 'bg-emerald-500', ring: 'focus:ring-emerald-100' },
                  { k: 'ServiceCh', label: 'Service Ch.', on: 'bg-indigo-500', ring: 'focus:ring-indigo-100' },
                  { k: 'ShowInFinal', label: 'In Final', on: 'bg-violet-500', ring: 'focus:ring-violet-100' },
                ].map((t) => {
                  const on = form[t.k as 'Vacant' | 'ServiceCh' | 'ShowInFinal'] === 'Y'
                  return (
                    <button
                      key={t.k}
                      type="button"
                      role="switch"
                      aria-checked={on}
                      onClick={() => handleInputChange(t.k, on ? 'N' : 'Y')}
                      className={`flex flex-col items-start gap-2 rounded-2xl border p-3 text-left outline-none transition-all focus:ring-4 ${t.ring} ${
                        on ? 'border-transparent bg-slate-900 text-white shadow-md' : 'border-slate-200 bg-slate-50/60 text-slate-500 hover:border-slate-300'
                      }`}
                    >
                      <span className="text-[11px] font-black">{t.label}</span>
                      <span className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${on ? t.on : 'bg-slate-300'}`}>
                        <span className={`h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : 'translate-x-0'}`} />
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50">
                  Cancel
                </button>
                <button type="submit" className="flex-1 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-black text-white shadow-lg shadow-indigo-500/30 transition-all hover:brightness-110 active:scale-[0.98]">
                  {isEditMode ? 'Update Bed' : 'Save Bed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
