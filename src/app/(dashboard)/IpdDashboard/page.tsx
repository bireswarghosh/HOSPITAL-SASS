'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Stethoscope, CalendarDays, Search, RotateCcw, Users, Wallet, Activity, MapPin, Phone, X, LayoutDashboard,
  TrendingUp, Filter as FilterIcon, Printer, FileSpreadsheet, FileText, UserRound, Hospital, ShieldCheck,
  VenusAndMars, ArrowLeftRight, PieChart as PieIcon, BarChart3, Boxes, SearchCheck,
  List as ListIcon, Map as MapIcon, ZoomIn, ZoomOut, Maximize2,
} from 'lucide-react'

type AdmRecord = {
  AdmitionId: string
  AdmitionNo: string | null
  PatientName: string | null
  AdmitionDate: string | null
  PhoneNo: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  Status?: string | null
  MEXECUTIVE?: number | null
  MExecutiveName?: string | null
  DepartmentName?: string | null
  DoctorName?: string | null
  Area?: string | null
}
type QuizAdm = AdmRecord & { _extractedArea?: string }
type IpdData = {
  totalPatients: number
  totalOpd: number
  insured: number
  totalFemale: number
  totalMale: number
  patientList: AdmRecord[]
  statsCompare: { today: number; yesterday: number; this_month: number; last_month: number; this_year: number; last_year: number }
  areas: { Area: string; total_patients: number }[]
  depts: { Department: string; total_patients: number }[]
  detailedAdmissions: AdmRecord[]
}

const KNOWN_AREAS = [
  'SHIBPUR', 'SANKRAIL', 'DOMJUR', 'SALAP', 'ANKURHATI', 'HOWRAH', 'KADAMTALA', 'BALIKHAL', 'CHATTERJEE HAT',
  'LILUAH', 'BALLY', 'KOLKATA', 'ULUBERIA', 'ANDUL', 'SANTRAGACHI', 'MOURIGRAM', 'DASRATH', 'RAMRAJATALA',
  'BELUR', 'CHANDITALA', 'BAGNAN', 'AMTA', 'PANCHLA', 'BAURIA', 'ALAMPUR', 'NABANNA', 'MANDIRTALA', 'BATANAGAR',
  'MAHESHTALA', 'SERAMPORE', 'RISHRA', 'KONNAGAR', 'UTTARPARA', 'DANKUNI', 'SINGUR', 'TARAKESWAR', 'HOOGHLY',
]

function extractArea(item: Partial<QuizAdm>): string {
  const a = item.Area as unknown as string | undefined
  if (a && typeof a === 'string' && a.trim() && a.trim().toUpperCase() !== 'NULL') return a.trim().toUpperCase()
  const combined = [item.Add1, item.Add2, item.Add3].filter(Boolean).join(' ').toUpperCase()
  if (!combined.trim()) return 'UNKNOWN'
  for (const area of KNOWN_AREAS) {
    if (new RegExp(`\\b${area}\\b`, 'i').test(combined)) return area
  }
  const part = (item.Add3 || item.Add2 || '').trim()
  if (part) {
    const cleaned = part.replace(/\b\d{6}\b/g, '').replace(/[^a-zA-Z\s]/g, ' ').trim()
    const tokens = cleaned.split(/\s+/).filter((t) => t.length > 2)
    if (tokens.length > 0) return tokens[tokens.length - 1].toUpperCase()
  }
  return 'OTHER'
}

function groupRecordsByArea(records: QuizAdm[]): { Area: string; totalPatients: number; records: AdmRecord[] }[] {
  const map = new Map<string, { Area: string; totalPatients: number; records: AdmRecord[] }>()
  records.forEach((rec) => {
    const area = extractArea(rec)
    if (!map.has(area)) map.set(area, { Area: area, totalPatients: 0, records: [] })
    const g = map.get(area)!
    g.totalPatients += 1
    g.records.push(rec)
  })
  return [...map.values()].sort((a, b) => b.totalPatients - a.totalPatients)
}

function fmtDate(v: unknown): string {
  if (!v) return '-'
  const s = String(v)
  const d = s.includes('T') ? s.split('T')[0] : s.slice(0, 10)
  return d || '-'
}

