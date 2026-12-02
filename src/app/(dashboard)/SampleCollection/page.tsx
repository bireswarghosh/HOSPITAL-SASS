'use client'

/**
 * Sample Collection.
 *
 * Legacy `SampleCollection.jsx` was a layout shell: both patient lists were
 * hardcoded arrays, the collection grid was empty and every footer button was
 * inert. The layout and labels are kept exactly (search-by radios, status
 * radios, case/lab/barcode box + Find, the two date inputs, the 65/35 split with
 * "Patient List on Date Range" panels, and the New/Edit/Save/Delete/Undo/Print/
 * Dtl Barcode/Exit bar) - but the three panes now read live data from
 * `/api/sample-collections`:
 *
 * - OPD / IPD patient lists: cases whose `CaseDate` falls in the chosen range.
 * - Collection grid: the selected case's `casedtl01` lines with lab number,
 *   barcode, collection date, test and department.
 * - Status radios filter those lines by reported/pending.
 *
 * Save and Delete remain inert on the legacy screen too (it never wrote
 * anything); Print and Dtl Barcode print the current grid.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Barcode,
  CheckCircle2,
  Circle,
  ClipboardList,
  Clock,
  DoorOpen,
  Inbox,
  Loader2,
  PencilLine,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  TestTube2,
  Trash2,
  Undo2,
  Users,
  X,
} from 'lucide-react'
import { swalError } from '@/lib/swal'

const SEARCH_OPTS = ['Lab No.', 'Case No.', 'Barcode No.'] as const
const STATUS_OPTS = ['All', 'Pending', 'Complete'] as const

type SearchBy = (typeof SEARCH_OPTS)[number]
type StatusFilter = (typeof STATUS_OPTS)[number]

type PatientItem = {
  caseNo: string
  name: string
  caseId: string
  phone: string | null
  total: number
  collected: number
  reported: number
}

type CollectionRow = {
  labNo: string
  date: string
  colTime: string
  caseNo: string
  caseDate: string
  patient: string
  dept: string
  test: string
  barcode: string
  stage: 'Requested' | 'Collected' | 'Report Done'
  requestedDate: string
  collectedDate: string
  reportedDate: string
  status: 'Complete' | 'Pending'
}

const input =
  'h-8 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100'

const btnBase =
  'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold shadow-sm transition active:translate-y-px disabled:opacity-50'
const btnPrimary = `${btnBase} bg-blue-600 text-white shadow-blue-600/25 hover:bg-blue-700`
const btnDark = `${btnBase} bg-slate-900 text-white hover:bg-slate-700`
const btnSuccess = `${btnBase} bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-emerald-600/25 hover:brightness-110`
const btnDanger = `${btnBase} bg-red-50 text-red-600 ring-1 ring-red-200 hover:bg-red-100`
const btnGhost = `${btnBase} bg-slate-100 text-slate-600 shadow-none hover:bg-slate-200`

const STATUS_PILL: Record<string, string> = {
  All: 'bg-slate-100 text-slate-600',
  Pending: 'bg-amber-100 text-amber-700',
  Complete: 'bg-emerald-100 text-emerald-700',
}

function todayInput(offsetDays = 0): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

const fmtDay = (v: string) => {
  if (!v) return '—'
  const [y, m, d] = v.slice(0, 10).split('-')
  return y && m && d ? `${d}/${m}/${y}` : v
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

/** The three steps every test line moves through. */
const FLOW_STEPS = ['Requested', 'Collected', 'Report Done'] as const

const stepIndex = (stage: string) =>
  stage === 'Report Done' ? 2 : stage === 'Collected' ? 1 : 0

