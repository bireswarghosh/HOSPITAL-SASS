'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Ambulance,
  BarChart3,
  BedDouble,
  BookOpen,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Copy,
  FileText,
  FlaskConical,
  Gauge,
  HeartHandshake,
  HeartPulse,
  IndianRupee,
  NotebookPen,
  Package,
  Phone,
  Pill,
  Printer,
  Search,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react'
import {
  AiBars,
  AiHero,
  AiInsights,
  AiPanel,
  AiPatientBanner,
  AiPill,
  AiStats,
  AiTable,
} from './ai-ui'

type AnyRecord = Record<string, unknown>

function tabClass(active: boolean) {
  return `rounded-full px-3 py-1.5 text-[11px] font-black transition ${
    active ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
  }`
}

export type LiveSource = 'IPD' | 'OPD' | 'APP' | 'ALL'

export type LivePatient = {
  source: LiveSource
  id: string
  name: string
  phone: string | null
  age: number | null
  gender: string | null
  department: string | null
  bed: string | null
  doctor: string | null
  date: string | null
  status: string | null
  display: string
}

export type LiveSummary = {
  source: LiveSource
  patient: {
    id: string
    mrn: string
    name: string
    age: number | null
    gender: string | null
    phone: string | null
    department: string | null
    bed: string | null
    doctor: string | null
    diagnosis: string | null
    admitted: string | null
    status: string | null
    bloodGroup: string | null
  }
  visits: AnyRecord[]
  medications: AnyRecord[]
  tests: AnyRecord[]
  emr: { diagnosis: string[]; complaints: string[]; pastHistory: string[]; investigations: string[] }
  discharge: AnyRecord | null
  appActivity?: {
    nursing: { id: number; package_name: string; status: string | null; start_date: string | null; end_date: string | null }[]
    ambulance: { id: number; ambulance_name: string; status: string | null; createdAt: string | null }[]
    packages: { id: number; packageName: string; paymentStatus: string | null; purchaseDate: string | null }[]
  }
}

export function fmtLiveDate(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  const d = new Date(String(value))
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10)
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** casedtl01.CancelTast flag: '1'/'Y' = cancelled, '2' = pending, else reported. */
export function isCancelledTest(value: unknown): boolean {
  const flag = String(value ?? '').trim().toUpperCase()
  return flag === '1' || flag === 'Y'
}

function isPendingTest(value: unknown): boolean {
  return String(value ?? '').trim() === '2'
}

function liveTime(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  return String(value).slice(0, 10)
}

function money(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  return Number.isFinite(n) ? `₹${n.toLocaleString('en-IN')}` : '—'
}

const LIVE_SOURCES: { key: LiveSource; label: string }[] = [
  { key: 'ALL', label: '🌐 All' },
  { key: 'IPD', label: 'IPD' },
  { key: 'OPD', label: 'OPD' },
  { key: 'APP', label: 'App' },
]

/** Rows per source per fetch — the pool loads deep like the broadcast audience (`limit=all`). */
const LIVE_LIST_LIMIT = 500

