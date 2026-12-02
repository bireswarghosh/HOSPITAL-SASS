'use client'

/**
 * Radiology Requisition.
 *
 * Legacy `RadiologyRequisition.jsx` was a layout shell - hardcoded patient
 * lists, an empty grid and inert buttons, exactly like its Sample Collection
 * twin. The layout is kept (search-by radios, status radios, case/barcode box +
 * Find, date range, 65/35 split with two "Patient List on Date Range" panels,
 * and the Edit/Save/Delete/Undo/Print/Dtl Barcode/Exit bar), but every pane now
 * reads `/api/radiology-requisitions`, which serves the imaging test lines from
 * `casedtl01` (classified by the radiology departments) because `radreq` itself
 * holds almost nothing.
 *
 * Each line also carries its workflow: Requested -> Collected -> Report Done,
 * shown as a chip per row, an aggregate banner per case, dots per patient, and
 * a click-through popup with the dated timeline.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Barcode,
  CheckCircle2,
  Circle,
  Clock,
  DoorOpen,
  Inbox,
  Loader2,
  PencilLine,
  Printer,
  RotateCcw,
  Save,
  ScanLine,
  Search,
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

type RadRow = {
  radReqNo: string
  testId: string | null
  test: string
  caseNo: string
  caseDate: string
  patient: string
  dept: string
  subDept: string
  barcode: string
  requestedDate: string
  collectedDate: string
  reportedDate: string
  colTime: string
  stage: 'Requested' | 'Collected' | 'Report Done'
  date: string
}

const input =
  'h-8 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100'

const btnBase =
  'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold shadow-sm transition active:translate-y-px disabled:opacity-50'
const btnPrimary = `${btnBase} bg-indigo-600 text-white shadow-indigo-600/25 hover:bg-indigo-700`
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

const FLOW_STEPS = ['Requested', 'Collected', 'Report Done'] as const
const stepIndex = (stage: string) =>
  stage === 'Report Done' ? 2 : stage === 'Collected' ? 1 : 0

function CaseFlowDots({
  total,
  collected,
  reported,
}: {
  total: number
  collected: number
  reported: number
}) {
  return (
    <span
      className="flex items-center gap-1"
      title={`${total} study(ies) · ${collected} collected · ${reported} reported`}
    >
      {[total > 0, total > 0 && collected >= total, total > 0 && reported >= total].map((on, i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-full ${
            on ? (i === 2 ? 'bg-emerald-500' : i === 1 ? 'bg-indigo-500' : 'bg-violet-500') : 'bg-slate-200'
          }`}
        />
      ))}
      <span className="ml-0.5 text-[9px] font-black tabular-nums text-slate-400">
        {reported}/{total}
      </span>
    </span>
  )
}

function StageChip({ stage }: { stage: RadRow['stage'] }) {
  const cls =
    stage === 'Report Done'
      ? 'bg-emerald-100 text-emerald-700'
      : stage === 'Collected'
        ? 'bg-indigo-100 text-indigo-700'
        : 'bg-violet-100 text-violet-700'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${cls}`}>
      {stage === 'Report Done' ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : stage === 'Collected' ? (
        <ScanLine className="h-3 w-3" />
      ) : (
        <Clock className="h-3 w-3" />
      )}
      {stage}
    </span>
  )
}

export default function RadiologyRequisitionPage() {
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
  const [rows, setRows] = useState<RadRow[]>([])
  const [rowsLoading, setRowsLoading] = useState(false)
  const [rowsError, setRowsError] = useState('')
  const [selectedReq, setSelectedReq] = useState<string | null>(null)
  const [detail, setDetail] = useState<RadRow | null>(null)

  const loadPatients = useCallback(async (from: string, to: string, q: string) => {
    setPatientsLoading(true)
    setPatientsError('')
    try {
      const qs = new URLSearchParams({ mode: 'patients', from, to })
      if (q.trim()) qs.set('q', q.trim())
      const res = await fetch(`/api/radiology-requisitions?${qs.toString()}`).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Request failed')
      setOpd(res.data?.opd ?? [])
      setIpd(res.data?.ipd ?? [])
    } catch {
      setOpd([])
      setIpd([])
      setPatientsError('Could not load requisition patients for this range')
    } finally {
      setPatientsLoading(false)
    }
  }, [])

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
        const res = await fetch(`/api/radiology-requisitions?${qs.toString()}`).then((r) => r.json())
        if (!res.success) throw new Error(res.message || 'Request failed')
        setRows(res.data ?? [])
      } catch {
        setRows([])
        setRowsError('Could not load requisitions for this case')
      } finally {
        setRowsLoading(false)
      }
    },
    []
  )

  useEffect(() => {
    void loadPatients(dateFrom, dateTo, appliedCaseNo)
  }, [dateFrom, dateTo, appliedCaseNo, loadPatients])

  useEffect(() => {
    void loadRows(selected, appliedCaseNo, searchType, statusFilter)
  }, [selected, appliedCaseNo, searchType, statusFilter, loadRows])

  const totalPatients = opd.length + ipd.length

  const flow = useMemo(() => {
    const total = rows.length
    const collected = rows.filter((r) => stepIndex(r.stage) >= 1).length
    const reported = rows.filter((r) => stepIndex(r.stage) >= 2).length
    return { total, collected, reported }
  }, [rows])

  const reset = () => {
    setCaseNo('')
    setAppliedCaseNo('')
    setSearchType('Case No.')
    setStatusFilter('All')
    setDateFrom(todayInput(-14))
    setDateTo(todayInput())
    setSelected(null)
    setSelectedReq(null)
  }

  const printRows = (kind: 'print' | 'barcode') => {
    if (!selected) {
      swalError('Select a patient first — there is nothing to print.')
      return
    }
    if (rows.length === 0) {
      swalError('No requisition rows to print for this case.')
      return
    }
    const body =
      kind === 'barcode'
        ? `<table><thead><tr><th>RadReq No</th><th>Study</th><th>Barcode</th></tr></thead><tbody>${rows
            .map(
              (r) =>
                `<tr><td>${esc(r.radReqNo)}</td><td>${esc(r.test)}</td><td class="mono">${esc(r.barcode || '—')}</td></tr>`
            )
            .join('')}</tbody></table>`
        : `<table><thead><tr><th>RadReq No</th><th>Date</th><th>Study</th><th>Department</th><th>Stage</th></tr></thead><tbody>${rows
            .map(
              (r) =>
                `<tr><td>${esc(r.radReqNo)}</td><td>${esc(fmtDay(r.date))}</td><td>${esc(r.test)}</td><td>${esc(r.dept)}</td><td>${esc(r.stage)}</td></tr>`
            )
            .join('')}</tbody></table>`
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${
      kind === 'barcode' ? 'Detail Barcodes' : 'Radiology Requisition'
    }</title><style>
      body{font-family:Tahoma,Arial,sans-serif;font-size:11px;margin:16px}
      h2{margin:0 0 2px;font-size:14px}small{color:#555}
      table{width:100%;border-collapse:collapse;margin-top:8px}
      th,td{border:1px solid #999;padding:3px 5px;text-align:left}
      .mono{font-family:Consolas,monospace;letter-spacing:1px}
    </style></head><body>
      <h2>${kind === 'barcode' ? 'Detail Barcode List' : 'Radiology Requisition'}</h2>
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

  const panels = useMemo(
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
      {/* Hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-violet-900 px-5 py-4 text-white shadow-lg">
        <div className="orb left-[4%] top-[-80%] h-[16rem] w-[16rem] bg-fuchsia-400/20" aria-hidden />
        <div className="orb right-[-2%] bottom-[-100%] h-[18rem] w-[18rem] bg-indigo-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-60" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 shadow-inner backdrop-blur">
              <ScanLine className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black uppercase tracking-wide">
                Radiology Requisition
              </h1>
              <p className="truncate text-[11px] font-semibold text-indigo-100">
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
              <ScanLine className="h-3 w-3" /> {rowsLoading ? '…' : rows.length} requisition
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
                  selected
                    ? `/RadiologyRequisitionDetail?caseId=${encodeURIComponent(selected.caseId)}`
                    : '/RadiologyRequisitionDetail'
                )
              }
              className="rounded-xl bg-white px-3.5 py-2 text-[11px] font-black text-indigo-950 shadow transition hover:bg-indigo-50"
            >
              + Requisition
            </button>
            <button
              type="button"
              onClick={reset}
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
            <span className="h-3 w-1 rounded-full bg-indigo-600" aria-hidden /> Search by
          </span>
          <div className="flex rounded-xl bg-slate-100 p-1">
            {SEARCH_OPTS.map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => setSearchType(label)}
                aria-pressed={searchType === label}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-black whitespace-nowrap transition ${
                  searchType === label ? 'bg-white text-indigo-900 shadow' : 'text-slate-500 hover:text-indigo-800'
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
                  statusFilter === label ? 'bg-white text-indigo-900 shadow' : 'text-slate-500 hover:text-indigo-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={reset}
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
            {patientsLoading ? 'Loading patients…' : `${totalPatients} patient${totalPatients === 1 ? '' : 's'} with imaging`}
          </span>
        </div>
        {patientsError && (
          <p className="mt-2 rounded-lg bg-red-50 px-2 py-1 text-[11px] font-bold text-red-600">{patientsError}</p>
        )}
      </div>

      {/* Split */}
      <div className="flex min-h-0 flex-1 gap-2">
        <section className="flex min-h-0 w-[65%] flex-col overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
          <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-4 py-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
              <ScanLine className="h-4 w-4" />
            </span>
            <h2 className="text-[11px] font-black uppercase tracking-wider text-slate-600">
              Radiology Requisitions
            </h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-500 tabular-nums">
              {rows.length} row{rows.length === 1 ? '' : 's'}
            </span>
            <span className="ml-auto hidden text-[11px] font-semibold text-slate-400 md:block">
              {selected ? `${selected.caseNo} · ${selected.name}` : 'Select a patient on the right'}
            </span>
          </div>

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
                                ? 'bg-indigo-50 text-indigo-700 ring-indigo-200'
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
                  {rowsLoading ? 'Loading…' : 'Click a row to open the requisition flow'}
                </span>
              </div>
            </div>
          )}

          <div className="theme-scroll min-h-0 flex-1 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-900 text-left text-[10px] font-black uppercase tracking-wider text-white">
                  <th className="px-2.5 py-2.5">RadReq No</th>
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
                      <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" /> Loading requisitions…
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
                        Click an OPD / IPD row on the right to view requisitions here.
                      </p>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-10 text-center text-[11.5px] font-bold text-slate-400">
                      No radiology requisitions for this case
                      {statusFilter !== 'All' ? ` (${statusFilter})` : ''}.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, i) => {
                    const active = selectedReq === `${row.radReqNo}-${i}`
                    return (
                      <tr
                        key={`${row.radReqNo}-${i}`}
                        onClick={() => {
                          setSelectedReq(`${row.radReqNo}-${i}`)
                          setDetail(row)
                        }}
                        className={`cursor-pointer border-b border-slate-100 transition ${
                          active ? 'bg-indigo-50/80' : i % 2 ? 'bg-slate-50/40 hover:bg-indigo-50/50' : 'hover:bg-indigo-50/50'
                        }`}
                        title={`${row.test} — open flow`}
                      >
                        <td className={`px-2.5 py-2 font-black tabular-nums ${active ? 'text-indigo-900' : 'text-indigo-700'}`}>
                          {row.radReqNo}
                        </td>
                        <td className="px-2.5 py-2 font-semibold text-slate-600 tabular-nums">{fmtDay(row.date)}</td>
                        <td className="px-2.5 py-2 font-semibold text-slate-700">{row.caseNo}</td>
                        <td className="px-2.5 py-2 text-slate-600 tabular-nums">{fmtDay(row.caseDate)}</td>
                        <td className="px-2.5 py-2 font-bold text-slate-800">{row.patient}</td>
                        <td className="px-2.5 py-2">
                          <span className="rounded-full bg-fuchsia-50 px-2 py-0.5 text-[10px] font-black text-fuchsia-700">
                            {row.dept}
                          </span>
                        </td>
                        <td className="px-2.5 py-2">
                          <StageChip stage={row.stage} />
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
          {panels.map((panel) => (
            <section key={panel.key} className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
              <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-3 py-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                  <Users className="h-4 w-4" />
                </span>
                <h2 className="truncate text-[11px] font-black uppercase tracking-wider text-slate-600">
                  {panel.title}
                </h2>
                <span className="ml-auto rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-black text-indigo-700 tabular-nums">
                  {panel.list.length}
                </span>
              </div>
              <p className="shrink-0 border-b border-slate-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Patient List on Date Range
              </p>
              <div className="theme-scroll min-h-0 flex-1 overflow-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-indigo-600 text-left text-[10px] font-black uppercase tracking-wider text-white">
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
                            onClick={() => {
                              setSelected(row)
                              setSelectedReq(null)
                            }}
                            className={`cursor-pointer border-b border-slate-50 transition ${
                              active ? 'bg-indigo-50/80' : i % 2 ? 'bg-slate-50/40 hover:bg-indigo-50/50' : 'hover:bg-indigo-50/50'
                            }`}
                          >
                            <td className={`px-2.5 py-1.5 ${active ? 'border-l-2 border-l-indigo-600' : 'border-l-2 border-l-transparent'}`}>
                              <span className="flex items-center gap-1.5">
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-black ${
                                    active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {row.name.charAt(0)}
                                </span>
                                <span className={`font-bold tabular-nums ${active ? 'text-indigo-900' : 'text-slate-700'}`}>
                                  {row.caseNo}
                                </span>
                              </span>
                            </td>
                            <td className={`px-2.5 py-1.5 font-semibold ${active ? 'text-indigo-900' : 'text-slate-600'}`}>
                              <span className="flex items-center justify-between gap-1">
                                <span className="truncate">{row.name}</span>
                                <CaseFlowDots total={row.total} collected={row.collected} reported={row.reported} />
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

      {/* Footer - legacy set */}
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-1.5 rounded-2xl border-0 bg-white px-4 py-2.5 shadow-sm">
        <button
          type="button"
          onClick={() =>
            router.push(
              selected
                ? `/RadiologyRequisitionDetail?caseId=${encodeURIComponent(selected.caseId)}`
                : '/RadiologyRequisitionDetail'
            )
          }
          className={btnPrimary}
        >
          <PencilLine className="h-3.5 w-3.5" /> Edit
        </button>
        <button
          type="button"
          disabled
          title="Requisitions are saved from the requisition entry screen."
          className={btnSuccess}
        >
          <Save className="h-3.5 w-3.5" /> Save
        </button>
        <button
          type="button"
          disabled
          title="Removing a study is done on the case, not from this overview."
          className={btnDanger}
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
        <button type="button" onClick={reset} className={btnGhost}>
          <Undo2 className="h-3.5 w-3.5" /> Undo
        </button>
        <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" aria-hidden />
        <button type="button" onClick={() => printRows('print')} className={btnPrimary}>
          <Printer className="h-3.5 w-3.5" /> Print
        </button>
        <button type="button" onClick={() => printRows('barcode')} className={btnGhost}>
          <Barcode className="h-3.5 w-3.5" /> Dtl Barcode Print
        </button>
        <button type="button" onClick={() => router.push('/')} className={btnGhost}>
          <DoorOpen className="h-3.5 w-3.5" /> Exit
        </button>
      </div>

      {/* Detail popup */}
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
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <h3 className="truncate text-[14px] font-black">{detail.test}</h3>
                <p className="mt-0.5 truncate text-[10.5px] font-semibold text-indigo-100/80">
                  {detail.radReqNo} · {detail.caseNo} · {detail.patient}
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
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="mb-2 text-[9.5px] font-black uppercase tracking-wider text-slate-400">
                  Requisition flow
                </p>
                <ol className="space-y-2">
                  {FLOW_STEPS.map((step, i) => {
                    const reached = stepIndex(detail.stage) >= i
                    const when =
                      i === 0 ? detail.requestedDate : i === 1 ? detail.collectedDate : detail.reportedDate
                    return (
                      <li key={step} className="flex items-start gap-2.5">
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                            reached
                              ? i === 2
                                ? 'bg-emerald-500 text-white'
                                : i === 1
                                  ? 'bg-indigo-500 text-white'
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
                              ? 'Study requested with the case'
                              : i === 1
                                ? 'Patient reported to the imaging desk'
                                : 'Report / film ready'}
                          </span>
                        </span>
                      </li>
                    )
                  })}
                </ol>
              </div>

              <div className="rounded-xl border border-slate-200">
                <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[9.5px] font-black uppercase tracking-wider text-slate-500">
                  Requisition
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-2.5 text-[11px]">
                  {[
                    ['RadReq No', detail.radReqNo, true],
                    ['Study', detail.test, false],
                    ['Barcode', detail.barcode || '—', true],
                    ['Department', detail.dept, false],
                    ['Sub-department', detail.subDept || '—', false],
                    ['Case No', detail.caseNo, true],
                    ['Case Date', fmtDay(detail.caseDate), false],
                    ['Patient', detail.patient || '—', false],
                    ['Collected', detail.collectedDate ? fmtDay(detail.collectedDate) : '—', false],
                    ['Collected at', detail.colTime || '—', false],
                    ['Reported', detail.reportedDate ? fmtDay(detail.reportedDate) : '—', false],
                    ['Stage', detail.stage, false],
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

              <div className="flex flex-wrap gap-1.5 rounded-xl border border-fuchsia-200 bg-fuchsia-50/60 px-3 py-2">
                <span className="w-full text-[9.5px] font-black uppercase tracking-wider text-fuchsia-700">
                  Open related
                </span>
                <a
                  href={`/RadiologyRequisitionDetail?caseId=${encodeURIComponent(detail.caseNo)}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-fuchsia-300 hover:text-fuchsia-700"
                >
                  Requisition entry
                </a>
                <a
                  href={`/CaseFlowExplorer?caseId=${encodeURIComponent(detail.caseNo)}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-fuchsia-300 hover:text-fuchsia-700"
                >
                  Case flow
                </a>
                <a
                  href={`/CaseEntry?caseId=${encodeURIComponent(detail.caseNo)}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-fuchsia-300 hover:text-fuchsia-700"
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
