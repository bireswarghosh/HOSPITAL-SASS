'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Stethoscope, CalendarDays, Search, RotateCcw, Users, Wallet, Activity, BarChart3, Phone, MapPin,
  Printer, FileSpreadsheet, FileText, X, TrendingUp, PersonStanding, Filter as FilterIcon, LayoutDashboard,
} from 'lucide-react'

type DashRecord = {
  PVisitId: number
  RegistrationId: string | null
  PVisitDate: string | null
  FinalRecAmt: number | null
  PatientName: string | null
  PhoneNo: string | null
  PatientAdd1: string | null
  PatientAdd2: string | null
  PatientAdd3: string | null
  Age: number | null
  AgeType: string | null
  Sex: string | null
  DoctorName: string | null
  DoctorId: number | null
  SpecialityName: string | null
  SpecialityId: number | null
}
type QuizRecord = DashRecord & { Area?: string | null; _extractedArea?: string }
type DashData = { records: DashRecord[]; totalVisits: number; totalRevenue: number; doctorCounts: { DoctorId: number | null; Doctor: string | null; total_patients: number }[] }

const KNOWN_AREAS = [
  'SHIBPUR', 'SANKRAIL', 'DOMJUR', 'SALAP', 'ANKURHATI', 'HOWRAH', 'KADAMTALA', 'BALIKHAL', 'CHATTERJEE HAT',
  'LILUAH', 'BALLY', 'KOLKATA', 'ULUBERIA', 'ANDUL', 'SANTRAGACHI', 'MOURIGRAM', 'DASRATH', 'RAMRAJATALA',
  'BELUR', 'CHANDITALA', 'BAGNAN', 'AMTA', 'PANCHLA', 'BAURIA', 'ALAMPUR', 'NABANNA', 'MANDIRTALA', 'BATANAGAR',
  'MAHESHTALA', 'SERAMPORE', 'RISHRA', 'KONNAGAR', 'UTTARPARA', 'DANKUNI', 'SINGUR', 'TARAKESWAR', 'HOOGHLY',
]

function extractArea(item: Partial<QuizRecord>): string {
  const a = item.Area as unknown as string | undefined
  if (a && typeof a === 'string' && a.trim() && a.trim().toUpperCase() !== 'NULL') return a.trim().toUpperCase()
  const combined = [item.PatientAdd1, item.PatientAdd2, item.PatientAdd3]
    .filter(Boolean)
    .join(' ')
    .toUpperCase()
  if (!combined.trim()) return 'UNKNOWN'
  for (const area of KNOWN_AREAS) {
    if (new RegExp(`\\b${area}\\b`, 'i').test(combined)) return area
  }
  const part = (item.PatientAdd3 || item.PatientAdd2 || '').trim()
  if (part) {
    const cleaned = part.replace(/\b\d{6}\b/g, '').replace(/[^a-zA-Z\s]/g, ' ').trim()
    const tokens = cleaned.split(/\s+/).filter((t) => t.length > 2)
    if (tokens.length > 0) return tokens[tokens.length - 1].toUpperCase()
  }
  return 'OTHER'
}

function groupRecordsByArea(records: QuizRecord[]): { Area: string; totalPatients: number; records: DashRecord[] }[] {
  const map = new Map<string, { Area: string; totalPatients: number; records: DashRecord[] }>()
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
  return d ? d.slice(5) : '-'
}