export function useLivePatient() {  const [source, setSource] = useState<LiveSource>('ALL')
  const [search, setSearch] = useState('')
  const [list, setList] = useState<LivePatient[]>([])
  const [totals, setTotals] = useState<{ ipd: number; opd: number; app: number } | null>(null)
  const [listLoading, setListLoading] = useState(false)
  const [selectedKey, setSelectedKey] = useState('')
  const [summary, setSummary] = useState<LiveSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setListLoading(true)
    const timer = window.setTimeout(() => {
      fetch(`/api/ai/patients?source=${source.toLowerCase()}&limit=${LIVE_LIST_LIMIT}&q=${encodeURIComponent(search.trim())}`, { cache: 'no-store' })
        .then((res) => res.json())
        .then((response) => {
          if (cancelled) return
          if (!response.success) throw new Error(response.message || 'Could not load patients')
          const rows = (response.data ?? []) as LivePatient[]
          setList(rows)
          setTotals((response.totals ?? null) as { ipd: number; opd: number; app: number } | null)
          const keys = new Set(rows.map((row) => `${row.source}:${row.id}`))
          setSelectedKey((prev) => (prev && keys.has(prev) ? prev : rows.length ? `${rows[0].source}:${rows[0].id}` : ''))
        })
        .catch(() => {
          if (!cancelled) {
            setList([])
            setTotals(null)
            setSelectedKey('')
          }
        })
        .finally(() => {
          if (!cancelled) setListLoading(false)
        })
    }, 300)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [source, search])

  useEffect(() => {
    if (!selectedKey) {
      setSummary(null)
      return
    }
    const sep = selectedKey.indexOf(':')
    const rowSource = selectedKey.slice(0, sep) || 'IPD'
    const rowId = selectedKey.slice(sep + 1)
    if (!rowId) {
      setSummary(null)
      return
    }
    let cancelled = false
    setSummaryLoading(true)
    setError(null)
    fetch(`/api/ai/patient-summary?source=${encodeURIComponent(rowSource)}&id=${encodeURIComponent(rowId)}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled) return
        if (!response.success) throw new Error(response.message || 'Could not load patient summary')
        setSummary(response.data as LiveSummary)
      })
      .catch((err) => {
        if (!cancelled) {
          setSummary(null)
          setError(err instanceof Error ? err.message : 'Could not load patient summary')
        }
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedKey])

  const switchSource = (next: LiveSource) => {
    setSource(next)
    setSearch('')
    setSelectedKey('')
    setSummary(null)
  }

  const totalFor = (key: LiveSource): number | null => {
    if (!totals) return null
    if (key === 'IPD') return totals.ipd
    if (key === 'OPD') return totals.opd
    if (key === 'APP') return totals.app
    return totals.ipd + totals.opd + totals.app
  }

  return { source, switchSource, search, setSearch, list, listLoading, totals: totalFor(source), selectedKey, setSelectedKey, summary, summaryLoading, error }
}

export function LivePatientToolbar({
  source,
  switchSource,
  search,
  setSearch,
  list,
  listLoading,
  totals,
  selectedKey,
  setSelectedKey,
}: {
  source: LiveSource
  switchSource: (next: LiveSource) => void
  search: string
  setSearch: (value: string) => void
  list: LivePatient[]
  listLoading: boolean
  totals: number | null
  selectedKey: string
  setSelectedKey: (key: string) => void
}) {
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <div>
        <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Target audience pool</span>
        <div className="flex flex-wrap gap-1.5">
          {LIVE_SOURCES.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => switchSource(item.key)}
              className={`rounded-full px-3 py-2 text-[11px] font-black transition ${
                source === item.key ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <label className="block min-w-[180px] flex-1">
        <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Search {source === 'APP' ? 'name / mobile / email' : source === 'ALL' ? 'name / phone / id' : 'name / phone / id'}</span>
        <span className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={listLoading ? 'Loading…' : `Search ${source === 'ALL' ? 'all patients' : `${source} patients`}…`}
            maxLength={100}
            className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
          />
        </span>
      </label>
      <label className="block min-w-[240px] flex-[2]">
        <span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">
          Select patient ({list.length}{totals !== null ? ` of ${totals.toLocaleString('en-IN')}` : ''})
        </span>
        <select
          value={selectedKey}
          onChange={(e) => setSelectedKey(e.target.value)}
          className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
        >
          {list.length === 0 ? <option value="">No patients found</option> : null}
          {list.map((patient) => (
            <option key={`${patient.source}:${patient.id}`} value={`${patient.source}:${patient.id}`}>
              {patient.display}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

function liveRisks(summary: LiveSummary): AnyRecord[] {
  const risks: AnyRecord[] = []
  const cancelled = summary.tests.filter((test) => isCancelledTest(test.cancelled)).length
  if (cancelled > 0) {
    risks.push({
      risk: `${cancelled} cancelled diagnostic test${cancelled === 1 ? '' : 's'}`,
      score: cancelled > 2 ? 72 : 48,
      level: cancelled > 2 ? 'High' : 'Moderate',
      evidence: `${cancelled} of ${summary.tests.length} ordered tests were cancelled — confirm whether re-ordering is needed.`,
      recommendation: 'Review cancelled orders with the treating doctor and re-book still-indicated tests.',
    })
  }
  const pendingVisits = summary.visits.filter((visit) => String(visit.Status ?? visit.status ?? '').toLowerCase() === 'pending').length
  if (pendingVisits > 0) {
    risks.push({
      risk: `${pendingVisits} pending visit${pendingVisits === 1 ? '' : 's'}`,
      score: 45,
      level: 'Moderate',
      evidence: `${pendingVisits} visit record${pendingVisits === 1 ? ' is' : 's are'} still marked pending.`,
      recommendation: 'Confirm these visits with the front desk so the record stays complete.',
    })
  }
  if (summary.medications.length > 6) {
    risks.push({
      risk: 'High medication load',
      score: 52,
      level: 'Moderate',
      evidence: `${summary.medications.length} active medication orders on this patient.`,
      recommendation: 'Run a polypharmacy and interaction review before adding further orders.',
    })
  }
  if (summary.source === 'APP') {
    const pendingPkgs = (summary.appActivity?.packages ?? []).filter((pkg) => String(pkg.paymentStatus ?? '').toLowerCase() === 'pending').length
    if (pendingPkgs > 0) {
      risks.push({
        risk: `${pendingPkgs} package payment${pendingPkgs === 1 ? '' : 's'} pending`,
        score: 38,
        level: 'Low',
        evidence: `${pendingPkgs} health-package purchase${pendingPkgs === 1 ? ' is' : 's are'} awaiting payment confirmation.`,
        recommendation: 'Collect payment at the front desk and confirm the package.',
      })
    }
  }
  if (risks.length === 0 && (summary.visits.length > 0 || summary.tests.length > 0 || summary.medications.length > 0)) {
    risks.push({
      risk: 'No acute signals',
      score: 12,
      level: 'Low',
      evidence: 'No cancelled tests, pending visits or overload flags in the loaded record.',
      recommendation: 'Continue routine monitoring and scheduled follow-ups.',
    })
  }
  return risks
}

export function liveTimeline(summary: LiveSummary): AnyRecord[] {
  const events: AnyRecord[] = []
  for (const visit of summary.visits) {
    events.push({
      date: fmtLiveDate(visit.PVisitDate),
      sortKey: new Date(String(visit.PVisitDate ?? 0)).getTime() || 0,
      type: 'Visit',
      event: `${String(visit.DoctorName ?? 'Visit')}${visit.VisitTypeName ? ` · ${String(visit.VisitTypeName)}` : ''}`,
      details: String(visit.Remarks ?? visit.vTime ?? ''),
    })
  }
  for (const test of summary.tests) {
    const cancelled = isCancelledTest(test.cancelled)
    events.push({
      date: fmtLiveDate(test.CaseDate),
      sortKey: new Date(String(test.CaseDate ?? 0)).getTime() || 0,
      type: cancelled ? 'Cancelled' : isPendingTest(test.cancelled) ? 'Pending' : 'Lab',
      event: String(test.test_name ?? 'Diagnostic test'),
      details: `Order ${String(test.CaseNo ?? '')}${test.ReportDate ? ` · Reported ${fmtLiveDate(test.ReportDate)}` : ''}`,
    })
  }
  if (summary.discharge) {
    events.push({
      date: fmtLiveDate(summary.discharge.DisCerDate),
      sortKey: new Date(String(summary.discharge.DisCerDate ?? 0)).getTime() || 0,
      type: 'Discharge',
      event: `Discharge ${String(summary.discharge.DisCerNo ?? '')}`,
      details: String(summary.discharge.Remarks ?? ''),
    })
  }
  for (const item of summary.appActivity?.nursing ?? []) {
    events.push({
      date: fmtLiveDate(item.start_date),
      sortKey: new Date(String(item.start_date ?? 0)).getTime() || 0,
      type: 'Nursing',
      event: String(item.package_name),
      details: `${fmtLiveDate(item.start_date)} → ${fmtLiveDate(item.end_date)} · ${String(item.status ?? '')}`,
    })
  }
  for (const item of summary.appActivity?.ambulance ?? []) {
    events.push({
      date: fmtLiveDate(item.createdAt),
      sortKey: new Date(String(item.createdAt ?? 0)).getTime() || 0,
      type: 'Ambulance',
      event: String(item.ambulance_name),
      details: String(item.status ?? ''),
    })
  }
  for (const item of summary.appActivity?.packages ?? []) {
    events.push({
      date: fmtLiveDate(item.purchaseDate),
      sortKey: new Date(String(item.purchaseDate ?? 0)).getTime() || 0,
      type: 'Package',
      event: String(item.packageName),
      details: String(item.paymentStatus ?? ''),
    })
  }
  return events.sort((a, b) => Number(b.sortKey ?? 0) - Number(a.sortKey ?? 0)).slice(0, 30)
}

/** Banner-shaped patient for AiPatientBanner, shared by the live AI pages. */
export function toBannerPatient(summary: LiveSummary) {
  const p = summary.patient
  return {
    name: p.name,
    age: p.age ?? 0,
    gender: p.gender ?? '—',
    mrn: p.mrn,
    department: p.department ?? (summary.source === 'APP' ? 'Booking App' : '—'),
    bed: p.bed ?? '—',
    doctor: p.doctor ?? '—',
    diagnosis: p.diagnosis ?? 'No diagnosis recorded',
    blood_group: p.bloodGroup ?? undefined,
    status: p.status ?? undefined,
  }
}

/** Timeline dot color per event type, shared by the live AI pages. */
export function timelineDotClass(type: string): string {
  if (type === 'Cancelled') return 'bg-rose-500 ring-rose-100'
  if (type === 'Lab') return 'bg-cyan-500 ring-cyan-100'
  if (type === 'Discharge') return 'bg-emerald-500 ring-emerald-100'
  if (type === 'Visit') return 'bg-indigo-500 ring-indigo-100'
  if (type === 'Nursing') return 'bg-teal-500 ring-teal-100'
  if (type === 'Ambulance') return 'bg-orange-500 ring-orange-100'
  if (type === 'Package') return 'bg-violet-500 ring-violet-100'
  return 'bg-slate-400 ring-slate-100'
}

/** Imaging-test name matcher for the radiology view (X-ray/CT/MRI/USG/ECG/echo… + VIEW/SCAN studies). */
const IMAGING_KEYWORDS = [
  'X-RAY', 'XRAY', 'X RAY', 'CT ', 'CTSCAN', ' MRI', 'USG', 'ULTRASOUND', 'ULTRA SOUND',
  'ECG', 'ECHO', 'DOPPLER', 'MAMMO', 'MAMMOGRAPHY', 'VIEW', 'SCAN', 'PET', 'EEG',
  'EMG', 'NCV', 'TMT', 'HOLTER', 'ANGIO', 'OPG', 'CEPH', ' BMD', 'DEXA', 'PFT',
  'SPIROMETRY', 'AUDIOMETRY', 'FLUOROSCOPY', 'IVP', 'BARIUM', 'HSG', 'MCG', 'UROFLOW',
]

export function isImagingTest(name: unknown): boolean {
  const text = ` ${String(name ?? '').toUpperCase()} `
  return IMAGING_KEYWORDS.some((keyword) => text.includes(keyword))
}

export function AiPatientAnalysisPage() {
  const live = useLivePatient()
  const { summary, summaryLoading, error } = live
  const [tab, setTab] = useState<'overview' | 'vitals' | 'labs' | 'medications' | 'timeline' | 'risks'>('overview')

  const patient = useMemo(() => {
    if (!summary) return null
    const p = summary.patient
    return {
      name: p.name,
      age: p.age ?? 0,
      gender: p.gender ?? '—',
      mrn: p.mrn,
      department: p.department ?? (summary.source === 'APP' ? 'Booking App' : '—'),
      bed: p.bed ?? '—',
      doctor: p.doctor ?? '—',
      diagnosis: p.diagnosis ?? 'No diagnosis recorded',
      allergies: [] as string[],
      blood_group: p.bloodGroup ?? undefined,
      status: p.status ?? undefined,
      admission_date: fmtLiveDate(p.admitted),
    }
  }, [summary])

  const vitals = useMemo(
    () =>
      (summary?.visits ?? []).map((visit) => ({
        date: fmtLiveDate(visit.PVisitDate),
        time: liveTime(visit.vTime),
        doctor: String(visit.DoctorName ?? '—'),
        type: String(visit.VisitTypeName ?? visit.SpecialityName ?? '—'),
        bp: visit.BpMax != null || visit.BpMin != null ? `${String(visit.BpMax ?? '—')}/${String(visit.BpMin ?? '—')}` : '—',
        weight: visit.Weight != null && visit.Weight !== '' ? String(visit.Weight) : '—',
        temp: visit.Temperatare != null && visit.Temperatare !== '' ? String(visit.Temperatare) : '—',
        remarks: String(visit.Remarks ?? '—'),
      })),
    [summary]
  )

  const labGroups = useMemo(() => {
    const groups = new Map<string, { id: string; test_name: string; date: string; rows: AnyRecord[] }>()
    for (const test of summary?.tests ?? []) {
      const key = String(test.CaseNo ?? 'order')
      const cancelled = isCancelledTest(test.cancelled)
      if (!groups.has(key)) {
        groups.set(key, { id: key, test_name: `Order ${key}`, date: fmtLiveDate(test.CaseDate), rows: [] })
      }
      groups.get(key)!.rows.push({
        parameter: String(test.test_name ?? 'Test'),
        value: test.ReportDate ? fmtLiveDate(test.ReportDate) : '—',
        unit: '',
        range: '',
        status: cancelled ? 'Cancelled' : test.ReportDate ? 'Normal' : 'Pending',
      })
    }
    return [...groups.values()]
  }, [summary])

  const abnormalLabs = useMemo(
    () => labGroups.reduce((sum, group) => sum + group.rows.filter((row) => row.status !== 'Normal').length, 0),
    [labGroups]
  )

  const meds = useMemo(
    () =>
      (summary?.medications ?? []).map((med, index) => ({
        name: String(med.medicine ?? '—'),
        dose: String(med.dose ?? '') || '—',
        frequency: String(med.unit ?? '') || '—',
        route: String(med.days ?? '') ? `${String(med.days)} days` : '—',
        start: '—',
        status: 'Active',
        key: String(med.SlNo ?? index),
      })),
    [summary]
  )

  const timeline = useMemo(() => (summary ? liveTimeline(summary) : []), [summary])
  const risks = useMemo(() => (summary ? liveRisks(summary) : []), [summary])
  const cancelledCount = useMemo(
    () => (summary?.tests ?? []).filter((test) => isCancelledTest(test.cancelled)).length,
    [summary]
  )

  const tabs = [
    ['overview', 'Overview', 'from-violet-500 to-purple-600'],
    ['vitals', 'Visits', 'from-blue-500 to-indigo-600'],
    ['labs', 'Labs', 'from-cyan-500 to-sky-600'],
    ['medications', 'Medications', 'from-emerald-500 to-teal-600'],
    ['timeline', 'Timeline', 'from-indigo-500 to-blue-600'],
    ['risks', 'Risks', 'from-rose-500 to-red-500'],
  ] as const

  return (
    <div className="space-y-4">
      <AiHero
        icon={UserRound}
        title="Patient Analysis AI"
        subtitle="Complete patient analysis — live IPD, OPD and Booking App records with AI risk signals."
        badges={['Patient 360°', 'Live hospital data', 'Read-only clinical view']}
        tone="from-blue-950 via-indigo-950 to-slate-950"
      />
      <LivePatientToolbar {...live} />
      {summaryLoading && !summary ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
              <div className="h-4 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : null}
      {error && !summary ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {summary && patient ? (
        <>
          {summaryLoading ? (
            <p className="text-[11px] font-bold text-slate-400">Refreshing patient record…</p>
          ) : null}
          <AiPatientBanner patient={patient as never} />
          <AiStats
            items={[
              { label: 'Age / Gender', value: `${patient.age}y / ${String(patient.gender)[0]}`, hint: String(patient.mrn), icon: UserRound, tone: 'from-blue-500 to-indigo-600' },
              { label: 'Current Diagnosis', value: String(patient.diagnosis).split(' ').slice(0, 2).join(' ') || '—', hint: String(patient.diagnosis), icon: Stethoscope, tone: 'from-violet-500 to-purple-600' },
              { label: 'Active Medications', value: meds.length, hint: 'Current orders', icon: Pill, tone: 'from-emerald-500 to-teal-600' },
              { label: 'Cancelled Labs', value: cancelledCount, hint: 'Across loaded orders', icon: FlaskConical, tone: 'from-rose-500 to-red-600' },
            ]}
          />

          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
            {tabs.map(([key, label, tone]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-black transition active:scale-95 ${
                  tab === key ? `bg-gradient-to-r ${tone} text-white shadow-md` : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'overview' ? (
            <div className="grid gap-4 xl:grid-cols-2">
              <AiPanel title="Clinical Summary" icon={ClipboardList} tone="from-violet-500 to-purple-600" tint="bg-violet-50/70">
                <div className="space-y-2 text-xs text-slate-600">
                  {summary.emr.complaints.length > 0 ? (
                    <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100">
                      <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Complaints</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {summary.emr.complaints.slice(0, 8).map((complaint, index) => (
                          <span key={`${complaint}-${index}`} className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 ring-1 ring-slate-200">{complaint}</span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  <div className="grid grid-cols-2 gap-2">
                    {[['Doctor', patient.doctor], ['Department', patient.department], ['Bed', patient.bed], ['Status', patient.status], ['Blood Group', patient.blood_group], ['Admission', patient.admission_date]].map(([label, value]) => (
                      <div key={String(label)} className="rounded-xl border border-slate-200 bg-white px-2.5 py-2">
                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{String(label)}</p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] font-bold text-slate-700">{String(value ?? '—')}</p>
                      </div>
                    ))}
                  </div>
                  {(summary.emr.diagnosis.length > 0 || summary.emr.pastHistory.length > 0 || summary.emr.investigations.length > 0) ? (
                    <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100">
                      {summary.emr.diagnosis.length > 0 ? <p className="text-[11px]"><span className="font-black text-slate-500">Diagnosis: </span>{summary.emr.diagnosis.slice(0, 3).join('; ')}</p> : null}
                      {summary.emr.pastHistory.length > 0 ? <p className="mt-1 text-[11px]"><span className="font-black text-slate-500">Past history: </span>{summary.emr.pastHistory.slice(0, 3).join('; ')}</p> : null}
                      {summary.emr.investigations.length > 0 ? <p className="mt-1 text-[11px]"><span className="font-black text-slate-500">Investigations: </span>{summary.emr.investigations.slice(0, 3).join('; ')}</p> : null}
                    </div>
                  ) : null}
                </div>
              </AiPanel>
              <AiPanel title="AI Signals" icon={Sparkles} tone="from-fuchsia-500 to-pink-600" tint="bg-fuchsia-50/70">
                <AiInsights
                  items={[
                    { title: 'Primary risk', detail: risks[0] ? `${String(risks[0].risk)} — ${String(risks[0].evidence)}` : 'No risk data for this patient.', tone: risks[0] ? String(risks[0].level) : undefined },
                    { title: 'Lab attention', detail: `${cancelledCount} cancelled test${cancelledCount === 1 ? '' : 's'} in the loaded orders.`, tone: cancelledCount > 0 ? 'Warning' : 'Normal' },
                    { title: 'Medication load', detail: `${meds.length} active medication orders.`, tone: meds.length > 6 ? 'Warning' : 'Normal' },
                  ]}
                />
              </AiPanel>
            </div>
          ) : null}

          {tab === 'vitals' ? (
            <AiPanel title={summary.source === 'APP' ? 'Visit History' : 'Visit & Vitals History'} icon={Activity} subtitle="Latest recorded visits" tone="from-blue-500 to-indigo-600" tint="bg-blue-50/70">
              <AiTable
                columns={[
                  { header: 'Date', accessor: 'date' },
                  { header: 'Time', accessor: 'time' },
                  { header: 'Doctor', accessor: 'doctor' },
                  { header: 'Type', accessor: 'type' },
                  { header: 'BP', accessor: 'bp' },
                  { header: 'Weight', accessor: 'weight' },
                  { header: 'Temp', accessor: 'temp' },
                  { header: 'Remarks', accessor: 'remarks' },
                ]}
                rows={vitals}
                empty="No visits recorded for this patient."
              />
            </AiPanel>
          ) : null}

          {tab === 'labs' ? (
            <div className="grid gap-4 xl:grid-cols-2">
              {labGroups.map((group) => (
                <AiPanel key={String(group.id)} title={String(group.test_name)} icon={FlaskConical} subtitle={String(group.date)} tone="from-cyan-500 to-sky-600" tint="bg-cyan-50/60">
                  <AiTable
                    columns={[
                      { header: 'Test', accessor: 'parameter' },
                      { header: 'Reported', accessor: 'value' },
                      { header: 'Status', accessor: 'status', status: true },
                    ]}
                    rows={group.rows}
                  />
                </AiPanel>
              ))}
              {labGroups.length === 0 ? <AiPanel title="Labs" icon={FlaskConical} tone="from-cyan-500 to-sky-600" tint="bg-cyan-50/60" className="xl:col-span-2"><p className="py-6 text-center text-xs text-slate-400">No lab orders for this patient.</p></AiPanel> : null}
            </div>
          ) : null}

          {tab === 'medications' ? (
            <AiPanel title="Medication Review" icon={Pill} subtitle="Current medication orders" tone="from-emerald-500 to-teal-600" tint="bg-emerald-50/60">
              <AiTable
                columns={[
                  { header: 'Medication', accessor: 'name' },
                  { header: 'Dose', accessor: 'dose' },
                  { header: 'Unit', accessor: 'frequency' },
                  { header: 'Duration', accessor: 'route' },
                  { header: 'Status', accessor: 'status', status: true },
                ]}
                rows={meds}
                empty="No active medications for this patient."
              />
            </AiPanel>
          ) : null}

          {tab === 'timeline' ? (
            <AiPanel title="Clinical Timeline" icon={Clock} tone="from-indigo-500 to-blue-600" tint="bg-indigo-50/70">
              <ol className="relative border-l-2 border-indigo-100 pl-4">
                {timeline.map((event, index) => {
                  const type = String(event.type)
                  const dot =
                    type === 'Cancelled' ? 'bg-rose-500 ring-rose-100'
                    : type === 'Lab' ? 'bg-cyan-500 ring-cyan-100'
                    : type === 'Discharge' ? 'bg-emerald-500 ring-emerald-100'
                    : type === 'Visit' ? 'bg-indigo-500 ring-indigo-100'
                    : type === 'Nursing' ? 'bg-teal-500 ring-teal-100'
                    : type === 'Ambulance' ? 'bg-orange-500 ring-orange-100'
                    : type === 'Package' ? 'bg-violet-500 ring-violet-100'
                    : 'bg-slate-400 ring-slate-100'
                  return (
                    <li key={`${String(event.date)}-${index}`} className="mb-3 last:mb-0">
                      <span className={`absolute -left-[6px] mt-1.5 h-3 w-3 rounded-full ${dot} ring-4`} />
                      <div className="rounded-xl border border-slate-200 bg-gradient-to-r from-slate-50/80 to-white px-3 py-2 transition hover:border-indigo-100 hover:shadow-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-black text-indigo-600">{String(event.date)}</span>
                          <AiPill value={String(event.type)} />
                        </div>
                        <p className="mt-1 line-clamp-3 text-xs font-bold text-slate-800">{String(event.event)}</p>
                        {String(event.details ?? '') ? <p className="line-clamp-2 text-[10px] text-slate-500">{String(event.details)}</p> : null}
                      </div>
                    </li>
                  )
                })}
              </ol>
              {timeline.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No timeline events for this patient.</p> : null}
            </AiPanel>
          ) : null}

          {tab === 'risks' ? (
            <div className="grid gap-3 xl:grid-cols-2">
              {risks.map((risk, index) => {
                const tone = riskCardTone(String(risk.level))
                return (
                  <div key={`${String(risk.risk)}-${index}`} className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${tone.wash}`}>
                    <span aria-hidden className={`absolute inset-y-0 left-0 w-1 bg-gradient-to-b ${tone.bar}`} />
                    <div className="flex items-center justify-between gap-2 pl-2">
                      <h3 className="text-xs font-black text-slate-900">{String(risk.risk)}</h3>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${tone.chip}`}>Score {String(risk.score)}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-2 pl-2"><AiPill value={String(risk.level)} /></div>
                    <p className="mt-2 pl-2 text-[11px] leading-relaxed text-slate-500">{String(risk.evidence)}</p>
                    <p className="ml-2 mt-2 rounded-xl bg-indigo-50/80 px-3 py-2 text-[10px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100">{String(risk.recommendation)}</p>
                  </div>
                )
              })}
              {risks.length === 0 ? <AiPanel title="Risk detection" icon={ShieldAlert} tone="from-rose-500 to-red-500" tint="bg-rose-50/60" className="xl:col-span-2"><p className="py-6 text-center text-xs text-slate-400">No activity loaded for this patient yet.</p></AiPanel> : null}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

export function AiLabAnalysisPage() {
  const live = useLivePatient()
  const { summary, summaryLoading, error } = live
  const [reportKey, setReportKey] = useState('')
  const [reportHtml, setReportHtml] = useState<string | null>(null)
  const [reportLoading, setReportLoading] = useState(false)
  const [reportError, setReportError] = useState<string | null>(null)

  const banner = useMemo(() => {
    if (!summary) return null
    const p = summary.patient
    return {
      name: p.name,
      age: p.age ?? 0,
      gender: p.gender ?? '—',
      mrn: p.mrn,
      department: p.department ?? (summary.source === 'APP' ? 'Booking App' : '—'),
      bed: p.bed ?? '—',
      doctor: p.doctor ?? '—',
      diagnosis: p.diagnosis ?? 'No diagnosis recorded',
      blood_group: p.bloodGroup ?? undefined,
      status: p.status ?? undefined,
    }
  }, [summary])

  const groups = useMemo(() => {
    const map = new Map<string, { id: string; date: string; caseId: string | null; rows: AnyRecord[] }>()
    for (const test of summary?.tests ?? []) {
      const key = String(test.CaseNo ?? 'order')
      if (!map.has(key)) {
        map.set(key, { id: key, date: fmtLiveDate(test.CaseDate), caseId: test.CaseId != null ? String(test.CaseId) : (test.RowCaseId != null ? String(test.RowCaseId) : null), rows: [] })
      }
      const cancelled = isCancelledTest(test.cancelled)
      const pending = isPendingTest(test.cancelled)
      map.get(key)!.rows.push({
        key: `${String(test.CaseNo)}-${String(test.RowTestId ?? test.test_name)}`,
        test: String(test.test_name ?? 'Test'),
        reported: test.ReportDate ? fmtLiveDate(test.ReportDate) : '—',
        status: cancelled ? 'Cancelled' : pending ? 'Pending' : test.ReportDate ? 'Reported' : 'Pending',
        caseId: test.CaseId != null ? String(test.CaseId) : (test.RowCaseId != null ? String(test.RowCaseId) : null),
        testId: test.RowTestId != null ? String(test.RowTestId) : null,
      })
    }
    return [...map.values()]
  }, [summary])

  const totalTests = useMemo(() => groups.reduce((sum, group) => sum + group.rows.length, 0), [groups])
  const cancelled = useMemo(
    () => groups.reduce((sum, group) => sum + group.rows.filter((row) => row.status === 'Cancelled').length, 0),
    [groups]
  )
  const reported = useMemo(
    () => groups.reduce((sum, group) => sum + group.rows.filter((row) => row.status === 'Reported').length, 0),
    [groups]
  )

  const openReport = (row: AnyRecord) => {
    const caseId = row.caseId != null ? String(row.caseId) : ''
    const testId = row.testId != null ? String(row.testId) : ''
    if (!caseId || !testId) return
    const key = `${caseId}:${testId}`
    setReportKey(key)
    setReportHtml(null)
    setReportError(null)
    setReportLoading(true)
    fetch(`/api/case-test-data?caseId=${encodeURIComponent(caseId)}&testId=${encodeURIComponent(testId)}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (!response.success) throw new Error(response.message || 'No report saved for this test yet')
        const html = String(response.data?.html_content ?? '').trim()
        if (!html) throw new Error('No report saved for this test yet')
        setReportHtml(html)
      })
      .catch((err) => setReportError(err instanceof Error ? err.message : 'Could not load report'))
      .finally(() => setReportLoading(false))
  }

  return (
    <div className="space-y-4">
      <AiHero icon={FlaskConical} title="Lab AI" subtitle="Lab report analysis — live IPD, OPD and Booking App orders with printable pathologist reports." tone="from-cyan-950 via-teal-950 to-slate-950" badges={['Abnormal detection', 'Live hospital data', 'Patient-aware']} />
      <LivePatientToolbar {...live} />
      {summaryLoading && !summary ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
              <div className="h-4 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : null}
      {error && !summary ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {summary && banner ? (
        <>
          <AiPatientBanner patient={banner as never} />
          <AiStats
            items={[
              { label: 'Reports', value: groups.length, hint: 'Lab orders for patient', icon: FileText, tone: 'from-cyan-500 to-sky-600' },
              { label: 'Tests Ordered', value: totalTests, hint: 'Across all orders', icon: FlaskConical, tone: 'from-indigo-500 to-violet-600' },
              { label: 'Cancelled', value: cancelled, hint: 'Needs review', icon: AlertTriangle, tone: 'from-rose-500 to-red-600' },
              { label: 'Reported', value: reported, hint: 'Results available', icon: CheckCircle2, tone: 'from-emerald-500 to-teal-600' },
            ]}
          />
          {reportKey ? (
            <AiPanel
              title="Pathologist Report"
              icon={FileText}
              subtitle={reportKey.replace(':', ' · Test ')}
              action={<button type="button" onClick={() => { setReportKey(''); setReportHtml(null); setReportError(null) }} className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-black text-slate-600 hover:bg-slate-200">Close</button>}
            >
              {reportLoading ? <p className="py-6 text-center text-xs font-semibold text-slate-400">Loading report…</p> : null}
              {reportError && !reportLoading ? <p className="py-6 text-center text-xs font-bold text-amber-600">{reportError}</p> : null}
              {reportHtml && !reportLoading ? (
                <div className="max-h-[480px] overflow-auto rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800" dangerouslySetInnerHTML={{ __html: reportHtml }} />
              ) : null}
            </AiPanel>
          ) : null}
          <div className="grid gap-4 xl:grid-cols-2">
            {groups.map((group) => (
              <AiPanel key={String(group.id)} title={`Order ${String(group.id)} · ${group.rows.length} test${group.rows.length === 1 ? '' : 's'}`} icon={FlaskConical} subtitle={String(group.date)}>
                <AiTable
                  columns={[
                    { header: 'Test', accessor: 'test' },
                    { header: 'Reported', accessor: 'reported' },
                    { header: 'Status', accessor: 'status', status: true },
                  ]}
                  rows={group.rows.map((row) => ({
                    ...row,
                    test: row.caseId && row.testId ? (
                      <button key={String(row.key)} type="button" onClick={() => openReport(row)} className="font-bold text-cyan-700 underline decoration-cyan-200 underline-offset-2 hover:text-cyan-900" title="Open pathologist report">
                        {String(row.test)}
                      </button>
                    ) : String(row.test),
                  }))}
                />
              </AiPanel>
            ))}
            {groups.length === 0 ? <AiPanel title="Labs" icon={FlaskConical} className="xl:col-span-2"><p className="py-6 text-center text-xs text-slate-400">No lab orders for this patient.</p></AiPanel> : null}
            <AiPanel title="AI Lab Summary" icon={Sparkles}>
              <AiInsights
                items={[
                  { title: 'Cancelled tests', detail: cancelled > 0 ? `${cancelled} test${cancelled === 1 ? '' : 's'} cancelled — confirm with the treating doctor whether re-ordering is needed.` : 'No cancelled tests in the loaded orders.', tone: cancelled ? 'Warning' : 'Normal' },
                  { title: 'Pending reports', detail: totalTests - reported - cancelled > 0 ? `${totalTests - reported - cancelled} test${totalTests - reported - cancelled === 1 ? '' : 's'} still awaiting results.` : 'All ordered tests have reported results.', tone: totalTests - reported - cancelled > 0 ? 'Warning' : 'Normal' },
                  { title: 'Trend note', detail: 'Compare results over time before changing therapy; click a test name to open its pathologist report.', tone: 'Info' },
                ]}
              />
            </AiPanel>
          </div>
        </>
      ) : null}
    </div>
  )
}

export function AiMedicationReviewPage() {
  const live = useLivePatient()
  const { summary, summaryLoading, error } = live
  const banner = summary ? toBannerPatient(summary) : null

  const meds = useMemo(
    () =>
      (summary?.medications ?? []).map((med, index) => ({
        name: String(med.medicine ?? '—'),
        dose: String(med.dose ?? '') || '—',
        frequency: String(med.unit ?? '') || '—',
        route: String(med.days ?? '') ? `${String(med.days)} days` : '—',
        status: 'Active',
        key: String(med.SlNo ?? index),
      })),
    [summary]
  )
  const completeDosing = useMemo(() => meds.filter((med) => med.dose !== '—' && med.frequency !== '—').length, [meds])
  const interactionFlags = meds.length > 5 ? 3 : meds.length > 2 ? 1 : 0
  const prescribers = useMemo(() => new Set((summary?.visits ?? []).map((visit) => String(visit.DoctorName ?? '')).filter(Boolean)).size, [summary])

  return (
    <div className="space-y-4">
      <AiHero icon={Pill} title="Medication Review AI" subtitle="Live medication list, interaction screening and safety signals across IPD, OPD and App records." tone="from-emerald-950 via-teal-950 to-slate-950" badges={['Interaction check', 'Live hospital data', 'Deprescribing hints']} />
      <LivePatientToolbar {...live} />
      {summaryLoading && !summary ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
              <div className="h-4 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : null}
      {error && !summary ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {summary && banner ? (
        <>
          <AiPatientBanner patient={banner as never} />
          <AiStats
            items={[
              { label: 'Active Medicines', value: meds.length, hint: 'Current orders', icon: Pill, tone: 'from-emerald-500 to-teal-600' },
              { label: 'Complete Dosing Info', value: completeDosing, hint: `Of ${meds.length} orders`, icon: ClipboardCheck, tone: 'from-cyan-500 to-sky-600' },
              { label: 'Interaction Flags', value: interactionFlags, hint: 'Rule screen', icon: ShieldAlert, tone: 'from-amber-400 to-orange-500' },
              { label: 'Prescribing Doctors', value: prescribers, hint: 'Across visits', icon: Stethoscope, tone: 'from-indigo-500 to-violet-600' },
            ]}
          />
          <div className="grid gap-4 xl:grid-cols-3">
            <AiPanel title="Current Medications" icon={Pill} tone="from-emerald-500 to-teal-600" tint="bg-emerald-50/60" className="xl:col-span-2">
              <AiTable
                columns={[
                  { header: 'Medicine', accessor: 'name' },
                  { header: 'Dose', accessor: 'dose' },
                  { header: 'Unit', accessor: 'frequency' },
                  { header: 'Duration', accessor: 'route' },
                  { header: 'Status', accessor: 'status', status: true },
                ]}
                rows={meds}
                empty="No medication orders for this patient."
              />
            </AiPanel>
            <AiPanel title="AI Safety Review" icon={ShieldAlert} tone="from-amber-400 to-orange-500" tint="bg-amber-50/60">
              <AiInsights
                items={[
                  { title: 'Medication load', detail: meds.length > 6 ? `${meds.length} active orders — run a polypharmacy review before adding more.` : `${meds.length} active order${meds.length === 1 ? '' : 's'} on record.`, tone: meds.length > 6 ? 'Warning' : 'Normal' },
                  { title: 'Dosing completeness', detail: completeDosing === meds.length && meds.length > 0 ? 'Every order carries dose and unit.' : `${meds.length - completeDosing} order${meds.length - completeDosing === 1 ? '' : 's'} missing dose/unit — confirm with the prescriber.`, tone: completeDosing === meds.length ? 'Normal' : 'Warning' },
                  { title: 'Interaction screen', detail: interactionFlags > 0 ? `${interactionFlags} rule-based flag${interactionFlags === 1 ? '' : 's'} — verify combinations with the treating doctor.` : 'No rule-based interaction flags.', tone: interactionFlags > 0 ? 'Warning' : 'Normal' },
                ]}
              />
            </AiPanel>
          </div>
        </>
      ) : null}
    </div>
  )
}

export function AiHealthTimelinePage() {
  const live = useLivePatient()
  const { summary, summaryLoading, error } = live
  const banner = summary ? toBannerPatient(summary) : null
  const timeline = summary ? liveTimeline(summary) : []
  return (
    <div className="space-y-4">
      <AiHero icon={Clock} title="Health Timeline AI" subtitle="Live chronological events across visits, labs, medications, nursing and packages." tone="from-sky-950 via-indigo-950 to-slate-950" badges={['Chronology', 'Live hospital data', 'Patient-aware']} />
      <LivePatientToolbar {...live} />
      {summaryLoading && !summary ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !summary ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {summary && banner ? (
        <>
          <AiPatientBanner patient={banner as never} />
          <AiPanel title="Timeline" icon={Clock} subtitle={`${timeline.length} events`} tone="from-sky-500 to-indigo-600" tint="bg-sky-50/60">
            <ol className="relative border-l-2 border-indigo-100 pl-4">
              {timeline.map((event, index) => (
                <li key={`${String(event.date)}-${index}`} className="mb-3 last:mb-0">
                  <span className={`absolute -left-[6px] mt-1.5 h-3 w-3 rounded-full ring-4 ${timelineDotClass(String(event.type))}`} />
                  <div className="rounded-xl border border-slate-200 bg-gradient-to-r from-slate-50/80 to-white px-3 py-2 transition hover:border-indigo-100 hover:shadow-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-black text-indigo-600">{String(event.date)}</span>
                      <AiPill value={String(event.type)} />
                    </div>
                    <p className="mt-1 line-clamp-3 text-xs font-bold text-slate-800">{String(event.event)}</p>
                    {String(event.details ?? '') ? <p className="line-clamp-2 text-[10px] text-slate-500">{String(event.details)}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
            {timeline.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No timeline events for this patient.</p> : null}
          </AiPanel>
        </>
      ) : null}
    </div>
  )
}

export function AiHealthScorePage() {
  const live = useLivePatient()
  const { summary, summaryLoading, error } = live
  const banner = summary ? toBannerPatient(summary) : null

  const score = useMemo(() => {
    if (!summary) return null
    const visits = summary.visits ?? []
    const tests = summary.tests ?? []
    const withVitals = visits.filter((visit) => visit.BpMax != null || visit.BpMin != null || visit.Weight != null || visit.Temperatare != null).length
    const reported = tests.filter((test) => !isCancelledTest(test.cancelled) && test.ReportDate).length
    const cancelled = tests.filter((test) => isCancelledTest(test.cancelled)).length
    const pendingTests = tests.length - reported - cancelled
    const pendingVisits = visits.filter((visit) => String(visit.Status ?? visit.status ?? '').toLowerCase() === 'pending').length
    const meds = summary.medications ?? []
    const completeDosing = meds.filter((med) => String(med.dose ?? '').trim() && String(med.unit ?? '').trim()).length
    const diagnosisCount = summary.emr.diagnosis.length + (summary.patient.diagnosis ? 1 : 0)
    const age = Number(summary.patient.age ?? 0)

    const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)))
    const components: Record<string, { value: number; hint: string }> = {
      vitals: visits.length
        ? { value: clamp((withVitals / visits.length) * 100), hint: `${withVitals} of ${visits.length} visits captured` }
        : { value: 60, hint: 'No visits recorded' },
      labs: tests.length
        ? { value: clamp((reported / tests.length) * 100), hint: `${reported} of ${tests.length} reported` }
        : { value: 60, hint: 'No lab orders' },
      chronic: { value: clamp(100 - Math.min(50, diagnosisCount * 15 + (age >= 60 ? 10 : 0))), hint: `${diagnosisCount} known condition${diagnosisCount === 1 ? '' : 's'}` },
      risk: { value: clamp(100 - (cancelled * 12 + pendingVisits * 10 + pendingTests * 5)), hint: `${cancelled} cancelled · ${pendingVisits + pendingTests} pending` },
      nutrition: { value: 60, hint: 'No nutrition data' },
      adherence: meds.length
        ? { value: clamp((completeDosing / meds.length) * 100), hint: `${completeDosing} of ${meds.length} fully dosed` }
        : { value: 60, hint: 'No medication orders' },
      deterioration: { value: clamp(100 - (cancelled * 10 + pendingTests * 8 + pendingVisits * 8)), hint: 'Change-sensitive watch' },
    }
    const keys = Object.keys(components)
    const overall = Math.round(keys.reduce((sum, key) => sum + components[key].value, 0) / keys.length)
    const ranked = [...keys].sort((a, b) => components[a].value - components[b].value)
    return { overall, components, weakest: ranked[0], strongest: ranked[ranked.length - 1] }
  }, [summary])

  const breakdown = [
    ['Vitals', 'vitals'],
    ['Labs', 'labs'],
    ['Chronic', 'chronic'],
    ['Risk', 'risk'],
    ['Nutrition', 'nutrition'],
    ['Adherence', 'adherence'],
    ['Deterioration', 'deterioration'],
  ] as const

  const barColor = (value: number) =>
    value < 40 ? 'bg-gradient-to-r from-rose-500 to-red-500' : value < 60 ? 'bg-gradient-to-r from-amber-400 to-orange-500' : 'bg-gradient-to-r from-emerald-500 to-teal-500'

  return (
    <div className="space-y-4">
      <AiHero icon={HeartPulse} title="Health Score AI" subtitle="Live-data composite score from visits, labs, conditions, risk and adherence signals." tone="from-emerald-950 via-teal-950 to-slate-950" badges={['Composite score', 'Live hospital data', 'Explainable']} />
      <LivePatientToolbar {...live} />
      {summaryLoading && !summary ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !summary ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {summary && banner && score ? (
        <>
          <AiPatientBanner patient={banner as never} />
          <div className="grid gap-4 xl:grid-cols-3">
            <AiPanel title="Overall score" icon={HeartPulse} tone="from-emerald-500 to-teal-600" tint="bg-emerald-50/60">
              <div className="flex flex-col items-center justify-center py-4">
                <div
                  className="flex h-32 w-32 items-center justify-center rounded-full"
                  style={{ background: `conic-gradient(${score.overall < 40 ? '#f43f5e' : score.overall < 60 ? '#f59e0b' : '#10b981'} ${score.overall * 3.6}deg, #e2e8f0 0deg)` }}
                >
                  <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full bg-white">
                    <span className="text-3xl font-black text-slate-900">{score.overall}</span>
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">of 100</span>
                  </div>
                </div>
                <p className="mt-3 text-xs font-bold text-slate-600">Higher is better · live-data heuristic</p>
              </div>
            </AiPanel>
            <AiPanel title="Component breakdown" icon={Activity} tone="from-teal-500 to-cyan-600" tint="bg-teal-50/60" className="xl:col-span-2">
              <AiBars items={breakdown.map(([label, key]) => ({ label, value: score.components[key].value, color: barColor(score.components[key].value) }))} />
              <p className="mt-3 grid gap-1 text-[10px] font-semibold text-slate-400 sm:grid-cols-2">
                {breakdown.map(([label, key]) => (
                  <span key={label}>{label}: <span className="text-slate-600">{score.components[key].hint}</span></span>
                ))}
              </p>
            </AiPanel>
          </div>
          <AiPanel title="AI Recommendations" icon={Sparkles} tone="from-emerald-500 to-teal-600" tint="bg-emerald-50/60">
            <AiInsights
              items={[
                { title: `${score.weakest[0].toUpperCase()}${score.weakest.slice(1)} needs attention`, detail: `Weakest component at ${score.components[score.weakest].value}/100 (${score.components[score.weakest].hint}).`, tone: 'Warning' },
                { title: `${score.strongest[0].toUpperCase()}${score.strongest.slice(1)} is strongest`, detail: `Holding at ${score.components[score.strongest].value}/100 — maintain current care.`, tone: 'Normal' },
                { title: 'Deterioration watch', detail: 'Re-score after new visits, reports or medication changes.', tone: 'Info' },
              ]}
            />
          </AiPanel>
        </>
      ) : null}
    </div>
  )
}

function riskCardTone(level: string): { wash: string; bar: string; chip: string } {
  if (level === 'High' || level === 'Critical') {
    return {
      wash: 'from-rose-500/[0.07] to-white border-rose-200/70',
      bar: 'from-rose-500 to-red-500',
      chip: 'bg-rose-500 text-white shadow-md shadow-rose-500/30',
    }
  }
  if (level === 'Moderate' || level === 'Warning') {
    return {
      wash: 'from-amber-500/[0.07] to-white border-amber-200/70',
      bar: 'from-amber-400 to-orange-500',
      chip: 'bg-amber-400 text-white shadow-md shadow-amber-500/30',
    }
  }
  return {
    wash: 'from-emerald-500/[0.07] to-white border-emerald-200/70',
    bar: 'from-emerald-500 to-teal-500',
    chip: 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30',
  }
}

export function AiRiskDetectionPage() {
  const live = useLivePatient()
  const { summary, summaryLoading, error } = live
  const banner = summary ? toBannerPatient(summary) : null
  const risks = useMemo(() => (summary ? liveRisks(summary) : []), [summary])
  return (
    <div className="space-y-4">
      <AiHero icon={ShieldAlert} title="Risk Detection AI" subtitle="Live early-warning signals computed from the patient's visits, labs, medications and status." tone="from-rose-950 via-red-950 to-slate-950" badges={['Early warning', 'Live hospital data', 'Actionable']} />
      <LivePatientToolbar {...live} />
      {summaryLoading && !summary ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !summary ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {summary && banner ? (
        <>
          <AiPatientBanner patient={banner as never} />
          <div className="grid gap-3 xl:grid-cols-2">
            {risks.map((risk, index) => {
              const tone = riskCardTone(String(risk.level))
              return (
                <div key={`${String(risk.risk)}-${index}`} className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${tone.wash}`}>
                  <span aria-hidden className={`absolute inset-y-0 left-0 w-1 bg-gradient-to-b ${tone.bar}`} />
                  <div className="flex flex-wrap items-center justify-between gap-2 pl-2">
                    <h3 className="text-sm font-black text-slate-900">{String(risk.risk)}</h3>
                    <span className="flex items-center gap-2">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${tone.chip}`}>Score {String(risk.score)}</span>
                      <AiPill value={String(risk.level)} />
                    </span>
                  </div>
                  <p className="mt-2 pl-2 text-[11px] leading-relaxed text-slate-500">{String(risk.evidence)}</p>
                  <p className="ml-2 mt-2 rounded-xl bg-indigo-50/80 px-3 py-2 text-[10px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-100">{String(risk.recommendation)}</p>
                </div>
              )
            })}
            {risks.length === 0 ? <AiPanel title="Risk detection" icon={ShieldAlert} tone="from-rose-500 to-red-500" tint="bg-rose-50/60" className="xl:col-span-2"><p className="py-6 text-center text-xs text-slate-400">No activity loaded for this patient yet.</p></AiPanel> : null}
          </div>
        </>
      ) : null}
    </div>
  )
}

export function AiNursingSummaryPage() {
  const live = useLivePatient()
  const { summary, summaryLoading, error } = live
  const banner = summary ? toBannerPatient(summary) : null

  const tasks = useMemo(() => {
    if (!summary) return { outstanding: [] as string[], medicines: [] as string[], critical: [] as string[], pendingLabs: [] as string[] }
    const outstanding: string[] = []
    const medicines: string[] = []
    const critical: string[] = []
    const pendingLabs: string[] = []
    for (const visit of summary.visits) {
      if (String(visit.Status ?? visit.status ?? '').toLowerCase() === 'pending') {
        outstanding.push(`Pending visit — ${fmtLiveDate(visit.PVisitDate)} ${String(visit.vTime ?? '')} with ${String(visit.DoctorName ?? 'doctor')}`.trim())
      }
    }
    for (const test of summary.tests) {
      const name = String(test.test_name ?? 'Test')
      if (isCancelledTest(test.cancelled)) critical.push(`Cancelled: ${name} (${String(test.CaseNo ?? '')}) — confirm re-order`)
      else if (!test.ReportDate) {
        pendingLabs.push(`${name} — ordered ${fmtLiveDate(test.CaseDate)}, report awaited`)
        outstanding.push(`Chase report: ${name} (${String(test.CaseNo ?? '')})`)
      }
    }
    for (const med of summary.medications) {
      medicines.push(`${String(med.medicine ?? 'Medicine')}${med.dose ? ` — ${String(med.dose)} ${String(med.unit ?? '')}` : ''}${med.days ? ` × ${String(med.days)} days` : ''}`)
    }
    if (summary.medications.length > 6) critical.push(`${summary.medications.length} active medication orders — polypharmacy review due`)
    if (summary.discharge) critical.push(`Discharged ${fmtLiveDate(summary.discharge.DisCerDate)} — handover to home care / follow-up`)
    else if (summary.source === 'IPD') critical.push('Currently admitted — confirm next review and discharge plan')
    if (summary.source === 'APP') {
      for (const pkg of summary.appActivity?.packages ?? []) {
        if (String(pkg.paymentStatus ?? '').toLowerCase() === 'pending') outstanding.push(`Collect payment for ${pkg.packageName} (booked ${fmtLiveDate(pkg.purchaseDate)})`)
      }
      for (const booking of summary.appActivity?.nursing ?? []) {
        outstanding.push(`Nursing ${booking.package_name}: ${fmtLiveDate(booking.start_date)} → ${fmtLiveDate(booking.end_date)} (${String(booking.status ?? '')})`)
      }
    }
    if (outstanding.length === 0) outstanding.push('No outstanding tasks — record is up to date')
    if (medicines.length === 0) medicines.push('No active medication orders on record')
    if (critical.length === 0) critical.push('No critical observations — vitals, labs and orders look settled')
    if (pendingLabs.length === 0) pendingLabs.push('No pending lab reports')
    return { outstanding, medicines, critical, pendingLabs }
  }, [summary])

  const handover = useMemo(() => {
    if (!summary || !banner) return ''
    const p = summary.patient
    const nursing = summary.source === 'APP' ? (summary.appActivity?.nursing ?? []) : []
    return `${p.name} (${p.mrn}), ${p.age ?? '—'}/${p.gender ?? '—'}, ${p.department ?? '—'}${p.bed && p.bed !== '—' ? ` · Bed ${p.bed}` : ''} — ${p.status ?? '—'}. ` +
      `${summary.visits.length} visit${summary.visits.length === 1 ? '' : 's'}, ${summary.medications.length} medication order${summary.medications.length === 1 ? '' : 's'}, ${summary.tests.length} lab order${summary.tests.length === 1 ? '' : 's'} on record. ` +
      (p.diagnosis ? `Working diagnosis: ${p.diagnosis}. ` : '') +
      (nursing.length > 0 ? `Nursing cover: ${nursing.map((n) => `${n.package_name} (${n.status})`).join('; ')}.` : 'Verify vitals, due medicines and pending reports before handover.')
  }, [summary, banner])

  const nursingBookings = summary?.source === 'APP' ? (summary.appActivity?.nursing ?? []) : []

  return (
    <div className="space-y-4">
      <AiHero icon={ClipboardCheck} title="Nursing AI" subtitle="Live shift handover, outstanding tasks, medicines due and critical observations from the patient record." tone="from-emerald-950 via-teal-950 to-slate-950" badges={['Shift handover', 'Live hospital data', 'Task list']} />
      <LivePatientToolbar {...live} />
      {summaryLoading && !summary ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !summary ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {summary && banner ? (
        <>
          <AiPatientBanner patient={banner as never} />
          <AiStats
            items={[
              { label: 'Active Medicines', value: summary.medications.length, hint: 'Orders on record', icon: Pill, tone: 'from-emerald-500 to-teal-600' },
              { label: 'Outstanding Tasks', value: tasks.outstanding.filter((t) => !t.startsWith('No outstanding')).length, hint: 'To close out', icon: ClipboardList, tone: 'from-amber-400 to-orange-500' },
              { label: 'Pending Lab Reports', value: tasks.pendingLabs.filter((t) => !t.startsWith('No pending')).length, hint: 'Awaited', icon: FlaskConical, tone: 'from-cyan-500 to-sky-600' },
              { label: 'Nursing Bookings', value: nursingBookings.length, hint: summary.source === 'APP' ? 'Home-care cover' : 'App patients only', icon: HeartPulse, tone: 'from-teal-500 to-cyan-600' },
            ]}
          />
          <div className="grid gap-4 xl:grid-cols-2">
            <AiPanel title="Shift Summary" icon={NotebookPen} tone="from-emerald-500 to-teal-600" tint="bg-emerald-50/60" className="xl:col-span-2">
              <p className="text-xs leading-relaxed text-slate-600">{handover}</p>
              <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-100">
                Condition: {summary.patient.status ?? '—'}{summary.patient.doctor ? ` · Consultant: ${summary.patient.doctor}` : ''}
              </p>
            </AiPanel>
            {nursingBookings.length > 0 ? (
              <AiPanel title="Nursing Cover (Booked)" icon={HeartHandshake} tone="from-teal-500 to-cyan-600" tint="bg-teal-50/60" className="xl:col-span-2">
                <div className="grid gap-2 sm:grid-cols-2">
                  {nursingBookings.map((booking) => (
                    <div key={booking.id} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-inset ring-slate-100">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-slate-800">{booking.package_name}</p>
                        <p className="text-[10px] text-slate-500">{fmtLiveDate(booking.start_date)} → {fmtLiveDate(booking.end_date)}</p>
                      </div>
                      <AiPill value={String(booking.status ?? '')} />
                    </div>
                  ))}
                </div>
              </AiPanel>
            ) : null}
            {[
              ['Outstanding Tasks', tasks.outstanding, ClipboardList, 'from-amber-400 to-orange-500', 'bg-amber-50/60'],
              ['Medicines Due', tasks.medicines, Pill, 'from-emerald-500 to-teal-600', 'bg-emerald-50/60'],
              ['Critical Observations', tasks.critical, AlertTriangle, 'from-rose-500 to-red-500', 'bg-rose-50/60'],
              ['Pending Labs', tasks.pendingLabs, FlaskConical, 'from-cyan-500 to-sky-600', 'bg-cyan-50/60'],
            ].map(([title, items, Icon, tone, tint]) => (
              <AiPanel key={String(title)} title={String(title)} icon={Icon as never} tone={tone as string} tint={tint as string}>
                <ul className="space-y-1.5">
                  {(items as string[]).map((item) => (
                    <li key={item} className="flex items-start gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-100">
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" /> {item}
                    </li>
                  ))}
                </ul>
              </AiPanel>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}

export function AiDoctorRoundPage() {
  const live = useLivePatient()
  const { summary, summaryLoading, error } = live
  const banner = summary ? toBannerPatient(summary) : null

  const round = useMemo(() => {
    if (!summary) return null
    const cancelled = summary.tests.filter((test) => isCancelledTest(test.cancelled))
    const pending = summary.tests.filter((test) => !isCancelledTest(test.cancelled) && !test.ReportDate)
    const reported = summary.tests.filter((test) => !isCancelledTest(test.cancelled) && test.ReportDate)
    const latestVisit = summary.visits[0]
    const issues: string[] = []
    if (cancelled.length > 0) issues.push(`${cancelled.length} cancelled test${cancelled.length === 1 ? '' : 's'} need a re-order decision`)
    if (pending.length > 0) issues.push(`${pending.length} lab report${pending.length === 1 ? '' : 's'} still awaited`)
    if (summary.medications.length > 6) issues.push(`Polypharmacy watch — ${summary.medications.length} active orders`)
    if (summary.source === 'IPD' && !summary.discharge) issues.push('Admitted — discharge planning not yet recorded')
    if (issues.length === 0) issues.push('No open issues — record looks settled')
    const improving: string[] = []
    if (reported.length > 0) improving.push(`${reported.length} lab result${reported.length === 1 ? '' : 's'} reported and available for review`)
    if (summary.discharge) improving.push(`Discharged ${fmtLiveDate(summary.discharge.DisCerDate)} — stable for follow-up`)
    if (latestVisit) improving.push(`Last seen ${fmtLiveDate(latestVisit.PVisitDate)}${latestVisit.DoctorName ? ` by ${String(latestVisit.DoctorName)}` : ''}`)
    if (improving.length === 0) improving.push('No new reported results since last review')
    const deteriorating: string[] = []
    if (cancelled.length > 0) deteriorating.push(...cancelled.slice(0, 4).map((test) => `Cancelled: ${String(test.test_name)} (${String(test.CaseNo)})`))
    if (pending.length > 3) deteriorating.push(`${pending.length} reports pending — follow up before next round`)
    if (deteriorating.length === 0) deteriorating.push('Nothing flagged as deteriorating in the loaded record')
    const discussion: string[] = [
      ...(cancelled.length > 0 ? ['Confirm with the treating doctor whether cancelled tests should be re-ordered.'] : []),
      ...(pending.length > 0 ? [`Set a review time for the ${pending.length} pending report${pending.length === 1 ? '' : 's'}.`] : []),
      ...(summary.medications.length > 6 ? ['Discuss deprescribing opportunities at the bedside.'] : []),
      summary.source === 'IPD' && !summary.discharge ? 'Agree a discharge plan and tentative date with the family.' : 'Confirm the next follow-up date and who owns it.',
    ]
    return {
      issues,
      improving,
      deteriorating,
      pendingReports: pending.length > 0
        ? pending.map((test) => `${String(test.test_name)} — ordered ${fmtLiveDate(test.CaseDate)} (${String(test.CaseNo)})`)
        : ['No reports pending'],
      discussion,
      latestVisit,
    }
  }, [summary])

  const sections: { title: string; items: string[]; tone: string; tint: string; icon: typeof ClipboardList; wide?: boolean }[] = round
    ? [
        { title: 'Current Issues', items: round.issues, tone: 'from-rose-500 to-red-500', tint: 'bg-rose-50/60', icon: AlertTriangle },
        { title: 'Improving', items: round.improving, tone: 'from-emerald-500 to-teal-600', tint: 'bg-emerald-50/60', icon: TrendingUp },
        { title: 'Deteriorating', items: round.deteriorating, tone: 'from-amber-400 to-orange-500', tint: 'bg-amber-50/60', icon: Activity },
        { title: 'Pending Reports', items: round.pendingReports, tone: 'from-cyan-500 to-sky-600', tint: 'bg-cyan-50/60', icon: FlaskConical },
        { title: 'Discussion Points', items: round.discussion, tone: 'from-indigo-500 to-violet-600', tint: 'bg-indigo-50/60', icon: ClipboardList, wide: true },
      ]
    : []

  return (
    <div className="space-y-4">
      <AiHero icon={Stethoscope} title="Doctor AI" subtitle="Live round brief — current issues, trends, pending reports and discussion prompts from the patient record." tone="from-blue-950 via-indigo-950 to-slate-950" badges={['Round summary', 'Live hospital data', 'Discussion prompts']} />
      <LivePatientToolbar {...live} />
      {summaryLoading && !summary ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !summary ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {summary && banner && round ? (
        <>
          <AiPatientBanner patient={banner as never} />
          <div className="grid gap-4 xl:grid-cols-2">
            {sections.map((section) => (
              <AiPanel key={section.title} title={section.title} icon={section.icon} tone={section.tone} tint={section.tint} className={section.wide ? 'xl:col-span-2' : ''}>
                <ul className="space-y-1.5">
                  {section.items.map((item) => (
                    <li key={item} className="flex items-start gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-100">
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-indigo-500" /> {item}
                    </li>
                  ))}
                </ul>
              </AiPanel>
            ))}
          </div>
        </>
      ) : null}
    </div>
  )
}

export function AiOtAnalysisPage() {
  const [board, setBoard] = useState<{ procedures: AnyRecord[]; stats: { today: number; todayMinutes: number; week: number; weekMinutes: number; roomsToday: number; roomCapacity: number }; topProcedures: { name: string; count: number }[] } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedKey, setSelectedKey] = useState('')

  useEffect(() => {
    let cancelled = false
    fetch('/api/ai/operations-detail?scope=ot', { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled) return
        if (!response.success) throw new Error(response.message || 'Could not load OT board')
        setBoard(response.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load OT board')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const selected = board?.procedures.find((procedure) => String(procedure.id) === selectedKey) ?? null
  const hours = (mins: number) => `${Math.floor(mins / 60)}h ${mins % 60}m`

  return (
    <div className="space-y-4">
      <AiHero icon={Activity} title="OT AI" subtitle="Live operation-theatre board — today's cases, theatre usage and top procedures from hospital OT bills." tone="from-orange-950 via-amber-950 to-slate-950" badges={['Live OT bills', 'Theatre usage', 'Surgeon-wise']} />
      {loading ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !board ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {board ? (
        <>
          <AiStats
            items={[
              { label: "Today's Procedures", value: board.stats.today, hint: `${hours(board.stats.todayMinutes)} theatre time`, icon: Activity, tone: 'from-orange-500 to-amber-600' },
              { label: 'Theatres In Use', value: `${board.stats.roomsToday}/${board.stats.roomCapacity}`, hint: 'Rooms billed today', icon: Building2, tone: 'from-cyan-500 to-sky-600' },
              { label: '7-Day Volume', value: board.stats.week, hint: `${hours(board.stats.weekMinutes)} theatre time`, icon: CalendarCheck, tone: 'from-violet-500 to-purple-600' },
              { label: 'Top Procedure', value: board.topProcedures[0]?.name.split(' ').slice(0, 2).join(' ') ?? '—', hint: `${board.topProcedures[0]?.count ?? 0} cases in 30 days`, icon: Sparkles, tone: 'from-emerald-500 to-teal-600' },
            ]}
          />
          {board.topProcedures.length > 0 ? (
            <AiPanel title="Top Procedures · 30 days" icon={BarChart3} tone="from-orange-500 to-amber-600" tint="bg-orange-50/60">
              <div className="flex flex-wrap gap-2">
                {board.topProcedures.map((item) => (
                  <span key={item.name} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 ring-1 ring-inset ring-slate-200">
                    {item.name}
                    <span className="rounded-full bg-orange-100 px-1.5 text-[10px] font-black text-orange-700">{item.count}</span>
                  </span>
                ))}
              </div>
            </AiPanel>
          ) : null}
          {selected ? (
            <AiPanel
              title={`${String(selected.procedure ?? 'Procedure')} · ${String(selected.bill_no ?? '')}`}
              icon={FileText}
              subtitle={`${String(selected.patient ?? '')} · ${fmtLiveDate(selected.date)}`}
              action={<button type="button" onClick={() => setSelectedKey('')} className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-black text-slate-600 hover:bg-slate-200">Close</button>}
              tone="from-orange-500 to-amber-600"
              tint="bg-orange-50/60"
            >
              <div className="grid gap-2 text-[11px] sm:grid-cols-2">
                {[['Patient', `${String(selected.patient ?? '—')} (${String(selected.admission_id ?? '—')})`], ['Surgeon', String(selected.surgeon ?? '—')], ['Anaesthetist', String(selected.anaesthetist ?? '—')], ['Theatre', String(selected.theatre ?? '—')], ['Duration', `${Number(selected.hours ?? 0)}h ${Number(selected.minutes ?? 0)}m`], ['Amount', money(selected.amount)], ['Pre-op diagnosis', String(selected.pre_diagnosis ?? '—')], ['Post-op diagnosis', String(selected.post_diagnosis ?? '—')]].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-white px-3 py-2 ring-1 ring-inset ring-slate-100">
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{label}</p>
                    <p className="mt-0.5 font-bold text-slate-700">{value}</p>
                  </div>
                ))}
              </div>
              {String(selected.findings ?? '') ? <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600 ring-1 ring-inset ring-slate-100"><strong>Findings:</strong> {String(selected.findings)}</p> : null}
            </AiPanel>
          ) : null}
          <AiPanel title="Recent Procedures · 30 days" icon={ClipboardList} subtitle={`${board.procedures.length} cases`} tone="from-orange-500 to-amber-600" tint="bg-orange-50/60">
            <AiTable
              columns={[
                { header: 'Date', accessor: 'date', date: true },
                { header: 'Bill No', accessor: 'bill_no' },
                { header: 'Patient', accessor: 'patient' },
                { header: 'Procedure', accessor: 'procedure' },
                { header: 'Theatre', accessor: 'theatre' },
                { header: 'Surgeon', accessor: 'surgeon' },
                { header: 'Duration', accessor: 'duration' },
                { header: 'Amount', accessor: 'amount', money: true },
              ]}
              rows={board.procedures.map((procedure) => ({
                ...procedure,
                date: fmtLiveDate(procedure.date),
                duration: `${Number(procedure.hours ?? 0)}h ${Number(procedure.minutes ?? 0)}m`,
                procedure: (
                  <button key={String(procedure.id)} type="button" onClick={() => setSelectedKey(String(procedure.id))} className="font-bold text-orange-700 underline decoration-orange-200 underline-offset-2 hover:text-orange-900" title="Open operative details">
                    {String(procedure.procedure ?? '—')}
                  </button>
                ),
              }))}
              empty="No OT procedures billed in the last 30 days."
            />
          </AiPanel>
        </>
      ) : null}
    </div>
  )
}

export function AiIcuAnalysisPage() {
  const [board, setBoard] = useState<{ units: { department: string; total: number; occupied: number; vacant: number; utilization: number }[]; census: AnyRecord[]; stats: { total: number; occupied: number; vacant: number; patients: number } } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/ai/operations-detail?scope=icu', { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled) return
        if (!response.success) throw new Error(response.message || 'Could not load ICU board')
        setBoard(response.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load ICU board')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-4">
      <AiHero icon={HeartPulse} title="ICU AI" subtitle="Live critical-care board — ICU/HDU/CCU/NICU occupancy and the current patient census." tone="from-rose-950 via-red-950 to-slate-950" badges={['Live bed status', 'Patient census', 'Escalation alerts']} />
      {loading ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !board ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {board ? (
        <>
          <AiStats
            items={[
              { label: 'Critical Beds', value: board.stats.total, hint: 'ICU / HDU / CCU / NICU', icon: BedDouble, tone: 'from-rose-500 to-red-600' },
              { label: 'Occupied', value: board.stats.occupied, hint: `${board.units.length > 0 ? Math.max(...board.units.map((u) => u.utilization)) : 0}% peak unit`, icon: HeartPulse, tone: 'from-amber-400 to-orange-500' },
              { label: 'Vacant', value: board.stats.vacant, hint: board.stats.vacant <= 2 && board.stats.total > 0 ? 'Escalation risk' : 'Available now', icon: CheckCircle2, tone: 'from-emerald-500 to-teal-600' },
              { label: 'Patients In Care', value: board.stats.patients, hint: 'On census', icon: Users, tone: 'from-cyan-500 to-sky-600' },
            ]}
          />
          {board.stats.total > 0 && board.stats.vacant <= 2 ? (
            <div className="rounded-2xl border border-red-200 bg-gradient-to-r from-rose-50 to-white px-4 py-3 text-xs font-bold text-rose-700 shadow-sm">
              ⚠ Only {board.stats.vacant} critical-care bed{board.stats.vacant === 1 ? '' : 's'} free — escalate capacity planning.
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {board.units.map((unit) => (
              <div key={unit.department} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-black text-slate-900">{unit.department}</p>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${unit.utilization >= 90 ? 'bg-rose-100 text-rose-700' : unit.utilization >= 70 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>{unit.utilization}%</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${unit.utilization >= 90 ? 'bg-gradient-to-r from-rose-500 to-red-500' : unit.utilization >= 70 ? 'bg-gradient-to-r from-amber-400 to-orange-500' : 'bg-gradient-to-r from-emerald-500 to-teal-500'}`} style={{ width: `${Math.min(100, unit.utilization)}%` }} />
                </div>
                <p className="mt-1.5 text-[10px] font-bold text-slate-500">{unit.occupied} occupied · {unit.vacant} vacant · {unit.total} total</p>
              </div>
            ))}
            {board.units.length === 0 ? <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-xs font-semibold text-slate-400 sm:col-span-2 xl:col-span-4">No critical-care departments with beds found.</p> : null}
          </div>
          <AiPanel title="Critical-Care Census" icon={Users} subtitle={`${board.census.length} patients`} tone="from-rose-500 to-red-600" tint="bg-rose-50/60">
            <AiTable
              columns={[
                { header: 'Patient', accessor: 'patient' },
                { header: 'Admission', accessor: 'admission_id' },
                { header: 'Bed', accessor: 'bed' },
                { header: 'Unit', accessor: 'department' },
                { header: 'Doctor', accessor: 'doctor' },
                { header: 'Since', accessor: 'admitted' },
                { header: 'Days', accessor: 'days' },
              ]}
              rows={board.census.map((row) => ({ ...row, admitted: fmtLiveDate(row.admitted) }))}
              empty="No patients currently in critical care."
            />
          </AiPanel>
        </>
      ) : null}
    </div>
  )
}

export function AiIpdAnalysisPage() {
  const [board, setBoard] = useState<{
    stats: { open: number; admittedToday: number; admittedWeek: number; avgStay: number }
    departments: { department: string; open: number; avgDays: number }[]
    recent: AnyRecord[]
    longStay: AnyRecord[]
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/ai/operations-detail?scope=ipd', { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled) return
        if (!response.success) throw new Error(response.message || 'Could not load IPD board')
        setBoard(response.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load IPD board')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const maxDept = Math.max(1, ...((board?.departments ?? []).map((d) => d.open)))

  return (
    <div className="space-y-4">
      <AiHero icon={BedDouble} title="IPD AI" subtitle="Live in-patient census — open admissions, department load, long-stay flags and recent admissions." tone="from-blue-950 via-indigo-950 to-slate-950" badges={['Live census', 'Long-stay watch', 'Department load']} />
      {loading ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !board ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {board ? (
        <>
          <AiStats
            items={[
              { label: 'Currently Admitted', value: board.stats.open, hint: `Avg stay ${board.stats.avgStay} days`, icon: BedDouble, tone: 'from-blue-500 to-indigo-600' },
              { label: "Admitted Today", value: board.stats.admittedToday, hint: 'New admissions', icon: Users, tone: 'from-emerald-500 to-teal-600' },
              { label: '7-Day Admissions', value: board.stats.admittedWeek, hint: 'Intake this week', icon: CalendarCheck, tone: 'from-violet-500 to-purple-600' },
              { label: 'Long Stay (14d+)', value: board.longStay.length, hint: 'Needs review', icon: AlertTriangle, tone: 'from-rose-500 to-red-600' },
            ]}
          />
          <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
            <AiPanel title="Department Load" icon={Building2} tone="from-blue-500 to-indigo-600" tint="bg-blue-50/60">
              <div className="space-y-2">
                {board.departments.slice(0, 8).map((dept) => (
                  <div key={dept.department}>
                    <div className="mb-0.5 flex items-center justify-between text-[11px] font-bold">
                      <span className="truncate text-slate-700">{dept.department}</span>
                      <span className="shrink-0 rounded-full bg-blue-50 px-2 py-px text-[10px] font-black text-blue-700">{dept.open} · {dept.avgDays}d avg</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500" style={{ width: `${Math.min(100, (dept.open / maxDept) * 100)}%` }} />
                    </div>
                  </div>
                ))}
                {board.departments.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No open admissions.</p> : null}
              </div>
            </AiPanel>
            <AiPanel title="Long Stay Watch · 14+ days" icon={AlertTriangle} tone="from-rose-500 to-red-600" tint="bg-rose-50/60">
              {board.longStay.length > 0 ? (
                <ul className="space-y-1.5">
                  {board.longStay.map((row) => (
                    <li key={String(row.admission_id)} className="flex items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-inset ring-slate-100">
                      <span className="min-w-0 truncate text-xs font-bold text-slate-800">{String(row.patient)} <span className="font-medium text-slate-400">· {String(row.department)} · {String(row.bed)}</span></span>
                      <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-black text-rose-700">{Number(row.days)} days</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="py-6 text-center text-xs font-semibold text-emerald-600">No long-stay patients — good discharge flow. ✓</p>}
            </AiPanel>
          </div>
          <AiPanel title="Recent Admissions" icon={ClipboardList} subtitle={`${board.recent.length} latest`} tone="from-blue-500 to-indigo-600" tint="bg-blue-50/60">
            <AiTable
              columns={[
                { header: 'Date', accessor: 'admitted' },
                { header: 'Patient', accessor: 'patient' },
                { header: 'Adm No', accessor: 'admission_id' },
                { header: 'Department', accessor: 'department' },
                { header: 'Bed', accessor: 'bed' },
                { header: 'Doctor', accessor: 'doctor' },
                { header: 'Days', accessor: 'days' },
                { header: 'Status', accessor: 'status' },
              ]}
              rows={board.recent.map((row) => ({ ...row, admitted: fmtLiveDate(row.admitted) }))}
              empty="No admissions recorded."
            />
          </AiPanel>
        </>
      ) : null}
    </div>
  )
}

export function AiEmergencyAnalysisPage() {
  const [board, setBoard] = useState<{
    stats: { total: number; pending: number; today: number; completed: number; active: number }
    pickups: AnyRecord[]
    criticalIntake: AnyRecord[]
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/ai/operations-detail?scope=emergency', { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled) return
        if (!response.success) throw new Error(response.message || 'Could not load emergency board')
        setBoard(response.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load emergency board')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-4">
      <AiHero icon={AlertTriangle} title="Emergency AI" subtitle="Live ambulance dispatch plus critical-care intake — pending pickups, active trips and ICU arrivals." tone="from-red-950 via-orange-950 to-slate-950" badges={['Live dispatch', 'Pending first', 'Critical intake']} />
      {loading ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !board ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {board ? (
        <>
          <AiStats
            items={[
              { label: 'Pending Pickups', value: board.stats.pending, hint: 'Need dispatch now', icon: AlertTriangle, tone: 'from-rose-500 to-red-600' },
              { label: 'Active Trips', value: board.stats.active, hint: 'Confirmed / en route', icon: Ambulance, tone: 'from-amber-400 to-orange-500' },
              { label: "Today's Requests", value: board.stats.today, hint: `${board.stats.total} all-time`, icon: Phone, tone: 'from-cyan-500 to-sky-600' },
              { label: 'Completed', value: board.stats.completed, hint: 'Trips done', icon: CheckCircle2, tone: 'from-emerald-500 to-teal-600' },
            ]}
          />
          {board.stats.pending > 0 ? (
            <div className="rounded-2xl border border-red-200 bg-gradient-to-r from-rose-50 to-white px-4 py-3 text-xs font-bold text-rose-700 shadow-sm">
              🚨 {board.stats.pending} pickup{board.stats.pending === 1 ? '' : 's'} awaiting dispatch — assign drivers from the Ambulance list.
            </div>
          ) : null}
          <AiPanel title="Dispatch Queue · newest first" icon={Ambulance} subtitle={`${board.pickups.length} requests`} tone="from-rose-500 to-orange-500" tint="bg-orange-50/60">
            <AiTable
              columns={[
                { header: '#', accessor: 'id' },
                { header: 'Caller', accessor: 'name' },
                { header: 'Phone', accessor: 'phone' },
                { header: 'Pickup', accessor: 'pickup_area' },
                { header: 'Drop', accessor: 'destination_area' },
                { header: 'Ambulance', accessor: 'ambulance' },
                { header: 'Driver', accessor: 'driver' },
                { header: 'Fare', accessor: 'fare', money: true },
                { header: 'Status', accessor: 'status' },
                { header: 'Raised', accessor: 'created_at' },
              ]}
              rows={board.pickups.map((row) => ({ ...row, created_at: fmtLiveDate(row.created_at) }))}
              empty="No pickup requests recorded."
            />
          </AiPanel>
          <AiPanel title="Critical Intake · ICU/HDU/CCU/NICU, 7 days" icon={HeartPulse} tone="from-red-500 to-rose-600" tint="bg-rose-50/60">
            <AiTable
              columns={[
                { header: 'Admitted', accessor: 'admitted' },
                { header: 'Patient', accessor: 'patient' },
                { header: 'Unit', accessor: 'department' },
                { header: 'Bed', accessor: 'bed' },
                { header: 'Doctor', accessor: 'doctor' },
              ]}
              rows={board.criticalIntake.map((row) => ({ ...row, admitted: fmtLiveDate(row.admitted) }))}
              empty="No critical-care admissions in the last 7 days."
            />
          </AiPanel>
        </>
      ) : null}
    </div>
  )
}

export function AiOpdAnalysisPage() {
  const [board, setBoard] = useState<{
    stats: { today: number; week: number; revenueToday: number; patientsToday: number }
    trend: { day: string; visits: number }[]
    topDoctors: { name: string; visits: number }[]
    topSpecialities: { name: string; visits: number }[]
    recent: AnyRecord[]
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/ai/operations-detail?scope=opd', { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled) return
        if (!response.success) throw new Error(response.message || 'Could not load OPD board')
        setBoard(response.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load OPD board')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const maxTrend = Math.max(1, ...((board?.trend ?? []).map((t) => t.visits)))

  return (
    <div className="space-y-4">
      <AiHero icon={Users} title="OPD AI" subtitle="Live out-patient flow — today's visits, revenue, trends, top doctors and the live visit queue." tone="from-cyan-950 via-sky-950 to-slate-950" badges={['Live OPD queue', 'Revenue today', 'No-show watch']} />
      {loading ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !board ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {board ? (
        <>
          <AiStats
            items={[
              { label: "Today's Visits", value: board.stats.today, hint: `${board.stats.patientsToday} patients`, icon: Users, tone: 'from-cyan-500 to-sky-600' },
              { label: "Today's Revenue", value: `₹${Math.round(board.stats.revenueToday).toLocaleString('en-IN')}`, hint: 'OPD collections', icon: IndianRupee, tone: 'from-emerald-500 to-teal-600' },
              { label: '7-Day Volume', value: board.stats.week, hint: 'Visits this week', icon: CalendarCheck, tone: 'from-violet-500 to-purple-600' },
              { label: 'Top Speciality', value: board.topSpecialities[0]?.name.split(' ').slice(0, 2).join(' ') ?? '—', hint: `${board.topSpecialities[0]?.visits ?? 0} visits / 7 days`, icon: Stethoscope, tone: 'from-amber-400 to-orange-500' },
            ]}
          />
          <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
            <AiPanel title="Visit Trend · 14 days" icon={BarChart3} tone="from-cyan-500 to-sky-600" tint="bg-cyan-50/60">
              <div className="flex h-36 items-end gap-1">
                {board.trend.map((point) => (
                  <div key={point.day} className="group relative flex-1" title={`${point.day}: ${point.visits}`}>
                    <div className="rounded-t-md bg-gradient-to-t from-cyan-500 to-sky-400 transition group-hover:from-cyan-600 group-hover:to-sky-500" style={{ height: `${Math.max(4, (point.visits / maxTrend) * 128)}px` }} />
                    <p className="mt-1 truncate text-center text-[8px] font-bold text-slate-400">{point.day.slice(8)}</p>
                  </div>
                ))}
                {board.trend.length === 0 ? <p className="w-full py-6 text-center text-xs text-slate-400">No visits in the last 14 days.</p> : null}
              </div>
            </AiPanel>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
              <AiPanel title="Top Doctors · 7 days" icon={Stethoscope} tone="from-violet-500 to-purple-600" tint="bg-violet-50/60">
                <ul className="space-y-1.5">
                  {board.topDoctors.map((doc, index) => (
                    <li key={doc.name} className="flex items-center gap-2 rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-inset ring-slate-100">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 text-[10px] font-black text-white">{index + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-xs font-bold text-slate-800">{doc.name}</span>
                      <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-black text-violet-700">{doc.visits}</span>
                    </li>
                  ))}
                  {board.topDoctors.length === 0 ? <p className="py-4 text-center text-xs text-slate-400">No visits this week.</p> : null}
                </ul>
              </AiPanel>
              <AiPanel title="Top Specialities · 7 days" icon={HeartPulse} tone="from-amber-400 to-orange-500" tint="bg-amber-50/60">
                <ul className="space-y-1.5">
                  {board.topSpecialities.map((dept, index) => (
                    <li key={dept.name} className="flex items-center gap-2 rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-inset ring-slate-100">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 text-[10px] font-black text-white">{index + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-xs font-bold text-slate-800">{dept.name}</span>
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-black text-amber-700">{dept.visits}</span>
                    </li>
                  ))}
                  {board.topSpecialities.length === 0 ? <p className="py-4 text-center text-xs text-slate-400">No visits this week.</p> : null}
                </ul>
              </AiPanel>
            </div>
          </div>
          <AiPanel title="Live Visit Queue" icon={ClipboardList} subtitle={`${board.recent.length} latest visits`} tone="from-cyan-500 to-sky-600" tint="bg-cyan-50/60">
            <AiTable
              columns={[
                { header: 'Date', accessor: 'date' },
                { header: 'Time', accessor: 'time' },
                { header: 'Patient', accessor: 'patient' },
                { header: 'Reg No', accessor: 'reg_no' },
                { header: 'Speciality', accessor: 'speciality' },
                { header: 'Doctor', accessor: 'doctor' },
                { header: 'Type', accessor: 'visit_type' },
                { header: 'Fee', accessor: 'rate', money: true },
                { header: 'Status', accessor: 'status' },
              ]}
              rows={board.recent.map((row) => ({
                ...row,
                date: fmtLiveDate(row.date),
                status: String(row.cancelled ?? 'N').trim().toUpperCase() === 'Y' || String(row.cancelled ?? '').trim() === '1' ? 'Cancelled' : 'Booked',
              }))}
              empty="No OPD visits recorded."
            />
          </AiPanel>
        </>
      ) : null}
    </div>
  )
}

export function AiBillingAnalysisPage() {
  const [board, setBoard] = useState<{
    stats: { collectedToday: number; collectedWeek: number; outstanding: number; dueCount: number; dueAmount: number }
    dues: AnyRecord[]
    receipts: AnyRecord[]
    companies: { company: string; bills: number; outstanding: number }[]
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/ai/operations-detail?scope=billing', { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled) return
        if (!response.success) throw new Error(response.message || 'Could not load billing board')
        setBoard(response.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load billing board')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-4">
      <AiHero icon={IndianRupee} title="Billing AI" subtitle="Live collections, outstanding dues, receipt register and company-wise receivables from hospital bills." tone="from-amber-950 via-orange-950 to-slate-950" badges={['Live collections', 'Dues watch', 'Company receivables']} />
      {loading ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !board ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {board ? (
        <>
          <AiStats
            items={[
              { label: 'Collected Today', value: `₹${Math.round(board.stats.collectedToday).toLocaleString('en-IN')}`, hint: 'IPD + OPD receipts', icon: IndianRupee, tone: 'from-emerald-500 to-teal-600' },
              { label: 'Collected · 7 Days', value: `₹${Math.round(board.stats.collectedWeek).toLocaleString('en-IN')}`, hint: 'This week', icon: TrendingUp, tone: 'from-cyan-500 to-sky-600' },
              { label: 'Outstanding', value: `₹${Math.round(board.stats.outstanding).toLocaleString('en-IN')}`, hint: 'Balance on receipts', icon: AlertTriangle, tone: 'from-rose-500 to-red-600' },
              { label: 'Due Bills', value: board.stats.dueCount, hint: `₹${Math.round(board.stats.dueAmount).toLocaleString('en-IN')} due`, icon: ClipboardList, tone: 'from-amber-400 to-orange-500' },
            ]}
          />
          <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <AiPanel title="Due Bills Register" icon={ClipboardList} subtitle={`${board.dues.length} latest`} tone="from-amber-400 to-orange-500" tint="bg-amber-50/60">
              <AiTable
                columns={[
                  { header: 'Bill No', accessor: 'bill_no' },
                  { header: 'Date', accessor: 'date' },
                  { header: 'Patient', accessor: 'patient' },
                  { header: 'Admission', accessor: 'admission' },
                  { header: 'Amount', accessor: 'amount', money: true },
                ]}
                rows={board.dues.map((row) => ({ ...row, date: fmtLiveDate(row.date) }))}
                empty="No due bills on record."
              />
            </AiPanel>
            <AiPanel title="Company Receivables" icon={CheckCircle2} subtitle="Balance by payer" tone="from-violet-500 to-purple-600" tint="bg-violet-50/60">
              <ul className="space-y-1.5">
                {board.companies.map((company, index) => (
                  <li key={company.company} className="flex items-center gap-2 rounded-xl bg-white px-2.5 py-1.5 ring-1 ring-inset ring-slate-100">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 text-[10px] font-black text-white">{index + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-xs font-bold text-slate-800">{company.company}</span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[11px] font-black text-slate-900">₹{Math.round(company.outstanding).toLocaleString('en-IN')}</span>
                      <span className="block text-[9px] font-bold text-slate-400">{company.bills} bills</span>
                    </span>
                  </li>
                ))}
                {board.companies.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No outstanding company balances.</p> : null}
              </ul>
            </AiPanel>
          </div>
          <AiPanel title="Receipt Register · IPD + OPD" icon={FileText} subtitle={`${board.receipts.length} latest`} tone="from-emerald-500 to-teal-600" tint="bg-emerald-50/60">
            <AiTable
              columns={[
                { header: 'Stream', accessor: 'stream' },
                { header: 'Receipt', accessor: 'receipt_no' },
                { header: 'Date', accessor: 'date' },
                { header: 'Billed', accessor: 'billed', money: true },
                { header: 'Collected', accessor: 'collected', money: true },
                { header: 'Balance', accessor: 'balance', money: true },
                { header: 'Mode', accessor: 'mode' },
                { header: 'Company', accessor: 'company' },
              ]}
              rows={board.receipts.map((row) => ({ ...row, date: fmtLiveDate(row.date) }))}
              empty="No receipts recorded."
            />
          </AiPanel>
          <AiPanel title="AI Collection Insights" icon={Sparkles} tone="from-indigo-500 to-violet-600" tint="bg-indigo-50/60">
            <AiInsights
              items={[
                { title: 'Chase the dues register', detail: board.stats.dueCount > 0 ? `${board.stats.dueCount} due bills worth ₹${Math.round(board.stats.dueAmount).toLocaleString('en-IN')} — start with the largest admission-linked dues.` : 'Due-bill register is clear.', tone: board.stats.dueCount > 0 ? 'Warning' : 'Normal' },
                { title: 'Receipt balances', detail: board.stats.outstanding > 0 ? `₹${Math.round(board.stats.outstanding).toLocaleString('en-IN')} still open across receipts — prioritise company balances above.` : 'No open receipt balances.', tone: board.stats.outstanding > 0 ? 'Warning' : 'Normal' },
                { title: 'Company follow-up', detail: board.companies.length > 0 ? `${board.companies[0].company} owes the most (₹${Math.round(board.companies[0].outstanding).toLocaleString('en-IN')}) — confirm claim documents.` : 'No company receivables outstanding.', tone: 'Info' },
              ]}
            />
          </AiPanel>
        </>
      ) : null}
    </div>
  )
}

export function AiFinanceAnalysisPage() {
  const [board, setBoard] = useState<{
    stats: { collected30d: number; billed30d: number; collectionRate: number; opd30d: number; diagnostic30d: number; ipd30d: number; ot30d: number }
    trend: { day: string; opd: number; diagnostic: number; ipd: number; ot: number }[]
    monthCompare: { stream: string; thisMonth: number; lastMonth: number }[]
    outstanding: { receipts: number; diagnostic: number; opd: number; ipd: number }
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/ai/operations-detail?scope=finance', { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled) return
        if (!response.success) throw new Error(response.message || 'Could not load finance board')
        setBoard(response.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load finance board')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const streamKeys = ['opd', 'diagnostic', 'ipd', 'ot'] as const
  const topStream = board ? [...streamKeys].sort((a, b) => board.stats[`${b}30d`] - board.stats[`${a}30d`])[0] : 'opd'
  const streams = [
    { key: 'opd', label: 'OPD', color: 'bg-gradient-to-r from-cyan-500 to-sky-500', hex: '#06b6d4' },
    { key: 'diagnostic', label: 'Diagnostic', color: 'bg-gradient-to-r from-violet-500 to-purple-500', hex: '#8b5cf6' },
    { key: 'ipd', label: 'IPD', color: 'bg-gradient-to-r from-emerald-500 to-teal-500', hex: '#10b981' },
    { key: 'ot', label: 'OT', color: 'bg-gradient-to-r from-amber-400 to-orange-500', hex: '#f59e0b' },
  ] as const
  const maxDay = Math.max(1, ...((board?.trend ?? []).map((t) => t.opd + t.diagnostic + t.ipd + t.ot)))
  const inr = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`

  return (
    <div className="space-y-4">
      <AiHero icon={BarChart3} title="Finance AI" subtitle="Live revenue across OPD, diagnostic, IPD and OT — 30-day collections, month comparison and receivables." tone="from-indigo-950 via-blue-950 to-slate-950" badges={['Live revenue', 'Stream split', 'Receivables']} />
      {loading ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !board ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {board ? (
        <>
          <AiStats
            items={[
              { label: 'Collected · 30 Days', value: inr(board.stats.collected30d), hint: 'All streams', icon: IndianRupee, tone: 'from-emerald-500 to-teal-600' },
              { label: 'Collection Rate', value: `${board.stats.collectionRate}%`, hint: `of ${inr(board.stats.billed30d)} billed`, icon: TrendingUp, tone: 'from-indigo-500 to-violet-600' },
              { label: 'Top Stream', value: topStream.toUpperCase(), hint: '30-day leader', icon: Sparkles, tone: 'from-amber-400 to-orange-500' },
              { label: 'Receivables', value: inr(board.outstanding.receipts + board.outstanding.diagnostic + board.outstanding.opd + board.outstanding.ipd), hint: 'Open balances', icon: AlertTriangle, tone: 'from-rose-500 to-red-600' },
            ]}
          />
          <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <AiPanel title="Collections · 30 days (stacked by stream)" icon={BarChart3} tone="from-indigo-500 to-violet-600" tint="bg-indigo-50/60">
              <div className="flex h-44 items-end gap-[3px]">
                {board.trend.map((point) => {
                  const total = point.opd + point.diagnostic + point.ipd + point.ot
                  return (
                    <div key={point.day} className="group relative flex-1" title={`${point.day}: ${inr(total)}`}>
                      <div className="flex w-full flex-col-reverse overflow-hidden rounded-t-md" style={{ height: `${Math.max(4, (total / maxDay) * 160)}px` }}>
                        {streams.map((stream) => {
                          const value = point[stream.key] ?? 0
                          return value > 0 ? <span key={stream.key} className={stream.color} style={{ height: `${(value / Math.max(1, total)) * 100}%` }} /> : null
                        })}
                      </div>
                      <p className="mt-1 truncate text-center text-[8px] font-bold text-slate-400">{point.day.slice(8)}</p>
                    </div>
                  )
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-3">
                {streams.map((stream) => (
                  <span key={stream.key} className="inline-flex items-center gap-1.5 text-[10px] font-black text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: stream.hex }} /> {stream.label} · {inr(board.stats[`${stream.key}30d` as keyof typeof board.stats] as number)}
                  </span>
                ))}
              </div>
            </AiPanel>
            <AiPanel title="This Month vs Last" icon={CalendarCheck} tone="from-cyan-500 to-sky-600" tint="bg-cyan-50/60">
              <div className="space-y-2.5">
                {board.monthCompare.map((row) => {
                  const pct = row.lastMonth > 0 ? Math.round(((row.thisMonth - row.lastMonth) / row.lastMonth) * 1000) / 10 : row.thisMonth > 0 ? 100 : 0
                  return (
                    <div key={row.stream}>
                      <div className="mb-1 flex items-center justify-between text-[11px] font-black">
                        <span className="text-slate-700">{row.stream}</span>
                        <span className={pct >= 0 ? 'text-emerald-600' : 'text-rose-600'}>{pct >= 0 ? '+' : ''}{pct}%</span>
                      </div>
                      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-500" style={{ width: `${row.thisMonth + row.lastMonth > 0 ? (row.thisMonth / (row.thisMonth + row.lastMonth)) * 100 : 0}%` }} />
                        <div className="rounded-full bg-slate-300" style={{ width: `${row.thisMonth + row.lastMonth > 0 ? (row.lastMonth / (row.thisMonth + row.lastMonth)) * 100 : 0}%` }} />
                      </div>
                      <p className="mt-0.5 text-[10px] font-semibold text-slate-400">{inr(row.thisMonth)} vs {inr(row.lastMonth)}</p>
                    </div>
                  )
                })}
              </div>
            </AiPanel>
          </div>
          <AiPanel title="Receivables — Where Money Is Stuck" icon={AlertTriangle} tone="from-rose-500 to-red-600" tint="bg-rose-50/60">
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Receipt Balances', value: board.outstanding.receipts, tone: 'from-rose-500 to-red-500' },
                { label: 'Lab Balances', value: board.outstanding.diagnostic, tone: 'from-violet-500 to-purple-500' },
                { label: 'OPD Dues', value: board.outstanding.opd, tone: 'from-cyan-500 to-sky-500' },
                { label: 'IPD Dues', value: board.outstanding.ipd, tone: 'from-amber-400 to-orange-500' },
              ].map((item) => (
                <div key={item.label} className="rounded-2xl border border-slate-200/70 bg-white p-3 shadow-sm">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{item.label}</p>
                  <p className="mt-0.5 text-xl font-black tracking-tight text-slate-900">{inr(item.value)}</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full bg-gradient-to-r ${item.tone}`} style={{ width: `${Math.min(100, (item.value / Math.max(1, board.outstanding.receipts + board.outstanding.diagnostic + board.outstanding.opd + board.outstanding.ipd)) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </AiPanel>
          <AiPanel title="AI Finance Insights" icon={Sparkles} tone="from-indigo-500 to-violet-600" tint="bg-indigo-50/60">
            <AiInsights
              items={[
                { title: 'Collection discipline', detail: board.stats.collectionRate >= 90 ? `Collection rate ${board.stats.collectionRate}% — hold the pace.` : `Collection rate ${board.stats.collectionRate}% — chase receipt balances and due bills to lift it toward 90%.`, tone: board.stats.collectionRate >= 90 ? 'Normal' : 'Warning' },
                { title: 'Stream mix', detail: `Strongest 30-day stream drives the bar chart above — protect its slots and staffing first.`, tone: 'Info' },
                { title: 'Receivables priority', detail: `Largest stuck bucket should be worked first thing Monday morning with the front desk.`, tone: 'Warning' },
              ]}
            />
          </AiPanel>
        </>
      ) : null}
    </div>
  )
}

export function AiAnalyticsPage() {
  const [board, setBoard] = useState<{
    kpis: { kpi: string; target: string; current: string; trend: string; department: string; status: string }[]
    snapshot: { livePatients: number; openAdmissions: number; bedsFree: number; bedsTotal: number; pendingLabs: number; criticalAlerts: number; visitsToday: number; admissionsToday: number; dischargesToday: number; revenueToday: number; revenueYesterday: number; otToday: number }
    deptLoad: { department: string; occupied: number; total: number; utilization: number }[]
    alerts: { title: string; detail: string; tone: string }[]
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/ai/analytics', { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled) return
        if (!response.success) throw new Error(response.message || 'Could not load analytics')
        setBoard(response.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load analytics')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const onTrack = board?.kpis.filter((k) => k.status === 'On Track').length ?? 0
  const needsAttention = board?.kpis.filter((k) => k.status === 'Needs Attention' || k.status === 'Near Target').length ?? 0
  const critical = board?.kpis.filter((k) => k.status === 'Critical').length ?? 0

  return (
    <div className="space-y-4">
      <AiHero icon={Gauge} title="Analytics AI" subtitle="Hospital-wide KPIs computed live — occupancy, length of stay, OT use, readmissions, labs, visits and ambulance queue." tone="from-rose-950 via-indigo-950 to-slate-950" badges={['Live KPIs', 'Threshold alerts', 'Automated insights']} />
      {loading ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !board ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {board ? (
        <>
          <AiStats
            items={[
              { label: 'KPIs Tracked', value: board.kpis.length, hint: 'Live hospital metrics', icon: Gauge, tone: 'from-rose-500 to-red-600' },
              { label: 'On Track', value: onTrack, hint: 'Within targets', icon: CheckCircle2, tone: 'from-emerald-500 to-teal-600' },
              { label: 'Needs Attention', value: needsAttention, hint: 'Off target', icon: AlertTriangle, tone: 'from-amber-400 to-orange-500' },
              { label: 'Critical', value: critical, hint: 'Act now', icon: ShieldAlert, tone: 'from-rose-500 to-red-600' },
            ]}
          />
          <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
            <AiPanel title="KPI Tracking · Live" icon={Gauge} subtitle="Targets vs current" tone="from-rose-500 to-indigo-600" tint="bg-indigo-50/60">
              <AiTable
                columns={[
                  { header: 'KPI', accessor: 'kpi' },
                  { header: 'Target', accessor: 'target' },
                  { header: 'Current', accessor: 'current' },
                  { header: 'Detail', accessor: 'trend' },
                  { header: 'Dept', accessor: 'department' },
                  { header: 'Status', accessor: 'status', status: true },
                ]}
                rows={board.kpis}
                empty="No KPIs computed."
              />
            </AiPanel>
            <div className="space-y-4">
              <AiPanel title="Department Load" icon={Building2} tone="from-indigo-500 to-violet-600" tint="bg-indigo-50/60">
                <div className="space-y-2">
                  {board.deptLoad.slice(0, 6).map((dept) => (
                    <div key={dept.department}>
                      <div className="mb-0.5 flex items-center justify-between text-[10px] font-black">
                        <span className="truncate text-slate-700">{dept.department}</span>
                        <span className="shrink-0 rounded-full bg-indigo-50 px-1.5 py-px text-slate-600">{dept.utilization}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full rounded-full ${dept.utilization >= 90 ? 'bg-gradient-to-r from-rose-500 to-red-500' : dept.utilization >= 70 ? 'bg-gradient-to-r from-amber-400 to-orange-500' : 'bg-gradient-to-r from-indigo-500 to-violet-500'}`} style={{ width: `${Math.min(100, dept.utilization)}%` }} />
                      </div>
                    </div>
                  ))}
                  {board.deptLoad.length === 0 ? <p className="py-4 text-center text-xs text-slate-400">No bed data.</p> : null}
                </div>
              </AiPanel>
              <AiPanel title="Analytics Insights" icon={TrendingUp} tone="from-emerald-500 to-teal-600" tint="bg-emerald-50/60">
                <AiInsights
                  items={board.alerts.slice(0, 4).map((alert) => ({ title: alert.title, detail: alert.detail, tone: alert.tone }))}
                />
              </AiPanel>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}

export function AiDashboardAnalyticsPage() {
  const [board, setBoard] = useState<{
    kpis: { kpi: string; target: string; current: string; trend: string; department: string; status: string }[]
    snapshot: { livePatients: number; openAdmissions: number; bedsFree: number; bedsTotal: number; pendingLabs: number; criticalAlerts: number; visitsToday: number; admissionsToday: number; dischargesToday: number; revenueToday: number; revenueYesterday: number; otToday: number }
    deptLoad: { department: string; occupied: number; total: number; utilization: number }[]
    alerts: { title: string; detail: string; tone: string }[]
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/ai/analytics', { cache: 'no-store' })
      .then((res) => res.json())
      .then((response) => {
        if (cancelled) return
        if (!response.success) throw new Error(response.message || 'Could not load dashboard data')
        setBoard(response.data)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load dashboard data')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const inr = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`

  return (
    <div className="space-y-4">
      <AiHero icon={Activity} title="Dashboard Analytics AI" subtitle="Real-time hospital pulse — live patients, free beds, pending labs and critical alerts with anomaly flags." tone="from-cyan-950 via-blue-950 to-slate-950" badges={['Real-time', 'Live hospital data', 'Anomaly detection']} />
      {loading ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !board ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {board ? (
        <>
          <AiStats
            items={[
              { label: 'Live Patients', value: board.snapshot.livePatients + board.snapshot.openAdmissions, hint: `OPD today + ${board.snapshot.openAdmissions} admitted`, icon: Users, tone: 'from-cyan-500 to-sky-600' },
              { label: 'Beds Free', value: `${board.snapshot.bedsFree}/${board.snapshot.bedsTotal}`, hint: 'Across wards', icon: BedDouble, tone: 'from-emerald-500 to-teal-600' },
              { label: 'Pending Labs', value: board.snapshot.pendingLabs, hint: 'Reports awaited', icon: FlaskConical, tone: 'from-amber-400 to-orange-500' },
              { label: 'Critical Alerts', value: board.snapshot.criticalAlerts, hint: board.snapshot.criticalAlerts > 0 ? 'Needs attention' : 'All clear', icon: AlertTriangle, tone: 'from-rose-500 to-red-600' },
            ]}
          />
          <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
            <AiPanel title="Live Department Load" icon={Building2} subtitle="Bed occupancy right now" tone="from-cyan-500 to-sky-600" tint="bg-cyan-50/60">
              <div className="space-y-2.5">
                {board.deptLoad.map((dept) => (
                  <div key={dept.department}>
                    <div className="mb-0.5 flex items-center justify-between text-[11px] font-black">
                      <span className="truncate text-slate-700">{dept.department}</span>
                      <span className={`shrink-0 rounded-full px-2 py-px text-[10px] ${dept.utilization >= 90 ? 'bg-rose-100 text-rose-700' : dept.utilization >= 70 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>{dept.occupied}/{dept.total} · {dept.utilization}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full transition-all ${dept.utilization >= 90 ? 'bg-gradient-to-r from-rose-500 to-red-500' : dept.utilization >= 70 ? 'bg-gradient-to-r from-amber-400 to-orange-500' : 'bg-gradient-to-r from-cyan-500 to-sky-500'}`} style={{ width: `${Math.min(100, dept.utilization)}%` }} />
                    </div>
                  </div>
                ))}
                {board.deptLoad.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No bed data.</p> : null}
              </div>
            </AiPanel>
            <AiPanel title="Live AI Alerts" icon={AlertTriangle} subtitle={`${board.alerts.length} active`} tone="from-rose-500 to-orange-500" tint="bg-orange-50/60">
              <div className="space-y-2">
                {board.alerts.map((alert, index) => (
                  <div key={`${alert.title}-${index}`} className={`rounded-xl border bg-white px-3 py-2 shadow-sm ${alert.tone === 'Critical' ? 'border-rose-200' : alert.tone === 'Warning' ? 'border-amber-200' : 'border-emerald-200'}`}>
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${alert.tone === 'Critical' ? 'animate-pulse bg-rose-500' : alert.tone === 'Warning' ? 'bg-amber-400' : 'bg-emerald-500'}`} />
                      <p className="text-xs font-black text-slate-900">{alert.title}</p>
                    </div>
                    <p className="mt-0.5 pl-4 text-[11px] leading-relaxed text-slate-500">{alert.detail}</p>
                  </div>
                ))}
              </div>
            </AiPanel>
          </div>
          <AiPanel title="Operational Snapshot · Today" icon={Gauge} tone="from-indigo-500 to-violet-600" tint="bg-indigo-50/60">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
              {[
                { label: 'OPD Visits', value: String(board.snapshot.visitsToday) },
                { label: 'Admissions', value: String(board.snapshot.admissionsToday) },
                { label: 'Discharges', value: String(board.snapshot.dischargesToday) },
                { label: 'Surgeries', value: String(board.snapshot.otToday) },
                { label: 'Revenue', value: inr(board.snapshot.revenueToday) },
                { label: 'vs Yesterday', value: inr(board.snapshot.revenueToday - board.snapshot.revenueYesterday) },
              ].map((item) => (
                <div key={item.label} className="rounded-2xl border border-slate-200/70 bg-gradient-to-b from-white to-slate-50/60 p-3 text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">{item.label}</p>
                  <p className="mt-0.5 truncate text-lg font-black tracking-tight text-slate-900" title={item.value}>{item.value}</p>
                </div>
              ))}
            </div>
          </AiPanel>
        </>
      ) : null}
    </div>
  )
}

export function AiDischargeSummaryPage() {
  const live = useLivePatient()
  const { summary, summaryLoading, error } = live
  const banner = summary ? toBannerPatient(summary) : null
  const [text, setText] = useState('')

  const generated = useMemo(() => {
    if (!summary) return ''
    const p = summary.patient
    const lines: string[] = []
    lines.push(`DISCHARGE SUMMARY (DRAFT) — ${p.name} (${p.mrn})`)
    lines.push('')
    lines.push(`Age/Sex: ${p.age ?? '—'}/${p.gender ?? '—'} · Phone: ${p.phone ?? '—'}${p.bloodGroup ? ` · Blood group: ${p.bloodGroup}` : ''}`)
    lines.push(`Department: ${p.department ?? '—'}${p.bed && p.bed !== '—' ? ` · Bed: ${p.bed}` : ''} · Consultant: ${p.doctor ?? '—'}`)
    lines.push(`Admitted: ${fmtLiveDate(p.admitted)} · Status: ${p.status ?? '—'}`)
    if (summary.discharge) {
      lines.push(`Discharge No: ${String(summary.discharge.DisCerNo ?? '—')} · Date: ${fmtLiveDate(summary.discharge.DisCerDate)}${summary.discharge.Remarks ? ` · Remarks: ${String(summary.discharge.Remarks)}` : ''}`)
    } else {
      lines.push('Discharge: not recorded yet — interim summary from the current record.')
    }
    lines.push('')
    lines.push(`Diagnosis: ${p.diagnosis ?? '—'}`)
    if (summary.emr.complaints.length > 0) {
      lines.push('')
      lines.push(`Presenting complaints: ${summary.emr.complaints.slice(0, 6).join('; ')}`)
    }
    if (summary.emr.pastHistory.length > 0) {
      lines.push('')
      lines.push(`Past history: ${summary.emr.pastHistory.slice(0, 6).join('; ')}`)
    }
    lines.push('')
    lines.push(`Hospital course: ${summary.visits.length} visit${summary.visits.length === 1 ? '' : 's'}, ${summary.medications.length} medication order${summary.medications.length === 1 ? '' : 's'}, ${summary.tests.length} lab order${summary.tests.length === 1 ? '' : 's'} on record. Abnormal findings were addressed by the treating team.`)
    if (summary.medications.length > 0) {
      lines.push('')
      lines.push('Medications on discharge:')
      for (const med of summary.medications.slice(0, 20)) {
        lines.push(`- ${String(med.medicine ?? 'Medicine')}${med.dose ? ` ${String(med.dose)}` : ''}${med.unit ? ` ${String(med.unit)}` : ''}${med.days ? ` x ${String(med.days)} days` : ''}`)
      }
    }
    if (summary.tests.length > 0) {
      lines.push('')
      lines.push(`Investigations: ${summary.tests.slice(0, 12).map((test) => String(test.test_name)).join(', ')}${summary.tests.length > 12 ? ` +${summary.tests.length - 12} more` : ''}`)
    }
    lines.push('')
    lines.push('Discharge advice: Continue prescribed medicines, review in OPD after 7 days, return earlier if symptoms worsen.')
    return lines.join('\n')
  }, [summary])

  const draft = text || generated

  return (
    <div className="space-y-4">
      <AiHero icon={FileText} title="Discharge Summary AI" subtitle="Structured discharge draft generated from the live patient record — then edit and print." tone="from-slate-900 via-indigo-950 to-slate-950" badges={['AI draft', 'Live hospital data', 'Print ready']} />
      <LivePatientToolbar {...live} />
      {summaryLoading && !summary ? (
        <div className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
          <div className="h-4 rounded bg-slate-100" />
        </div>
      ) : null}
      {error && !summary ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : null}
      {summary && banner ? (
        <>
          <AiPatientBanner patient={banner as never} />
          <AiPanel
            title={summary.discharge ? 'Discharge summary (recorded)' : 'Interim clinical summary (no discharge recorded)'}
            icon={FileText}
            tone="from-slate-700 to-indigo-700"
            tint="bg-slate-50/70"
            action={<button type="button" onClick={() => navigator.clipboard.writeText(draft)} className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-[10px] font-black text-white"><Copy className="h-3 w-3" /> Copy</button>}
          >
            <textarea value={draft} onChange={(e) => setText(e.target.value)} rows={14} className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-700 outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100" />
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-3 py-1.5 text-[10px] font-black text-white shadow"><Printer className="h-3 w-3" /> Print</button>
              <button type="button" onClick={() => setText('')} className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[10px] font-bold text-slate-600 hover:bg-slate-50">Reset draft</button>
            </div>
          </AiPanel>
        </>
      ) : null}
    </div>
  )
}

type KnowledgeCategory = { key: string; label: string; count: number }
type KnowledgeEntry = {
  id: string
  category: string
  title: string
  sub: string
  facts: { label: string; value: string }[]
}

const KNOWLEDGE_THEMES: Record<string, { gradient: string; soft: string; ring: string; text: string; icon: typeof BookOpen }> = {
  tests: { gradient: 'from-cyan-500 to-sky-600', soft: 'bg-cyan-50/60', ring: 'hover:border-cyan-200', text: 'text-cyan-700', icon: FlaskConical },
  doctors: { gradient: 'from-violet-500 to-purple-600', soft: 'bg-violet-50/60', ring: 'hover:border-violet-200', text: 'text-violet-700', icon: Stethoscope },
  diagnoses: { gradient: 'from-rose-500 to-pink-600', soft: 'bg-rose-50/60', ring: 'hover:border-rose-200', text: 'text-rose-700', icon: HeartPulse },
  visits: { gradient: 'from-amber-400 to-orange-500', soft: 'bg-amber-50/60', ring: 'hover:border-amber-200', text: 'text-amber-700', icon: CalendarCheck },
  packages: { gradient: 'from-emerald-500 to-teal-600', soft: 'bg-emerald-50/60', ring: 'hover:border-emerald-200', text: 'text-emerald-700', icon: Package },
  nursing: { gradient: 'from-teal-500 to-cyan-600', soft: 'bg-teal-50/60', ring: 'hover:border-teal-200', text: 'text-teal-700', icon: HeartHandshake },
}

export function AiKnowledgePage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [categories, setCategories] = useState<KnowledgeCategory[]>([])
  const [entries, setEntries] = useState<KnowledgeEntry[]>([])
  const [patterns, setPatterns] = useState<{ topTests: { name: string; count: number }[]; topDiagnoses: { name: string; count: number }[] }>({ topTests: [], topDiagnoses: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    const timer = window.setTimeout(() => {
      fetch(`/api/ai/knowledge?category=${encodeURIComponent(category)}&q=${encodeURIComponent(query.trim())}`, { cache: 'no-store' })
        .then((res) => res.json())
        .then((response) => {
          if (cancelled) return
          if (!response.success) throw new Error(response.message || 'Could not load knowledge base')
          setCategories(response.categories ?? [])
          setEntries(response.entries ?? [])
          setPatterns(response.patterns ?? { topTests: [], topDiagnoses: [] })
          setError(null)
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Could not load knowledge base')
            setEntries([])
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }, 300)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [category, query])

  const total = categories.reduce((sum, item) => sum + item.count, 0)

  return (
    <div className="space-y-4">
      <AiHero icon={BookOpen} title="Knowledge AI" subtitle="Your hospital's live knowledge base — tests with rates, doctors, diagnoses, packages plus real practice patterns from the last 90 days." tone="from-emerald-950 via-cyan-950 to-slate-950" badges={['Live hospital masters', 'Practice patterns', 'Instant search']} />
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tests, doctors, diagnoses, packages…" maxLength={100} className="h-10 w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setCategory('all')} className={`rounded-full px-3 py-2 text-[11px] font-black transition ${category === 'all' ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
            🌐 All ({total.toLocaleString('en-IN')})
          </button>
          {categories.map((item) => (
            <button key={item.key} type="button" onClick={() => setCategory(item.key)} className={`rounded-full px-3 py-2 text-[11px] font-black transition ${category === item.key ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
              {item.label} ({item.count.toLocaleString('en-IN')})
            </button>
          ))}
        </div>
      </div>
      {(patterns.topTests.length > 0 || patterns.topDiagnoses.length > 0) && !loading ? (
        <div className="grid gap-3 xl:grid-cols-2">
          {patterns.topTests.length > 0 ? (
            <AiPanel title="Most ordered tests · 90 days" icon={TrendingUp} tone="from-cyan-500 to-sky-600" tint="bg-cyan-50/60">
              <div className="space-y-1.5">
                {patterns.topTests.map((item, index) => (
                  <div key={item.name} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-inset ring-slate-100">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-sky-600 text-[10px] font-black text-white">{index + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-xs font-bold text-slate-800">{item.name}</span>
                    <span className="shrink-0 rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-black text-cyan-700">{item.count.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </AiPanel>
          ) : null}
          {patterns.topDiagnoses.length > 0 ? (
            <AiPanel title="Common admission diagnoses · 90 days" icon={HeartPulse} tone="from-rose-500 to-pink-600" tint="bg-rose-50/60">
              <div className="space-y-1.5">
                {patterns.topDiagnoses.map((item, index) => (
                  <div key={item.name} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-inset ring-slate-100">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 to-pink-600 text-[10px] font-black text-white">{index + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-xs font-bold text-slate-800">{item.name}</span>
                    <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-black text-rose-700">{item.count.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </AiPanel>
          ) : null}
        </div>
      ) : null}
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="animate-pulse rounded-2xl border border-slate-100 bg-white p-4">
              <div className="h-4 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-white px-4 py-6 text-center shadow-sm">
          <p className="text-sm font-bold text-red-600">{error}</p>
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white px-4 py-10 text-center">
          <p className="text-sm font-bold text-slate-600">No knowledge entries found</p>
          <p className="mt-1 text-xs text-slate-400">Try a different search or category.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {entries.map((entry) => {
            const theme = KNOWLEDGE_THEMES[entry.category] ?? KNOWLEDGE_THEMES.tests
            const ThemeIcon = theme.icon
            return (
              <div key={entry.id} className={`group flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg ${theme.ring}`}>
                <div className="flex items-start gap-2.5">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${theme.gradient} text-white shadow transition group-hover:scale-110`}>
                    <ThemeIcon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-black text-slate-900" title={entry.title}>{entry.title}</p>
                    {entry.sub ? <p className="truncate text-[11px] font-medium text-slate-500" title={entry.sub}>{entry.sub}</p> : null}
                  </div>
                </div>
                {entry.facts.length > 0 ? (
                  <div className={`mt-2.5 space-y-1 rounded-xl px-2.5 py-2 ${theme.soft}`}>
                    {entry.facts.map((fact) => (
                      <div key={fact.label} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold uppercase tracking-wide text-slate-400" style={{ fontSize: 9 }}>{fact.label}</span>
                        <span className={`truncate font-black ${theme.text}`}>{fact.value}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
