'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Microscope, CalendarDays, Search, RotateCcw, X, TrendingUp, LayoutDashboard, TestTube2,
  Ban, Wallet, Phone, MapPin, Printer, FileSpreadsheet, Filter as FilterIcon,
  CircleCheckBig, AlertTriangle, ChevronDown, FlaskConical, Boxes,
} from 'lucide-react'

type DiaTest = {
  TestId: string | null
  TestName: string | null
  Cancel: string | null
  Rate: string | null
  Reported: string | null
  DepartmentName: string | null
}

type DiaCase = {
  CaseId: string
  CaseNo: string | null
  PatientName: string | null
  CaseDate: string | null
  Phone: string | null
  MobileNo: string | null
  Add1: string | null
  Add2: string | null
  Add3: string | null
  Area: string | null
  Age: number | null
  AgeType: string | null
  Sex: string | null
  GrossAmt: number | null
  Amount: number | null
  Total: number | null
  Balance: number | null
  CancelTest: number | null
  CancelR: string | null
  CancelDate: string | null
  DoctorId: number | null
  DoctorName: string | null
  tests: DiaTest[]
}

type CancelledRow = {
  CaseId: string
  PatientName: string | null
  CaseDate: string | null
  Phone: string | null
  TestName: string | null
  TestId: string | null
  Reason: string | null
  CancelDate: string | null
}

type NamedCount = { label: string; value: number }

type DiaData = {
  totalCases: number
  totalPatients: number
  cancelledCases: number
  male: number
  female: number
  totalGrossAmt: number
  totalNetAmt: number
  totalTests: number
  cancelledTests: number
  pendingTests: number
  statsCompare: { today: number; yesterday: number; this_month: number; last_month: number; this_year: number; last_year: number }
  cases: DiaCase[]
  topTests: { TestName: string; total_tests: number }[]
  topDepts: { DepartmentName: string; total_tests: number }[]
  bookings: { id: number; name: string | null; phone: string | null; status: string | null; test_name: string | null; appointment_date: string | null; booking_date: string | null }[]
  camping: { camping_id: number; camping_name: string; location: string | null; start_date: string | null; end_date: string | null; total_leads: number }[]
  campingGrandTotal: number
  cancelledDetail: CancelledRow[]
}

type DiaCaseArea = DiaCase & { _extractedArea?: string }

const KNOWN_AREAS = [
  'SHIBPUR', 'SANKRAIL', 'DOMJUR', 'SALAP', 'ANKURHATI', 'HOWRAH', 'KADAMTALA', 'BALIKHAL', 'CHATTERJEE HAT',
  'LILUAH', 'BALLY', 'KOLKATA', 'ULUBERIA', 'ANDUL', 'SANTRAGACHI', 'MOURIGRAM', 'DASRATH', 'RAMRAJATALA',
  'BELUR', 'CHANDITALA', 'BAGNAN', 'AMTA', 'PANCHLA', 'BAURIA', 'ALAMPUR', 'NABANNA', 'MANDIRTALA', 'BATANAGAR',
  'MAHESHTALA', 'SERAMPORE', 'RISHRA', 'KONNAGAR', 'UTTARPARA', 'DANKUNI', 'SINGUR', 'TARAKESWAR', 'HOOGHLY',
]