/** Compact 3-dot progress used in the patient lists. */
function CaseFlowDots({
  total,
  collected,
  reported,
}: {
  total: number
  collected: number
  reported: number
}) {
  const done = total > 0 && reported >= total
  const picked = total > 0 && collected >= total
  const any = total > 0
  return (
    <span className="flex items-center gap-1" title={`${total} test(s) · ${collected} collected · ${reported} reported`}>
      {[any, picked, done].map((active, i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-full ${
            active ? (i === 2 ? 'bg-emerald-500' : i === 1 ? 'bg-sky-500' : 'bg-violet-500') : 'bg-slate-200'
          }`}
        />
      ))}
      <span className="ml-0.5 text-[9px] font-black tabular-nums text-slate-400">
        {reported}/{total}
      </span>
    </span>
  )
}

/** Row-level stage chip: Requested -> Collected -> Report done. */
function StageChip({ stage }: { stage: CollectionRow['stage'] }) {
  const styles =
    stage === 'Report Done'
      ? 'bg-emerald-100 text-emerald-700'
      : stage === 'Collected'
        ? 'bg-sky-100 text-sky-700'
        : 'bg-violet-100 text-violet-700'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${styles}`}>
      {stage === 'Report Done' ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : stage === 'Collected' ? (
        <TestTube2 className="h-3 w-3" />
      ) : (
        <Clock className="h-3 w-3" />
      )}
      {stage}
    </span>
  )
}

export default function SampleCollectionPage() {
  const router = useRouter()
  const [searchType, setSearchType] = useState<SearchBy>('Case No.')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All')
  const [caseNo, setCaseNo] = useState('')
  const [appliedCaseNo, setAppliedCaseNo] = useState('')
  const [dateFrom, setDateFrom] = useState(todayInput(-14))
  const [dateTo, setDateTo] = useState(todayInput())

  const [opd, setOpd] = useState<PatientItem[]>([])
  const [ipd, setIpd] = useState<PatientItem[]>([])
  const [patientsLoading, setPatientsLoading] = useState(true)
  const [patientsError, setPatientsError] = useState('')

  const [selected, setSelected] = useState<PatientItem | null>(null)
  const [rows, setRows] = useState<CollectionRow[]>([])
  const [rowsLoading, setRowsLoading] = useState(false)
  const [rowsError, setRowsError] = useState('')
  const [selectedLab, setSelectedLab] = useState<string | null>(null)
  const [detail, setDetail] = useState<CollectionRow | null>(null)

  const loadPatients = useCallback(
    async (from: string, to: string, q: string, by: SearchBy) => {
      setPatientsLoading(true)
      setPatientsError('')
      try {
        const qs = new URLSearchParams({ mode: 'patients', from, to, searchBy: by })
        if (q.trim()) qs.set('q', q.trim())
        const res = await fetch(`/api/sample-collections?${qs.toString()}`).then((r) => r.json())
        if (!res.success) throw new Error(res.message || 'Request failed')
        setOpd(res.data?.opd ?? [])
        setIpd(res.data?.ipd ?? [])
      } catch {
        setOpd([])
        setIpd([])
        setPatientsError('Could not load patients for this range')
      } finally {
        setPatientsLoading(false)
      }
    },
    []
  )

  const loadRows = useCallback(
    async (patient: PatientItem | null, q: string, by: SearchBy, status: StatusFilter) => {
      if (!patient) {
        setRows([])
        return
      }
      setRowsLoading(true)
      setRowsError('')
      try {
        const qs = new URLSearchParams({
          mode: 'rows',
          caseId: patient.caseId,
          status,
          searchBy: by,
        })
        if (q.trim()) qs.set('q', q.trim())
        const res = await fetch(`/api/sample-collections?${qs.toString()}`).then((r) => r.json())
        if (!res.success) throw new Error(res.message || 'Request failed')
        setRows(res.data ?? [])
      } catch {
        setRows([])
        setRowsError('Could not load collections for this case')
      } finally {
        setRowsLoading(false)
      }
    },
    []
  )

  // Initial load + whenever the date window changes (legacy refetched on change).
  useEffect(() => {
    void loadPatients(dateFrom, dateTo, appliedCaseNo, searchType)
  }, [dateFrom, dateTo, appliedCaseNo, searchType, loadPatients])

  // Rows follow the selected case, the status radios and the free search.
  useEffect(() => {
    void loadRows(selected, appliedCaseNo, searchType, statusFilter)
  }, [selected, appliedCaseNo, searchType, statusFilter, loadRows])

  const totalPatients = opd.length + ipd.length

  /** Flow totals for the selected case, computed from the loaded rows. */
  const flow = useMemo(() => {
    const total = rows.length
    const collected = rows.filter((r) => stepIndex(r.stage) >= 1).length
    const reported = rows.filter((r) => stepIndex(r.stage) >= 2).length
    return { total, collected, reported }
  }, [rows])

  const pickPatient = (p: PatientItem) => {
    setSelected(p)
    setSelectedLab(null)
  }

  const handleUndo = () => {
    setCaseNo('')
    setAppliedCaseNo('')
    setSearchType('Case No.')
    setStatusFilter('All')
    setDateFrom(todayInput(-14))
    setDateTo(todayInput())
    setSelected(null)
    setSelectedLab(null)
  }

  const printRows = (kind: 'print' | 'barcode') => {
    if (!selected) {
      swalError('Select a patient first — there is nothing to print.')
      return
    }
    if (rows.length === 0) {
      swalError('No collection rows to print for this case.')
      return
    }
    const body =
      kind === 'barcode'
        ? `<table><thead><tr><th>Lab No</th><th>Test</th><th>Barcode</th></tr></thead><tbody>${rows
            .map(
              (r) =>
                `<tr><td>${esc(r.labNo)}</td><td>${esc(r.test)}</td><td class="mono">${esc(r.barcode || '—')}</td></tr>`
            )
            .join('')}</tbody></table>`
        : `<table><thead><tr><th>Lab No</th><th>Date</th><th>Test</th><th>Department</th><th>Status</th></tr></thead><tbody>${rows
            .map(
              (r) =>
                `<tr><td>${esc(r.labNo)}</td><td>${esc(fmtDay(r.date))}</td><td>${esc(r.test)}</td><td>${esc(r.dept)}</td><td>${esc(r.status)}</td></tr>`
            )
            .join('')}</tbody></table>`
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${
      kind === 'barcode' ? 'Detail Barcodes' : 'Sample Collection'
    }</title><style>
      body{font-family:Tahoma,Arial,sans-serif;font-size:11px;margin:16px}
      h2{margin:0 0 2px;font-size:14px}small{color:#555}
      table{width:100%;border-collapse:collapse;margin-top:8px}
      th,td{border:1px solid #999;padding:3px 5px;text-align:left}
      .mono{font-family:Consolas,monospace;letter-spacing:1px}
    </style></head><body>
      <h2>${kind === 'barcode' ? 'Detail Barcode List' : 'Sample Collection'}</h2>
      <small>${esc(selected.caseNo)} · ${esc(selected.name)} · Printed ${esc(new Date().toLocaleString('en-IN'))}</small>
      ${body}
      <script>window.onload=()=>{window.print()}</script></body></html>`
    const win = window.open('', '_blank', 'width=820,height=900')
    if (!win) {
      swalError('Allow pop-ups to print.')
      return
    }
    win.document.open()
    win.document.write(html)
    win.document.close()
  }

  const patientPanels = useMemo(
    () => [
      { key: 'opd', title: 'OPD Patients', list: opd },
      { key: 'ipd', title: 'IPD / Others', list: ipd },
    ],
    [opd, ipd]
  )

  return (
    <div
      className="flex h-[calc(100vh-32px)] flex-col gap-2 lg:h-[calc(100vh-112px)]"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
      {/* Header */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-900 px-5 py-4 text-white shadow-lg">
        <div className="orb left-[4%] top-[-80%] h-[16rem] w-[16rem] bg-cyan-400/25" aria-hidden />
        <div className="orb right-[-2%] bottom-[-100%] h-[18rem] w-[18rem] bg-indigo-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-60" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 shadow-inner backdrop-blur">
              <TestTube2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black uppercase tracking-wide">
                Sample Collection
              </h1>
              <p className="truncate text-[11px] font-semibold text-sky-100">
                {fmtDay(dateFrom)} → {fmtDay(dateTo)}
                {selected ? ` · ${selected.caseNo} · ${selected.name}` : ' · no patient selected'}
              </p>
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-[10px] font-bold">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap backdrop-blur">
              <Users className="h-3 w-3" /> {patientsLoading ? '…' : totalPatients} patients
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap backdrop-blur">
              <ClipboardList className="h-3 w-3" /> {rowsLoading ? '…' : rows.length} collection
              {rows.length === 1 ? '' : 's'}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 whitespace-nowrap backdrop-blur ${STATUS_PILL[statusFilter]}`}
            >
              {statusFilter}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                router.push(
                  selected ? `/SampleCollectionDetails?caseId=${encodeURIComponent(selected.caseId)}` : '/SampleCollectionDetails'
                )
              }
              className="rounded-xl bg-white px-3.5 py-2 text-[11px] font-black text-blue-950 shadow transition hover:bg-sky-100"
            >
              + Detail Entry
            </button>
            <button
              type="button"
              onClick={handleUndo}
              title="Reset filters"
              className="rounded-xl bg-white/15 px-3 py-2 text-[11px] font-black transition hover:bg-white/30"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="shrink-0 rounded-2xl border-0 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-slate-500">
            <span className="h-3 w-1 rounded-full bg-blue-600" aria-hidden /> Search by
          </span>
          <div className="flex rounded-xl bg-slate-100 p-1">
            {SEARCH_OPTS.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => setSearchType(label)}
                aria-pressed={searchType === label}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-black whitespace-nowrap transition ${
                  searchType === label ? 'bg-white text-blue-900 shadow' : 'text-slate-500 hover:text-blue-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-slate-500">
            <span className="h-3 w-1 rounded-full bg-emerald-500" aria-hidden /> Status
          </span>
          <div className="flex rounded-xl bg-slate-100 p-1">
            {STATUS_OPTS.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => setStatusFilter(label)}
                aria-pressed={statusFilter === label}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-black whitespace-nowrap transition ${
                  statusFilter === label ? 'bg-white text-blue-900 shadow' : 'text-slate-500 hover:text-blue-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleUndo}
            title="Reset all filters"
            className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <RotateCcw className="h-3 w-3" /> Clear
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={caseNo}
              onChange={(e) => setCaseNo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && setAppliedCaseNo(caseNo)}
              placeholder={`Enter ${searchType.toLowerCase()}…`}
              className={`${input} w-[190px] pl-8`}
            />
          </div>
          <button type="button" onClick={() => setAppliedCaseNo(caseNo)} className={btnDark}>
            <Search className="h-3.5 w-3.5" /> Find
          </button>
          <span className="ml-2 text-[11px] font-bold text-slate-500">Date From</span>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={`${input} w-[135px]`} />
          <span className="text-[11px] font-bold text-slate-500">To</span>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={`${input} w-[135px]`} />
          <span className="ml-auto hidden text-[11px] font-semibold text-slate-400 xl:block">
            {patientsLoading ? 'Loading patients…' : `${totalPatients} patient${totalPatients === 1 ? '' : 's'} in range`}
            {appliedCaseNo ? ` · filtered by “${appliedCaseNo}”` : ''}
          </span>
        </div>
        {patientsError && (
          <p className="mt-2 rounded-lg bg-red-50 px-2 py-1 text-[11px] font-bold text-red-600">{patientsError}</p>
        )}
      </div>

      {/* Split panes */}
      <div className="flex min-h-0 flex-1 gap-2">
        <section className="flex min-h-0 w-[65%] flex-col overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
          <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-4 py-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <ClipboardList className="h-4 w-4" />
            </span>
            <h2 className="text-[11px] font-black uppercase tracking-wider text-slate-600">
              Sample Collections
            </h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-500 tabular-nums">
              {rows.length} row{rows.length === 1 ? '' : 's'}
            </span>
            <span className="ml-auto hidden text-[11px] font-semibold text-slate-400 md:block">
              {selected ? `${selected.caseNo} · ${selected.name}` : 'Select a patient on the right'}
            </span>
          </div>

          {/* Case flow: requested -> collected -> report done */}
          {selected && (
            <div className="shrink-0 border-b border-slate-100 bg-slate-50/60 px-4 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {FLOW_STEPS.map((step, i) => {
                  const count = i === 0 ? flow.total : i === 1 ? flow.collected : flow.reported
                  const reached = count > 0
                  return (
                    <span key={step} className="flex items-center gap-1.5">
                      {i > 0 && <span className="text-[11px] font-black text-slate-300">→</span>}
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[10.5px] font-black ring-1 ${
                          reached
                            ? i === 2
                              ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                              : i === 1
                                ? 'bg-sky-50 text-sky-700 ring-sky-200'
                                : 'bg-violet-50 text-violet-700 ring-violet-200'
                            : 'bg-white text-slate-400 ring-slate-200'
                        }`}
                        title={`${step}: ${count} of ${flow.total}`}
                      >
                        {reached ? <CheckCircle2 className="h-3 w-3" /> : <Circle className="h-3 w-3" />}
                        {step}
                        <span className="rounded-md bg-white/70 px-1 tabular-nums ring-1 ring-current/20">
                          {count}/{flow.total}
                        </span>
                      </span>
                    </span>
                  )
                })}
                <span className="ml-auto text-[10.5px] font-semibold text-slate-400">
                  {rowsLoading ? 'Loading…' : `Click a row to open the record flow`}
                </span>
              </div>
            </div>
          )}
          <div className="theme-scroll min-h-0 flex-1 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-900 text-left text-[10px] font-black uppercase tracking-wider text-white">
                  <th className="px-2.5 py-2.5">Lab No</th>
                  <th className="px-2.5 py-2.5">Date</th>
                  <th className="px-2.5 py-2.5">Case No</th>
                  <th className="px-2.5 py-2.5">Case Date</th>
                  <th className="px-2.5 py-2.5">Patient</th>
                  <th className="px-2.5 py-2.5">Department</th>
                  <th className="px-2.5 py-2.5">Flow</th>
                </tr>
              </thead>
              <tbody>
                {rowsLoading ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-12 text-center font-bold text-slate-400">
                      <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" /> Loading collections…
                    </td>
                  </tr>
                ) : rowsError ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-10 text-center text-[11.5px] font-bold text-red-600">
                      {rowsError}
                    </td>
                  </tr>
                ) : !selected ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-12 text-center">
                      <span className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                        <Inbox className="h-5 w-5" />
                      </span>
                      <p className="font-bold text-slate-500">No patient selected</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Click any OPD / IPD row on the right to view collections here.
                      </p>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-10 text-center text-[11.5px] font-bold text-slate-400">
                      No collections for this case{statusFilter !== 'All' ? ` (${statusFilter})` : ''}.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, i) => {
                    const active = selectedLab === row.labNo
                    return (
                      <tr
                        key={`${row.labNo}-${i}`}
                        onClick={() => {
                          setSelectedLab(row.labNo)
                          setDetail(row)
                        }}
                        className={`cursor-pointer border-b border-slate-100 transition ${
                          active ? 'bg-blue-50/80' : i % 2 ? 'bg-slate-50/40 hover:bg-blue-50/50' : 'hover:bg-blue-50/50'
                        }`}
                        title={`${row.test} — open flow`}
                      >
                        <td className={`px-2.5 py-2 font-black tabular-nums ${active ? 'text-blue-900' : 'text-blue-700'}`}>
                          {row.labNo}
                        </td>
                        <td className="px-2.5 py-2 font-semibold text-slate-600 tabular-nums">{fmtDay(row.date)}</td>
                        <td className="px-2.5 py-2 font-semibold text-slate-700">{row.caseNo}</td>
                        <td className="px-2.5 py-2 text-slate-600 tabular-nums">{fmtDay(row.caseDate)}</td>
                        <td className="px-2.5 py-2 font-bold text-slate-800">{row.patient}</td>
                        <td className="px-2.5 py-2">
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-black text-indigo-700">
                            {row.dept}
                          </span>
                        </td>
                        <td className="px-2.5 py-2">
                          <div className="flex items-center gap-1.5">
                            <StageChip stage={row.stage} />
                            <span className="text-[10px] font-bold text-slate-400">›</span>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="flex min-h-0 w-[35%] gap-2">
          {patientPanels.map((panel) => (
            <section key={panel.key} className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
              <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-3 py-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-50 text-cyan-700">
                  <Users className="h-4 w-4" />
                </span>
                <h2 className="truncate text-[11px] font-black uppercase tracking-wider text-slate-600">
                  {panel.title}
                </h2>
                <span className="ml-auto rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-black text-blue-700 tabular-nums">
                  {panel.list.length}
                </span>
              </div>
              <p className="shrink-0 border-b border-slate-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Patient List on Date Range
              </p>
              <div className="theme-scroll min-h-0 flex-1 overflow-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-blue-600 text-left text-[10px] font-black uppercase tracking-wider text-white">
                      <th className="px-2.5 py-2">CaseNo</th>
                      <th className="px-2.5 py-2">Name</th>
                    </tr>
                  </thead>
                  <tbody>
                    {patientsLoading ? (
                      <tr>
                        <td colSpan={2} className="px-2 py-8 text-center font-semibold text-slate-400">
                          Loading…
                        </td>
                      </tr>
                    ) : panel.list.length === 0 ? (
                      <tr>
                        <td colSpan={2} className="px-2 py-8 text-center font-semibold text-slate-400">
                          No patients in range
                        </td>
                      </tr>
                    ) : (
                      panel.list.map((row, i) => {
                        const active = selected?.caseId === row.caseId
                        return (
                          <tr
                            key={`${panel.key}-${row.caseId}-${i}`}
                            onClick={() => pickPatient(row)}
                            className={`cursor-pointer border-b border-slate-50 transition ${
                              active ? 'bg-blue-50/80' : i % 2 ? 'bg-slate-50/40 hover:bg-blue-50/50' : 'hover:bg-blue-50/50'
                            }`}
                          >
                            <td className={`px-2.5 py-1.5 ${active ? 'border-l-2 border-l-blue-600' : 'border-l-2 border-l-transparent'}`}>
                              <span className="flex items-center gap-1.5">
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-black ${
                                    active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {row.name.charAt(0)}
                                </span>
                                <span className={`font-bold tabular-nums ${active ? 'text-blue-900' : 'text-slate-700'}`}>
                                  {row.caseNo}
                                </span>
                              </span>
                            </td>
                            <td className={`px-2.5 py-1.5 font-semibold ${active ? 'text-blue-900' : 'text-slate-600'}`}>
                              <span className="flex items-center justify-between gap-1">
                                <span className="truncate">{row.name}</span>
                                <CaseFlowDots
                                  total={row.total}
                                  collected={row.collected}
                                  reported={row.reported}
                                />
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      </div>

      {/* Footer action bar - legacy set */}
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-1.5 rounded-2xl border-0 bg-white px-4 py-2.5 shadow-sm">
        <button
          type="button"
          onClick={() => {
            setSelected(null)
            setSelectedLab(null)
            setCaseNo('')
            setAppliedCaseNo('')
          }}
          className={btnDark}
        >
          <Plus className="h-3.5 w-3.5" /> New
        </button>
        <button
          type="button"
          onClick={() =>
            router.push(
              selected ? `/SampleCollectionDetails?caseId=${encodeURIComponent(selected.caseId)}` : '/SampleCollectionDetails'
            )
          }
          className={btnPrimary}
        >
          <PencilLine className="h-3.5 w-3.5" /> Edit
        </button>
        <button
          type="button"
          disabled
          title="Collections are written from the lab screen; nothing to save on this list."
          className={btnSuccess}
        >
          <Save className="h-3.5 w-3.5" /> Save
        </button>
        <button
          type="button"
          disabled
          title="Deleting a case is done from Case List, not from this overview."
          className={btnDanger}
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
        <button type="button" onClick={handleUndo} className={btnGhost}>
          <Undo2 className="h-3.5 w-3.5" /> Undo
        </button>
        <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" aria-hidden />
        <button type="button" onClick={() => printRows('print')} className={btnPrimary}>
          <Printer className="h-3.5 w-3.5" /> Print
        </button>
        <button type="button" onClick={() => printRows('barcode')} className={btnGhost}>
          <Barcode className="h-3.5 w-3.5" /> Dtl Barcode Print
        </button>
        <button type="button" onClick={() => router.push('/CaseList')} className={btnGhost}>
          <DoorOpen className="h-3.5 w-3.5" /> Exit
        </button>
      </div>

      {/* Record detail + flow popup */}
      {detail && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setDetail(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-950 via-blue-950 to-indigo-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <h3 className="truncate text-[14px] font-black">{detail.test}</h3>
                <p className="mt-0.5 truncate text-[10.5px] font-semibold text-sky-100/80">
                  {detail.caseNo} · {detail.patient} · {detail.dept}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                title="Close"
                className="shrink-0 rounded-lg bg-white/10 p-1.5 text-white transition hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {/* Flow timeline */}
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="mb-2 text-[9.5px] font-black uppercase tracking-wider text-slate-400">
                  Collection flow
                </p>
                <ol className="space-y-2">
                  {FLOW_STEPS.map((step, i) => {
                    const reached = stepIndex(detail.stage) >= i
                    const when =
                      i === 0
                        ? detail.requestedDate
                        : i === 1
                          ? detail.collectedDate
                          : detail.reportedDate
                    return (
                      <li key={step} className="flex items-start gap-2.5">
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                            reached
                              ? i === 2
                                ? 'bg-emerald-500 text-white'
                                : i === 1
                                  ? 'bg-sky-500 text-white'
                                  : 'bg-violet-500 text-white'
                              : 'bg-slate-200 text-slate-400'
                          }`}
                        >
                          {reached ? <CheckCircle2 className="h-3 w-3" /> : <Circle className="h-3 w-3" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className={`text-[12px] font-black ${reached ? 'text-slate-800' : 'text-slate-400'}`}>
                              {step}
                            </span>
                            <span className="text-[10.5px] font-bold text-slate-400 tabular-nums">
                              {reached ? fmtDay(when) : 'Pending'}
                            </span>
                          </span>
                          <span className="block text-[10.5px] font-semibold text-slate-400">
                            {i === 0
                              ? 'Test requested on the case'
                              : i === 1
                                ? 'Sample received at the lab'
                                : 'Report ready / delivered'}
                          </span>
                        </span>
                      </li>
                    )
                  })}
                </ol>
              </div>

              <div className="rounded-xl border border-slate-200">
                <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[9.5px] font-black uppercase tracking-wider text-slate-500">
                  Record
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-2.5 text-[11px]">
                  {[
                    ['Lab No', detail.labNo, true],
                    ['Barcode', detail.barcode || '—', true],
                    ['Case No', detail.caseNo, true],
                    ['Case Date', fmtDay(detail.caseDate), false],
                    ['Patient', detail.patient || '—', false],
                    ['Department', detail.dept, false],
                    ['Collected', detail.collectedDate ? fmtDay(detail.collectedDate) : '—', false],
                    ['Collected at', detail.colTime || '—', false],
                    ['Reported', detail.reportedDate ? fmtDay(detail.reportedDate) : '—', false],
                    ['Status', detail.stage, false],
                  ].map(([k, v, mono]) => (
                    <div key={k as string} className="min-w-0">
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{k}</p>
                      <p
                        className={`truncate font-bold text-slate-700 ${mono ? 'font-mono' : ''}`}
                        title={String(v)}
                      >
                        {String(v)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-2">
                <span className="w-full text-[9.5px] font-black uppercase tracking-wider text-indigo-700">
                  Open related
                </span>
                <a
                  href={`/LaboratoryQuery?caseNo=${encodeURIComponent(detail.caseNo)}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"
                >
                  Lab query
                </a>
                <a
                  href={`/CaseFlowExplorer?caseId=${encodeURIComponent(detail.caseNo)}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"
                >
                  Case flow
                </a>
                <a
                  href={`/CaseEntry?caseId=${encodeURIComponent(detail.caseNo)}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"
                >
                  Case entry
                </a>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-100"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