function useCountUp(target: number, duration = 1.1) {
  const [val, setVal] = useState(0)
  useEffect(() => {
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / (duration * 1000))
      const eased = 1 - Math.pow(1 - p, 3)
      setVal(Math.round(target * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])
  return val
}

function useBarWidth(targetPct: number, delayMs: number, duration = 1100) {
  const [w, setW] = useState(0)
  useEffect(() => {
    if (targetPct <= 0) { setW(0); return }
    let raf = 0
    let start: number | null = null
    const run = (now: number) => {
      if (start === null) start = now
      const elapsed = now - start
      if (elapsed < delayMs) { raf = requestAnimationFrame(run); return }
      const p = Math.min(1, (elapsed - delayMs) / duration)
      setW(targetPct * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(run)
    }
    raf = requestAnimationFrame(run)
    return () => cancelAnimationFrame(raf)
  }, [targetPct, delayMs, duration])
  return w
}

const BAR_GRADIENTS = [
  'linear-gradient(90deg,#047857 0%,#10b981 55%,#34d399 100%)',
  'linear-gradient(90deg,#4338ca 0%,#6366f1 55%,#818cf8 100%)',
  'linear-gradient(90deg,#0369a1 0%,#0ea5e9 55%,#38bdf8 100%)',
  'linear-gradient(90deg,#b45309 0%,#f59e0b 55%,#fbbf24 100%)',
  'linear-gradient(90deg,#be185d 0%,#ec4899 55%,#f472b6 100%)',
]

const PIN_COLORS = ['#10b981', '#6366f1', '#0ea5e9', '#f59e0b', '#ec4899']

const STYLE = { fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 } as const

const STATS = [
  { key: 'totalPatients', label: 'Total Admissions', icon: Hospital, gradient: 'linear-gradient(135deg,#10b981,#047857)', hint: 'Inpatient Admissions', signed: false },
  { key: 'totalOpd', label: 'From OPD', icon: ArrowLeftRight, gradient: 'linear-gradient(135deg,#6366f1,#4338ca)', hint: 'OPD to IPD Transfers', signed: false },
  { key: 'insured', label: 'Insured Patients', icon: ShieldCheck, gradient: 'linear-gradient(135deg,#f59e0b,#b45309)', hint: 'Insurance / TPA Claims', signed: false },
  { key: 'gender', label: 'Female / Male', icon: VenusAndMars, gradient: 'linear-gradient(135deg,#06b6d4,#0e7490)', hint: 'Gender Distribution', signed: false },
] as const

export default function IpdDashboardPage({ embedded = false }: { embedded?: boolean }) {
  const today = new Date()
  const todayStr = today.toISOString().split('T')[0]
  const [fromDate, setFromDate] = useState(todayStr)
  const [toDate, setToDate] = useState(todayStr)
  const [appliedStart, setAppliedStart] = useState(todayStr)
  const [appliedEnd, setAppliedEnd] = useState(todayStr)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<IpdData | null>(null)
  const [quick, setQuick] = useState('')
  const [cmpMode, setCmpMode] = useState<'daily' | 'monthly' | 'yearly'>('daily')
  const [showAreaModal, setShowAreaModal] = useState(false)
  const [selectedArea, setSelectedArea] = useState('ALL')
  const [showAgentModal, setShowAgentModal] = useState(false)
  const [areaView, setAreaView] = useState<'list' | 'map'>('list')
  const loadSeq = useRef(0)

  const fetchDashboard = useCallback(async (from: string, to: string) => {
    setLoading(true)
    setError(null)
    const seq = ++loadSeq.current
    try {
      const res = await fetch(`/api/ipd-dashboard?fromDate=${from}&toDate=${to}`).then((x) => x.json())
      if (seq !== loadSeq.current) return
      if (!res.success) throw new Error(res.message || 'Failed to load dashboard')
      setData(res.data)
    } catch (e) {
      if (seq === loadSeq.current) setError((e as Error).message || 'Failed to load dashboard')
    } finally {
      if (seq === loadSeq.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDashboard(appliedStart, appliedEnd)
  }, [appliedStart, appliedEnd, fetchDashboard])

  const applyRange = (f?: string, t?: string) => {
    setFromDate(f ?? fromDate)
    setToDate(t ?? toDate)
    setAppliedStart(f ?? fromDate)
    setAppliedEnd(t ?? toDate)
  }

  const handlePreset = (type: 'today' | 'yesterday' | 'thisMonth' | 'reset') => {
    const now = new Date()
    const fmt = (d: Date) => d.toISOString().split('T')[0]
    if (type === 'today') applyRange(fmt(now), fmt(now))
    else if (type === 'yesterday') {
      const y = new Date(now); y.setDate(now.getDate() - 1)
      applyRange(fmt(y), fmt(y))
    } else if (type === 'thisMonth') {
      const first = new Date(now.getFullYear(), now.getMonth(), 1)
      applyRange(fmt(first), fmt(now))
    } else applyRange(fmt(now), fmt(now))
  }

  const patientList = data?.patientList ?? []
  const detailed = useMemo<QuizAdm[]>(() => (data?.detailedAdmissions ?? []).map((r) => ({ ...r, _extractedArea: extractArea(r) })), [data])

  const q = quick.trim().toLowerCase()
  const filteredList = useMemo(() => {
    if (!q) return patientList
    return patientList.filter((r) => [r.PatientName, r.AdmitionNo, r.PhoneNo].filter(Boolean).some((v) => String(v).toLowerCase().includes(q)))
  }, [patientList, q])

  const segActive = (() => {
    const now = new Date()
    const fmt = (d: Date) => d.toISOString().split('T')[0]
    const todayS = fmt(now)
    const y = new Date(now); y.setDate(now.getDate() - 1)
    const yestS = fmt(y)
    const first = new Date(now.getFullYear(), now.getMonth(), 1)
    const firstS = fmt(first)
    if (appliedStart === appliedEnd && appliedStart === todayS) return 'today'
    if (appliedStart === appliedEnd && appliedStart === yestS) return 'yesterday'
    if (appliedStart === firstS && appliedEnd === todayS) return 'thisMonth'
    return 'custom'
  })()
  const SEGS = [
    { id: 'today', label: 'Today', apply: () => handlePreset('today') },
    { id: 'yesterday', label: 'Yesterday', apply: () => handlePreset('yesterday') },
    { id: 'thisMonth', label: 'This Month', apply: () => handlePreset('thisMonth') },
  ] as const
  const activeSegIdx = SEGS.findIndex((s) => s.id === segActive)

  const totalPatients = data?.totalPatients ?? 0
  const days = useMemo(() => {
    const s = new Date(`${appliedStart}T00:00:00`)
    const e = new Date(`${appliedEnd}T00:00:00`)
    return Math.abs(e.getTime() - s.getTime()) / 86400000 + 1
  }, [appliedStart, appliedEnd])

  const sc = data?.statsCompare ?? { today: 0, yesterday: 0, this_month: 0, last_month: 0, this_year: 0, last_year: 0 }
  const cmp = (() => {
    if (cmpMode === 'monthly') return { current: sc.this_month, previous: sc.last_month }
    if (cmpMode === 'yearly') return { current: sc.this_year, previous: sc.last_year }
    return { current: sc.today, previous: sc.yesterday }
  })()
  const diff = cmp.current - cmp.previous
  const pct = cmp.previous === 0 ? (cmp.current === 0 ? 0 : 100) : Number(((diff / cmp.previous) * 100).toFixed(2))

  const cVisits = useCountUp(totalPatients)
  const cOpd = useCountUp(data?.totalOpd ?? 0)
  const cInsured = useCountUp(data?.insured ?? 0)
  const cF = useCountUp(data?.totalFemale ?? 0)
  const cM = useCountUp(data?.totalMale ?? 0)

  return (
    <div className={`flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] min-h-0 flex-col gap-2.5 ${embedded ? 'p-0' : 'p-2'} sm:p-3`} style={STYLE}>
      {/* ===== Header ===== */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-900 via-emerald-700 to-teal-600 px-3 py-2.5 shadow-lg shadow-emerald-900/20 sm:px-4">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/4 h-40 w-40 rounded-full bg-teal-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-3">
            <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 shadow-inner backdrop-blur">
              <Stethoscope className="h-6 w-6 text-white" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-black tracking-wide text-white">IPD INPATIENT COMMAND CENTER</h1>
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-amber-950">LIVE</span>
              </div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-100">
                <LayoutDashboard className="h-3 w-3" /> Live insight · <span className="rounded-md bg-white/15 px-1.5 py-0.5 font-black">{Math.round(days)} day range</span>
                <TrendingUp className="ml-1 h-3 w-3" /> {totalPatients.toLocaleString('en-IN')} admissions
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {loading
              ? <span className="flex h-8 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-[10px] font-black text-white backdrop-blur"><span className="inline-block h-2.5 w-2.5 animate-spin rounded-full border-2 border-white border-t-transparent" /> SYNCING</span>
              : <span className="flex h-8 items-center gap-2 rounded-xl bg-white/12 px-3 text-[10px] font-black text-emerald-100 backdrop-blur"><span className="relative inline-flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" /></span>LAST SYNC {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            }
          </div>
        </div>

        {/* controls dock */}
        <div className="relative mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-white/10 p-2 backdrop-blur">
          <button onClick={() => setShowAgentModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/15 px-3 text-xs font-black text-white backdrop-blur transition hover:bg-white hover:text-emerald-700">
            <UserRound className="h-3.5 w-3.5" /> Agent / Exec Report
          </button>

          <span className="hidden h-7 w-px bg-white/20 sm:block" />

          <div className="relative grid w-60 grid-cols-3 rounded-lg bg-black/20 p-1" title="Quick date ranges">
            <span
              className={`absolute bottom-1 top-1 left-1 rounded-md bg-white/95 shadow transition-all duration-300 ${activeSegIdx < 0 ? 'hidden' : ''}`}
              style={{ width: 'calc((100% - 8px) / 3)', transform: `translateX(${Math.max(0, activeSegIdx) * 100}%)` }}
            />
            {SEGS.map((s, i) => {
              const active = activeSegIdx === i
              return (
                <button key={s.id} type="button" onClick={s.apply}
                  className={`relative z-10 py-1.5 text-[11px] font-black transition-colors ${active ? 'text-emerald-700' : 'text-white/70 hover:text-white'}`}>
                  {s.label}
                </button>
              )
            })}
          </div>

          <span className="hidden h-7 w-px bg-white/20 sm:block" />

          <label className="dt-field dt-field-dark" title="From date">
            <CalendarDays className="h-4 w-4 text-white/80" />
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} max={toDate || undefined} />
          </label>
          <span className="text-sm font-black text-white/50">→</span>
          <label className="dt-field dt-field-dark" title="To date">
            <CalendarDays className="h-4 w-4 text-white/80" />
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} min={fromDate || undefined} />
          </label>

          <div className="dt-field dt-field-dark min-w-40 flex-1 sm:max-w-52">
            <Search className="h-4 w-4 text-white/80" />
            <input
              type="text"
              className="w-full bg-transparent outline-none placeholder:text-white/50"
              placeholder="Filter admission / patient…"
              value={quick}
              onChange={(e) => setQuick(e.target.value)}
            />
            {quick && <button onClick={() => setQuick('')} className="text-white/60 transition hover:text-white"><X className="h-3.5 w-3.5" /></button>}
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {q && <span className="whitespace-nowrap rounded-lg bg-amber-400/90 px-2 py-1.5 text-[11px] font-black text-amber-950">{filteredList.length} / {patientList.length} matched</span>}
            <button onClick={() => applyRange()}
              className="relative flex h-9 items-center gap-1.5 overflow-hidden rounded-lg bg-white px-4 text-xs font-black text-emerald-700 shadow-lg shadow-black/10 transition hover:shadow-xl">
              <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-emerald-100/80 to-transparent transition-transform duration-700 hover:translate-x-full" />
              <Search className="h-3.5 w-3.5" /> Load Report
            </button>
            <button onClick={() => { setQuick(''); handlePreset('reset') }} title="Reset to today"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-white transition hover:bg-white/20">
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="relative mt-2 flex items-center justify-between rounded-lg bg-red-500/90 px-3 py-1.5 text-xs font-bold text-white">
            {error}
            <button onClick={() => setError(null)} className="rounded p-0.5 hover:bg-white/20"><X className="h-3.5 w-3.5" /></button>
          </div>
        )}
      </div>

      {/* ===== Stats ===== */}
      <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-4">
        <CompactStat icon={<Hospital className="h-5 w-5" />} gradient={STATS[0].gradient} label={STATS[0].label} value={cVisits.toLocaleString('en-IN')} hint={STATS[0].hint} loading={loading} />
        <CompactStat icon={<ArrowLeftRight className="h-5 w-5" />} gradient={STATS[1].gradient} label={STATS[1].label} value={cOpd.toLocaleString('en-IN')} hint={STATS[1].hint} loading={loading} />
        <CompactStat icon={<ShieldCheck className="h-5 w-5" />} gradient={STATS[2].gradient} label={STATS[2].label} value={cInsured.toLocaleString('en-IN')} hint={STATS[2].hint} loading={loading} />
        <CompactStat icon={<VenusAndMars className="h-5 w-5" />} gradient={STATS[3].gradient} label={STATS[3].label} value={`${cF} / ${cM}`} hint={STATS[3].hint} loading={loading} />
      </div>

      {/* ===== Table + comparison ===== */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5">
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="min-h-0 md:col-span-7">
            <SectionCard title="Inpatient Admission Dashboard" badge={q ? `${filteredList.length}/${patientList.length}` : String(totalPatients)} icon={<Boxes className="h-4 w-4" />}>
              <div className="theme-scroll min-h-0 flex-1 overflow-auto">
                <table className="w-full text-left">
                  <thead className="sticky top-0 z-10 bg-slate-50">
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
                      <th className="w-8 px-2 py-2">#</th>
                      <th className="px-2 py-2">Admission No</th>
                      <th className="px-2 py-2">Patient</th>
                      <th className="px-2 py-2">Date</th>
                      <th className="px-2 py-2">Contact</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredList.length === 0 ? (
                      <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-400">{patientList.length === 0 ? 'No admissions for the selected range' : 'No admissions match your search'}</td></tr>
                    ) : filteredList.map((r, i) => (
                      <tr key={r.AdmitionId ?? i} className="border-b border-slate-50 transition-colors hover:bg-emerald-50/40">
                        <td className="px-2 py-1.5 text-[11px] font-bold text-slate-400">{i + 1}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[11px] font-bold text-emerald-700">{r.AdmitionNo ?? '-'}</td>
                        <td className="px-2 py-1.5 text-xs font-bold text-slate-700">{r.PatientName ?? '-'}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-[11px] text-slate-500">{fmtDate(r.AdmitionDate)}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-[11px] text-slate-500">{r.PhoneNo ? <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{r.PhoneNo}</span> : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>

          <div className="min-h-0 md:col-span-5">
            <SectionCard title="Patient Comparison" badge={cmpMode.toUpperCase()} icon={<BarChart3 className="h-4 w-4" />}
              action={
                <div className="flex gap-1 rounded-full bg-white/15 p-0.5">
                  {(['daily', 'monthly', 'yearly'] as const).map((m) => (
                    <button key={m} onClick={() => setCmpMode(m)}
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-black transition ${cmpMode === m ? 'bg-white text-emerald-700' : 'text-white/80 hover:text-white'}`}>
                      {m === 'daily' ? 'D' : m === 'monthly' ? 'M' : 'Y'}
                    </button>
                  ))}
                </div>
              }>
              <div className="flex min-h-0 flex-1 flex-col gap-2">
                <div className="grid grid-cols-3 gap-2">
                  <CmpStat label="Current" value={cmp.current} up color="#10b981" />
                  <CmpStat label="Diff" value={(diff >= 0 ? '+' : '') + diff} up={diff >= 0} />
                  <CmpStat label="Change" value={`${diff >= 0 ? '+' : ''}${pct}%`} up={diff >= 0} />
                </div>
                <CompareBar label="Previous" value={cmp.previous} color="linear-gradient(90deg,#4338ca,#6366f1,#818cf8)" />
                <CompareBar label="Current" value={cmp.current} color="linear-gradient(90deg,#047857,#10b981,#34d399)" />
                <p className="mt-auto text-center text-[10px] font-semibold text-slate-400">
                  Admissions compared across the facility · {cmpMode === 'daily' ? 'Today vs Yesterday' : cmpMode === 'monthly' ? 'This Month vs Last Month' : 'This Year vs Last Year'}
                </p>
              </div>
            </SectionCard>
          </div>
        </div>

        {/* ===== Charts ===== */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="min-h-0 md:col-span-4">
            <SectionCard title="Top Admission Areas" badge="TOP 5" icon={<MapPin className="h-4 w-4" />}
              action={
                <div className="flex items-center gap-1">
                  <div className="flex rounded-full bg-white/15 p-0.5">
                    <button onClick={() => setAreaView('list')} title="Bar list view"
                      className={`flex h-5 w-7 items-center justify-center rounded-full transition ${areaView === 'list' ? 'bg-white text-emerald-700' : 'text-white/80 hover:text-white'}`}>
                      <ListIcon className="h-3 w-3" />
                    </button>
                    <button onClick={() => setAreaView('map')} title="Locator map view"
                      className={`flex h-5 w-7 items-center justify-center rounded-full transition ${areaView === 'map' ? 'bg-white text-emerald-700' : 'text-white/80 hover:text-white'}`}>
                      <MapIcon className="h-3 w-3" />
                    </button>
                  </div>
                  <button onClick={() => { setSelectedArea('ALL'); setShowAreaModal(true) }} className="rounded-full border border-white/40 px-2 py-0.5 text-[10px] font-bold text-white transition hover:bg-white/10">Report</button>
                </div>
              }>
              {areaView === 'map' ? (
                <AreaMap
                  items={(data?.areas ?? []).map((a) => ({ label: a.Area, value: a.total_patients }))}
                  onSelect={(label) => { setSelectedArea(label); setShowAreaModal(true) }}
                  empty="No area data in range"
                />
              ) : (
                <BarList
                  items={(data?.areas ?? []).map((a, i) => ({ label: a.Area, value: a.total_patients, rank: i + 1 }))}
                  onBarClick={(label) => { setSelectedArea(label); setShowAreaModal(true) }}
                  empty="No area data in range"
                />
              )}
            </SectionCard>
          </div>
          <div className="min-h-0 md:col-span-4">
            <SectionCard title="Top Medical Departments" badge="TOP 5" icon={<Hospital className="h-4 w-4" />}>
              <BarList
                items={(data?.depts ?? []).map((d, i) => ({ label: d.Department, value: d.total_patients, rank: i + 1 }))}
                colors={[BAR_GRADIENTS[1], BAR_GRADIENTS[0], BAR_GRADIENTS[2], BAR_GRADIENTS[3], BAR_GRADIENTS[4]]}
                empty="No department data in range"
              />
            </SectionCard>
          </div>
          <div className="min-h-0 md:col-span-4">
            <SectionCard title="Insured Overview" badge="FIG 1" icon={<PieIcon className="h-4 w-4" />}>
              <InsuredDonut total={totalPatients} insured={data?.insured ?? 0} loading={loading} />
            </SectionCard>
          </div>
        </div>
      </div>

      <AreaDrilldownModal
        show={showAreaModal}
        onClose={() => setShowAreaModal(false)}
        startDate={appliedStart}
        endDate={appliedEnd}
        records={detailed}
        selectedArea={selectedArea}
      />

      <AgentReportModal
        show={showAgentModal}
        onClose={() => setShowAgentModal(false)}
        startDate={appliedStart}
        endDate={appliedEnd}
        records={detailed}
      />
    </div>
  )
}

/* ==================== shared pieces ==================== */

function CompactStat({ icon, gradient, label, value, hint, loading }: { icon: React.ReactNode; gradient: string; label: string; value: string; hint: string; loading: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-100 bg-white p-3 shadow-sm transition-transform duration-300 hover:-translate-y-0.5" style={{ minHeight: 76 }}>
      <div className="pointer-events-none absolute -right-6 -top-10 h-24 w-24 rounded-full opacity-20 blur-2xl" style={{ background: gradient }} />
      <div className="relative flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white shadow-lg" style={{ background: gradient }}>{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
          <div className="truncate text-2xl font-black tracking-tight text-slate-800">{loading ? '—' : value}</div>
          <div className="truncate text-[10px] font-semibold text-slate-400">{hint}</div>
        </div>
      </div>
    </div>
  )
}

function SectionCard({ title, badge, icon, action, children }: { title: string; badge: string; icon?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      <div className="flex shrink-0 min-w-0 items-center justify-between gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-2 text-white">
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-black tracking-wide">
          <span className="shrink-0 opacity-80">{icon}</span>
          <span className="min-w-0 truncate" title={title}>{title.toUpperCase()}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black text-slate-600">{badge}</span>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col p-2.5">{children}</div>
    </div>
  )
}

function GrowingBar({ label, value, pct, color, delay }: { label: string; value: number; pct: number; color: string; delay: number }) {
  const w = useBarWidth(pct, delay)
  const [shown, setShown] = useState(0)
  useEffect(() => {
    let raf = 0
    let start: number | null = null
    const run = (now: number) => {
      if (start === null) start = now
      const elapsed = now - start
      if (elapsed < delay) { raf = requestAnimationFrame(run); return }
      const p = Math.min(1, (elapsed - delay) / 1100)
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(run)
    }
    raf = requestAnimationFrame(run)
    return () => cancelAnimationFrame(raf)
  }, [value, delay])

  return (
    <div className="block w-full">
      <div className="mb-1 flex items-center justify-between gap-2 px-0.5">
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold text-slate-700">
          <span className="min-w-0 truncate" title={label}>{label}</span>
        </span>
        <span className="shrink-0 text-[11px] font-black text-slate-700">{shown.toLocaleString('en-IN')}</span>
      </div>
      <div className="relative h-3.5 overflow-hidden rounded-full bg-slate-100 shadow-inner">
        <div className="bar-sheen relative h-full overflow-hidden rounded-full" style={{ width: `${w}%`, background: color, boxShadow: '0 1px 6px rgba(16,185,129,0.25)' }} />
      </div>
    </div>
  )
}

function BarList({ items, onBarClick, colors = BAR_GRADIENTS, empty = 'No data in range' }: {
  items: { label: string; value: number; rank?: number }[]; onBarClick?: (label: string) => void; colors?: string[]; empty?: string
}) {
const max = Math.max(...items.map((i) => i.value), 1)
  const medals = ['🥇', '🥈', '🥉']
  if (items.length === 0) {
    return <div className="flex flex-1 items-center justify-center text-slate-400">{empty}</div>
  }
  return (
    <div className="theme-scroll flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="m-auto flex w-full flex-col gap-2.5">
      {items.map((it, i) => (
        <button
          key={`${it.label}-${i}`}
          type="button"
          onClick={() => onBarClick && onBarClick(it.label)}
          className={`block w-full text-left ${onBarClick ? 'group cursor-pointer' : 'cursor-default'}`}
          title={onBarClick ? 'Click to view detailed report' : undefined}
        >
          <div className="mb-1 flex items-center justify-between gap-2 px-0.5">
            <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold text-slate-700">
              <span className="w-6 shrink-0 text-center text-[13px]">{medals[i] ?? <span className="text-[10px] font-black text-slate-400">#{it.rank ?? i + 1}</span>}</span>
              <span className="min-w-0 truncate" title={it.label}>{it.label}</span>
            </span>
            <span className="shrink-0 text-[11px] font-black text-emerald-700">{it.value} <span className="font-semibold text-slate-400">│ {Math.round((it.value / max) * 100)}%</span></span>
          </div>
          <div className={`relative h-3.5 overflow-hidden rounded-full bg-slate-100 shadow-inner transition ${onBarClick ? 'group-hover:ring-2 group-hover:ring-emerald-200' : ''}`}>
            <div className="bar-sheen relative h-full overflow-hidden rounded-full" style={{ width: `${Math.round((it.value / max) * 100)}%`, background: colors[i % colors.length], boxShadow: '0 1px 6px rgba(16,185,129,0.2)' }} />
          </div>
        </button>
      ))}
      </div>
    </div>
  )
}

/* Approximate Howrah-region coordinates (x%, y%) for the locator map */
const AREA_COORDS: Record<string, [number, number]> = {
  HOWRAH: [46, 30], SHIBPUR: [40, 40], SIBPUR: [40, 40], SALKIA: [32, 31], BALIKHAL: [44, 36],
  BALLY: [27, 13], BELUR: [32, 17], LILUAH: [36, 23], KADAMTALA: [50, 31],
  'B.GARDEN': [48, 42], 'CHATTERJEE HAT': [54, 35], CHATTERJEEHUT: [54, 35], 'A.J.C.BOSE': [48, 29], MOURIGRAM: [49, 22], RAMRAJATALA: [57, 32],
  ANDUL: [56, 26], MANDIRTALA: [46, 46], BATANAGAR: [61, 36], NABANNA: [52, 40],
  SANKRAIL: [36, 63], ANKURHATI: [66, 49], SALAP: [73, 51], DOMJUR: [70, 56],
  SANTRAGACHI: [62, 44], MAHESHTALA: [30, 68], ULUBERIA: [24, 82], PANCHLA: [56, 78],
  AMTA: [18, 90], BAGNAN: [10, 86], ALAMPUR: [35, 71], 'NEW KOLORA': [33, 70],
  CHANDITALA: [78, 15], DANKUNI: [72, 11], SINGUR: [82, 26], TARAKESWAR: [6, 92],
  SERAMPORE: [86, 18], RISHRA: [90, 12], KONNAGAR: [94, 24], UTTARPARA: [80, 14],
  HOOGHLY: [88, 6], KOLKATA: [93, 34],
}

function areaCoord(label: string): [number, number] {
  const c = AREA_COORDS[label.toUpperCase().trim()]
  if (c) return c
  let h = 0
  for (let i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) >>> 0
  return [18 + (h % 58), 16 + ((h >> 4) % 58)]
}

/* Deterministic repulsion layout so pins/labels never collapse together */
function layoutAreas(items: { label: string }[]): [number, number][] {
  const MIN = 10, MAX = 90, FULL = MAX - MIN
  const n = items.length
  const pts = items.map((it) => { const [x, y] = areaCoord(it.label); return { x, y } })
  if (n < 2) return pts.map((p) => [p.x, p.y])
  const minSep = Math.max(13, FULL / Math.sqrt(n))
  for (let iter = 0; iter < 120; iter++) {
    let moved = false
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = pts[j].x - pts[i].x
        let dy = pts[j].y - pts[i].y
        const d = Math.hypot(dx, dy)
        if (d < minSep) {
          const ang = i * 2.399963 + j * 0.7631
          const ux = d > 0 ? dx / d : Math.cos(ang)
          const uy = d > 0 ? dy / d : Math.sin(ang)
          const push = (minSep - d) / 2
          pts[i].x -= ux * push; pts[i].y -= uy * push
          pts[j].x += ux * push; pts[j].y += uy * push
          moved = true
        }
      }
    }
    for (let k = 0; k < n; k++) {
      if (pts[k].x < MIN) { pts[k].x = MIN + (MIN - pts[k].x) * 0.5; moved = true }
      else if (pts[k].x > MAX) { pts[k].x = MAX - (pts[k].x - MAX) * 0.5; moved = true }
      if (pts[k].y < MIN) { pts[k].y = MIN + (MIN - pts[k].y) * 0.5; moved = true }
      else if (pts[k].y > MAX) { pts[k].y = MAX - (pts[k].y - MAX) * 0.5; moved = true }
    }
    if (!moved) break
  }
  return pts.map((p) => [p.x, p.y])
}

function AreaMap({ items, colors = BAR_GRADIENTS, onSelect, empty }: {
  items: { label: string; value: number }[]; colors?: string[]; onSelect?: (label: string) => void; empty?: string
}) {
  const total = items.reduce((s, i) => s + i.value, 0) || 1
  const coords = useMemo(() => layoutAreas(items), [items])
  const [view, setView] = useState({ cx: 50, cy: 50, zoom: 1 })
  const [sel, setSel] = useState<{ label: string; value: number } | null>(items[0] ?? null)
  const [float, setFloat] = useState(false)
  const [dragging, setDragging] = useState(false)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const drag = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null)
  const dragMoved = useRef(false)

  if (items.length === 0) {
    return <div className="flex flex-1 items-center justify-center text-slate-400">{empty ?? 'No area data to map'}</div>
  }

  const zoomBy = (f: number) => setView((v) => ({ ...v, zoom: Math.min(4, Math.max(1, +(v.zoom * f).toFixed(2))) }))
  const clampC = (n: number) => Math.max(-25, Math.min(125, n))
  const openReport = (label: string, value: number) => { setSel({ label, value }); setFloat(false); onSelect?.(label) }
  const share = (v: number) => Math.round((v / total) * 100)

  const onPanStart = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element)?.closest('use, g[data-chip]')) return
    dragMoved.current = false
    drag.current = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy }
    setDragging(true)
  }
  const onPanMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag.current || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const span = 100 / view.zoom
    const dx = ((e.clientX - drag.current.x) / Math.max(rect.width, 1)) * span
    const dy = ((e.clientY - drag.current.y) / Math.max(rect.height, 1)) * span
    if (Math.abs(e.clientX - drag.current.x) + Math.abs(e.clientY - drag.current.y) > 3) dragMoved.current = true
    setView((v) => ({ ...v, cx: clampC(drag.current!.cx - dx), cy: clampC(drag.current!.cy - dy) }))
  }
  const onPanEnd = () => { drag.current = null; setDragging(false) }

  const renderMapCore = (big: boolean) => (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <style>{`@keyframes mapPop { from { transform: scale(0); opacity: 0 } 70% { transform: scale(1.18); opacity: 1 } to { transform: scale(1); opacity: 1 } } .map-pop { transform-box: fill-box; transform-origin: center; animation: mapPop .5s cubic-bezier(.34,1.56,.64,1) both }`}</style>
      <svg
        ref={svgRef}
        viewBox={`${view.cx - 50 / view.zoom} ${view.cy - 50 / view.zoom} ${100 / view.zoom} ${100 / view.zoom}`}
        className={`min-h-0 w-full flex-1 select-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ touchAction: 'none' }}
        onClick={() => { if (!dragMoved.current) setSel(null); dragMoved.current = false }}
        onPointerDown={onPanStart}
        onPointerMove={onPanMove}
        onPointerUp={onPanEnd}
        onPointerLeave={onPanEnd}
        onPointerCancel={onPanEnd}
      >
        <defs>
          <linearGradient id={big ? 'ipdAreaBgF' : 'ipdAreaBg'} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f0fdf4" />
            <stop offset="100%" stopColor="#f0fdfa" />
          </linearGradient>
          <g id="ipdPin">
            <ellipse cx="12" cy="23.2" rx="7.6" ry="2.5" fill="rgba(2,44,34,0.16)" />
            <path d="M19.4 10.2c0 6-7.4 11.3-7.4 11.3S4.6 16.2 4.6 10.2a7.4 7.4 0 0 1 14.8 0Z" fill="currentColor" stroke="#ffffff" strokeWidth="1.5" />
            <circle cx="12" cy="10.2" r="3" fill="#ffffff" />
          </g>
        </defs>
        <rect width="100" height="100" fill={`url(#${big ? 'ipdAreaBgF' : 'ipdAreaBg'})`} fillOpacity="0.62" />
        {Array.from({ length: 9 }).map((_, xi) =>
          Array.from({ length: 9 }).map((__, yi) => (
            <circle key={`${xi}-${yi}`} cx={6 + xi * 11} cy={6 + yi * 11} r="0.26" fill="#a7f3d0" opacity="0.8" />
          ))
        )}
        <path d="M 84 0 C 88 22, 80 55, 86 80 C 89 92, 90 96, 92 100 L 76 100 C 78 88, 74 66, 76 48 C 78 26, 74 10, 72 0 Z" fill="#ccfbf1" stroke="#5eead4" strokeWidth="0.5" opacity="0.9" />
        <text x="76" y="86" fontSize="2.5" fill="#14b8a6" fontWeight="700" transform="rotate(-72 76 86)" style={{ fontFamily: 'sans-serif' }}>HOOGHLY RIVER</text>
        <text x="3.5" y="6" fontSize="3" fontWeight="800" fill="#065f46" letterSpacing="1.2" style={{ fontFamily: 'sans-serif' }}>HOWRAH DISTRICT</text>
        <text x="60" y="97" fontSize="2" fontWeight="600" fill="#94a3b8" style={{ fontFamily: 'sans-serif' }}>KOLKATA →</text>
        {items.map((it, i) => {
          const [x, y] = coords[i]
          const isTop = i < 3
          const active = sel?.label === it.label
          const s = (active ? 1.14 : 1) * (isTop ? 0.82 : 0.58)
          const color = PIN_COLORS[i % PIN_COLORS.length]
          return (
            <g key={`${it.label}-${i}`} className="map-pop" style={{ animationDelay: `${i * 0.08}s` }}
              transform={`translate(${x} ${y}) scale(${s}) translate(-12 -22)`}>
              <title>{`${it.label} — ${it.value} admissions`}</title>
              <use href="#ipdPin"
                onClick={(e) => { e.stopPropagation(); openReport(it.label, it.value) }}
                style={{ color, cursor: 'pointer', transition: 'filter .2s',
                  filter: active ? 'drop-shadow(0 0 2.2 rgba(4,120,87,.85)) drop-shadow(0 1.2 1.6 rgba(2,44,34,.4))' : 'drop-shadow(0 1 1.4 rgba(2,44,34,.3))' }} />
            </g>
          )
        })}
        {items.map((it, i) => {
          const [x, y] = coords[i]
          const isTop = i < 3
          const color = PIN_COLORS[i % PIN_COLORS.length]
          const lbFs = isTop ? 2.2 : 1.9
          const iconS = isTop ? 0.2 : 0.16
          const textW = it.label.length * lbFs * 0.62
          const chipW = textW + 5.2
          const chipH = 4 + (isTop ? 0.4 : 0)
          const cy = y - (isTop ? 0.82 : 0.58) * 22 - chipH / 2 - 1.2
          return (
            <g key={`lb-${it.label}-${i}`} data-chip="1" className="map-pop" style={{ animationDelay: `${i * 0.08}s` }}
              transform={`translate(${x} ${cy})`} onClick={(e) => { e.stopPropagation(); openReport(it.label, it.value) }}>
              <title>{`${it.label} — ${it.value} admissions`}</title>
              <rect x={-chipW / 2} y={-chipH / 2} width={chipW} height={chipH} rx={chipH / 2} fill="rgba(255,255,255,.94)"
                stroke={color} strokeWidth="0.35" style={{ cursor: 'pointer', filter: 'drop-shadow(0 0.6 0.8 rgba(2,44,34,.25))' }} />
              <g transform={`translate(${-chipW / 2 + 2.4} 0.35) scale(${iconS}) translate(-12 -22)`} style={{ color, pointerEvents: 'none' }}>
                <use href="#ipdPin" />
              </g>
              <text x={-chipW / 2 + 5} y={0} fontSize={lbFs} fontWeight={isTop ? 800 : 600} fill={isTop ? '#065f46' : '#334155'}
                dominantBaseline="central" style={{ pointerEvents: 'none', fontFamily: 'sans-serif' }}>
                {it.label}
              </text>
            </g>
          )
        })}
      </svg>

      {/* controls: small close (float) + zoom */}
      <div className="absolute right-2 top-2 z-10 flex flex-col items-center rounded-2xl border border-white/60 bg-white/80 p-1 shadow-lg backdrop-blur">
        {big && (
          <>
            <button title="Close map" onClick={() => setFloat(false)}
              className="flex h-6 w-6 items-center justify-center rounded-full bg-red-500 text-white shadow transition hover:bg-red-600 active:scale-95"><X className="h-3.5 w-3.5" /></button>
            <div className="my-1 h-px w-5 shrink-0 bg-slate-200" />
          </>
        )}
        <button title="Zoom in" onClick={(e) => { e.stopPropagation(); zoomBy(1.5) }} className="flex h-6 w-6 items-center justify-center rounded-lg text-emerald-700 transition hover:bg-emerald-50 active:scale-95"><ZoomIn className="h-3.5 w-3.5" /></button>
        <button title="Zoom out" onClick={(e) => { e.stopPropagation(); zoomBy(1 / 1.5) }} className="flex h-6 w-6 items-center justify-center rounded-lg text-emerald-700 transition hover:bg-emerald-50 active:scale-95"><ZoomOut className="h-3.5 w-3.5" /></button>
        <button title="Reset zoom" onClick={(e) => { e.stopPropagation(); setView((v) => ({ ...v, cx: 50, cy: 50, zoom: 1 })) }} className="flex h-6 w-6 items-center justify-center rounded-lg text-emerald-700 transition hover:bg-emerald-50 active:scale-95"><RotateCcw className="h-3 w-3" /></button>
        {big && <span className="py-0.5 text-[9px] font-black text-slate-500">{Math.round(view.zoom * 100)}%</span>}
      </div>

      {/* expand (card only) */}
      {!big && (
        <div className="absolute left-2 top-2 z-10">
          <button title="Float out · 3D view" onClick={() => setFloat(true)}
            className="flex h-6 items-center gap-1 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-2 text-[10px] font-black text-white shadow-lg transition hover:brightness-110 active:scale-95"><Maximize2 className="h-3 w-3" /> 3D</button>
        </div>
      )}

      {/* selected location info */}
      {sel && (
        <div className={`absolute inset-x-2 bottom-2 z-10 flex items-center gap-2 rounded-xl border p-2 shadow-xl backdrop-blur ${big ? 'border-white/60 bg-white/75' : 'border-emerald-200 bg-white/95'}`} onClick={(e) => e.stopPropagation()}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-600 to-teal-600 text-white"><MapPin className="h-4 w-4" /></span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-black text-slate-800">{sel.label}</div>
            <div className="text-[10px] font-bold text-slate-500">{sel.value.toLocaleString('en-IN')} admissions · {share(sel.value)}% of mapped volume</div>
          </div>
          <button onClick={() => openReport(sel.label, sel.value)}
            className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-black text-white shadow transition hover:bg-emerald-700 active:scale-95">
            Open Report
          </button>
          <button onClick={() => setSel(null)} title="Dismiss" className="shrink-0 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}
    </div>
  )

  return (
    <>
      {/* card variant */}
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-emerald-100 bg-white shadow-inner">
        {renderMapCore(false)}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-emerald-100 bg-emerald-50/60 px-2 py-1 text-[10px] font-bold text-slate-500">
          <span>Marker size ∝ admissions · tap a marker for report</span>
          <span className="inline-flex min-w-0 items-center gap-1"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: PIN_COLORS[0] }} /> <span className="min-w-0 truncate">{items[0].label}</span> · top</span>
        </div>
      </div>

      {/* floating 3D overlay — only the map, semi-transparent glass */}
      {float && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-8">
          <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm" onClick={() => setFloat(false)} />
          <style>{`@keyframes floatMapIn { from { transform: perspective(1400px) rotateX(12deg) translateY(60px) scale(.84); opacity: 0 } to { transform: perspective(1400px) rotateX(0deg) translateY(0) scale(1); opacity: 1 } } @keyframes floatMapSway { 0%,100% { transform: perspective(1400px) rotateX(3deg) translateY(-4px) } 50% { transform: perspective(1400px) rotateX(1.5deg) translateY(-10px) } } .float-map { transform-origin: 50% 50%; animation: floatMapIn .55s cubic-bezier(.22,1,.36,1) both, floatMapSway 7s ease-in-out .6s infinite; }`}</style>
          <div className="pointer-events-none absolute -bottom-8 left-1/2 z-0 h-8 w-[70%] -translate-x-1/2 rounded-[100%] bg-emerald-950/50 blur-2xl" />
          <div className="float-map relative z-10 flex h-[min(72vh,620px)] w-[min(92vw,900px)] flex-col overflow-hidden rounded-3xl border border-white/30 bg-white/50 shadow-[0_40px_90px_-20px_rgba(2,44,34,.6)] backdrop-blur-xl">
            <div className="pointer-events-none absolute inset-x-8 top-0 h-10 rounded-full bg-white/30 blur-2xl" />
            {renderMapCore(true)}
          </div>
        </div>
      )}
    </>
  )
}

function CmpStat({ label, value, up, color }: { label: string; value: string | number; up: boolean; color?: string }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 px-2 py-2 text-center">
      <div className={`text-lg font-black ${color ?? (up ? 'text-emerald-600' : 'text-red-500')}`}>{value}</div>
      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</div>
    </div>
  )
}

function CompareBar({ label, value, color }: { label: string; value: number; color: string }) {
  const w = useBarWidth(value > 0 ? Math.min(100, Math.max(4, (value / Math.max(value, 1)) * 100)) : 0, 0, 1000)
  const max = Math.max(value, 1)
  return (
    <div className="block w-full">
      <div className="mb-1 flex items-center justify-between px-0.5 text-[11px] font-bold text-slate-700">
        <span>{label}</span><span>{value.toLocaleString('en-IN')}</span>
      </div>
      <div className="relative h-4 overflow-hidden rounded-full bg-slate-100 shadow-inner">
        <div className="bar-sheen relative h-full overflow-hidden rounded-full" style={{ width: `${value > 0 ? Math.max(4, (value / max) * 100) : 0}%`, background: color, boxShadow: '0 1px 6px rgba(16,185,129,0.25)' }} />
      </div>
    </div>
  )
}

function InsuredDonut({ total, insured, loading }: { total: number; insured: number; loading: boolean }) {
  const pct = total > 0 ? (insured / total) * 100 : 0
  const nonInsured = Math.max(total - insured, 0)
  const cTotal = useCountUp(total)
  const cIns = useCountUp(insured)
  const cNon = useCountUp(nonInsured)
  const ring = total > 0
    ? `conic-gradient(#10b981 0% ${pct}%, #4e73df ${pct}% 100%)`
    : '#e2e8f0'
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
      <div className="relative h-36 w-36">
        <div className="h-full w-full rounded-full shadow-lg" style={{ background: ring }} />
        <div className="absolute inset-3 rounded-full bg-white" />
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-2xl font-black text-slate-800">{loading ? '—' : cTotal}</div>
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Total Admits</div>
        </div>
      </div>
      <div className="flex w-full items-center justify-around rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-bold">
        <span className="flex items-center gap-1.5 text-slate-700"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Insured <span className="text-emerald-600">{loading ? '—' : cIns}</span></span>
        <span className="flex items-center gap-1.5 text-slate-700"><span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> Others <span className="text-blue-600">{loading ? '—' : cNon}</span></span>
      </div>
    </div>
  )
}

/* ==================== modals ==================== */

function AreaDrilldownModal({ show, onClose, startDate, endDate, records, selectedArea }: {
  show: boolean; onClose: () => void; startDate: string; endDate: string; records: QuizAdm[]; selectedArea: string
}) {
  const [activeArea, setActiveArea] = useState(selectedArea || 'ALL')
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    setActiveArea(selectedArea || 'ALL')
  }, [selectedArea, show])

  const uniqueAreas = useMemo(() => Array.from(new Set(records.map((r) => r._extractedArea || 'OTHER'))).sort(), [records])

  const filtered = useMemo(() => {
    const q2 = searchTerm.toLowerCase()
    return records.filter((r) => {
      const area = r._extractedArea || (r as { Area?: string }).Area || 'OTHER'
      if (activeArea !== 'ALL' && area !== activeArea) return false
      if (!q2) return true
      return [r.PatientName, r.AdmitionNo, r.PhoneNo, r.DoctorName, r.DepartmentName, area]
        .filter(Boolean).some((v) => String(v).toLowerCase().includes(q2))
    })
  }, [records, activeArea, searchTerm])

  const hospitalName = 'LORDS HEALTH CARE'
  if (!show) return null

  const exportExcel = () => {
    const headers = ['SL No', 'Adm No', 'Date', 'Patient Name', 'Age', 'Sex', 'Phone', 'Area', 'Department', 'Doctor', 'Address']
    const rows = filtered.map((r, i) => [
      i + 1, `"${r.AdmitionNo ?? ''}"`, `"${fmtDate(r.AdmitionDate)}"`, `"${r.PatientName ?? ''}"`,
      `"${r.Age ?? ''}"`, `"${r.Sex ?? ''}"`, `"${r.PhoneNo ?? ''}"`, `"${r._extractedArea ?? ''}"`,
      `"${(r.DepartmentName ?? '').replace(/"/g, '""')}"`, `"${(r.DoctorName ?? '').replace(/"/g, '""')}"`,
      `"${[r.Add1, r.Add2, r.Add3].filter(Boolean).join(' ').replace(/"/g, '""')}"`,
    ])
    const csv = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const a = document.createElement('a')
    a.href = encodeURI(csv)
    a.download = `IPD_Area_Report_${activeArea}_${startDate}_${endDate}.csv`
    a.click()
  }

  const exportWord = () => {
    const bodyRows = filtered.map((r, i) => `
      <tr style="${i % 2 === 1 ? 'background-color:#f0fdf4;' : ''}">
        <td>${i + 1}</td><td>${r.AdmitionNo ?? '-'}</td><td>${fmtDate(r.AdmitionDate)}</td>
        <td>${r.PatientName ?? '-'}</td><td>${r.Age ?? '-'}/${r.Sex ?? '-'}</td><td>${r.PhoneNo ?? '-'}</td>
        <td>${r._extractedArea ?? '-'}</td><td>${r.DepartmentName ?? '-'}</td><td>${r.DoctorName ?? '-'}</td>
      </tr>`).join('')
    const html = `<html xmlns:v="urn:schemas-microsoft-com:office:word" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>IPD Area Report</title></head><body>
      <h2 style="color:#047857;font-family:Arial,sans-serif;">${hospitalName}</h2>
      <h3 style="color:#334155;font-family:Arial,sans-serif;">Inpatient (IPD) Area Origin Intelligence & Patient Report</h3>
      <p style="font-size:12px;font-family:Arial,sans-serif;"><strong>Date Range:</strong> ${startDate} to ${endDate} | <strong>Area:</strong> ${activeArea} | <strong>Total Patients:</strong> ${filtered.length}</p>
      <table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:11px;">
        <thead><tr style="background-color:#059669;color:#fff;font-weight:bold;"><th>#</th><th>Adm</th><th>Date</th><th>Patient</th><th>Age/Sex</th><th>Phone</th><th>Area</th><th>Dept</th><th>Doctor</th></tr></thead>
        <tbody>${bodyRows}</tbody></table></body></html>`
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `IPD_Area_Report_${activeArea}_${startDate}_${endDate}.doc`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrint = () => {
    const w = window.open('', '_blank')
    if (!w) return
    const rowsHtml = filtered.map((r, i) => `
      <tr><td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${i + 1}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;font-weight:600;">${r.AdmitionNo ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${fmtDate(r.AdmitionDate)}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;font-weight:600;">${r.PatientName ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${r.PhoneNo ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;color:#059669;">${r._extractedArea ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${r.DepartmentName ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${r.DoctorName ?? '-'}</td></tr>`).join('')
    w.document.write(`<!DOCTYPE html><html><head><title>IPD Area Report - ${hospitalName}</title><style>
      body{font-family:'Segoe UI',Tahoma,sans-serif;padding:20px;color:#0f172a;}
      h1{color:#065f46;margin:0;}th{background-color:#059669;color:#fff;padding:8px;border:1px solid #047857;}td{border:1px solid #cbd5e1;padding:6px;font-size:11px;}table{width:100%;border-collapse:collapse;margin-top:12px;}
      @media print{@page{size:landscape;margin:10mm;}}</style></head><body>
      <h1>${hospitalName}</h1>
      <p><strong>Report:</strong> Inpatient (IPD) Area Origin Intelligence &amp; Patient Report<br/><strong>Date Range:</strong> ${startDate} to ${endDate} | <strong>Area:</strong> ${activeArea} | <strong>Patients:</strong> ${filtered.length}</p>
      <table><thead><tr><th>#</th><th>Adm No</th><th>Date</th><th>Patient</th><th>Phone</th><th>Area</th><th>Dept</th><th>Doctor</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.onload=function(){window.print();}</script></body></html>`)
    w.document.close()
  }

  const pill = (area: string, count: number) => (
    <button key={area} onClick={() => setActiveArea(area)} className={`rounded-full px-3 py-1 text-xs font-bold transition ${activeArea === area ? 'bg-emerald-600 text-white shadow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
      {area} ({count})
    </button>
  )

  return (
    <>
      <div className="fade-in fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[3px]" onClick={onClose} />
      <div className="pointer-events-none fixed inset-0 z-[61] flex items-center justify-center p-3">
        <div className="filter-pop-in pointer-events-auto flex max-h-[88vh] w-full max-w-[1100px] flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl ring-1 ring-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-emerald-700 to-teal-700 px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><MapPin className="h-5 w-5" /></span>
              <div>
                <h3 className="text-base font-black leading-tight">Inpatient (IPD) Area Origin Intelligence &amp; Patient Report</h3>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-emerald-100">
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-bold">IPD</span>
                  <span>•</span><span>{startDate} to {endDate}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={handlePrint} className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/10"><Printer className="h-3.5 w-3.5" /> Print</button>
              <button onClick={exportExcel} className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/10"><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</button>
              <button onClick={exportWord} className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/10"><FileText className="h-3.5 w-3.5" /> Word</button>
              <button onClick={onClose} className="rounded-full bg-white/15 p-2 transition hover:bg-white/25"><X className="h-4 w-4" /></button>
            </div>
          </div>

          <div className="theme-scroll min-h-0 flex-1 overflow-auto p-4">
            <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              <SmallStat label="Total Admissions in Range" value={records.length} color="text-slate-800" border="border-l-emerald-500" />
              <SmallStat label="Selected Area Admissions" value={filtered.length} color="text-emerald-700" border="border-l-emerald-500" />
              <SmallStat label="Active Area" value={activeArea === 'ALL' ? 'All Areas' : activeArea} color="text-blue-700" border="border-l-blue-500" small />
              <SmallStat label="Share of Total" value={`${records.length > 0 ? ((filtered.length / records.length) * 100).toFixed(1) : '0'}%`} color="text-purple-700" border="border-l-purple-500" />
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-white p-2.5 shadow-sm">
              <span className="inline-flex items-center gap-1 px-1 text-xs font-bold text-slate-500"><FilterIcon className="h-3.5 w-3.5" /> Areas:</span>
              {pill('ALL', records.length)}
              {uniqueAreas.map((a) => pill(a, records.filter((r) => (r._extractedArea || 'OTHER') === a).length))}
              <div className="ml-auto flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input className="w-44 bg-transparent text-xs outline-none placeholder:text-slate-400" placeholder="Search patient, adm no, doctor..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                {searchTerm && <button onClick={() => setSearchTerm('')} className="text-slate-400 hover:text-slate-600"><X className="h-3 w-3" /></button>}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
              <div className="theme-scroll max-h-[42vh] min-h-0 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50">
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
                      <th className="w-10 px-3 py-2.5 text-center">#</th>
                      <th className="px-3 py-2.5">Adm No</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Patient Name</th>
                      <th className="px-3 py-2.5">Age/Sex</th>
                      <th className="px-3 py-2.5">Contact</th>
                      <th className="px-3 py-2.5">Area / Address</th>
                      <th className="px-3 py-2.5">Department</th>
                      <th className="px-3 py-2.5">Doctor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 ? (
                      <tr><td colSpan={9} className="px-3 py-12 text-center text-slate-400">No admissions found for the selected area or search criteria.</td></tr>
                    ) : filtered.map((r, i) => (
                      <tr key={r.AdmitionId ?? i} className="border-b border-slate-50 transition-colors hover:bg-emerald-50/40">
                        <td className="px-3 py-2 text-center font-semibold text-slate-400">{i + 1}</td>
                        <td className="whitespace-nowrap px-3 py-2"><span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-mono font-bold text-emerald-700">{r.AdmitionNo ?? '-'}</span></td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">{fmtDate(r.AdmitionDate)}</td>
                        <td className="px-3 py-2 font-bold text-slate-700">{r.PatientName ?? '-'}</td>
                        <td className="px-3 py-2 text-slate-500">{r.Age ? `${r.Age}${r.AgeType ?? 'Y'}` : '-'} / {r.Sex ?? '-'}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">{r.PhoneNo ?? '-'}</td>
                        <td className="px-3 py-2">
                          <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{r._extractedArea ?? 'OTHER'}</span>
                          <span className="ml-1 block text-[10px] text-slate-400">{[r.Add1, r.Add2, r.Add3].filter(Boolean).join(', ') || '-'}</span>
                        </td>
                        <td className="px-3 py-2"><span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">{r.DepartmentName || '-'}</span></td>
                        <td className="px-3 py-2 font-semibold text-slate-600">{r.DoctorName || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between bg-slate-50 px-3 py-2 text-xs text-slate-500">
                <span>Showing <strong>{filtered.length}</strong> of <strong>{records.length}</strong> admissions</span>
                <button onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100">Close</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

function AgentReportModal({ show, onClose, startDate, endDate, records }: {
  show: boolean; onClose: () => void; startDate: string; endDate: string; records: QuizAdm[]
}) {
  const [search, setSearch] = useState('')
  const [activeExec, setActiveExec] = useState('ALL')

  useEffect(() => {
    if (show) { setSearch(''); setActiveExec('ALL') }
  }, [show])

  const executives = useMemo(() => {
    const set = new Set<string>()
    records.forEach((r) => set.add(r.MExecutiveName || 'DIRECT'))
    return ['ALL', ...Array.from(set).sort()]
  }, [records])

  const summary = useMemo(() => {
    const map = new Map<string, number>()
    records.forEach((r) => {
      const k = r.MExecutiveName || 'DIRECT'
      map.set(k, (map.get(k) ?? 0) + 1)
    })
    return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)
  }, [records])

  const filtered = useMemo(() => {
    const q2 = search.toLowerCase()
    return records.filter((r) => {
      const exec = r.MExecutiveName || 'DIRECT'
      if (activeExec !== 'ALL' && exec !== activeExec) return false
      if (!q2) return true
      return [r.PatientName, r.AdmitionNo, r.PhoneNo, r.DoctorName, r.DepartmentName].filter(Boolean).some((v) => String(v).toLowerCase().includes(q2))
    })
  }, [records, activeExec, search])

  const hospitalName = 'LORDS HEALTH CARE'
  if (!show) return null

  const exportExcel = () => {
    const headers = ['#', 'Adm No', 'Date', 'Patient', 'Phone', 'Doctor', 'Department', 'Executive']
    const rows = filtered.map((r, i) => [i + 1, r.AdmitionNo || '', fmtDate(r.AdmitionDate), r.PatientName || '', r.PhoneNo || '', r.DoctorName || '', r.DepartmentName || '', r.MExecutiveName || 'DIRECT'].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    const csv = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows].join('\n')
    const a = document.createElement('a')
    a.href = encodeURI(csv)
    a.download = `IPD_Agent_Report_${startDate}_${endDate}.csv`
    a.click()
  }

  const exportWord = () => {
    const bodyRows = filtered.map((r, i) => `
      <tr style="${i % 2 === 1 ? 'background-color:#f0fdf4;' : ''}"><td>${i + 1}</td><td>${r.AdmitionNo ?? '-'}</td>
      <td>${fmtDate(r.AdmitionDate)}</td><td>${r.PatientName ?? '-'}</td><td>${r.PhoneNo ?? '-'}</td>
      <td>${r.DoctorName ?? '-'}</td><td>${r.DepartmentName ?? '-'}</td><td>${r.MExecutiveName || 'DIRECT'}</td></tr>`).join('')
    const html = `<html xmlns:v="urn:schemas-microsoft-com:office:word" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>IPD Agent Report</title></head><body>
      <h2 style="color:#047857;font-family:Arial,sans-serif;">${hospitalName}</h2>
      <h3 style="color:#334155;font-family:Arial,sans-serif;">IPD Agent / Marketing Executive Report (${startDate || ''} to ${endDate || ''})</h3>
      <p style="font-size:12px;font-family:Arial,sans-serif;"><strong>Executive:</strong> ${activeExec} | <strong>Admissions:</strong> ${filtered.length}</p>
      <table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:11px;">
        <thead><tr style="background-color:#059669;color:#fff;font-weight:bold;"><th>#</th><th>Adm</th><th>Date</th><th>Patient</th><th>Phone</th><th>Doctor</th><th>Dept</th><th>Executive</th></tr></thead>
        <tbody>${bodyRows}</tbody></table></body></html>`
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `IPD_Agent_Report_${startDate}_${endDate}.doc`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrint = () => {
    const w = window.open('', '_blank')
    if (!w) return
    const rowsHtml = filtered.map((r, i) => `
      <tr><td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${i + 1}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;font-weight:600;">${r.AdmitionNo ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${fmtDate(r.AdmitionDate)}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;font-weight:600;">${r.PatientName ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${r.PhoneNo ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${r.DoctorName ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${r.DepartmentName ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;color:#059669;">${r.MExecutiveName || 'DIRECT'}</td></tr>`).join('')
    w.document.write(`<!DOCTYPE html><html><head><title>IPD Agent Report - ${hospitalName}</title><style>
      body{font-family:'Segoe UI',Tahoma,sans-serif;padding:20px;color:#0f172a;}
      h1{color:#065f46;margin:0;}th{background-color:#059669;color:#fff;padding:8px;border:1px solid #047857;}td{border:1px solid #cbd5e1;padding:6px;font-size:11px;}table{width:100%;border-collapse:collapse;margin-top:12px;}
      @media print{@page{size:landscape;margin:10mm;}}</style></head><body>
      <h1>${hospitalName}</h1>
      <p><strong>Report:</strong> IPD Agent / Marketing Executive Report (${startDate || ''} to ${endDate || ''})<br/><strong>Executive:</strong> ${activeExec} | <strong>Admissions:</strong> ${filtered.length}</p>
      <table><thead><tr><th>#</th><th>Adm No</th><th>Date</th><th>Patient</th><th>Phone</th><th>Doctor</th><th>Dept</th><th>Executive</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.onload=function(){window.print();}</script></body></html>`)
    w.document.close()
  }

  return (
    <>
      <div className="fade-in fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[3px]" onClick={onClose} />
      <div className="pointer-events-none fixed inset-0 z-[61] flex items-center justify-center p-3">
        <div className="filter-pop-in pointer-events-auto flex max-h-[88vh] w-full max-w-[1050px] flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl ring-1 ring-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-emerald-700 to-teal-700 px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><UserRound className="h-5 w-5" /></span>
              <div>
                <h3 className="text-base font-black leading-tight">IPD Agent / Marketing Executive Report</h3>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-emerald-100">
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-bold">{startDate} to {endDate}</span>
                  <span>•</span><span>{filtered.length} admission(s)</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={handlePrint} className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/10"><Printer className="h-3.5 w-3.5" /> Print</button>
              <button onClick={exportExcel} className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/10"><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</button>
              <button onClick={exportWord} className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/10"><FileText className="h-3.5 w-3.5" /> Word</button>
              <button onClick={onClose} className="rounded-full bg-white/15 p-2 transition hover:bg-white/25"><X className="h-4 w-4" /></button>
            </div>
          </div>

          <div className="theme-scroll min-h-0 flex-1 overflow-auto p-4">
            <div className="mb-3 flex flex-wrap gap-2">
              {summary.slice(0, 12).map((s) => (
                <button key={s.name} onClick={() => setActiveExec(activeExec === s.name ? 'ALL' : s.name)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${activeExec === s.name ? 'bg-emerald-600 text-white shadow' : 'border border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'}`}>
                  <SearchCheck className="h-3 w-3" /> {s.name}
                  <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-black">{s.count}</span>
                </button>
              ))}
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-white p-2.5 shadow-sm">
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input className="w-52 bg-transparent text-xs outline-none placeholder:text-slate-400" placeholder="Search patient, adm no, doctor..." value={search} onChange={(e) => setSearch(e.target.value)} />
                {search && <button onClick={() => setSearch('')} className="text-slate-400 hover:text-slate-600"><X className="h-3 w-3" /></button>}
              </div>
              <select value={activeExec} onChange={(e) => setActiveExec(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 outline-none focus:border-emerald-400">
                {executives.map((ex) => <option key={ex} value={ex}>{ex}</option>)}
              </select>
              <span className="ml-auto text-xs font-semibold text-slate-400"><strong className="text-emerald-600">{filtered.length}</strong> of {records.length} admissions</span>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
              <div className="theme-scroll max-h-[48vh] min-h-0 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-emerald-50">
                    <tr className="border-b border-emerald-200 text-[10px] uppercase tracking-wide text-emerald-900">
                      <th className="w-10 px-3 py-2.5">#</th>
                      <th className="px-3 py-2.5">Adm No</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Patient Name</th>
                      <th className="px-3 py-2.5">Phone</th>
                      <th className="px-3 py-2.5">Doctor</th>
                      <th className="px-3 py-2.5">Department</th>
                      <th className="px-3 py-2.5">Executive</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 ? (
                      <tr><td colSpan={8} className="px-3 py-12 text-center text-slate-400">No admissions found for the selected filter.</td></tr>
                    ) : filtered.map((r, i) => {
                      const exec = r.MExecutiveName || 'DIRECT'
                      return (
                        <tr key={r.AdmitionId ?? i} className="border-b border-slate-50 transition-colors hover:bg-emerald-50/40">
                          <td className="px-3 py-2 text-center font-semibold text-slate-400">{i + 1}</td>
                          <td className="whitespace-nowrap px-3 py-2 font-mono font-bold text-emerald-700">{r.AdmitionNo ?? '-'}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-500">{fmtDate(r.AdmitionDate)}</td>
                          <td className="px-3 py-2 font-bold text-slate-700">{r.PatientName ?? '-'}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-slate-500">{r.PhoneNo ?? '-'}</td>
                          <td className="px-3 py-2 font-semibold text-slate-600">{r.DoctorName || '-'}</td>
                          <td className="px-3 py-2"><span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700">{r.DepartmentName || '-'}</span></td>
                          <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${exec === 'DIRECT' ? 'bg-sky-50 text-sky-700' : 'bg-emerald-100 text-emerald-800'}`}>{exec}</span></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between bg-slate-50 px-3 py-2 text-xs text-slate-500">
                <span>Showing <strong>{filtered.length}</strong> admissions</span>
                <button onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100">Close</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

function SmallStat({ label, value, color, border, small }: { label: string; value: string | number; color: string; border: string; small?: boolean }) {
  return (
    <div className={`rounded-xl border border-slate-100 border-l-4 bg-white p-3 shadow-sm ${border}`}>
      <div className="text-[11px] font-semibold text-slate-400">{label}</div>
      <div className={`mt-1 font-black ${small ? 'truncate text-sm' : 'text-xl'} ${color}`}>{value}</div>
    </div>
  )
}