function extractArea(item: Partial<DiaCaseArea>): string {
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

function groupRecordsByArea(records: DiaCaseArea[]): { Area: string; totalPatients: number; records: DiaCase[] }[] {
  const map = new Map<string, { Area: string; totalPatients: number; records: DiaCase[] }>()
  records.forEach((rec) => {
    const area = rec._extractedArea || extractArea(rec)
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

function fmtMoney(v: number): string {
  return '₹' + Math.round(v || 0).toLocaleString('en-IN')
}

function isCancelled(cancel: string | null | undefined): boolean {
  const v = String(cancel ?? '').trim().toUpperCase()
  return v === '1' || v === 'Y'
}

function isPending(cancel: string | null | undefined): boolean {
  return String(cancel ?? '').trim() === '2'
}

/** Mirrors the legacy badge colours: '0'/null = reported, '2' = pending, '1'/'Y' = cancelled. */
function testBadge(cancel: string | null | undefined): { label: string; cls: string } {
  if (isCancelled(cancel)) return { label: 'Cancelled', cls: 'bg-rose-100 text-rose-700 ring-1 ring-rose-200' }
  if (isPending(cancel)) return { label: 'Pending', cls: 'bg-amber-100 text-amber-800 ring-1 ring-amber-200' }
  return { label: 'Reported', cls: 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200' }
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
    if (targetPct <= 0) return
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
  return targetPct <= 0 ? 0 : w
}

const STYLE = { fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 } as const

const BAR_GRADIENTS = [
  'linear-gradient(90deg,#0369a1 0%,#0ea5e9 55%,#38bdf8 100%)',
  'linear-gradient(90deg,#4338ca 0%,#6366f1 55%,#818cf8 100%)',
  'linear-gradient(90deg,#047857 0%,#10b981 55%,#34d399 100%)',
  'linear-gradient(90deg,#b45309 0%,#f59e0b 55%,#fbbf24 100%)',
  'linear-gradient(90deg,#be185d 0%,#ec4899 55%,#f472b6 100%)',
]

export default function DiagnosticDashboardPage({ embedded = false }: { embedded?: boolean }) {
  const todayStr = new Date().toISOString().split('T')[0]
  const [fromDate, setFromDate] = useState(todayStr)
  const [toDate, setToDate] = useState(todayStr)
  const [appliedStart, setAppliedStart] = useState(todayStr)
  const [appliedEnd, setAppliedEnd] = useState(todayStr)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<DiaData | null>(null)
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [quick, setQuick] = useState('')
  const [cmpMode, setCmpMode] = useState<'daily' | 'monthly' | 'yearly'>('daily')
  const [showAreaModal, setShowAreaModal] = useState(false)
  const [selectedArea, setSelectedArea] = useState('ALL')
  const [showCancelledModal, setShowCancelledModal] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const requestKey = `${appliedStart}|${appliedEnd}`
  // Derived, not stored: avoids a setState-in-effect cascade on every range change.
  const loading = settledKey !== requestKey

  // Subscribe to the API for the active range. setState only runs in the async
  // callback, and the cleanup flag drops responses from superseded requests.
  useEffect(() => {
    let active = true
    const key = requestKey
    fetch(`/api/diagnostic-dashboard?fromDate=${appliedStart}&toDate=${appliedEnd}`)
      .then((x) => x.json())
      .then((res) => {
        if (!active) return
        if (!res.success) throw new Error(res.message || 'Failed to load dashboard')
        setData(res.data)
        setExpanded(new Set())
        setError(null)
      })
      .catch((e: unknown) => {
        if (!active) return
        setError(e instanceof Error ? e.message : 'Failed to load dashboard')
      })
      .finally(() => {
        if (active) setSettledKey(key)
      })
    return () => {
      active = false
    }
  }, [appliedStart, appliedEnd, requestKey])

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

  const cases = useMemo(() => data?.cases ?? [], [data])
  const casesWithArea = useMemo<DiaCaseArea[]>(() => cases.map((c) => ({ ...c, _extractedArea: extractArea(c) })), [cases])
  const areaWise = useMemo(() => groupRecordsByArea(casesWithArea), [casesWithArea])

  const q = quick.trim().toLowerCase()
  const filteredCases = useMemo(() => {
    if (!q) return cases
    return cases.filter((c) =>
      [c.PatientName, c.CaseId, c.CaseNo, c.Phone, c.MobileNo, c.DoctorName, c.Sex]
        .filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
    )
  }, [cases, q])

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

  const totalCases = data?.totalCases ?? 0
  const totalTests = data?.totalTests ?? 0
  const cancelledTests = data?.cancelledTests ?? 0
  const pendingTests = data?.pendingTests ?? 0
  const reportedTests = Math.max(totalTests - cancelledTests - pendingTests, 0)
  const revenue = data?.totalGrossAmt ?? 0

  const days = useMemo(() => {
    const s = new Date(`${appliedStart}T00:00:00`)
    const e = new Date(`${appliedEnd}T00:00:00`)
    return Math.abs(e.getTime() - s.getTime()) / 86400000 + 1
  }, [appliedStart, appliedEnd])

  const sc = data?.statsCompare ?? { today: 0, yesterday: 0, this_month: 0, last_month: 0, this_year: 0, last_year: 0 }
  const cmp = cmpMode === 'monthly'
    ? { current: sc.this_month, previous: sc.last_month }
    : cmpMode === 'yearly'
      ? { current: sc.this_year, previous: sc.last_year }
      : { current: sc.today, previous: sc.yesterday }
  const diff = cmp.current - cmp.previous
  const pct = cmp.previous === 0 ? (cmp.current === 0 ? 0 : 100) : Number(((diff / cmp.previous) * 100).toFixed(2))

  const cCases = useCountUp(totalCases)
  const cTests = useCountUp(totalTests)
  const cCancel = useCountUp(cancelledTests)
  const cRevenue = useCountUp(revenue)

  const topTests: NamedCount[] = (data?.topTests ?? []).map((t) => ({ label: t.TestName, value: t.total_tests }))

  const toggleExpanded = (caseId: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(caseId)) next.delete(caseId)
      else next.add(caseId)
      return next
    })
  }

  return (
    <div className={`flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] min-h-0 flex-col gap-2.5 ${embedded ? 'p-0' : 'p-2'} sm:p-3`} style={STYLE}>
      {/* ===== Header ===== */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-r from-sky-900 via-sky-700 to-cyan-600 px-3 py-2.5 shadow-lg shadow-sky-900/20 sm:px-4">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/4 h-40 w-40 rounded-full bg-cyan-300/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-3">
            <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 shadow-inner backdrop-blur">
              <Microscope className="h-6 w-6 text-white" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-black tracking-wide text-white">DIAGNOSTIC COMMAND CENTER</h1>
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-amber-950">LIVE</span>
              </div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-100">
                <LayoutDashboard className="h-3 w-3" /> Pathology &amp; diagnostics ·{' '}
                <span className="rounded-md bg-white/15 px-1.5 py-0.5 font-black">{Math.round(days)} day range</span>
                <TrendingUp className="ml-1 h-3 w-3" /> {totalCases.toLocaleString('en-IN')} cases
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {loading
              ? <span className="flex h-8 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-[10px] font-black text-white backdrop-blur"><span className="inline-block h-2.5 w-2.5 animate-spin rounded-full border-2 border-white border-t-transparent" /> SYNCING</span>
              : <span className="flex h-8 items-center gap-2 rounded-xl bg-white/12 px-3 text-[10px] font-black text-sky-100 backdrop-blur"><span className="relative inline-flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-300 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-300" /></span>LAST SYNC {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
          </div>
        </div>

        {/* controls dock */}
        <div className="relative mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-white/10 p-2 backdrop-blur">
          <button
            onClick={() => setShowCancelledModal(true)}
            className="relative inline-flex h-9 items-center gap-1.5 overflow-hidden rounded-lg bg-gradient-to-r from-rose-600 to-red-700 px-3 text-xs font-black text-white shadow-lg shadow-rose-900/30 transition hover:brightness-110 active:scale-95"
          >
            <Ban className="h-3.5 w-3.5" /> Cancelled Tests
            <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] font-black">{cancelledTests}</span>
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
                  className={`relative z-10 py-1.5 text-[11px] font-black transition-colors ${active ? 'text-sky-700' : 'text-white/70 hover:text-white'}`}>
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
              placeholder="Filter case / patient / doctor…"
              value={quick}
              onChange={(e) => setQuick(e.target.value)}
            />
            {quick && <button onClick={() => setQuick('')} className="text-white/60 transition hover:text-white"><X className="h-3.5 w-3.5" /></button>}
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {q && <span className="whitespace-nowrap rounded-lg bg-amber-400/90 px-2 py-1.5 text-[11px] font-black text-amber-950">{filteredCases.length} / {cases.length} matched</span>}
            <button onClick={() => applyRange()}
              className="relative flex h-9 items-center gap-1.5 overflow-hidden rounded-lg bg-white px-4 text-xs font-black text-sky-700 shadow-lg shadow-black/10 transition hover:shadow-xl">
              <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-sky-100/80 to-transparent transition-transform duration-700 hover:translate-x-full" />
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
        <CompactStat icon={<FlaskConical className="h-5 w-5" />} gradient="linear-gradient(135deg,#0ea5e9,#0369a1)" label="Total Cases" value={cCases.toLocaleString('en-IN')} hint={`${totalTests.toLocaleString('en-IN')} test lines`} loading={loading} />
        <CompactStat icon={<TestTube2 className="h-5 w-5" />} gradient="linear-gradient(135deg,#6366f1,#4338ca)" label="Total Tests" value={cTests.toLocaleString('en-IN')} hint="Active & conducted" loading={loading} />
        <button onClick={() => setShowCancelledModal(true)} className="text-left" title="View cancelled tests detail">
          <CompactStat icon={<Ban className="h-5 w-5" />} gradient="linear-gradient(135deg,#ef4444,#b91c1c)" label="Cancelled Tests" value={cCancel.toLocaleString('en-IN')} hint={`${pendingTests.toLocaleString('en-IN')} pending`} loading={loading} />
        </button>
        <CompactStat icon={<Wallet className="h-5 w-5" />} gradient="linear-gradient(135deg,#10b981,#047857)" label="Diagnostic Revenue" value={fmtMoney(cRevenue)} hint="Gross billed amount" loading={loading} />
      </div>

      {/* ===== Test list + comparison ===== */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5">
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="min-h-0 md:col-span-7">
            <SectionCard title="Patient Test List" badge={q ? `${filteredCases.length}/${cases.length}` : String(cases.length)} icon={<Boxes className="h-4 w-4" />}>
              <div className="theme-scroll min-h-0 flex-1 overflow-auto">
                <table className="w-full text-left">
                  <thead className="sticky top-0 z-10 bg-slate-50">
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
                      <th className="w-8 px-2 py-2">#</th>
                      <th className="px-2 py-2">Case</th>
                      <th className="px-2 py-2">Patient</th>
                      <th className="px-2 py-2">Tests</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCases.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-10 text-center text-slate-400">
                          {cases.length === 0 ? 'No diagnostic cases in the selected range' : 'No cases match your search'}
                        </td>
                      </tr>
                    ) : filteredCases.map((c, i) => {
                      const isOpen = expanded.has(c.CaseId)
                      const VISIBLE = 3
                      const shown = isOpen ? c.tests : c.tests.slice(0, VISIBLE)
                      const hidden = c.tests.length - shown.length
                      return (
                        <tr key={c.CaseId} className="border-b border-slate-50 align-top transition-colors hover:bg-sky-50/50">
                          <td className="px-2 py-2 text-[11px] font-bold text-slate-400">{i + 1}</td>
                          <td className="whitespace-nowrap px-2 py-2">
                            <span className="rounded-md bg-sky-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-sky-700">{c.CaseId}</span>
                            <span className="mt-0.5 block text-[10px] text-slate-400">{fmtDate(c.CaseDate)}</span>
                          </td>
                          <td className="px-2 py-2">
                            <div className="text-xs font-bold text-slate-700">{c.PatientName ?? '-'}</div>
                            <div className="text-[10px] text-slate-400">
                              {c.Age ? `${c.Age}${c.AgeType ?? 'Y'}` : '-'} / {c.Sex ?? '-'}
                              {c.Phone ? ` · ${c.Phone}` : ''}
                            </div>
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex flex-wrap gap-1">
                              {shown.map((t, ti) => {
                                const badge = testBadge(t.Cancel)
                                return (
                                  <span key={`${t.TestId}-${ti}`} title={`${t.TestName ?? 'Test'} · ${badge.label}${t.Rate ? ` · ${fmtMoney(Number(t.Rate))}` : ''}`}
                                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                                    {t.TestName ?? `Test #${t.TestId ?? ti + 1}`}
                                  </span>
                                )
                              })}
                              {c.tests.length > VISIBLE && (
                                <button onClick={() => toggleExpanded(c.CaseId)}
                                  className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 transition hover:bg-slate-200">
                                  {isOpen ? 'Show less' : `+${hidden}`}
                                  <ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>

          <div className="min-h-0 md:col-span-5">
            <SectionCard title="Case Comparison" badge={cmpMode.toUpperCase()} icon={<TrendingUp className="h-4 w-4" />}
              action={
                <div className="flex gap-1 rounded-full bg-white/15 p-0.5">
                  {(['daily', 'monthly', 'yearly'] as const).map((m) => (
                    <button key={m} onClick={() => setCmpMode(m)}
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-black transition ${cmpMode === m ? 'bg-white text-sky-700' : 'text-white/80 hover:text-white'}`}>
                      {m === 'daily' ? 'D' : m === 'monthly' ? 'M' : 'Y'}
                    </button>
                  ))}
                </div>
              }>
              <div className="flex min-h-0 flex-1 flex-col gap-2">
                <div className="grid grid-cols-3 gap-2">
                  <CmpStat label="Current" value={cmp.current} up color="#0ea5e9" />
                  <CmpStat label="Diff" value={(diff >= 0 ? '+' : '') + diff} up={diff >= 0} />
                  <CmpStat label="Change" value={`${diff >= 0 ? '+' : ''}${pct}%`} up={diff >= 0} />
                </div>
                <CompareBar label="Previous" value={cmp.previous} color="linear-gradient(90deg,#4338ca,#6366f1,#818cf8)" />
                <CompareBar label="Current" value={cmp.current} color="linear-gradient(90deg,#0369a1,#0ea5e9,#38bdf8)" />
                <p className="mt-auto text-center text-[10px] font-semibold text-slate-400">
                  Cases compared across the facility · {cmpMode === 'daily' ? 'Today vs Yesterday' : cmpMode === 'monthly' ? 'This Month vs Last Month' : 'This Year vs Last Year'}
                </p>
              </div>
            </SectionCard>
          </div>
        </div>

        {/* ===== Charts ===== */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="min-h-0 md:col-span-4">
            <SectionCard title="Top Patient Origin Areas" badge="TOP 5" icon={<MapPin className="h-4 w-4" />}
              action={
                <button onClick={() => { setSelectedArea('ALL'); setShowAreaModal(true) }}
                  className="rounded-full border border-white/40 px-2 py-0.5 text-[10px] font-bold text-white transition hover:bg-white/10">
                  Report
                </button>
              }>
              <BarList
                items={areaWise.slice(0, 5).map((a, i) => ({ label: a.Area, value: a.totalPatients, rank: i + 1 }))}
                onBarClick={(label) => { setSelectedArea(label); setShowAreaModal(true) }}
                empty="No area data in range"
              />
            </SectionCard>
          </div>
          <div className="min-h-0 md:col-span-4">
            <SectionCard title="Most Performed Tests" badge="TOP 5" icon={<TestTube2 className="h-4 w-4" />}>
              <BarList
                items={topTests.slice(0, 5).map((t, i) => ({ label: t.label, value: t.value, rank: i + 1 }))}
                colors={[BAR_GRADIENTS[1], BAR_GRADIENTS[0], BAR_GRADIENTS[2], BAR_GRADIENTS[3], BAR_GRADIENTS[4]]}
                empty="No test data in range"
              />
            </SectionCard>
          </div>
          <div className="min-h-0 md:col-span-4">
            <SectionCard title="Test Status Split" badge="FIG 1" icon={<CircleCheckBig className="h-4 w-4" />}>
              <StatusDonut
                reported={reportedTests}
                pending={pendingTests}
                cancelled={cancelledTests}
                total={totalTests}
                loading={loading}
              />
            </SectionCard>
          </div>
        </div>
      </div>

      {showCancelledModal && (
        <CancelledTestsModal
          show={showCancelledModal}
          onClose={() => setShowCancelledModal(false)}
          rows={data?.cancelledDetail ?? []}
          totalCancelled={cancelledTests}
          startDate={appliedStart}
          endDate={appliedEnd}
        />
      )}

      {showAreaModal && (
        <AreaDrilldownModal
          show={showAreaModal}
          onClose={() => setShowAreaModal(false)}
          startDate={appliedStart}
          endDate={appliedEnd}
          records={casesWithArea}
          selectedArea={selectedArea}
        />
      )}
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
      <div className="flex shrink-0 min-w-0 items-center justify-between gap-2 bg-gradient-to-r from-sky-600 to-cyan-600 px-3 py-2 text-white">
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

function BarList({ items, onBarClick, colors = BAR_GRADIENTS, empty = 'No data in range' }: {
  items: { label: string; value: number; rank?: number }[]
  onBarClick?: (label: string) => void
  colors?: string[]
  empty?: string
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
              <span className="shrink-0 text-[11px] font-black text-sky-700">{it.value} <span className="font-semibold text-slate-400">│ {Math.round((it.value / max) * 100)}%</span></span>
            </div>
            <div className={`relative h-3.5 overflow-hidden rounded-full bg-slate-100 shadow-inner transition ${onBarClick ? 'group-hover:ring-2 group-hover:ring-sky-200' : ''}`}>
              <div className="bar-sheen relative h-full overflow-hidden rounded-full" style={{ width: `${Math.round((it.value / max) * 100)}%`, background: colors[i % colors.length], boxShadow: '0 1px 6px rgba(2,132,199,0.2)' }} />
            </div>
          </button>
        ))}
      </div>
    </div>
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
  const max = Math.max(value, 1)
  const pct = value > 0 ? Math.max(4, (value / max) * 100) : 0
  const w = useBarWidth(pct, 0, 1000)
  return (
    <div className="block w-full">
      <div className="mb-1 flex items-center justify-between px-0.5 text-[11px] font-bold text-slate-700">
        <span>{label}</span><span>{value.toLocaleString('en-IN')}</span>
      </div>
      <div className="relative h-4 overflow-hidden rounded-full bg-slate-100 shadow-inner">
        <div className="bar-sheen relative h-full overflow-hidden rounded-full" style={{ width: `${w}%`, background: color, boxShadow: '0 1px 6px rgba(2,132,199,0.25)' }} />
      </div>
    </div>
  )
}

function StatusDonut({ reported, pending, cancelled, total, loading }: { reported: number; pending: number; cancelled: number; total: number; loading: boolean }) {
  const safeTotal = total > 0 ? total : 1
  const pReported = (reported / safeTotal) * 100
  const pPending = (pending / safeTotal) * 100
  const cTotal = useCountUp(total)
  const cRep = useCountUp(reported)
  const cPen = useCountUp(pending)
  const cCan = useCountUp(cancelled)

  const ring = total > 0
    ? `conic-gradient(#10b981 0% ${pReported}%, #f59e0b ${pReported}% ${pReported + pPending}%, #ef4444 ${pReported + pPending}% 100%)`
    : '#e2e8f0'

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
      <div className="relative h-36 w-36">
        <div className="h-full w-full rounded-full shadow-lg" style={{ background: ring }} />
        <div className="absolute inset-3 rounded-full bg-white" />
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-2xl font-black text-slate-800">{loading ? '—' : cTotal}</div>
          <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Total Tests</div>
        </div>
      </div>
      <div className="flex w-full items-center justify-around rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-bold">
        <span className="flex items-center gap-1.5 text-slate-700"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Reported <span className="text-emerald-600">{loading ? '—' : cRep}</span></span>
        <span className="flex items-center gap-1.5 text-slate-700"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Pending <span className="text-amber-600">{loading ? '—' : cPen}</span></span>
        <span className="flex items-center gap-1.5 text-slate-700"><span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Cancelled <span className="text-rose-600">{loading ? '—' : cCan}</span></span>
      </div>
    </div>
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

/* ==================== modals ==================== */

function CancelledTestsModal({ show, onClose, rows, totalCancelled, startDate, endDate }: {
  show: boolean
  onClose: () => void
  rows: CancelledRow[]
  totalCancelled: number
  startDate: string
  endDate: string
}) {
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const q2 = search.trim().toLowerCase()
    if (!q2) return rows
    return rows.filter((r) =>
      [r.PatientName, r.CaseId, r.TestName, r.Phone, r.Reason].filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q2))
    )
  }, [rows, search])

  if (!show) return null

  const exportExcel = () => {
    const headers = ['#', 'Case ID', 'Date', 'Patient', 'Phone', 'Test', 'Reason']
    const body = filtered.map((r, i) => [
      i + 1, r.CaseId, fmtDate(r.CaseDate), r.PatientName ?? '', r.Phone ?? '', r.TestName ?? '', r.Reason ?? '',
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    const csv = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...body].join('\n')
    const a = document.createElement('a')
    a.href = encodeURI(csv)
    a.download = `Diagnostic_Cancelled_Tests_${startDate}_${endDate}.csv`
    a.click()
  }

  const handlePrint = () => {
    const w = window.open('', '_blank')
    if (!w) return
    const rowsHtml = filtered.map((r, i) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${i + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;font-weight:600;">${r.CaseId}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${fmtDate(r.CaseDate)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;font-weight:600;">${r.PatientName ?? '-'}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${r.Phone ?? '-'}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;color:#b91c1c;">${r.TestName ?? '-'}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${r.Reason ?? '-'}</td>
      </tr>`).join('')
    w.document.write(`<!DOCTYPE html><html><head><title>Cancelled Diagnostic Tests - LORDS HEALTH CARE</title><style>
      body{font-family:'Segoe UI',Tahoma,sans-serif;padding:20px;color:#0f172a;}
      h1{color:#b91c1c;margin:0;}th{background-color:#b91c1c;color:#fff;padding:8px;border:1px solid #991b1b;}
      td{border:1px solid #cbd5e1;padding:6px;font-size:11px;}table{width:100%;border-collapse:collapse;margin-top:12px;}
      @media print{@page{size:landscape;margin:10mm;}}</style></head><body>
      <h1>LORDS HEALTH CARE</h1>
      <p><strong>Report:</strong> Cancelled Diagnostic Tests<br/><strong>Date Range:</strong> ${startDate} to ${endDate} | <strong>Cancelled:</strong> ${filtered.length}</p>
      <table><thead><tr><th>#</th><th>Case</th><th>Date</th><th>Patient</th><th>Phone</th><th>Test</th><th>Reason</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.onload=function(){window.print();}</script></body></html>`)
    w.document.close()
  }

  return (
    <>
      <div className="fade-in fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[3px]" onClick={onClose} />
      <div className="pointer-events-none fixed inset-0 z-[61] flex items-center justify-center p-3">
        <div className="filter-pop-in pointer-events-auto flex max-h-[88vh] w-full max-w-[1000px] flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl ring-1 ring-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-rose-700 to-red-700 px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><Ban className="h-5 w-5" /></span>
              <div>
                <h3 className="text-base font-black leading-tight">Cancelled Diagnostic Tests</h3>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-rose-100">
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-bold">{startDate} to {endDate}</span>
                  <span>•</span><span>{totalCancelled} cancelled in range</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={handlePrint} className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/10"><Printer className="h-3.5 w-3.5" /> Print</button>
              <button onClick={exportExcel} className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/10"><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</button>
              <button onClick={onClose} className="rounded-full bg-white/15 p-2 transition hover:bg-white/25"><X className="h-4 w-4" /></button>
            </div>
          </div>

          <div className="theme-scroll min-h-0 flex-1 overflow-auto p-4">
            <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              <SmallStat label="Cancelled in Range" value={totalCancelled} color="text-rose-600" border="border-l-rose-500" />
              <SmallStat label="Listed Here" value={filtered.length} color="text-slate-800" border="border-l-slate-400" />
              <SmallStat label="Distinct Cases Shown" value={new Set(filtered.map((r) => r.CaseId)).size} color="text-sky-700" border="border-l-sky-500" />
              <SmallStat label="Share of All Tests" value={`${rows.length > 0 ? ((totalCancelled / Math.max(totalCancelled + rows.length, 1)) * 100).toFixed(1) : '0.0'}%`} color="text-purple-700" border="border-l-purple-500" />
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-white p-2.5 shadow-sm">
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input className="w-56 bg-transparent text-xs outline-none placeholder:text-slate-400" placeholder="Search patient, case, test, reason..." value={search} onChange={(e) => setSearch(e.target.value)} />
                {search && <button onClick={() => setSearch('')} className="text-slate-400 hover:text-slate-600"><X className="h-3 w-3" /></button>}
              </div>
              <span className="ml-auto text-xs font-semibold text-slate-400"><strong className="text-rose-600">{filtered.length}</strong> of {rows.length} rows</span>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
              <div className="theme-scroll max-h-[44vh] min-h-0 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-rose-50">
                    <tr className="border-b border-rose-200 text-[10px] uppercase tracking-wide text-rose-900">
                      <th className="w-10 px-3 py-2.5 text-center">#</th>
                      <th className="px-3 py-2.5">Case</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Patient</th>
                      <th className="px-3 py-2.5">Contact</th>
                      <th className="px-3 py-2.5">Test</th>
                      <th className="px-3 py-2.5">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 ? (
                      <tr><td colSpan={7} className="px-3 py-12 text-center text-slate-400">
                        <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-emerald-400" />
                        No cancelled tests for the selected range or search criteria.
                      </td></tr>
                    ) : filtered.map((r, i) => (
                      <tr key={`${r.CaseId}-${r.TestId}-${i}`} className="border-b border-slate-50 transition-colors hover:bg-rose-50/40">
                        <td className="px-3 py-2 text-center font-semibold text-slate-400">{i + 1}</td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono font-bold text-rose-700">{r.CaseId}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">{fmtDate(r.CaseDate)}</td>
                        <td className="px-3 py-2 font-bold text-slate-700">{r.PatientName ?? '-'}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">{r.Phone ?? '-'}</td>
                        <td className="px-3 py-2"><span className="rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 ring-1 ring-rose-200">{r.TestName ?? '-'}</span></td>
                        <td className="px-3 py-2 text-slate-500">{r.Reason ?? '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between bg-slate-50 px-3 py-2 text-xs text-slate-500">
                <span>Showing <strong>{filtered.length}</strong> cancelled test(s)</span>
                <button onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100">Close</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

function AreaDrilldownModal({ show, onClose, startDate, endDate, records, selectedArea }: {
  show: boolean
  onClose: () => void
  startDate: string
  endDate: string
  records: DiaCaseArea[]
  selectedArea: string
}) {
  const [searchTerm, setSearchTerm] = useState('')
  // Mounted per open with the initial area, so no sync reset effect is needed.
  const [activeAreaOverride, setActiveAreaOverride] = useState<string | null>(null)
  const activeArea = activeAreaOverride ?? selectedArea ?? 'ALL'

  const uniqueAreas = useMemo(
    () => Array.from(new Set(records.map((r) => r._extractedArea || 'OTHER'))).sort(),
    [records]
  )

  const filtered = useMemo(() => {
    const q2 = searchTerm.trim().toLowerCase()
    return records.filter((r) => {
      const area = r._extractedArea || extractArea(r)
      if (activeArea !== 'ALL' && area !== activeArea) return false
      if (!q2) return true
      return [r.PatientName, r.CaseId, r.Phone, r.DoctorName, area]
        .filter(Boolean).some((v) => String(v).toLowerCase().includes(q2))
    })
  }, [records, activeArea, searchTerm])

  if (!show) return null

  const exportExcel = () => {
    const headers = ['SL No', 'Case', 'Date', 'Patient', 'Age', 'Sex', 'Phone', 'Area', 'Doctor', 'Tests', 'Gross']
    const body = filtered.map((r, i) => [
      i + 1, r.CaseId, fmtDate(r.CaseDate), r.PatientName ?? '', r.Age ?? '', r.Sex ?? '', r.Phone ?? '',
      r._extractedArea ?? '', r.DoctorName ?? '', r.tests?.length ?? 0, r.GrossAmt ?? 0,
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    const csv = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...body].join('\n')
    const a = document.createElement('a')
    a.href = encodeURI(csv)
    a.download = `Diagnostic_Area_Report_${activeArea}_${startDate}_${endDate}.csv`
    a.click()
  }

  const handlePrint = () => {
    const w = window.open('', '_blank')
    if (!w) return
    const rowsHtml = filtered.map((r, i) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${i + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;font-weight:600;">${r.CaseId}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${fmtDate(r.CaseDate)}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;font-weight:600;">${r.PatientName ?? '-'}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${r.Phone ?? '-'}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;color:#0369a1;">${r._extractedArea ?? '-'}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;">${r.DoctorName ?? '-'}</td>
        <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${r.tests?.length ?? 0}</td>
      </tr>`).join('')
    w.document.write(`<!DOCTYPE html><html><head><title>Diagnostic Area Report - LORDS HEALTH CARE</title><style>
      body{font-family:'Segoe UI',Tahoma,sans-serif;padding:20px;color:#0f172a;}
      h1{color:#0369a1;margin:0;}th{background-color:#0284c7;color:#fff;padding:8px;border:1px solid #0369a1;}
      td{border:1px solid #cbd5e1;padding:6px;font-size:11px;}table{width:100%;border-collapse:collapse;margin-top:12px;}
      @media print{@page{size:landscape;margin:10mm;}}</style></head><body>
      <h1>LORDS HEALTH CARE</h1>
      <p><strong>Report:</strong> Diagnostic Area Origin Intelligence &amp; Patient Report<br/>
         <strong>Date Range:</strong> ${startDate} to ${endDate} | <strong>Area:</strong> ${activeArea} | <strong>Cases:</strong> ${filtered.length}</p>
      <table><thead><tr><th>#</th><th>Case</th><th>Date</th><th>Patient</th><th>Phone</th><th>Area</th><th>Doctor</th><th>Tests</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.onload=function(){window.print();}</script></body></html>`)
    w.document.close()
  }

  const pill = (area: string, count: number) => (
    <button
      key={area}
            onClick={() => setActiveAreaOverride(area)}
      className={`rounded-full px-3 py-1 text-xs font-bold transition ${activeArea === area ? 'bg-sky-600 text-white shadow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
    >
      {area} ({count})
    </button>
  )

  return (
    <>
      <div className="fade-in fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[3px]" onClick={onClose} />
      <div className="pointer-events-none fixed inset-0 z-[61] flex items-center justify-center p-3">
        <div className="filter-pop-in pointer-events-auto flex max-h-[88vh] w-full max-w-[1100px] flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl ring-1 ring-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-sky-700 to-cyan-700 px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><MapPin className="h-5 w-5" /></span>
              <div>
                <h3 className="text-base font-black leading-tight">Diagnostic Area Origin Intelligence &amp; Patient Report</h3>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-sky-100">
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-bold">DIAGNOSTIC</span>
                  <span>•</span><span>{startDate} to {endDate}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={handlePrint} className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/10"><Printer className="h-3.5 w-3.5" /> Print</button>
              <button onClick={exportExcel} className="inline-flex items-center gap-1.5 rounded-lg border border-white/40 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/10"><FileSpreadsheet className="h-3.5 w-3.5" /> Excel</button>
              <button onClick={onClose} className="rounded-full bg-white/15 p-2 transition hover:bg-white/25"><X className="h-4 w-4" /></button>
            </div>
          </div>

          <div className="theme-scroll min-h-0 flex-1 overflow-auto p-4">
            <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              <SmallStat label="Total Cases in Range" value={records.length} color="text-slate-800" border="border-l-slate-400" />
              <SmallStat label="Selected Area Cases" value={filtered.length} color="text-sky-700" border="border-l-sky-500" />
              <SmallStat label="Active Area" value={activeArea === 'ALL' ? 'All Areas' : activeArea} color="text-blue-700" border="border-l-blue-500" small />
              <SmallStat label="Share of Total" value={`${records.length > 0 ? ((filtered.length / records.length) * 100).toFixed(1) : '0'}%`} color="text-purple-700" border="border-l-purple-500" />
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-white p-2.5 shadow-sm">
              <span className="inline-flex items-center gap-1 px-1 text-xs font-bold text-slate-500"><FilterIcon className="h-3.5 w-3.5" /> Areas:</span>
              {pill('ALL', records.length)}
              {uniqueAreas.map((a) => pill(a, records.filter((r) => (r._extractedArea || 'OTHER') === a).length))}
              <div className="ml-auto flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input className="w-44 bg-transparent text-xs outline-none placeholder:text-slate-400" placeholder="Search patient, case, doctor..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                {searchTerm && <button onClick={() => setSearchTerm('')} className="text-slate-400 hover:text-slate-600"><X className="h-3 w-3" /></button>}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
              <div className="theme-scroll max-h-[42vh] min-h-0 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50">
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
                      <th className="w-10 px-3 py-2.5 text-center">#</th>
                      <th className="px-3 py-2.5">Case</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Patient</th>
                      <th className="px-3 py-2.5">Age/Sex</th>
                      <th className="px-3 py-2.5">Contact</th>
                      <th className="px-3 py-2.5">Area / Address</th>
                      <th className="px-3 py-2.5">Doctor</th>
                      <th className="px-3 py-2.5 text-center">Tests</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 ? (
                      <tr><td colSpan={9} className="px-3 py-12 text-center text-slate-400">No diagnostic cases found for the selected area or search criteria.</td></tr>
                    ) : filtered.map((r, i) => (
                      <tr key={r.CaseId} className="border-b border-slate-50 transition-colors hover:bg-sky-50/40">
                        <td className="px-3 py-2 text-center font-semibold text-slate-400">{i + 1}</td>
                        <td className="whitespace-nowrap px-3 py-2"><span className="rounded-md bg-sky-50 px-1.5 py-0.5 font-mono font-bold text-sky-700">{r.CaseId}</span></td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">{fmtDate(r.CaseDate)}</td>
                        <td className="px-3 py-2 font-bold text-slate-700">{r.PatientName ?? '-'}</td>
                        <td className="px-3 py-2 text-slate-500">{r.Age ? `${r.Age}${r.AgeType ?? 'Y'}` : '-'} / {r.Sex ?? '-'}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">
                          {r.Phone ? <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{r.Phone}</span> : '-'}
                        </td>
                        <td className="px-3 py-2">
                          <span className="inline-block rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">{r._extractedArea ?? 'OTHER'}</span>
                          <span className="ml-1 block text-[10px] text-slate-400">{[r.Add1, r.Add2, r.Add3].filter(Boolean).join(', ') || '-'}</span>
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-600">{r.DoctorName || '-'}</td>
                        <td className="px-3 py-2 text-center font-bold text-slate-600">{r.tests?.length ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between bg-slate-50 px-3 py-2 text-xs text-slate-500">
                <span>Showing <strong>{filtered.length}</strong> of <strong>{records.length}</strong> cases</span>
                <button onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100">Close</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