function fmtMoney(v: number): string {
  return '₹' + Math.round(v).toLocaleString('en-IN')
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

const STYLE = { fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 } as const

const STATS = [
  { key: 'visits', label: 'Total OPD Visits', icon: Users, gradient: 'linear-gradient(135deg,#3b82f6,#1d4ed8)', hint: 'Registered Outpatients' },
  { key: 'revenue', label: 'OPD Collection', icon: Wallet, gradient: 'linear-gradient(135deg,#8b5cf6,#6d28d9)', hint: 'Total Receipt Amount' },
  { key: 'density', label: 'Avg Daily Density', icon: Activity, gradient: 'linear-gradient(135deg,#ec4899,#be185d)', hint: 'Patients / Day Throughput' },
] as const

export default function OpdDashboardPage({ embedded = false }: { embedded?: boolean }) {
  const today = new Date()
  const todayStr = today.toISOString().split('T')[0]
  const [fromDate, setFromDate] = useState(todayStr)
  const [toDate, setToDate] = useState(todayStr)
  const [appliedStart, setAppliedStart] = useState(todayStr)
  const [appliedEnd, setAppliedEnd] = useState(todayStr)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<DashData | null>(null)
  const [showAreaModal, setShowAreaModal] = useState(false)
  const [selectedArea, setSelectedArea] = useState('ALL')
  const loadSeq = useRef(0)

  const fetchDashboard = useCallback(async (from: string, to: string) => {
    setLoading(true)
    setError(null)
    const seq = ++loadSeq.current
    try {
      const res = await fetch(`/api/opd-dashboard?fromDate=${from}&toDate=${to}`).then((x) => x.json())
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

  const records = useMemo(() => data?.records ?? [], [data])
  const opdRecordsWithArea = useMemo<QuizRecord[]>(() => records.map((r) => ({ ...r, _extractedArea: extractArea(r) })), [records])

  const specialityWise = useMemo(() => {
    const map = new Map<string, number>()
    records.forEach((r) => {
      const key = r.SpecialityName || 'General'
      map.set(key, (map.get(key) ?? 0) + 1)
    })
    const best = [...map.entries()].sort((a, b) => b[1] - a[1])
    return best.map(([name, count], i) => ({ name, count, rank: i + 1 }))
  }, [records])

  const areaWise = useMemo(() => groupRecordsByArea(opdRecordsWithArea), [opdRecordsWithArea])
  const doctorCounts = data?.doctorCounts ?? []

  const [quick, setQuick] = useState('')
  const q = quick.trim().toLowerCase()
  const filteredRecords = useMemo(() => {
    if (!q) return records
    return records.filter((r) => [r.PatientName, r.RegistrationId, r.PhoneNo, r.SpecialityName, r.DoctorName]
      .filter(Boolean).some((v) => String(v).toLowerCase().includes(q)))
  }, [records, q])
  const filteredDoctors = useMemo(() => {
    if (!q) return doctorCounts
    return doctorCounts.filter((d) => (d.Doctor ?? '').toLowerCase().includes(q))
  }, [doctorCounts, q])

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

  const totalVisits = data?.totalVisits ?? 0
  const totalRevenue = data?.totalRevenue ?? 0
  const days = useMemo(() => {
    const s = new Date(`${appliedStart}T00:00:00`)
    const e = new Date(`${appliedEnd}T00:00:00`)
    const diff = Math.abs(e.getTime() - s.getTime()) / 86400000 + 1
    return diff > 0 ? diff : 1
  }, [appliedStart, appliedEnd])
  const avgDensity = totalVisits && days ? Number((totalVisits / days).toFixed(1)) : 0

  const cVisits = useCountUp(totalVisits)
  const cRevenue = useCountUp(totalRevenue)
  const cAvg = useCountUp(avgDensity)

  return (
    <div className={`flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] min-h-0 flex-col gap-2.5 ${embedded ? 'p-0' : 'p-2'} sm:p-3`} style={STYLE}>
      {/* ===== Header bar (title + status + controls dock) ===== */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-800 via-blue-700 to-sky-600 px-3 py-2.5 shadow-lg shadow-blue-900/20 sm:px-4">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/4 h-40 w-40 rounded-full bg-cyan-400/20 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-3">
            <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 shadow-inner backdrop-blur">
              <Stethoscope className="h-6 w-6 text-white" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-black tracking-wide text-white">OPD OUTPATIENT COMMAND CENTER</h1>
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-amber-950">LIVE</span>
              </div>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-100">
                <LayoutDashboard className="h-3 w-3" /> Live insight · <span className="rounded-md bg-white/15 px-1.5 py-0.5 font-black">{days} day range</span>
                <TrendingUp className="ml-1 h-3 w-3" /> {totalVisits.toLocaleString('en-IN')} visits scanned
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

        {/* controls dock — stays inside the header bar */}
        <div className="relative mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-white/10 p-2 backdrop-blur">
          {/* quick ranges — sliding segmented control */}
          <div className="relative grid w-60 grid-cols-3 rounded-lg bg-black/20 p-1" title="Quick date ranges">
            <span
              className={`absolute bottom-1 top-1 left-1 rounded-md bg-white/95 shadow transition-all duration-300 ${activeSegIdx < 0 ? 'hidden' : ''}`}
              style={{ width: 'calc((100% - 8px) / 3)', transform: `translateX(${Math.max(0, activeSegIdx) * 100}%)` }}
            />
            {SEGS.map((s, i) => {
              const active = activeSegIdx === i
              return (
                <button key={s.id} type="button" onClick={s.apply}
                  className={`relative z-10 py-1.5 text-[11px] font-black transition-colors ${active ? 'text-blue-700' : 'text-white/70 hover:text-white'}`}>
                  {s.label}
                </button>
              )
            })}
          </div>

          <span className="hidden h-7 w-px bg-white/20 sm:block" />

          {/* date fields */}
          <label className="dt-field dt-field-dark" title="From date">
            <CalendarDays className="h-4 w-4 text-white/80" />
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} max={toDate || undefined} />
          </label>
          <span className="text-sm font-black text-white/50">→</span>
          <label className="dt-field dt-field-dark" title="To date">
            <CalendarDays className="h-4 w-4 text-white/80" />
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} min={fromDate || undefined} />
          </label>

          {/* live search input */}
          <div className="dt-field dt-field-dark min-w-40 flex-1 sm:max-w-52">
            <Search className="h-4 w-4 text-white/80" />
            <input
              type="text"
              className="peer w-full bg-transparent outline-none placeholder:text-white/50"
              placeholder="Filter patient / doctor…"
              value={quick}
              onChange={(e) => setQuick(e.target.value)}
            />
            {quick && (
              <button onClick={() => setQuick('')} className="text-white/60 transition hover:text-white"><X className="h-3.5 w-3.5" /></button>
            )}
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {q && (
              <span className="whitespace-nowrap rounded-lg bg-amber-400/90 px-2 py-1.5 text-[11px] font-black text-amber-950">{filteredRecords.length} / {totalVisits} matched</span>
            )}
            <button onClick={() => applyRange()}
              className="relative flex h-9 items-center gap-1.5 overflow-hidden rounded-lg bg-white px-4 text-xs font-black text-blue-700 shadow-lg shadow-black/10 transition hover:shadow-xl">
              <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-sky-200/80 to-transparent transition-transform duration-700 hover:translate-x-full" />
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
      <div className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-3">
        <CompactStat icon={<Users className="h-5 w-5" />} gradient={STATS[0].gradient} label={STATS[0].label} value={cVisits.toLocaleString('en-IN')} hint={STATS[0].hint} loading={loading} />
        <CompactStat icon={<Wallet className="h-5 w-5" />} gradient={STATS[1].gradient} label={STATS[1].label} value={fmtMoney(cRevenue)} hint={STATS[1].hint} loading={loading} />
        <CompactStat icon={<Activity className="h-5 w-5" />} gradient={STATS[2].gradient} label={STATS[2].label} value={`${avgDensity % 1 !== 0 ? avgDensity.toFixed(1) : avgDensity}`} hint={STATS[2].hint} loading={loading} />
      </div>

      {/* ===== Charts + tables (fills remaining viewport, no page scroll) ===== */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5">
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 lg:grid-cols-2">
          <SectionCard title="Speciality Wise Patients" badge="TOP 5" icon={<BarChart3 className="h-4 w-4" />}>
            <BarList items={specialityWise.slice(0, 5).map((s) => ({ label: s.name, value: s.count, rank: s.rank }))} empty="No speciality data in range" />
          </SectionCard>
          <SectionCard title="Top Patient Origin Areas" badge="TOP 5" icon={<MapPin className="h-4 w-4" />}
            action={
              <button onClick={() => { setSelectedArea('ALL'); setShowAreaModal(true) }} className="rounded-full border border-white/40 px-2.5 py-0.5 text-[10px] font-bold text-white transition hover:bg-white/10">View Report</button>
            }>
            <BarList
              items={areaWise.slice(0, 5).map((a, i) => ({ label: a.Area, value: a.totalPatients, rank: i + 1 }))}
              onBarClick={(label) => { setSelectedArea(label); setShowAreaModal(true) }}
              colors={['#4e73df', '#1cc88a', '#36b9cc', '#f6c23e', '#e74a3b']}
              empty="No area data in range"
            />
          </SectionCard>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 lg:grid-cols-12">
          <div className="min-h-0 lg:col-span-7">
            <SectionCard title="Patients Visit Dashboard" badge={q ? `${filteredRecords.length}/${totalVisits}` : String(totalVisits)} icon={<Users className="h-4 w-4" />}>
              <div className="theme-scroll min-h-0 flex-1 overflow-auto">
                <table className="w-full text-left">
                  <thead className="sticky top-0 z-10 bg-slate-50">
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
                      <th className="w-8 px-2 py-2">#</th>
                      <th className="px-2 py-2">Reg ID</th>
                      <th className="px-2 py-2">Date</th>
                      <th className="px-2 py-2">Patient</th>
                      <th className="px-2 py-2">Department</th>
                      <th className="px-2 py-2">Contact</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.length === 0 ? (
                      <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-400">{records.length === 0 ? 'No OPD visits for the selected range' : 'No patients match your search'}</td></tr>
                    ) : filteredRecords.map((r, i) => (
                      <tr key={r.PVisitId} className="border-b border-slate-50 transition-colors hover:bg-blue-50/40">
                        <td className="px-2 py-1.5 text-[11px] font-bold text-slate-400">{i + 1}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[11px] font-bold text-blue-600">{r.RegistrationId ?? '-'}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-[11px] text-slate-500">{fmtDate(r.PVisitDate)}</td>
                        <td className="px-2 py-1.5">
                          <div className="text-xs font-bold text-slate-700">{r.PatientName ?? '-'}</div>
                          <div className="text-[10px] text-slate-400">{r.Age ? `${r.Age}${r.AgeType ?? 'Y'}` : '-'}{r.Sex ? ` / ${r.Sex}` : ''}</div>
                        </td>
                        <td className="px-2 py-1.5"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">{r.SpecialityName ?? 'General'}</span></td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-[11px] text-slate-500">{r.PhoneNo ? <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{r.PhoneNo}</span> : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>
          <div className="min-h-0 lg:col-span-5">
            <SectionCard title="Doctor Patient Visit Traffic" badge={q ? `${filteredDoctors.length}/${doctorCounts.length}` : String(doctorCounts.length)} icon={<PersonStanding className="h-4 w-4" />}>
              <div className="theme-scroll min-h-0 flex-1 overflow-auto">
                <table className="w-full text-left">
                  <thead className="sticky top-0 z-10 bg-slate-50">
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
                      <th className="w-8 px-2 py-2">#</th>
                      <th className="px-2 py-2">Doctor</th>
                      <th className="w-24 px-2 py-2 text-right">Patients</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDoctors.length === 0 ? (
                      <tr><td colSpan={3} className="px-3 py-8 text-center text-slate-400">{doctorCounts.length === 0 ? 'No consultation data for the selected range' : 'No doctors match your search'}</td></tr>
                    ) : filteredDoctors.map((d, i) => {
                      const mx = Math.max(...filteredDoctors.map((x) => x.total_patients), 1)
                      return (
                        <tr key={d.DoctorId ?? i} className="border-b border-slate-50 transition-colors hover:bg-indigo-50/40">
                          <td className="px-2 py-1.5 text-[11px] font-bold text-slate-400">{i + 1}</td>
                          <td className="px-2 py-1.5">
                            <div className="flex items-center gap-2">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[9px] font-black text-indigo-600">{String(d.Doctor ?? '?').slice(0, 1)}</span>
                              <span className="truncate text-xs font-bold text-slate-700" title={d.Doctor ?? ''}>{d.Doctor ?? '—'}</span>
                            </div>
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            <span className="inline-block min-w-8 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-black text-emerald-600">{d.total_patients}</span>
                            <div className="mt-1 ml-auto h-1 w-16 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" style={{ width: `${Math.round((d.total_patients / mx) * 100)}%` }} />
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
        </div>
      </div>

      <AreaDrilldownModal
        show={showAreaModal}
        onClose={() => setShowAreaModal(false)}
        moduleType="OPD"
        startDate={appliedStart}
        endDate={appliedEnd}
        records={opdRecordsWithArea}
        selectedArea={selectedArea}
      />
    </div>
  )
}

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
      <div className="flex shrink-0 min-w-0 items-center justify-between gap-2 bg-gradient-to-r from-indigo-600 to-blue-600 px-3 py-2 text-white">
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

const BAR_GRADIENTS = [
  'linear-gradient(90deg,#4f46e5 0%,#3b82f6 55%,#60a5fa 100%)',
  'linear-gradient(90deg,#059669 0%,#10b981 55%,#34d399 100%)',
  'linear-gradient(90deg,#0284c7 0%,#0ea5e9 55%,#38bdf8 100%)',
  'linear-gradient(90deg,#d97706 0%,#f59e0b 55%,#fbbf24 100%)',
  'linear-gradient(90deg,#dc2626 0%,#ef4444 55%,#f87171 100%)',
]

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

function GrowingBar({ label, value, pct, percent, color, delay, onBarClick, medalSlot }: {
  label: string; value: number; pct: number; percent: number; color: string; delay: number; onBarClick?: (label: string) => void; medalSlot: React.ReactNode
}) {
  const clickable = Boolean(onBarClick)
  const w = useBarWidth(pct, delay)
  const [shown, setShown] = useState(0)
  useEffect(() => {
    let raf = 0
    let start: number | null = null
    const dur = 1100
    const run = (now: number) => {
      if (start === null) start = now
      const elapsed = now - start
      if (elapsed < delay) { raf = requestAnimationFrame(run); return }
      const p = Math.min(1, (elapsed - delay) / dur)
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(run)
    }
    raf = requestAnimationFrame(run)
    return () => cancelAnimationFrame(raf)
  }, [value, delay])

  return (
    <button
      type="button"
      onClick={() => { if (onBarClick) onBarClick(label) }}
      className={`block w-full text-left ${clickable ? 'group cursor-pointer' : 'cursor-default'}`}
      title={clickable ? 'Click to view detailed report' : undefined}
    >
      <div className="mb-1 flex items-center justify-between gap-2 px-0.5">
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold text-slate-700">
          <span className="w-6 shrink-0 text-center text-[13px]">{medalSlot}</span>
          <span className="min-w-0 truncate" title={label}>{label}</span>
        </span>
        <span className={`shrink-0 text-[11px] font-black transition-colors ${clickable ? 'group-hover:text-blue-600' : ''}`}>
          <span className="text-blue-700">{shown.toLocaleString('en-IN')}</span>{' '}
          <span className="font-semibold text-slate-400">│ <span className="tabular-nums text-slate-500">{percent}%</span></span>
        </span>
      </div>
      <div className={`relative h-3.5 overflow-hidden rounded-full bg-slate-100 shadow-inner transition ${clickable ? 'group-hover:ring-2 group-hover:ring-blue-200' : ''}`}>
        <div
          className="bar-sheen relative h-full overflow-hidden rounded-full"
          style={{ width: `${w}%`, background: color, boxShadow: '0 1px 6px rgba(79,70,229,0.25)' }}
        />
      </div>
    </button>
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
        <GrowingBar
          key={`${it.label}-${i}`}
          label={it.label}
          value={it.value}
          pct={Math.round((it.value / max) * 100)}
          percent={Math.round((it.value / max) * 100)}
          color={colors[i % colors.length]}
          delay={i * 140}
          onBarClick={onBarClick}
          medalSlot={medals[i] ?? <span className="text-[10px] font-black text-slate-400">#{it.rank ?? i + 1}</span>}
        />
      ))}
      </div>
    </div>
  )
}

function AreaDrilldownModal({ show, onClose, moduleType, startDate, endDate, records, selectedArea }: {
  show: boolean; onClose: () => void; moduleType: string; startDate: string; endDate: string; records: QuizRecord[]; selectedArea: string
}) {
  const [activeArea, setActiveArea] = useState(selectedArea || 'ALL')
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    setActiveArea(selectedArea || 'ALL')
  }, [selectedArea, show])

  const uniqueAreas = useMemo(() => {
    const set = new Set<string>()
    records.forEach((r) => set.add(r._extractedArea || r.Area || 'OTHER'))
    return Array.from(set).sort()
  }, [records])

  const filtered = useMemo(() => {
    const q = searchTerm.toLowerCase()
    return records.filter((r) => {
      const area = r._extractedArea || (r as { Area?: string }).Area || 'OTHER'
      if (activeArea !== 'ALL' && area !== activeArea) return false
      if (!q) return true
      return [r.PatientName, r.RegistrationId, r.PhoneNo, r.DoctorName, r.SpecialityName, area]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [records, activeArea, searchTerm])

  const hospitalName = 'LORDS HEALTH CARE'

  if (!show) return null

  const exportExcel = () => {
    const headers = ['SL No', 'ID / Reg No', 'Date', 'Patient Name', 'Age', 'Sex', 'Phone', 'Area', 'Department', 'Doctor', 'Address']
    const rows = filtered.map((r, i) => [
      i + 1,
      `"${r.RegistrationId ?? ''}"`,
      `"${fmtDate(r.PVisitDate)}"`,
      `"${r.PatientName ?? ''}"`,
      `"${r.Age ?? ''}"`,
      `"${r.Sex ?? ''}"`,
      `"${r.PhoneNo ?? ''}"`,
      `"${r._extractedArea ?? ''}"`,
      `"${(r.SpecialityName ?? '').replace(/"/g, '""')}"`,
      `"${(r.DoctorName ?? '').replace(/"/g, '""')}"`,
      `"${[r.PatientAdd1, r.PatientAdd2, r.PatientAdd3].filter(Boolean).join(' ').replace(/"/g, '""')}"`,
    ])
    const csv = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const a = document.createElement('a')
    a.href = encodeURI(csv)
    a.download = `OPD_Area_Report_${activeArea}_${startDate}_${endDate}.csv`
    a.click()
  }

  const exportWord = () => {
    const bodyRows = filtered.map((r, i) => `
      <tr style="${i % 2 === 1 ? 'background-color:#f8fafc;' : ''}">
        <td>${i + 1}</td><td>${r.RegistrationId ?? '-'}</td><td>${fmtDate(r.PVisitDate)}</td>
        <td>${r.PatientName ?? '-'}</td><td>${r.Age ?? '-'}/${r.Sex ?? '-'}</td><td>${r.PhoneNo ?? '-'}</td>
        <td>${r._extractedArea ?? '-'}</td><td>${r.SpecialityName ?? '-'}</td><td>${r.DoctorName ?? '-'}</td>
      </tr>`).join('')
    const html = `<html xmlns:v="urn:schemas-microsoft-com:office:word" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>OPD Area Report</title></head><body>
      <h2 style="color:#059669;font-family:Arial,sans-serif;">${hospitalName}</h2>
      <h3 style="color:#334155;font-family:Arial,sans-serif;">Outpatient (OPD) Area Origin Intelligence & Patient Report (${moduleType})</h3>
      <p style="font-size:12px;font-family:Arial,sans-serif;"><strong>Date Range:</strong> ${startDate} to ${endDate} | <strong>Area:</strong> ${activeArea} | <strong>Total Patients:</strong> ${filtered.length}</p>
      <table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:11px;">
        <thead><tr style="background-color:#10b981;color:#fff;font-weight:bold;"><th>#</th><th>ID</th><th>Date</th><th>Patient</th><th>Age/Sex</th><th>Phone</th><th>Area</th><th>Dept</th><th>Doctor</th></tr></thead>
        <tbody>${bodyRows}</tbody></table></body></html>`
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `OPD_Area_Report_${activeArea}_${startDate}_${endDate}.doc`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handlePrint = () => {
    const w = window.open('', '_blank')
    if (!w) return
    const rowsHtml = filtered.map((r, i) => `
      <tr><td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${i + 1}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;font-weight:600;">${r.RegistrationId ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${fmtDate(r.PVisitDate)}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;font-weight:600;">${r.PatientName ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${r.Age ?? '-'}/${r.Sex ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${r.PhoneNo ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;color:#059669;">${r._extractedArea ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${r.SpecialityName ?? '-'}</td>
      <td style="border:1px solid #cbd5e1;padding:6px;">${r.DoctorName ?? '-'}</td></tr>`).join('')
    w.document.write(`<!DOCTYPE html><html><head><title>OPD Area Report - ${hospitalName}</title><style>
      body{font-family:'Segoe UI',Tahoma,sans-serif;padding:20px;color:#0f172a;}
      h1{color:#065f46;margin:0;}th{background-color:#10b981;color:#fff;padding:8px;border:1px solid #059669;}td{border:1px solid #cbd5e1;padding:6px;font-size:11px;}table{width:100%;border-collapse:collapse;margin-top:12px;}
      @media print{@page{size:landscape;margin:10mm;}}</style></head><body>
      <h1>${hospitalName}</h1>
      <p><strong>Report:</strong> Outpatient (OPD) Area Origin Intelligence &amp; Patient Report (${moduleType})<br/><strong>Date Range:</strong> ${startDate} to ${endDate} | <strong>Area:</strong> ${activeArea} | <strong>Patients:</strong> ${filtered.length}</p>
      <table><thead><tr><th>#</th><th>ID</th><th>Date</th><th>Patient</th><th>Age/Sex</th><th>Phone</th><th>Area</th><th>Dept</th><th>Doctor</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.onload=function(){window.print();}</script></body></html>`)
    w.document.close()
  }

  const pill = (area: string, count: number) => {
    const active = activeArea === area
    return (
      <button key={area} onClick={() => setActiveArea(area)} className={`rounded-full px-3 py-1 text-xs font-bold transition ${active ? 'bg-emerald-600 text-white shadow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
        {area} ({count})
      </button>
    )
  }

  return (
    <>
      <div className="fade-in fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-[3px]" onClick={onClose} />
      <div className="pointer-events-none fixed inset-0 z-[61] flex items-center justify-center p-3">
        <div className="filter-pop-in pointer-events-auto flex max-h-[88vh] w-full max-w-[1100px] flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl ring-1 ring-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-emerald-700 to-teal-700 px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><MapPin className="h-5 w-5" /></span>
              <div>
                <h3 className="text-base font-black leading-tight">Outpatient (OPD) Area Origin Intelligence &amp; Patient Report</h3>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-emerald-100">
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-bold">{moduleType}</span>
                  <span>•</span>
                  <span>{startDate} to {endDate}</span>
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
              <SmallStat label="Total Patients in Range" value={records.length} color="text-slate-800" border="border-l-blue-500" />
              <SmallStat label="Selected Area Patients" value={filtered.length} color="text-emerald-700" border="border-l-emerald-500" />
              <SmallStat label="Active Area" value={activeArea === 'ALL' ? 'All Areas' : activeArea} color="text-blue-700" border="border-l-blue-500" small />
              <SmallStat label="Share of Total" value={`${records.length > 0 ? ((filtered.length / records.length) * 100).toFixed(1) : '0'}%`} color="text-purple-700" border="border-l-purple-500" />
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-white p-2.5 shadow-sm">
              <span className="inline-flex items-center gap-1 px-1 text-xs font-bold text-slate-500"><FilterIcon className="h-3.5 w-3.5" /> Areas:</span>
              {pill('ALL', records.length)}
              {uniqueAreas.map((a) => pill(a, records.filter((r) => (r._extractedArea || 'OTHER') === a).length))}
              <div className="ml-auto flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input
                  className="w-44 bg-transparent text-xs outline-none placeholder:text-slate-400"
                  placeholder="Search patient, ID, doctor..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && <button onClick={() => setSearchTerm('')} className="text-slate-400 hover:text-slate-600"><X className="h-3 w-3" /></button>}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm">
              <div className="theme-scroll max-h-[42vh] min-h-0 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50">
                    <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
                      <th className="w-10 px-3 py-2.5 text-center">#</th>
                      <th className="px-3 py-2.5">ID / Reg No</th>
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
                      <tr><td colSpan={9} className="px-3 py-12 text-center text-slate-400">No patient records found for the selected area or search criteria.</td></tr>
                    ) : filtered.map((r, i) => (
                      <tr key={i} className="border-b border-slate-50 transition-colors hover:bg-emerald-50/40">
                        <td className="px-3 py-2 text-center font-semibold text-slate-400">{i + 1}</td>
                        <td className="px-3 py-2"><span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-600">{r.RegistrationId ?? '-'}</span></td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">{fmtDate(r.PVisitDate)}</td>
                        <td className="px-3 py-2 font-bold text-slate-700">{r.PatientName ?? '-'}</td>
                        <td className="px-3 py-2 text-slate-500">{r.Age ? `${r.Age}${r.AgeType ?? 'Y'}` : '-'} / {r.Sex ?? '-'}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">{r.PhoneNo ?? '-'}</td>
                        <td className="px-3 py-2">
                          <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{r._extractedArea ?? 'OTHER'}</span>
                          <span className="ml-1 block text-[10px] text-slate-400">{[r.PatientAdd1, r.PatientAdd2, r.PatientAdd3].filter(Boolean).join(', ') || '-'}</span>
                        </td>
                        <td className="px-3 py-2"><span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-600">{r.SpecialityName ?? 'General'}</span></td>
                        <td className="px-3 py-2 font-semibold text-slate-600">{r.DoctorName ?? '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between bg-slate-50 px-3 py-2 text-xs text-slate-500">
                <span>Showing <strong>{filtered.length}</strong> of <strong>{records.length}</strong> patient records</span>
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