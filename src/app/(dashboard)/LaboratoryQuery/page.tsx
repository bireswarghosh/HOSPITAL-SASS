'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import BloodReportForm from '@/components/lab-query/blood-report-form'

import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Barcode,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Clock,
  Eye,
  FileText,
  Filter,
  FlaskConical,
  History,
  Inbox,
  Layers2,
  Loader2,
  MessageCircle,
  PencilLine,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  UserRound,
  X,
} from 'lucide-react'
import { swalAlert } from '@/lib/swal'

type BookingRow = {
  CaseId?: string | null
  CaseNo?: string | null
  SlipNo?: string | null
  CaseDate?: string | null
  PatientName?: string | null
  DoctorId?: number | null
  DoctorName?: string | null
  Total?: number | null
  GrossAmt?: number | null
  Balance?: number | null
  ClearingDate?: string | null
  AgentId?: number | null
  AgentName?: string | null
  clearedViaFB?: number | string | null
  Sex?: string | null
  Age?: number | null
  AgeType?: string | null
  PatientId?: string | null
  BillId?: string | null
  Remarks?: string | null
  CompanyId?: number | null
  LabId?: number | null
  MobileNo?: string | null
  PhoneNo?: string | null
  Phone?: string | null
  Date?: string | null
}

type TestRow = {
  TestId?: number | null
  TestName?: string | null
  Rate?: number | null
  ReportDate?: string | null
  DeliveryDate?: string | null
  Printed?: string | null
  PPBarCode?: string | null
  PrePrntBarCode?: string | null
  PrintUser?: string | null
  ValueEntry?: string | null
  User?: string | null
  Approve?: number | string | null
  Profile?: string | null
  SubDepartmentId?: number | null
  ComYN?: string | null
  DescFormat?: number | null
  html_content?: string | null
}

type Chip = { id: string | number; label: string; subId?: number | null }

type MrRow = {
  ReceiptId?: string | null
  ReceiptNo?: string | null
  ReffId?: string | null
  ReceiptDate?: string | null
  ReceiptTime?: string | null
  Amount?: number | null
  DiscAmt?: number | null
  BillAmount?: number | null
  CBalAmt?: number | null
  BalanceAmt?: number | null
  BankName?: string | null
  ChequeNo?: string | null
  Remarks?: string | null
  Narration?: string | null
  TypeofReceipt?: number | null
  paymentMethods?: unknown
  PatientName?: string | null
}

type TestProp = {
  TestPropertyId?: number | null
  TestProperty?: string | null
  Uom?: string | null
  ComMin?: string | null
  ComMax?: string | null
  MaleMin?: string | null
  MaleMax?: string | null
  FemaleMin?: string | null
  FemaleMax?: string | null
  ChildMin?: string | null
  ChildMax?: string | null
}

type PropVal = {
  TestPropertyId?: number | null
  TestProVal?: string | null
  BarCodeNo?: string | null
  LISVal?: string | null
  Alart?: string | null
}

type Lab = { LabId: number; Lab: string }

const STATUS_OPTS = [
  'All',
  'Pending Reporting',
  'Pending Delivery',
  'Pending Receipt',
  'Abnormal Report',
  'Previous case',
  'Direct case',
] as const

const STATUS_ICONS = [Layers2, Clock, Truck, Banknote, AlertTriangle, History, UserRound] as const

const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const input =
  'h-8 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100'
const flabel = 'mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400'
const roInput = `${input} bg-slate-100 text-slate-600`
const btnBase =
  'inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold shadow-sm transition active:translate-y-px disabled:opacity-50'
const btnPrimary = `${btnBase} bg-gradient-to-r from-indigo-600 to-cyan-500 text-white shadow-indigo-600/25 hover:brightness-110`
const btnSuccess = `${btnBase} bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-emerald-600/25 hover:brightness-110`
const btnGhost = `${btnBase} bg-slate-100 text-slate-600 shadow-none hover:bg-slate-200`

const money = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const shortDate = (v: unknown) => (v ? String(v).slice(0, 10) : '')

/** Compact label for the `paymentMethods` JSON column (array of { method, amount } or plain). */
const fmtMrMethods = (raw: unknown): string => {
  if (Array.isArray(raw)) {
    return raw
      .map((x) => {
        if (x && typeof x === 'object') {
          const m = (x as { method?: string; type?: string }).method ?? (x as { type?: string }).type
          if (m) return String(m)
        }
        return String(x ?? '')
      })
      .filter(Boolean)
      .join(', ')
  }
  return typeof raw === 'string' ? raw : ''
}
const initialsOf = (name?: string | null) => {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

/** Real, scannable Code128 (set B) barcode for a value, drawn as inline SVG. */
const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232',
] as const

function encodeCode128(
  text: string
): { bars: { x: number; w: number }[]; total: number; runs: number[] } {
  const data = text.split('').map((ch) => {
    const code = ch.charCodeAt(0)
    return code >= 32 && code <= 127 ? code - 32 : 63
  })
  let checksum = 104 // Start B
  data.forEach((v, i) => {
    checksum += v * (i + 1)
  })
  checksum %= 103
  const symbols = [104, ...data, checksum, 106]
  const runs: number[] = []
  for (const s of symbols) {
    const pat = s === 106 ? '2331112' : CODE128_PATTERNS[s]
    for (const d of String(pat)) runs.push(Number(d))
  }
  const bars: { x: number; w: number }[] = []
  let x = 8 // quiet zone
  let isBar = true
  for (const m of runs) {
    const w = m
    if (isBar) bars.push({ x, w })
    x += w
    isBar = !isBar
  }
  x += 8
  return { bars, total: x, runs }
}

function CaseBarcode({ value, label }: { value: string; label?: string }) {
  const src = value || 'N/A'
  const { bars, total } = encodeCode128(src)
  const w = total
  const ht = 40
  return (
    <svg width={w} height={ht} viewBox={`0 0 ${w} ${ht}`} aria-label={`Barcode ${label ?? value}`} className="block shrink-0">
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={2} width={b.w} height={26} fill="#0f172a" />
      ))}
      <text x="50%" y="37" textAnchor="middle" fontSize="8" fontWeight="600" fill="#0f172a" fontFamily="monospace">
        {label ?? src}
      </text>
    </svg>
  )
}

/** Multi-select textbox with suggestion dropdown — same UX as legacy test/doctor/agent/subdept boxes. */
function ChipBox({
  placeholder,
  chips,
  chipClass,
  value,
  onValue,
  suggestions,
  onPick,
  onRemove,
  onEnter,
}: {
  placeholder: string
  chips: Chip[]
  chipClass: string
  value: string
  onValue: (v: string) => void
  suggestions: Chip[]
  onPick: (c: Chip) => void
  onRemove: (id: string | number) => void
  onEnter: () => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])
  return (
    <div ref={ref} className="relative min-w-[130px] flex-1">
      <div
        onClick={() => setOpen(true)}
        className="flex min-h-8 flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1 transition focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100"
      >
        {chips.map((c) => (
          <span
            key={String(c.id)}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${chipClass}`}
          >
            {c.label}
            <button
              type="button"
              aria-label={`Remove ${c.label}`}
              onClick={(e) => {
                e.stopPropagation()
                onRemove(c.id)
              }}
              className="font-black text-red-600 hover:text-red-800"
            >
              ×
            </button>
          </span>
        ))}
        <input
          value={value}
          onChange={(e) => {
            onValue(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === 'Enter' && onEnter()}
          placeholder={chips.length ? '' : placeholder}
          className="min-w-[60px] flex-1 bg-transparent text-xs font-semibold text-slate-800 outline-none placeholder:font-normal placeholder:text-slate-400"
        />
      </div>
      {open && suggestions.length > 0 && (
        <div className="theme-scroll absolute top-full right-0 left-0 z-30 mt-1 max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
          {suggestions.map((s) => (
            <button
              key={String(s.id)}
              type="button"
              onClick={() => {
                onPick(s)
                setOpen(false)
              }}
              className="block w-full px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-blue-50"
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const FILTER_KEY = 'lords:lab-query-filter'

type SavedLabFilter = {
  patientName: string
  caseNoSearch: string
  statusFilter: (typeof STATUS_OPTS)[number]
  startDate: string
  endDate: string
  barcode: string
  updateNo: string
  selTests: Chip[]
  selDocs: Chip[]
  selAgents: Chip[]
  selSubs: Chip[]
}

const isDateStr = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

const isChipArray = (v: unknown): v is Chip[] =>
  Array.isArray(v) &&
  v.every(
    (x) =>
      x !== null &&
      typeof x === 'object' &&
      (typeof (x as Chip).id === 'string' || typeof (x as Chip).id === 'number') &&
      typeof (x as Chip).label === 'string'
  )

/** Last-used filters — the list reopens exactly where the user left it. */
function loadSavedLabFilter(): SavedLabFilter | null {  try {
    if (typeof window === 'undefined') return null
    const raw = window.localStorage.getItem(FILTER_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<SavedLabFilter>
    const str = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 100) : '')
    const status = STATUS_OPTS.includes(p.statusFilter as (typeof STATUS_OPTS)[number])
      ? (p.statusFilter as (typeof STATUS_OPTS)[number])
      : 'All'
    return {
      patientName: str(p.patientName),
      caseNoSearch: str(p.caseNoSearch),
      statusFilter: status,
      startDate: isDateStr(p.startDate) ? p.startDate : todayStr(),
      endDate: isDateStr(p.endDate) ? p.endDate : todayStr(),
      barcode: str(p.barcode),
      updateNo: str(p.updateNo),
      selTests: isChipArray(p.selTests) ? p.selTests.slice(0, 20) : [],
      selDocs: isChipArray(p.selDocs) ? p.selDocs.slice(0, 20) : [],
      selAgents: isChipArray(p.selAgents) ? p.selAgents.slice(0, 20) : [],
      selSubs: isChipArray(p.selSubs) ? p.selSubs.slice(0, 20) : [],
    }
  } catch {
    return null
  }
}

export default function LaboratoryQueryPage() {
  const router = useRouter()

  // SSR-safe defaults first (server and client render these identically);
  // the saved view restores on mount below, before the first search fires.
  const [patientName, setPatientName] = useState('')
  const [caseNoSearch, setCaseNoSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_OPTS)[number]>('All')
  const [startDate, setStartDate] = useState(todayStr())
  const [endDate, setEndDate] = useState(todayStr())
  const [signatory, setSignatory] = useState('NONE')
  const [signatories, setSignatories] = useState<{ id: number; name: string }[]>([])
  const [barcode, setBarcode] = useState('')
  const [updateNo, setUpdateNo] = useState('')

  const [testText, setTestText] = useState('')
  const [testSugg, setTestSugg] = useState<Chip[]>([])
  const [selTests, setSelTests] = useState<Chip[]>([])
  const [docText, setDocText] = useState('')
  const [docSugg, setDocSugg] = useState<Chip[]>([])
  const [selDocs, setSelDocs] = useState<Chip[]>([])
  const [agentText, setAgentText] = useState('')
  const [agentSugg, setAgentSugg] = useState<Chip[]>([])
  const [selAgents, setSelAgents] = useState<Chip[]>([])
  const [subText, setSubText] = useState('')
  const [subSugg, setSubSugg] = useState<Chip[]>([])
  const [selSubs, setSelSubs] = useState<Chip[]>([])

  // Restore the saved view on mount (client only, so SSR HTML always
  // matches the first paint), then let the initial search below run once
  // with the restored values.
  const [filtersRestored, setFiltersRestored] = useState(false)
  useEffect(() => {
    const saved = loadSavedLabFilter()
    if (saved) {
      setPatientName(saved.patientName)
      setCaseNoSearch(saved.caseNoSearch)
      setStatusFilter(saved.statusFilter)
      setStartDate(saved.startDate)
      setEndDate(saved.endDate)
      setBarcode(saved.barcode)
      setUpdateNo(saved.updateNo)
      setSelTests(saved.selTests)
      setSelDocs(saved.selDocs)
      setSelAgents(saved.selAgents)
      setSelSubs(saved.selSubs)
    }
    setFiltersRestored(true)
  }, [])

  // Remember every filter so the page never resets the user's view.
  // Gated on the `filtersRestored` STATE: during the very first mount commit
  // filtersRestored is still false, so this effect skips and can NOT overwrite
  // the saved filters with today's defaults before the restore above lands.
  // Only after the restored values render does persistence begin writing.
  useEffect(() => {
    if (!filtersRestored) return
    try {
      window.localStorage.setItem(
        FILTER_KEY,
        JSON.stringify({
          patientName,
          caseNoSearch,
          statusFilter,
          startDate,
          endDate,
          barcode,
          updateNo,
          selTests,
          selDocs,
          selAgents,
          selSubs,
        } satisfies SavedLabFilter)
      )
    } catch {
      /* storage unavailable — the list still works */
    }
  }, [filtersRestored, patientName, caseNoSearch, statusFilter, startDate, endDate, barcode, updateNo, selTests, selDocs, selAgents, selSubs])

  const [rows, setRows] = useState<BookingRow[]>([])
  const [pageNo, setPageNo] = useState(1)
  const [limit, setLimit] = useState(10)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCases, setTotalCases] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [formData, setFormData] = useState<BookingRow | null>(null)
  const [tests, setTests] = useState<TestRow[]>([])
  const [testsLoading, setTestsLoading] = useState(false)
  const [labSlNo, setLabSlNo] = useState('')
  const [labList, setLabList] = useState<Lab[]>([])

  // selected test → properties + values (fills right panel + popup, like legacy)
  const [activeTest, setActiveTest] = useState<TestRow | null>(null)
  const [props, setProps] = useState<TestProp[]>([])
  const [propVals, setPropVals] = useState<Record<string, PropVal>>({})
  const [propLoading, setPropLoading] = useState(false)

  // Money-receipt popup (opens from the Action column instead of navigating to
  // the separate MoneyReceipt screen).
  const [mrCase, setMrCase] = useState<{ caseId: string; patientName?: string } | null>(null)
  const [mrRows, setMrRows] = useState<MrRow[]>([])
  const [mrLoading, setMrLoading] = useState(false)
  const [mrView, setMrView] = useState<Record<string, unknown> | null>(null)
  const [mrEdit, setMrEdit] = useState<MrRow | null>(null)
  const [mrBusy, setMrBusy] = useState(false)

  // Format-specific popup (legacy opens a different surface per DescFormat:
  // 0 → general result editor, 1 → descriptive document editor, 2 → blood).
  const [testPopup, setTestPopup] = useState<
    { kind: 'general' | 'descriptive' | 'blood'; test: TestRow } | null
  >(null)
  const [sameFormat, setSameFormat] = useState<TestRow[]>([])
  const [editVals, setEditVals] = useState<
    Record<string, { value: string; barcode: string; lis: string; alert: string }>
  >({})
  const [savingResults, setSavingResults] = useState(false)
  const [saveNote, setSaveNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [popupPatho, setPopupPatho] = useState('NONE')
  // Print-checkbox selection mirrors the legacy general tests table.
  const [printSel, setPrintSel] = useState<number[]>([])
  const [printingSheet, setPrintingSheet] = useState(false)
  // Bulk grid: every same-format test's properties, editable at once.
  const [allProps, setAllProps] = useState<
    Record<number, { test: TestRow; props: TestProp[]; vMap: Record<string, PropVal> }>
  >({})
  const [bulkLoading, setBulkLoading] = useState(false)
  // Descriptive (format 1) Google Doc state.
  const [descLoading, setDescLoading] = useState(false)
  const [descId, setDescId] = useState<number | null>(null)
  const [descDocId, setDescDocId] = useState<string | null>(null)
  const [descUpdatedAt, setDescUpdatedAt] = useState<string | null>(null)
  const [descNote, setDescNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [gdocBusy, setGdocBusy] = useState<'open' | 'sync' | null>(null)
  // Blood (format 2) state.
  const [bloodRows, setBloodRows] = useState<Record<string, unknown>[]>([])
  const [bloodLoading, setBloodLoading] = useState(false)
  const [bloodEditId, setBloodEditId] = useState<string | null>(null)
  const [bloodSaving, setBloodSaving] = useState(false)
  const [bloodNote, setBloodNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [bloodUsers, setBloodUsers] = useState<{ UserId: number; UserName: string }[]>([])

  useEffect(() => {
    const t = setTimeout(() => {
      fetch('/api/lab')
        .then((r) => r.json())
        .then((j) => setLabList(j.success ? j.data ?? [] : []))
        .catch(() => {})
    }, 0)
    return () => clearTimeout(t)
  }, [])

  const searchAll = useCallback(
    async (page: number, resetPage = false) => {
      const pg = resetPage ? 1 : page
      if (resetPage) setPageNo(1)
      setLoading(true)
      setError('')
      try {
        const qs = new URLSearchParams({
          page: String(pg),
          limit: String(limit),
        })
        if (patientName.trim()) qs.set('patientName', patientName.trim())
        // Legacy lab-query sends CaseNo twice (manual + barcode); the API ORs them.
        if (caseNoSearch.trim()) qs.append('caseNo', caseNoSearch.trim())
        if (barcode.trim()) qs.append('caseNo', barcode.trim())
        if (selDocs.length === 1) qs.set('doctorId', String(selDocs[0].id))
        if (selDocs.length > 1)
          qs.set('doctorName', selDocs.map((d) => String(d.label)).join(','))
        if (selAgents.length > 0)
          qs.set('agentName', selAgents.map((a) => String(a.label)).join(','))
        if (selTests.length > 0)
          qs.set('testName', selTests.map((t) => String(t.label)).join(','))
        if (selSubs.length > 0)
          qs.set('subDepartmentId', selSubs.map((s) => String(s.id)).join(','))
        if (startDate) qs.set('fromDate', startDate)
        if (endDate) qs.set('toDate', endDate)
        const data: BookingRow[] =
          (await fetch(`/api/cases?${qs.toString()}`).then((r) => r.json()).then((j) => {
            if (!j.success) throw new Error(j.message || 'Search failed')
            setTotalPages(j.pagination?.totalPages ?? 1)
            setTotalCases(j.pagination?.total ?? 0)
            return j.data ?? []
          })) as BookingRow[]
        setRows(data)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Search failed')
        setRows([])
      } finally {
        setLoading(false)
      }
    },
    [patientName, caseNoSearch, barcode, selDocs, selAgents, selTests, selSubs, startDate, endDate, limit]
  )

  // Signatory roster (legacy: GET /pathologist; pick persisted as
  // SelectedPathologistData for the report signature stamp).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('SelectedPathologistData')
      if (raw) {
        const saved = JSON.parse(raw) as { PathologistId?: number | string }
        if (saved?.PathologistId !== undefined && saved?.PathologistId !== null) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setSignatory(String(saved.PathologistId))
        }
      }
    } catch {
      /* no saved pick */
    }
    fetch('/api/pathologist?page=1&limit=100')
      .then((r) => r.json())
      .then((j) => {
        const list = (j.data ?? []) as { PathologistId: number; Pathologist: string | null }[]
        setSignatories(
          list
            .filter((x) => x.PathologistId !== undefined)
            .map((x) => ({ id: x.PathologistId, name: x.Pathologist ?? `Pathologist ${x.PathologistId}` }))
        )
      })
      .catch(() => setSignatories([]))
  }, [])

  const pickSignatory = (v: string) => {
    setSignatory(v)
    try {
      if (v === 'NONE') window.localStorage.removeItem('SelectedPathologistData')
      else {
        const found = signatories.find((s) => String(s.id) === v)
        window.localStorage.setItem(
          'SelectedPathologistData',
          JSON.stringify({ PathologistId: Number(v), Pathologist: found?.name ?? '' })
        )
      }
    } catch {
      /* storage unavailable */
    }
  }

  // Initial load runs only after the saved view restores, so the single
  // first search already uses the restored filters (or today defaults).
  useEffect(() => {
    if (!filtersRestored) return
    const t = setTimeout(() => searchAll(1, true), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersRestored])

  // Debounced suggestion lookups.
  useEffect(() => {
    if (testText.trim().length < 2) return
    const t = setTimeout(() => {
      fetch(`/api/tests?${new URLSearchParams({ test: testText.trim(), limit: '20' })}`)
        .then((r) => r.json())
        .then((j) =>
          setTestSugg(
            (j.data ?? [])
              .filter((x: { TestId: number }) => !selTests.some((s) => Number(s.id) === x.TestId))
              .slice(0, 20)
              .map((x: { TestId: number; Test: string }) => ({ id: x.TestId, label: x.Test }))
          )
        )
        .catch(() => setTestSugg([]))
    }, 300)
    return () => clearTimeout(t)
  }, [testText, selTests])

  useEffect(() => {
    const t = setTimeout(() => {
      fetch('/api/doctors?status=on')
        .then((r) => r.json())
        .then((j) =>
          setDocSugg(
            (j.data ?? [])
              .filter(
                (x: { DoctorId: number; Doctor: string }) =>
                  (!docText.trim() ||
                    String(x.Doctor ?? '').toLowerCase().includes(docText.trim().toLowerCase())) &&
                  !selDocs.some((s) => Number(s.id) === x.DoctorId)
              )
              .slice(0, 20)
              .map((x: { DoctorId: number; Doctor: string }) => ({ id: x.DoctorId, label: x.Doctor }))
          )
        )
        .catch(() => setDocSugg([]))
    }, 300)
    return () => clearTimeout(t)
  }, [docText, selDocs])

  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`/api/agents?${new URLSearchParams({ search: agentText.trim(), limit: '20' })}`)
        .then((r) => r.json())
        .then((j) =>
          setAgentSugg(
            (j.data ?? [])
              .filter(
                (x: { AgentId: number; Agent: string }) =>
                  !selAgents.some((s) => String(s.id) === String(x.AgentId))
              )
              .slice(0, 20)
              .map((x: { AgentId: number; Agent: string }) => ({
                id: x.AgentId,
                label: x.Agent,
              }))
          )
        )
        .catch(() => setAgentSugg([]))
    }, 300)
    return () => clearTimeout(t)
  }, [agentText, selAgents])

  useEffect(() => {
    const t = setTimeout(() => {
      // NOTE: /api/subdepartments returns indoor *departments*, not the
      // subdepartment table — the real roster lives in dpackage/lookups.
      fetch('/api/dpackage/lookups')
        .then((r) => r.json())
        .then((j) => {
          const list = (j.data?.subdepartments ?? []) as { id: number; name: string }[]
          setSubSugg(
            (Array.isArray(list) ? list : [])
              .filter(
                (x) =>
                  (!subText.trim() ||
                    String(x.name ?? '').toLowerCase().includes(subText.trim().toLowerCase())) &&
                  !selSubs.some((s) => Number(s.id) === x.id)
              )
              .slice(0, 30)
              .map((x) => ({ id: x.id, label: x.name }))
          )
        })
        .catch(() => setSubSugg([]))
    }, 300)
    return () => clearTimeout(t)
  }, [subText, selSubs])

  const openMrPopup = async (item: BookingRow) => {
    if (!item.CaseId) return
    setMrCase({ caseId: String(item.CaseId), patientName: item.PatientName ?? '' })
    setMrRows([])
    setMrLoading(true)
    try {
      const qs = new URLSearchParams({ ReffId: String(item.CaseId), limit: '50' })
      const j = await fetch(`/api/money-receipts?${qs.toString()}`).then((r) => r.json())
      setMrRows(j.success ? (j.data ?? []) : [])
    } catch {
      setMrRows([])
    } finally {
      setMrLoading(false)
    }
  }

  const closeMrPopup = () => {
    setMrCase(null)
    setMrRows([])
    setMrView(null)
    setMrEdit(null)
  }

  const openMrView = async (rid: string) => {
    if (!rid) return
    setMrView({ __loading: true })
    try {
      const j = await fetch(`/api/money-receipts/${encodeURIComponent(rid)}`).then((r) => r.json())
      setMrView(j.success ? (j.data ?? {}) : { __error: j.message ?? 'Failed to load receipt' })
    } catch {
      setMrView({ __error: 'Could not load the receipt.' })
    }
  }

  const openMrEdit = (r: MrRow) => {
    setMrEdit({
      ...r,
      ReceiptDate: r.ReceiptDate ? String(r.ReceiptDate).slice(0, 10) : '',
      paymentMethods: r.paymentMethods,
    })
  }

  const setMrEditField = (key: keyof MrRow, value: string) => {
    setMrEdit((prev) => (prev ? { ...prev, [key]: value } : prev))
  }

  const saveMrEdit = async () => {
    if (!mrEdit?.ReceiptId) return
    setMrBusy(true)
    try {
      const payload: Record<string, unknown> = {
        ReceiptDate: mrEdit.ReceiptDate || null,
        ReceiptTime: mrEdit.ReceiptTime || null,
        BillAmount: mrEdit.BillAmount ?? null,
        DiscAmt: mrEdit.DiscAmt ?? null,
        Amount: mrEdit.Amount ?? null,
        CBalAmt: mrEdit.CBalAmt ?? null,
        BalanceAmt: mrEdit.BalanceAmt ?? null,
        BankName: mrEdit.BankName || null,
        ChequeNo: mrEdit.ChequeNo || null,
        Remarks: mrEdit.Remarks || null,
        Narration: mrEdit.Narration ?? null,
      }
      const j = await fetch(`/api/money-receipts/${encodeURIComponent(mrEdit.ReceiptId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((r) => r.json())
      if (!j.success) throw new Error(j.message || 'Save failed')
      setMrEdit(null)
      if (mrCase) await openMrPopup({ CaseId: mrCase.caseId, PatientName: mrCase.patientName })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the receipt.')
    } finally {
      setMrBusy(false)
    }
  }

  const printMr = async (r: MrRow) => {
    try {
      const full = mrView && (mrView as { ReceiptId?: string }).ReceiptId === r.ReceiptId
        ? mrView
        : await fetch(`/api/money-receipts/${encodeURIComponent(r.ReceiptId ?? '')}`).then((x) => x.json()).then((j) => (j.success ? j.data ?? {} : {}))
      const caseId = String(full.ReffId ?? r.ReffId ?? mrCase?.caseId ?? '')
      let tests: { TestName?: string | null; Rate?: string | number | null; CancelTast?: string | null }[] = []
      let gross = full.GrossAmt ?? null
      if (caseId) {
        const cj = await fetch(`/api/cases/${encodeURIComponent(caseId)}`).then((x) => x.json())
        if (cj.success) {
          if (Array.isArray(cj.data?.tests)) tests = cj.data.tests
          if (gross == null) gross = cj.data?.GrossAmt ?? null
        }
      }
      const settings = await fetch('/api/hospital-settings').then((x) => x.json()).catch(() => ({ data: null }))
      const s = settings?.data ?? {}
      const hospitalName = String(s.hospitalName ?? 'LORDS HEALTH CARE (NURSING HOME)')
      const address = String(s.address ?? '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.').replace(/\n/g, '<br/>')
      const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      const testRows = tests.length
        ? tests.map((t, i) => {
            const cancelled = String(t.CancelTast ?? '').trim() === '1'
            return `<tr><td style="text-align:center">${i + 1}</td><td>${esc(t.TestName ?? '-')}${cancelled ? ' (Cancel)' : ''}</td><td class="num">${cancelled ? '0.00' : esc(t.Rate ?? '-')}</td></tr>`
          }).join('')
        : `<tr><td colspan="3" style="text-align:center;color:#94a3b8">No test lines on this case</td></tr>`
      const methods = fmtMrMethods(full.paymentMethods ?? r.paymentMethods)
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>Money Receipt</title><style>
        @page{size:A5;margin:8mm} body{font-family:Arial;font-size:12px;color:#000;margin:0;-webkit-print-color-adjust:exact}
        .head{text-align:center}.name{font-size:20px;font-weight:700}.sub{font-size:10px;font-weight:700}.addr{font-size:9px}
        .title{text-align:center;font-weight:700;text-decoration:underline;margin:10px 0;font-size:13px}
        .info{width:100%;border:1px solid #000;border-collapse:collapse;margin:8px 0;font-size:11px}
        .info td{border:1px solid #000;padding:3px 5px}
        table.tests{width:100%;border-collapse:collapse;font-size:10px;margin:8px 0}
        table.tests th,table.tests td{border:1px solid #000;padding:3px 5px}th{background:#f0f0f0;text-align:left}
        .num{text-align:right}.tot{width:100%;border-collapse:collapse;margin-top:8px;font-size:11px}
        .tot td{border:1px solid #000;padding:3px 5px}.sig{margin-top:28px;font-size:10px}
      </style></head><body>
        <div class="head"><div class="name">${esc(hospitalName)}</div>
        ${hospitalName.toUpperCase().includes('LORDS') ? '<div class="sub">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>' : ''}
        <div class="addr">${address}<br/>E-mail: ${esc(s.email ?? 'patientdesk@lordshealthcare.org')}<br/>Phone No.: ${esc(s.phone ?? '8272904444 | HELPLINE-7003378414')}</div></div>
        <div class="title">MONEY RECEIPT</div>
        <table class="info"><tr><td><b>Receipt No:</b> ${esc(full.ReceiptNo ?? full.ReceiptId ?? '')}</td><td><b>Date:</b> ${shortDate(full.ReceiptDate)} ${esc(full.ReceiptTime ?? '')}</td></tr>
        <tr><td><b>Case No:</b> ${esc(full.ReffId ?? '')}</td><td><b>Patient:</b> ${esc(full.PatientName ?? '')}</td></tr>
        <tr><td><b>Bill Amount:</b> ${money(Number(full.BillAmount ?? 0))}</td><td><b>Gross Amt:</b> ${money(Number(gross ?? full.BillAmount ?? 0))}</td></tr></table>
        <table class="tests"><thead><tr><th style="width:30px">#</th><th>Test</th><th class="num">Rate</th></tr></thead><tbody>${testRows}</tbody></table>
        <table class="tot"><tr><td><b>Amount Paid:</b></td><td class="num">${money(Number(r.Amount ?? full.Amount ?? 0))}</td></tr>
        <tr><td><b>Discount:</b></td><td class="num">${money(Number(r.DiscAmt ?? full.DiscAmt ?? 0))}</td></tr>
        <tr><td><b>Balance Due:</b></td><td class="num">${money(Number(r.CBalAmt ?? full.CBalAmt ?? full.Balance ?? 0))}</td></tr>
        ${methods ? `<tr><td><b>Payment Method:</b></td><td class="num">${esc(methods)}</td></tr>` : ''}
        ${full.BankName || full.ChequeNo ? `<tr><td><b>Bank / Chq:</b></td><td class="num">${esc([full.BankName, full.ChequeNo].filter(Boolean).join(' / '))}</td></tr>` : ''}
        ${full.Narration ? `<tr><td><b>Narration:</b></td><td class="num">${esc(full.Narration)}</td></tr>` : ''}
        ${full.Remarks ? `<tr><td><b>Remarks:</b></td><td class="num">${esc(full.Remarks)}</td></tr>` : ''}</table>
        <div class="sig" style="display:flex;justify-content:space-between"><span>Received By</span><span>Authorised Signatory</span></div>
      </body></html>`
      const win = window.open('', '', 'width=820,height=900')
      if (!win) {
        setError('Popup blocked - allow popups to print')
        return
      }
      win.document.write(html)
      win.document.close()
      win.focus()
      setTimeout(() => win.print(), 400)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not print the receipt.')
    }
  }

  const pickRow = async (item: BookingRow) => {
    setFormData(item)
    const id = item.CaseId ? encodeURIComponent(String(item.CaseId)) : null
    if (!id) {
      setTests([])
      return
    }
    setTestsLoading(true)
    try {
      const j = await fetch(`/api/cases/${id}/tests`).then((r) => r.json())
      setTests(j.success ? j.data ?? [] : [])
    } catch {
      setTests([])
    } finally {
      setTestsLoading(false)
    }
  }

  const loadTestProps = async (t: TestRow) => {
    setPropLoading(true)
    setProps([])
    setPropVals({})
    try {
      const [pJ, vJ] = await Promise.all([
        fetch(`/api/test-properties?${new URLSearchParams({ testId: String(t.TestId ?? ''), limit: '200' })}`).then((r) => r.json()).catch(() => null),
        formData?.CaseId
          ? fetch(
              `/api/test-property-values?${new URLSearchParams({
                caseId: String(formData.CaseId),
                testId: String(t.TestId ?? ''),
              })}`
            ).then((r) => r.json()).catch(() => null)
          : Promise.resolve(null),
      ])
      const propsList: TestProp[] = pJ?.success ? pJ.data ?? [] : []
      setProps(propsList)
      // Keep the full value row (legacy propertyValueMap held
      // {value, barcode, lis, alert}, not just the value string).
      const vMap: Record<string, PropVal> = {}
      if (vJ?.success) {
        for (const v of (vJ.data ?? []) as PropVal[]) {
          if (v.TestPropertyId != null) vMap[String(v.TestPropertyId)] = v
        }
      }
      setPropVals(vMap)
      return { propsList, vMap }
    } finally {
      setPropLoading(false)
    }
  }

  /**
   * Test-name click branches by DescFormat exactly like legacy: 1 opens the
   * descriptive document editor, 2 opens the blood-report surface, anything
   * else opens the general result editor (with the same-format test list).
   */
  const selectTest = async (t: TestRow) => {
    const fmt = Number(t.DescFormat ?? 0)
    const matched = tests.filter((x) => Number(x.DescFormat ?? 0) === fmt)
    setSameFormat(matched.length > 0 ? matched : [t])
    setActiveTest(t)
    setSaveNote(null)
    setDescNote(null)
    setPopupPatho(signatory)
    const { vMap } = await loadTestProps(t)
    if (fmt === 1) {
      // Descriptive: open the report in Google Docs (same as TestMaster).
      // The doc carries the patient header; just read the saved state here.
      setDescLoading(true)
      setDescId(null)
      setDescDocId(null)
      setDescUpdatedAt(null)
      try {
        if (formData?.CaseId) {
          const j = await fetch(
            `/api/case-test-data?${new URLSearchParams({
              caseId: String(formData.CaseId),
              testId: String(t.TestId ?? ''),
            })}`
          ).then((r) => r.json()).catch(() => null)
          if (j?.success && j.data) {
            setDescId(j.data.id ?? null)
            setDescDocId(j.data.google_doc_id ?? null)
            setDescUpdatedAt(j.data.updated_at ?? j.data.created_at ?? null)
          }
        }
      } finally {
        setDescLoading(false)
      }
      setTestPopup({ kind: 'descriptive', test: t })
      return
    }
    if (fmt === 2) {
      // Blood: load existing reports for editing, or open a blank form
      // (legacy BloodReport Add/Edit screen, now inside this popup).
      setBloodLoading(true)
      setBloodRows([])
      setBloodEditId(null)
      setBloodNote(null)
      try {
        const [bJ, uJ] = await Promise.all([
          formData?.CaseId
            ? fetch(
                `/api/bloodformat/case/${encodeURIComponent(String(formData.CaseId))}?page=1&limit=20`
              ).then((r) => r.json()).catch(() => null)
            : Promise.resolve(null),
          fetch('/api/auth/users').then((r) => r.json()).catch(() => null),
        ])
        const list = (bJ?.success ? bJ.data ?? [] : []) as Record<string, unknown>[]
        setBloodRows(list)
        if (list.length > 0 && list[0].BloodId) setBloodEditId(String(list[0].BloodId))
        if (uJ?.success && Array.isArray(uJ.data)) {
          setBloodUsers(
            (uJ.data as { UserId: number; UserName: string | null }[]).map((u) => ({
              UserId: Number(u.UserId),
              UserName: String(u.UserName ?? ''),
            }))
          )
        }
      } finally {
        setBloodLoading(false)
      }
      setTestPopup({ kind: 'blood', test: t })
      return
    }
    // General (format 0): load EVERY same-format test's grid so all values
    // are editable at once in one table with a single Save All.
    const bulkKey = (tid: number | string, pid: number | string | null | undefined) =>
      `${tid}:${pid ?? ''}`
    const seedFrom = (vm: Record<string, PropVal>) => {
      const s: Record<string, { value: string; barcode: string; lis: string; alert: string }> = {}
      for (const [k, v] of Object.entries(vm)) {
        s[k] = {
          value: v.TestProVal ?? '',
          barcode: v.BarCodeNo ?? '',
          lis: v.LISVal ?? '',
          alert: v.Alart ?? '',
        }
      }
      return s
    }
    const fetchGrid = async (caseId: string | null, tid: string | number) => {
      const id = String(tid ?? '')
      let pList: TestProp[] = []
      const vm: Record<string, PropVal> = {}
      try {
        const [pJ, vJ] = await Promise.all([
          fetch(`/api/test-properties?${new URLSearchParams({ testId: id, limit: '200' })}`).then((r) => r.json()).catch(() => null),
          caseId
            ? fetch(
                `/api/test-property-values?${new URLSearchParams({ caseId, testId: id })}`
              ).then((r) => r.json()).catch(() => null)
            : Promise.resolve(null),
        ])
        pList = pJ?.success ? pJ.data ?? [] : []
        if (vJ?.success) {
          for (const v of (vJ.data ?? []) as PropVal[]) {
            if (v.TestPropertyId != null) vm[String(v.TestPropertyId)] = v
          }
        }
      } catch {
        /* a test with no properties simply renders empty */
      }
      return { pList, vm }
    }
    setBulkLoading(true)
    try {
      const caseId = formData?.CaseId ? String(formData.CaseId) : null
      const entries = await Promise.all(
        matched.map(async (st) => {
          const { pList, vm } = await fetchGrid(caseId, st.TestId ?? '')
          return { st, pList, vm }
        })
      )
      const all: Record<number, { test: TestRow; props: TestProp[]; vMap: Record<string, PropVal> }> = {}
      const seeded: Record<string, { value: string; barcode: string; lis: string; alert: string }> = {}
      for (const { st, pList, vm } of entries) {
        const tid = Number(st.TestId)
        if (!Number.isInteger(tid)) continue
        all[tid] = { test: st, props: pList, vMap: vm }
        Object.assign(seeded, Object.fromEntries(
          Object.entries(seedFrom(vm)).map(([k, v]) => [bulkKey(tid, k), v])
        ))
      }
      setAllProps(all)
      setEditVals(seeded)
    } finally {
      setBulkLoading(false)
    }
    setPrintSel(t.TestId != null ? [t.TestId] : [])
    setTestPopup({ kind: 'general', test: t })
  }

  const switchPopupTest = async (t: TestRow) => {
    await selectTest(t)
  }

  /** Per-row Edit & Save (legacy property-row save → POST /testproval). */
  const saveOneResult = async (tid: number, prop: TestProp) => {
    const entry = allProps[tid]
    if (!formData?.CaseId || prop.TestPropertyId == null || !entry) {
      setSaveNote({ ok: false, text: 'No case, test or property selected' })
      return
    }
    const key = `${tid}:${prop.TestPropertyId}`
    const e = editVals[key] ?? { value: '', barcode: '', lis: '', alert: '' }
    const o = entry.vMap[String(prop.TestPropertyId)]
    setSavingResults(true)
    setSaveNote(null)
    try {
      const r = await fetch('/api/testproval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          CaseId: String(formData.CaseId),
          TestId: tid,
          TestPropertyId: prop.TestPropertyId,
          TestProVal: e.value,
          BarCodeNo: e.barcode || o?.BarCodeNo || null,
          LISVal: e.lis,
          Alart: e.alert || o?.Alart || null,
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to save result')
      const { vMap } = await (async () => {
        const g = await fetch(
          `/api/test-property-values?${new URLSearchParams({
            caseId: String(formData.CaseId),
            testId: String(tid),
          })}`
        ).then((x) => x.json()).catch(() => null)
        const vm: Record<string, PropVal> = {}
        if (g?.success) {
          for (const v of (g.data ?? []) as PropVal[]) {
            if (v.TestPropertyId != null) vm[String(v.TestPropertyId)] = v
          }
        }
        return { vMap: vm }
      })()
      setAllProps((prev) => (prev[tid] ? { ...prev, [tid]: { ...prev[tid], vMap } } : prev))
      const v = vMap[String(prop.TestPropertyId)]
      if (v) {
        setEditVals((prev) => ({
          ...prev,
          [key]: {
            value: v.TestProVal ?? '',
            barcode: v.BarCodeNo ?? '',
            lis: v.LISVal ?? '',
            alert: v.Alart ?? '',
          },
        }))
      }
      setSaveNote({ ok: true, text: `Saved ${prop.TestProperty ?? 'result'} successfully` })
    } catch (err) {
      setSaveNote({ ok: false, text: err instanceof Error ? err.message : 'Failed to save result' })
    } finally {
      setSavingResults(false)
    }
  }

  /** Prints the checked tests as a PDF report (legacy GeneralTestDrawer):
   *  barcode + patient info in the header, results table, signature at bottom. */
  const referenceRange = (p: TestProp, sex?: string | null): string => {
    const has = (a?: string | null, b?: string | null) =>
      a !== null && a !== undefined && a !== '' && b !== null && b !== undefined && b !== ''
    if (has(p.ComMin, p.ComMax)) return `${p.ComMin} - ${p.ComMax}`
    if (sex === 'M' && has(p.MaleMin, p.MaleMax)) return `${p.MaleMin} - ${p.MaleMax}`
    if (sex === 'F' && has(p.FemaleMin, p.FemaleMax)) return `${p.FemaleMin} - ${p.FemaleMax}`
    return ''
  }

  const printGeneralResults = async () => {
    const targets =
      sameFormat.filter((t) => t.TestId != null && printSel.includes(Number(t.TestId)))
    const list = targets.length > 0 ? targets : sameFormat.length > 0 ? [sameFormat[0]] : []
    if (!formData?.CaseId || list.length === 0 || printingSheet) return
    setPrintingSheet(true)
    try {
      // Pathologist signature (bottom of every page).
      let signatureUrl: string | null = null
      const pathoId = popupPatho === 'NONE' ? null : Number(popupPatho)
      if (pathoId && Number.isInteger(pathoId)) {
        const s = await fetch(`/api/pathologist/${pathoId}/signature`)
          .then((r) => r.json())
          .catch(() => null)
        if (s?.success && s.data) signatureUrl = String(s.data)
      }
      // Sub-department name for the centred subtitle.
      let subMap: Record<number, string> = {}
      const sd = await fetch('/api/dpackage/lookups')
        .then((r) => r.json())
        .catch(() => null)
      if (sd?.success) {
        for (const s of (sd.data?.subdepartments ?? []) as { id: number; name: string }[]) {
          subMap[Number(s.id)] = s.name
        }
      }

      const addDrPrefix = (name?: string | null) => {
        if (!name) return ''
        const t = name.trim()
        return /^dr\.?/i.test(t) ? t : `Dr. ${t}`
      }
      const fmt = (v: unknown) => (v ? String(v).slice(0, 10) : '')

      const doc = new jsPDF('p', 'mm', 'a4')
      const pageWidth = 210
      const pageHeight = 297
      const L = 15
      const marginRight = 35
      const R = 110
      const topMargin = 50
      const bottomMargin = 70

      const drawHeader = () => {
        let y = topMargin
        doc.setFont('times', 'normal')
        doc.setFontSize(10)
        doc.setFillColor(230, 230, 230)
        doc.rect(L, y, 60, 14, 'F')
        // Code128 barcode bars drawn with EXACT module widths (a scanner needs
        // the bar widths to be exact multiples of the module).
        const { runs, total } = encodeCode128(formData?.CaseNo ?? formData?.CaseId ?? '')
        const moduleW = 58 / total
        let bx = L
        for (let i = 0; i < runs.length; i++) {
          const w = runs[i] * moduleW
          if (i % 2 === 0) doc.rect(bx, y, w, 14, 'F') // bar runs only
          bx += w
        }
        const baseY = y + 18
        const put = (label: string, x: number, yy: number, bold: boolean, text?: string) => {
          doc.setFont('times', bold ? 'bold' : 'normal')
          if (text !== undefined) doc.text(text, x, yy)
          else doc.text(label, x, yy)
        }
        doc.setFont('times', 'normal')
        doc.text("Patient's Name", L, baseY)
        doc.text(':', L + 36, baseY)
        doc.setFont('times', 'bold')
        doc.text(formData?.PatientName || '', L + 40, baseY)
        doc.setFont('times', 'normal')
        doc.text('Case No.', L, baseY + 5)
        doc.text(':', L + 36, baseY + 5)
        doc.setFont('times', 'bold')
        doc.text(formData?.CaseNo ?? formData?.CaseId ?? '', L + 40, baseY + 5)
        doc.setFont('times', 'normal')
        doc.text('Referred By', L, baseY + 10)
        doc.text(':', L + 36, baseY + 10)
        doc.setFont('times', 'bold')
        doc.text(addDrPrefix(formData?.DoctorName), L + 40, baseY + 10)

        doc.setFont('times', 'normal')
        doc.text('Age', R, baseY)
        doc.text(':', R + 12, baseY)
        doc.setFont('times', 'bold')
        doc.text(`${formData?.Age ?? ''}${formData?.AgeType ?? ''}`, R + 16, baseY)
        doc.setFont('times', 'normal')
        doc.text('Sex', R + 30, baseY)
        doc.text(':', R + 38, baseY)
        doc.setFont('times', 'bold')
        doc.text(formData?.Sex || '', R + 42, baseY)
        doc.setFont('times', 'normal')
        doc.text('Collection Date', R, baseY + 5)
        doc.text(':', R + 40, baseY + 5)
        doc.setFont('times', 'bold')
        doc.text(fmt(formData?.CaseDate), R + 44, baseY + 5)
        doc.setFont('times', 'normal')
        doc.text('Reporting Date', R, baseY + 10)
        doc.text(':', R + 40, baseY + 10)
        doc.setFont('times', 'bold')
        doc.text(fmt(new Date().toISOString()), R + 44, baseY + 10)

        doc.setLineWidth(0.8)
        doc.line(L, baseY + 18, pageWidth - marginRight, baseY + 18)
        doc.setLineWidth(0.2)
        return baseY + 25
      }

      const headerEndY = drawHeader()
      let y = headerEndY
      const subName = subMap[Number(list[0].SubDepartmentId)] || ''
      if (subName) {
        doc.setFont('times', 'bold')
        doc.setFontSize(10)
        doc.text(subName, pageWidth / 2, y, { align: 'center' })
        y += 6
      }

      const finalBody: [string, string, string, string][] = []
      for (const t of list) {
        const tid = Number(t.TestId)
        const entry = allProps[tid]
        for (const p of entry?.props ?? []) {
          const key = `${tid}:${p.TestPropertyId}`
          const e = editVals[key]
          const val = e?.value ?? entry?.vMap[String(p.TestPropertyId)]?.TestProVal ?? ''
          finalBody.push([p.TestProperty ?? '', val, p.Uom ?? '', referenceRange(p, formData?.Sex)])
        }
      }

      autoTable(doc, {
        startY: y,
        margin: { top: headerEndY, left: L, right: marginRight, bottom: bottomMargin },
        theme: 'plain',
        head: [['INVESTIGATION', 'RESULT', 'UNIT', 'REFERENCE RANGE']],
        showHead: 'everyPage',
        styles: { fontSize: 9, cellPadding: 2 },
        columnStyles: {
          0: { cellWidth: 70 },
          1: { cellWidth: 25 },
          2: { cellWidth: 20 },
          3: { cellWidth: 60 },
        },
        body: finalBody,
        willDrawPage: () => {
          drawHeader()
        },
      })

      const finalY = Number((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 10
      doc.setFontSize(9)
      doc.setFont('times', 'normal')
      doc.text('** End of Report **', pageWidth / 2, finalY, { align: 'center' })

      if (signatureUrl) {
        const sigWidth = 30
        const sigHeight = 20
        const sigY = pageHeight - 65 - sigHeight
        const sigX = pathoId === 3 ? 10 : pathoId === 4 ? 80 : 150
        const imgType = signatureUrl.includes('image/png') ? 'PNG' : 'JPEG'
        const pageCount = doc.getNumberOfPages()
        for (let i = 1; i <= pageCount; i++) {
          doc.setPage(i)
          doc.setFillColor(0, 0, 0)
          doc.rect(L, pageHeight - 28, pageWidth - L - marginRight, 0.8, 'F')
          doc.addImage(signatureUrl, imgType, sigX, sigY, sigWidth, sigHeight)
        }
      }

      const blobUrl = URL.createObjectURL(doc.output('blob'))
      window.open(blobUrl, '_blank')
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000)
    } finally {
      setPrintingSheet(false)
    }
  }

  /** Save All — every changed value across ALL format-0 tests at once. */
  const saveGeneralResults = async () => {
    if (!formData?.CaseId) {
      setSaveNote({ ok: false, text: 'No case selected' })
      return
    }
    const jobs: { tid: number; prop: TestProp; e: { value: string; barcode: string; lis: string; alert: string } }[] = []
    for (const [tidStr, entry] of Object.entries(allProps)) {
      const tid = Number(tidStr)
      for (const p of entry.props) {
        const key = `${tid}:${p.TestPropertyId}`
        const e = editVals[key]
        if (!e) continue
        const o = entry.vMap[String(p.TestPropertyId)]
        if (
          e.value !== (o?.TestProVal ?? '') ||
          e.barcode !== (o?.BarCodeNo ?? '') ||
          e.lis !== (o?.LISVal ?? '') ||
          e.alert !== (o?.Alart ?? '')
        ) {
          jobs.push({ tid, prop: p, e })
        }
      }
    }
    if (jobs.length === 0) {
      setSaveNote({ ok: true, text: 'No changes to save' })
      return
    }
    setSavingResults(true)
    setSaveNote(null)
    try {
      for (const j of jobs) {
        const r = await fetch('/api/testproval', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            CaseId: String(formData.CaseId),
            TestId: j.tid,
            TestPropertyId: j.prop.TestPropertyId,
            TestProVal: j.e.value,
            BarCodeNo: j.e.barcode,
            LISVal: j.e.lis,
            Alart: j.e.alert,
          }),
        }).then((x) => x.json())
        if (!r.success) throw new Error(r.message || 'Failed to save result')
      }
      // First result save stamps the report date (legacy create-all flow).
      const touched = [...new Set(jobs.map((j) => j.tid))]
      await Promise.all(
        touched
          .filter((tid) => !allProps[tid]?.test.ReportDate)
          .map((tid) =>
            fetch('/api/case-test-details', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                caseId: String(formData.CaseId),
                testId: tid,
                reportDate: todayStr(),
              }),
            }).catch(() => null)
          )
      )
      // Reload every touched grid so the table shows stored values.
      const caseId = String(formData.CaseId)
      await Promise.all(
        touched.map(async (tid) => {
          const g = await fetch(
            `/api/test-property-values?${new URLSearchParams({ caseId, testId: String(tid) })}`
          ).then((x) => x.json()).catch(() => null)
          const vm: Record<string, PropVal> = {}
          if (g?.success) {
            for (const v of (g.data ?? []) as PropVal[]) {
              if (v.TestPropertyId != null) vm[String(v.TestPropertyId)] = v
            }
          }
          setAllProps((prev) => (prev[tid] ? { ...prev, [tid]: { ...prev[tid], vMap: vm } } : prev))
          setEditVals((prev) => {
            const next = { ...prev }
            for (const [k, v] of Object.entries(vm)) {
              next[`${tid}:${k}`] = {
                value: v.TestProVal ?? '',
                barcode: v.BarCodeNo ?? '',
                lis: v.LISVal ?? '',
                alert: v.Alart ?? '',
              }
            }
            return next
          })
        })
      )
      // Refresh the rows (report dates may have changed).
      await pickRow(formData)
      setSaveNote({ ok: true, text: `Saved ${jobs.length} result(s) across ${touched.length} test(s)` })
    } catch (e) {
      setSaveNote({ ok: false, text: e instanceof Error ? e.message : 'Failed to save results' })
    } finally {
      setSavingResults(false)
    }
  }

  /**
   * Opens the descriptive report in Google Docs (created per case+test with
   * the patient header, like TestMaster's Google Doc flow), then pulls any
   * edits back on demand.
   */
  const openDescriptiveDoc = async () => {
    const cur = testPopup && testPopup.kind === 'descriptive' ? testPopup.test : activeTest
    if (!formData?.CaseId || !cur?.TestId || gdocBusy) return
    setGdocBusy('open')
    setDescNote(null)
    try {
      const patho = popupPatho === 'NONE' ? null : Number(popupPatho)
      const r = await fetch('/api/case-test-data/google-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseId: String(formData.CaseId),
          testId: cur.TestId,
          pathologistId: Number.isInteger(patho) ? patho : null,
        }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Could not open Google Docs')
      if (r.reportId && !descId) setDescId(Number(r.reportId))
      if (r.docId) setDescDocId(String(r.docId))
      window.open(r.editorUrl, '_blank', 'noopener,noreferrer')
      setDescNote({
        ok: true,
        text: r.created
          ? 'Google Doc created with the patient header — edit it in the new tab, then Sync.'
          : 'Google Doc opened — edit it in the new tab, then Sync.',
      })
    } catch (e) {
      setDescNote({
        ok: false,
        text: `${e instanceof Error ? e.message : 'Could not open Google Docs'} — connect Google from TestMaster or Google Settings first.`,
      })
    } finally {
      setGdocBusy(null)
    }
  }

  const syncDescriptiveDoc = async () => {
    const cur = testPopup && testPopup.kind === 'descriptive' ? testPopup.test : activeTest
    if (!formData?.CaseId || !cur?.TestId || gdocBusy) return
    setGdocBusy('sync')
    setDescNote(null)
    try {
      const r = await fetch('/api/case-test-data/google-doc/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseId: String(formData.CaseId), testId: String(cur.TestId) }),
      }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Sync failed')
      if (r.reportId && !descId) setDescId(Number(r.reportId))
      const j = await fetch(
        `/api/case-test-data?${new URLSearchParams({
          caseId: String(formData.CaseId),
          testId: String(cur.TestId),
        })}`
      ).then((x) => x.json()).catch(() => null)
      if (j?.success && j.data) setDescUpdatedAt(j.data.updated_at ?? j.data.created_at ?? null)
      setDescNote({ ok: true, text: 'Google Docs changes saved to the report.' })
    } catch (e) {
      setDescNote({ ok: false, text: e instanceof Error ? e.message : 'Sync failed' })
    } finally {
      setGdocBusy(null)
    }
  }

  const closeTestPopup = () => {
    setTestPopup(null)
    setSaveNote(null)
    setDescNote(null)
    setBloodNote(null)
  }

  /** Saves the blood report (Add when new, Update when editing). */
  const saveBlood = async (payload: Record<string, unknown>) => {
    const cur = testPopup && testPopup.kind === 'blood' ? testPopup.test : activeTest
    if (!formData?.CaseId || bloodSaving) return
    setBloodSaving(true)
    setBloodNote(null)
    try {
      const body = {
        ...payload,
        CaseId: String(formData.CaseId),
        LabId: payload.LabId || null,
      }
      const r = bloodEditId
        ? await fetch(
            `/api/bloodformat/${bloodEditId.split('/').map(encodeURIComponent).join('/')}`,
            {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            }
          ).then((x) => x.json())
        : await fetch('/api/bloodformat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to save blood report')
      // Legacy stamps the test's ReportDate after saving the blood report.
      if (cur?.TestId) {
        await fetch('/api/case-test-details', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            caseId: String(formData.CaseId),
            testId: cur.TestId,
            reportDate: todayStr(),
          }),
        }).catch(() => null)
      }
      const savedId: string | null =
        (r.data?.BloodId ? String(r.data.BloodId) : null) ?? bloodEditId
      const j = await fetch(
        `/api/bloodformat/case/${encodeURIComponent(String(formData.CaseId))}?page=1&limit=20`
      ).then((x) => x.json()).catch(() => null)
      const list = (j?.success ? j.data ?? [] : []) as Record<string, unknown>[]
      setBloodRows(list)
      if (savedId) setBloodEditId(savedId)
      await pickRow(formData)
      setBloodNote({
        ok: true,
        text: bloodEditId ? 'Blood report updated successfully' : `Blood report ${savedId ?? ''} created successfully`,
      })
    } catch (e) {
      setBloodNote({ ok: false, text: e instanceof Error ? e.message : 'Failed to save blood report' })
    } finally {
      setBloodSaving(false)
    }
  }

  const handleWhatsApp = (item: BookingRow) => {
    let phone = String(item.MobileNo ?? item.Phone ?? item.PhoneNo ?? '').replace(/\D/g, '')
    if (!phone) {
      swalAlert('No phone number for this patient.')
      return
    }
    if (phone.length === 10) phone = '91' + phone
    const text = encodeURIComponent(
      `Lab Report — Case ${item.CaseNo ?? item.CaseId ?? ''} · ${item.PatientName ?? ''}`
    )
    window.open(`https://wa.me/${phone}?text=${text}`, '_blank')
  }

  const clearAll = () => {
    // Explicit reset only — back to the today defaults, then re-search.
    const t = todayStr()
    setPatientName('')
    setCaseNoSearch('')
    setStatusFilter('All')
    setStartDate(t)
    setEndDate(t)
    setBarcode('')
    setUpdateNo('')
    setSelTests([])
    setTestText('')
    setSelDocs([])
    setDocText('')
    setSelAgents([])
    setAgentText('')
    setSelSubs([])
    setSubText('')
    setFormData(null)
    setTests([])
    setTimeout(() => searchAll(1, true), 50)
  }

  const goToPage = (p: number) => {
    if (p < 1 || p > totalPages || p === pageNo) return
    setPageNo(p)
    searchAll(p)
  }

  const handlePrint = () => {
    if (rows.length === 0) return
    const body = rows
      .map(
        (c, i) =>
          `<tr><td>${i + 1}</td><td>${c.CaseNo ?? ''}</td><td>${shortDate(c.CaseDate)}</td>` +
          `<td>${c.PatientName ?? ''}</td><td>${c.DoctorName ?? ''}</td><td>${c.AgentName ?? ''}</td>` +
          `<td>${c.Sex ?? ''}</td><td>${c.Age ?? ''}${c.AgeType ?? ''}</td>` +
          `<td style="text-align:right">${money(Number(c.GrossAmt ?? 0))}</td></tr>`
      )
      .join('')
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(
      `<html><head><title>Laboratory Query Report</title><style>body{font-family:Arial;padding:15px;font-size:12px}` +
        `h2,p{text-align:center;margin:2px}table{width:100%;border-collapse:collapse;margin-top:10px}` +
        `th,td{border:1px solid #000;padding:4px 6px;font-size:11px}th{background:#eee}` +
        `.info{text-align:center;margin:8px 0;font-weight:bold}` +
        `@media print{@page{size:A4 landscape;margin:8mm}}</style></head><body>` +
        `<h2>LORDS HEALTH CARE</h2><p>Laboratory Query Report</p>` +
        `<div class="info">From: ${startDate} &nbsp; To: ${endDate}<br/>Total Cases: ${totalCases}</div>` +
        `<table><thead><tr><th>#</th><th>Case No</th><th>Date</th><th>Patient Name</th><th>Doctor</th>` +
        `<th>Agent</th><th>Sex</th><th>Age</th><th>Gross Amt</th></tr></thead><tbody>${body}</tbody></table>` +
        `<div style="margin-top:15px;font-size:11px;font-weight:bold">Print Date: ${new Date().toLocaleString('en-IN')}</div>` +
        `</body></html>`
    )
    win.document.close()
    win.onload = () => {
      win.focus()
      setTimeout(() => win.print(), 300)
    }
  }

  return (
    <div
      className="flex min-h-[calc(100vh-32px)] lg:min-h-[calc(100vh-112px)] flex-col gap-2"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
      // Filters restore from localStorage on the client, so the first paint
      // can differ from SSR by design — never a real mismatch.
      suppressHydrationWarning
    >
      {/* Hero header */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-[#070a16] via-[#0b1230] to-indigo-950 px-5 py-2.5 text-white shadow-lg">
        <div className="orb left-[4%] top-[-80%] h-[16rem] w-[16rem] bg-cyan-400/25" aria-hidden />
        <div className="orb right-[-2%] bottom-[-100%] h-[18rem] w-[18rem] bg-indigo-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-60" aria-hidden />
        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 shadow-inner backdrop-blur">
              <FlaskConical className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black uppercase tracking-wide">
                Laboratory Query
              </h1>
              <p className="truncate text-[11px] font-semibold text-sky-100">
                {startDate} → {endDate} · {statusFilter}
                {formData?.CaseId ? ` · selected ${formData.CaseId}` : ''}
              </p>
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-stretch gap-1.5">
            <span className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.08] px-3 py-1.5 backdrop-blur">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-red-500 to-rose-600 text-white shadow">
                <Search className="h-3 w-3" />
              </span>
              <span className="text-[11px] font-black tabular-nums">
                {totalCases}
                <span className="ml-1.5 font-bold text-slate-300">Total Cases</span>
              </span>
            </span>
            <span className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.08] px-3 py-1.5 text-slate-200 backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-slate-300" />
              <span className="text-[10px] font-black tracking-wide uppercase">Pending</span>
            </span>
            <span className="flex items-center text-cyan-200/80" aria-hidden>
              <ChevronRight className="h-3.5 w-3.5 animate-pulse" strokeWidth={3.5} />
            </span>
            <span className="flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/15 px-3 py-1.5 text-amber-200 backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span className="text-[10px] font-black tracking-wide uppercase">Partly Done</span>
            </span>
            <span className="flex items-center text-cyan-200/80" aria-hidden>
              <ChevronRight className="h-3.5 w-3.5 animate-pulse" strokeWidth={3.5} />
            </span>
            <span className="flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 backdrop-blur">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
              </span>
              <span className="text-[10px] font-black tracking-wide text-emerald-200 uppercase">Reporting Done</span>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-2 py-1 backdrop-blur">
            <Barcode className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
            <input
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && searchAll(1, true)}
              placeholder="Pre Prnt BarCode"
              className="w-[120px] bg-transparent text-[11px] font-bold text-white outline-none placeholder:text-cyan-200/60"
            />
            <button
              type="button"
              onClick={() => searchAll(1, true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-cyan-500 px-2 py-1 text-[10px] font-black text-white transition hover:bg-cyan-400 active:scale-95"
            >
              <Search className="h-3 w-3" /> Search By BarCode
            </button>
          </div>
          <button
            type="button"
            onClick={handlePrint}
            disabled={rows.length === 0}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500/90 px-3.5 py-2 text-[11px] font-black text-white shadow transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" /> Report Print
          </button>
        </div>
      </div>

      {/* ROW 1: search filters */}
      <div className="rise-in shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-2 bg-gradient-to-r from-indigo-700 via-indigo-600 to-cyan-600 px-4 py-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white/15 text-white">
            <Filter className="h-3.5 w-3.5" />
          </span>
          <h2 className="text-[11px] font-black tracking-wider text-white uppercase">Search Filters</h2>
          <span className="ml-auto rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold text-slate-200 tabular-nums">
            {startDate} → {endDate}
          </span>
        </div>
        <div className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && searchAll(1, true)}
            placeholder="Patient Name"
            className={`${input} w-[130px]`}
          />
          <input
            value={caseNoSearch}
            onChange={(e) => setCaseNoSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && searchAll(1, true)}
            placeholder="Case No"
            className={`${input} w-[110px]`}
          />
          <ChipBox
            placeholder="Test..."
            chips={selTests}
            chipClass="bg-sky-100 text-sky-800"
            value={testText}
            onValue={(v) => {
              setTestText(v)
              if (v.trim().length < 2) setTestSugg([])
            }}
            suggestions={testSugg}
            onPick={(c) => {
              setSelTests((p) => [...p, c])
              setTestText('')
            }}
            onRemove={(id) => setSelTests((p) => p.filter((x) => x.id !== id))}
            onEnter={() => searchAll(1, true)}
          />
          <ChipBox
            placeholder="Doctor..."
            chips={selDocs}
            chipClass="bg-emerald-100 text-emerald-800"
            value={docText}
            onValue={setDocText}
            suggestions={docSugg}
            onPick={(c) => {
              setSelDocs((p) => [...p, c])
              setDocText('')
            }}
            onRemove={(id) => setSelDocs((p) => p.filter((x) => x.id !== id))}
            onEnter={() => searchAll(1, true)}
          />
          <ChipBox
            placeholder="Agent..."
            chips={selAgents}
            chipClass="bg-amber-100 text-amber-800"
            value={agentText}
            onValue={setAgentText}
            suggestions={agentSugg}
            onPick={(c) => {
              setSelAgents((p) => [...p, c])
              setAgentText('')
            }}
            onRemove={(id) => setSelAgents((p) => p.filter((x) => String(x.id) !== String(id)))}
            onEnter={() => searchAll(1, true)}
          />
          <ChipBox
            placeholder="SubDept..."
            chips={selSubs}
            chipClass="bg-violet-100 text-violet-800"
            value={subText}
            onValue={setSubText}
            suggestions={subSugg}
            onPick={(c) => {
              setSelSubs((p) => [...p, c])
              setSubText('')
            }}
            onRemove={(id) => setSelSubs((p) => p.filter((x) => x.id !== id))}
            onEnter={() => searchAll(1, true)}
          />
          <button type="button" onClick={() => searchAll(1, true)} disabled={loading} className={btnPrimary}>
            <Search className="h-3.5 w-3.5" /> {loading ? '…' : 'Search'}
          </button>
          <button type="button" onClick={clearAll} className={btnGhost}>
            <RotateCcw className="h-3.5 w-3.5" /> Clear
          </button>
          {rows.length > 0 && (
            <button type="button" onClick={handlePrint} className={btnSuccess}>
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            <label className="text-[11px] font-bold text-slate-600">Signatory</label>
            <select value={signatory} onChange={(e) => pickSignatory(e.target.value)} className={`${input} !w-[130px]`}>
              <option value="NONE">---</option>
              {signatories.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* ROW 2: status filter — segmented control */}
        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
          <span className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-400 uppercase">
            <CircleDot className="h-3.5 w-3.5" /> Status
          </span>
          <div className="flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-1 shadow-inner">
            {STATUS_OPTS.map((label, idx) => {
              const active = statusFilter === label
              const Icon = STATUS_ICONS[idx] ?? CircleDot
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStatusFilter(label)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-black whitespace-nowrap transition-all ${
                    active
                      ? 'bg-gradient-to-r from-indigo-600 to-cyan-500 text-white shadow-md shadow-indigo-500/30'
                      : 'text-slate-500 hover:bg-white hover:text-indigo-700 hover:shadow-sm'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {label}
                </button>
              )
            })}
          </div>
          <span className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-400 uppercase">
            <CalendarDays className="h-3.5 w-3.5" /> Date From
          </span>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={`${input} w-[135px]`} />
          <span className="text-slate-300">→</span>
          <span className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-400 uppercase">
            Date To
          </span>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={`${input} w-[135px]`} />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-black whitespace-nowrap text-red-600 ring-1 ring-inset ring-red-200 tabular-nums">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-500" />
            </span>
            Total Cases: {totalCases}
          </span>
          <span className="ml-auto hidden items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-black text-indigo-700 sm:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            {statusFilter}
          </span>
        </div>
        </div>
      </div>

      {error && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Main case grid — shows 7 rows, scrolls for the rest */}
      <section className="flex shrink-0 flex-col overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
        <div className="theme-scroll overflow-auto" style={{ maxHeight: 'calc(2.25rem + 7 * 2.25rem)' }}>
          <table className="w-full min-w-[1100px] border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-500 text-left text-[10px] font-black uppercase tracking-wider text-white">
                <th className="px-2.5 py-2.5 text-center">Action</th>
                <th className="px-2.5 py-2.5">Case No.</th>
                <th className="px-2.5 py-2.5">Slip No.</th>
                <th className="px-2.5 py-2.5">Date</th>
                <th className="px-2.5 py-2.5">Patient Name</th>
                <th className="px-2.5 py-2.5">Doctor Name</th>
                <th className="px-2.5 py-2.5 text-right">Bill Amount</th>
                <th className="px-2.5 py-2.5">Due Amount</th>
                <th className="px-2.5 py-2.5">Clear Date</th>
                <th className="px-2.5 py-2.5">Agent Id</th>
                <th className="px-2.5 py-2.5 text-center">Cancel</th>
                <th className="px-2.5 py-2.5">Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={12} className="px-3 py-10 text-center font-semibold text-slate-400">
                    Loading…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-3 py-10 text-center font-semibold text-slate-400">
                    No records found
                  </td>
                </tr>
              ) : (
                rows.map((item, i) => {
                  const active = formData?.CaseId === item.CaseId
                  const due = Number(item.Balance ?? 0)
                  return (
                    <tr
                      key={`${item.CaseId ?? i}-${i}`}
                      onClick={() => pickRow(item)}
                      className={`h-9 cursor-pointer border-b border-slate-100 transition ${
                        active ? 'bg-blue-50/80' : i % 2 ? 'bg-slate-50/40 hover:bg-blue-50/50' : 'hover:bg-blue-50/50'
                      }`}
                    >
                      <td className="px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
                        <span className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            title="Money Receipts"
                            onClick={() => void openMrPopup(item)}
                            className="rounded-lg bg-gradient-to-r from-sky-500 to-blue-600 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                          >
                            <Receipt className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title="New Money Receipt"
                            onClick={() =>
                              router.push(
                                `/MoneyReceipt?reffId=${encodeURIComponent(String(item.CaseId ?? ''))}&open=new`
                              )
                            }
                            className="rounded-lg bg-gradient-to-r from-cyan-500 to-teal-500 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                          >
                            <Banknote className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title="Case Entry"
                            onClick={() =>
                              router.push(`/CaseEntry?caseId=${encodeURIComponent(String(item.CaseId ?? ''))}`)
                            }
                            className="rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                          >
                            <PencilLine className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title="View Lab Tests"
                            onClick={() => pickRow(item)}
                            className="rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                          >
                            <FlaskConical className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title="Send WhatsApp"
                            onClick={() => handleWhatsApp(item)}
                            className="rounded-lg bg-gradient-to-r from-green-500 to-emerald-600 p-1.5 text-white shadow transition-all hover:brightness-110 active:scale-95"
                          >
                            <MessageCircle className="h-3 w-3" />
                          </button>
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 font-bold text-slate-800">{item.CaseNo ?? item.CaseId}</td>
                      <td className="px-2.5 py-1.5 text-slate-600">{String(item.SlipNo ?? '')}</td>
                      <td className="px-2.5 py-1.5 text-slate-600 tabular-nums">{shortDate(item.CaseDate)}</td>
                      <td className="px-2.5 py-1.5">
                        <span className="flex items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-sky-400 text-[10px] font-black text-white shadow">
                            {initialsOf(item.PatientName)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-slate-800">{item.PatientName}</span>
                            {item.Phone ? (
                              <span className="block font-mono text-[10px] text-slate-400">{item.Phone}</span>
                            ) : null}
                          </span>
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-600">{item.DoctorName ?? ''}</td>
                      <td className="px-2.5 py-1.5 text-right font-bold tabular-nums text-emerald-700">
                        ₹{money(Number(item.Total ?? 0))}
                      </td>
                      <td className="px-2.5 py-1.5">
                        {due > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-black text-red-700 ring-1 ring-inset ring-red-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                            ₹{due.toFixed(0)}
                          </span>
                        ) : String(item.clearedViaFB ?? '').trim() === '1' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-black text-sky-700 ring-1 ring-inset ring-sky-200">
                            <CheckCircle2 className="h-3 w-3" />
                            Cleared via Final Bill
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-700 ring-1 ring-inset ring-emerald-200">
                            <CheckCircle2 className="h-3 w-3" />
                            Cleared
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-600 tabular-nums">{shortDate(item.ClearingDate)}</td>
                      <td className="px-2.5 py-1.5 text-slate-600">{item.AgentName ?? ''}</td>
                      <td className="px-2.5 py-1.5 text-center">
                        <input type="checkbox" className="h-3.5 w-3.5 accent-red-600" title="Cancel" />
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-500 tabular-nums">{shortDate(item.Date)}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-2">
          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
            Page {pageNo} of {totalPages} · {totalCases} total
          </span>
          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value))
              setTimeout(() => searchAll(1, true), 50)
            }}
            className={`${input} !w-[70px]`}
            title="Rows per page"
          >
            {[10, 20, 50].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => goToPage(pageNo - 1)}
              disabled={pageNo <= 1}
              aria-label="Previous page"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {Array.from({ length: Math.min(totalPages, 7) }, (_, k) => {
              let p = k + 1
              if (totalPages > 7) {
                const start = Math.min(Math.max(1, pageNo - 3), totalPages - 6)
                p = start + k
              }
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => goToPage(p)}
                  aria-current={p === pageNo ? 'page' : undefined}
                  className={`min-w-8 rounded-lg px-2 py-1.5 text-xs font-bold ${
                    p === pageNo ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {p}
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => goToPage(pageNo + 1)}
              disabled={pageNo >= totalPages}
              aria-label="Next page"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Patient info panel — same fields as legacy */}
      <div className="grid shrink-0 grid-cols-2 gap-2 rounded-2xl border-0 bg-white px-4 py-2.5 shadow-sm md:grid-cols-7">
        {[
          { k: 'Patient Id', v: formData?.PatientId ?? '' },
          { k: 'Age', v: formData?.Age != null ? `${formData.Age}${formData.AgeType ?? ''}` : '' },
          { k: 'Sex', v: formData?.Sex ?? '' },
          { k: 'Bill No', v: formData?.BillId ?? '' },
          { k: 'Remarks', v: formData?.Remarks ?? '' },
          { k: 'Company', v: formData?.CompanyId != null ? String(formData.CompanyId) : '' },
          {
            k: 'Lab Name',
            v: labList.find((l) => String(l.LabId) === String(formData?.LabId ?? ''))?.Lab ?? '',
          },
        ].map((f) => (
          <div key={f.k}>
            <label className={flabel}>{f.k}</label>
            <input value={f.v} readOnly className={roInput} />
          </div>
        ))}
      </div>

      {/* Bottom split grids */}
      <div className="flex min-h-[190px] flex-1 gap-2">
        <section className="flex min-h-0 w-[75%] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="theme-scroll min-h-0 flex-1 overflow-auto">
            <table className="w-full min-w-[760px] border-collapse text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 text-left text-[10px] font-black uppercase tracking-wider text-white">
                  <th className="px-2.5 py-2">Test Name</th>
                  <th className="px-2.5 py-2">Report Date</th>
                  <th className="px-2.5 py-2">Delivered</th>
                  <th className="px-2.5 py-2">Printed</th>
                  <th className="px-2.5 py-2">PrePrntBarCode</th>
                  <th className="px-2.5 py-2">User</th>
                  <th className="px-2.5 py-2 text-center">Approval</th>
                  <th className="px-2.5 py-2">Profile</th>
                </tr>
              </thead>
              <tbody>
                {testsLoading ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center font-semibold text-slate-400">
                      Loading tests…
                    </td>
                  </tr>
                ) : tests.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-8 text-center">
                      <span className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                        <Inbox className="h-5 w-5" />
                      </span>
                      <p className="font-bold text-slate-500">No test details available.</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Click a case row above to load its tests.
                      </p>
                    </td>
                  </tr>
                ) : (
                  tests.map((t, i) => {
                      const isActive = activeTest?.TestId === t.TestId
                      return (
                    <tr
                      key={`${t.TestId ?? i}-${i}`}
                      className={`border-b border-slate-100 transition-colors ${
                        isActive
                          ? 'bg-emerald-50/80'
                          : i % 2
                            ? 'bg-slate-50/40 hover:bg-emerald-50/40'
                            : 'hover:bg-emerald-50/40'
                      }`}
                    >
                      <td className="px-2.5 py-1.5">
                        <button
                          type="button"
                          onClick={() => selectTest(t)}
                          title="Click to view test details"
                          className={`group inline-flex max-w-[260px] items-center gap-1.5 rounded-lg border px-2 py-1 font-bold transition-all hover:-translate-y-px hover:shadow-md ${
                            isActive
                              ? 'border-emerald-400 bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-md shadow-emerald-500/30'
                              : 'border-blue-200 bg-blue-50/60 text-blue-700 hover:border-blue-400 hover:bg-blue-600 hover:text-white hover:shadow-blue-500/30'
                          }`}
                        >
                          <Eye className="h-3 w-3 shrink-0" />
                          <span className="truncate">{t.TestName ?? `Test #${t.TestId}`}</span>
                          {t.DescFormat !== null && t.DescFormat !== undefined && (
                            <span
                              title={`DescFormat: ${String(t.DescFormat)}`}
                              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                                isActive
                                  ? 'bg-white/25 text-white'
                                  : 'bg-indigo-100 text-indigo-700 group-hover:bg-white/25 group-hover:text-white'
                              }`}
                            >
                              {String(t.DescFormat)}
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-600 tabular-nums">
                        {t.ReportDate ? (
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="h-3 w-3 text-slate-400" />
                            {shortDate(t.ReportDate)}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black text-slate-400">-</span>
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-600">
                        {t.Printed != null && String(t.Printed) !== '' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-black text-sky-700 ring-1 ring-inset ring-sky-200">
                            <Printer className="h-3 w-3" /> {String(t.Printed)}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5">
                        <span className="font-mono text-[11px] text-slate-600">
                          {t.PPBarCode != null ? String(t.PPBarCode) : t.PrePrntBarCode != null ? String(t.PrePrntBarCode) : '—'}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-600">
                        {t.PrintUser != null ? String(t.PrintUser) : t.ValueEntry != null ? String(t.ValueEntry) : '—'}
                      </td>
                      <td className="px-2.5 py-1.5 text-center">
                        {Number(t.Approve ?? 0) === 1 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-700 ring-1 ring-inset ring-emerald-200">
                            <CheckCircle2 className="h-3 w-3" /> Approved
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-black text-amber-600 ring-1 ring-inset ring-amber-200">
                            <Clock className="h-3 w-3" /> Pending
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-600">{t.Profile != null ? String(t.Profile) : '—'}</td>
                    </tr>
                      )
                    })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="flex min-h-0 w-[25%] flex-col overflow-hidden rounded-2xl border-0 bg-white shadow-sm">
          <div className="shrink-0 border-b border-slate-100 px-3 py-2">
            <label className={flabel}>Lab Sl.No.</label>
            <input value={labSlNo} onChange={(e) => setLabSlNo(e.target.value)} className={input} />
            <p className="mt-1 truncate text-[10px] font-bold text-blue-700">
              {activeTest ? activeTest.TestName ?? `Test #${activeTest.TestId}` : 'Select a test to load properties'}
            </p>
          </div>
          <div className="theme-scroll min-h-0 flex-1 overflow-auto">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-100 text-left text-[10px] font-black uppercase tracking-wider text-slate-600">
                  <th className="px-2 py-2">Test Property</th>
                  <th className="px-2 py-2">Value</th>
                  <th className="px-2 py-2">UOM</th>
                </tr>
              </thead>
              <tbody>
                {propLoading ? (
                  <tr>
                    <td colSpan={3} className="px-2 py-8 text-center font-semibold text-slate-400">
                      <Loader2 className="mr-1.5 inline h-3.5 w-3.5 animate-spin" /> Loading…
                    </td>
                  </tr>
                ) : props.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-2 py-8 text-center font-semibold text-slate-400">
                      No property found
                    </td>
                  </tr>
                ) : (
                  props.map((prop, i) => {
                    const entry = propVals[String(prop.TestPropertyId)]
                    const val = entry?.TestProVal ?? ''
                    const alert =
                      val === ''
                        ? false
                        : /abn|high|low|alarm/i.test(val) ||
                          /[<>]/.test(val) ||
                          String(entry?.Alart ?? '').trim() !== ''
                    const tip = [
                      entry?.BarCodeNo ? `Barcode: ${entry.BarCodeNo}` : '',
                      entry?.LISVal ? `LIS: ${entry.LISVal}` : '',
                      entry?.Alart ? `Alert: ${entry.Alart}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')
                    return (
                      <tr key={i} className={`border-b border-slate-100 ${i % 2 ? 'bg-slate-50/40' : ''}`}>
                        <td className="px-2 py-1.5 font-semibold text-slate-700">{prop.TestProperty ?? ''}</td>
                        <td
                          title={tip || undefined}
                          className={`px-2 py-1.5 font-bold tabular-nums ${alert ? 'text-red-600' : 'text-blue-700'}`}
                        >
                          {val}
                        </td>
                        <td className="px-2 py-1.5 text-slate-500">{prop.Uom ?? ''}</td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Format-specific test popup — legacy opens a different surface per DescFormat */}
      {testPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={closeTestPopup} />
          <div
          className={`relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-3xl bg-white shadow-2xl ${
            testPopup.kind === 'blood'
              ? 'max-w-[1230px]'
              : testPopup.kind === 'general'
                ? 'max-w-[868px]'
                : 'max-w-3xl'
          }`}
        >
            <div
              className={`relative flex shrink-0 items-center justify-between gap-3 overflow-hidden px-5 py-3.5 text-white ${
                testPopup.kind === 'general'
                  ? 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600'
                  : testPopup.kind === 'descriptive'
                    ? 'bg-gradient-to-r from-indigo-700 via-indigo-600 to-violet-600'
                    : 'bg-gradient-to-r from-rose-700 via-rose-600 to-orange-600'
              }`}
            >
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:26px_26px]" />
              </div>
              <div className="relative flex min-w-0 items-center gap-3">
                <CaseBarcode value={String(formData?.CaseNo ?? formData?.CaseId ?? '')} label="CASE" />
                <div className="min-w-0">
                  <h3 className="flex min-w-0 flex-wrap items-center gap-2 truncate text-sm font-black">
                    <span className="truncate">{testPopup.test.TestName ?? ''}</span>
                    <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-black tracking-wider uppercase backdrop-blur">
                      {testPopup.kind === 'general'
                        ? 'General · Format 0'
                        : testPopup.kind === 'descriptive'
                          ? 'Descriptive · Format 1'
                          : 'Blood · Format 2'}
                    </span>
                    {Number(testPopup.test.Approve ?? 0) === 1 && (
                      <span className="shrink-0 rounded-full bg-emerald-400/90 px-2 py-0.5 text-[10px] font-black tracking-wider text-emerald-950 uppercase">
                        Approved
                      </span>
                    )}
                  </h3>
                  <p className="truncate text-[11px] text-white/85 tabular-nums">
                    {formData?.PatientName ?? ''} · {formData?.CaseNo ?? formData?.CaseId ?? ''}
                    {testPopup.test.ReportDate ? ` · Reported ${shortDate(testPopup.test.ReportDate)}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeTestPopup}
                aria-label="Close"
                className="relative shrink-0 rounded-lg p-1.5 hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="theme-scroll min-h-0 flex-1 overflow-y-auto p-4">
              {/* basic info — same as legacy */}
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {[
                  { k: 'Case No.', v: String(formData?.CaseNo ?? formData?.CaseId ?? '') },
                  { k: 'Patient Id', v: String(formData?.PatientId ?? '') },
                  { k: 'Patient Name', v: String(formData?.PatientName ?? '') },
                  { k: 'Test', v: String(testPopup.test.TestName ?? '') },
                ].map((f) => (
                  <div key={f.k}>
                    <label className={flabel}>{f.k}</label>
                    <input value={f.v} readOnly className={roInput} />
                  </div>
                ))}
              </div>

              {testPopup.kind === 'general' && (
                <>
                  {/* case header + barcode — legacy drawer top row */}
                  <div className="mt-3 grid grid-cols-2 items-end gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
                    <div>
                      <label className={flabel}>Case No.</label>
                      <input value={String(formData?.CaseNo ?? formData?.CaseId ?? '')} readOnly className={roInput} />
                    </div>
                    <div>
                      <label className={flabel}>Patient Id</label>
                      <input value={String(formData?.PatientId ?? '')} readOnly className={roInput} />
                    </div>
                    <div>
                      <label className={flabel}>Patient Name</label>
                      <input value={String(formData?.PatientName ?? '')} readOnly className={roInput} />
                    </div>
                    <div className="justify-self-end rounded-xl border border-slate-200 bg-white px-2 py-1">
                      <CaseBarcode value={String(formData?.CaseNo ?? formData?.CaseId ?? '')} />
                    </div>
                  </div>
                  <div className="mt-3 flex max-w-[260px] flex-col gap-1">
                    <label className={flabel}>Pathologist</label>
                    <select value={popupPatho} onChange={(e) => setPopupPatho(e.target.value)} className={input}>
                      <option value="NONE">Select</option>
                      {signatories.map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  {/* same-format tests table — legacy GeneralTestDrawer test list */}
                  <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-sky-100 text-left text-[10px] font-black uppercase tracking-wider text-sky-900">
                          <th className="px-2.5 py-2 text-center">Print</th>
                          <th className="px-2.5 py-2">Test Name</th>
                          <th className="px-2.5 py-2">Report Date</th>
                          <th className="px-2.5 py-2">Test Detail</th>
                          <th className="px-2.5 py-2">Special Remarks</th>
                          <th className="px-2.5 py-2">Value</th>
                          <th className="px-2.5 py-2">Report Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sameFormat.map((s, i) => {
                          const isActive = s.TestId === testPopup.test.TestId
                          const checked = s.TestId != null && printSel.includes(Number(s.TestId))
                          return (
                            <tr
                              key={`${s.TestId ?? i}-${i}`}
                              onClick={() => void switchPopupTest(s)}
                              className={`cursor-pointer border-t border-slate-100 transition-colors ${
                                isActive ? 'bg-amber-100/70 hover:bg-amber-100' : 'hover:bg-emerald-50/60'
                              }`}
                            >
                              <td className="px-2.5 py-1.5 text-center" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    if (s.TestId == null) return
                                    const id = Number(s.TestId)
                                    setPrintSel((prev) =>
                                      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                                    )
                                  }}
                                  className="h-3.5 w-3.5 accent-emerald-600"
                                  title="Include in print"
                                />
                              </td>
                              <td className="px-2.5 py-1.5 font-bold text-slate-800">
                                {s.TestName ?? `Test #${s.TestId}`}
                              </td>
                              <td className="px-2.5 py-1.5 text-slate-500 tabular-nums">{shortDate(s.ReportDate)}</td>
                              <td className="px-2.5 py-1.5">
                                <span className="inline-block rounded-lg bg-red-500 px-2 py-1 text-[10px] font-black text-white">
                                  Click Here Before Entry
                                </span>
                              </td>
                              <td className="px-2.5 py-1.5" />
                              <td className="px-2.5 py-1.5" />
                              <td className="px-2.5 py-1.5" />
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                  {/* bulk result grid — ALL format-0 tests, editable at once */}
                  <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-gradient-to-r from-emerald-600 to-teal-600 text-left text-[10px] font-black uppercase tracking-wider text-white">
                          <th className="px-2.5 py-2">Test Property</th>
                          <th className="px-2.5 py-2">Value</th>
                          <th className="px-2.5 py-2">UOM</th>
                          <th className="px-2.5 py-2">LIS Val</th>
                          <th className="px-2.5 py-2 text-center">action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bulkLoading || propLoading ? (
                          <tr>
                            <td colSpan={5} className="px-2 py-8 text-center text-slate-400">
                              <Loader2 className="mr-1.5 inline h-3.5 w-3.5 animate-spin" /> Loading all tests…
                            </td>
                          </tr>
                        ) : Object.keys(allProps).length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-2 py-8 text-center font-semibold text-slate-400">
                              No property found
                            </td>
                          </tr>
                        ) : (
                          Object.values(allProps).flatMap((entry) => {
                            const tid = Number(entry.test.TestId)
                            const head = (
                              <tr key={`h-${tid}`}>
                                <td colSpan={5} className="border-t border-emerald-100 bg-emerald-50/70 px-2.5 py-1.5">
                                  <span className="font-black text-emerald-800">
                                    {entry.test.TestName ?? `Test #${tid}`}
                                  </span>
                                  {entry.test.ReportDate && (
                                    <span className="ml-2 text-[10px] font-bold text-emerald-600 tabular-nums">
                                      Reported {shortDate(entry.test.ReportDate)}
                                    </span>
                                  )}
                                  <span className="ml-2 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-black text-white tabular-nums">
                                    {entry.props.length} propert{entry.props.length === 1 ? 'y' : 'ies'}
                                  </span>
                                </td>
                              </tr>
                            )
                            if (entry.props.length === 0) {
                              return [
                                head,
                                <tr key={`e-${tid}`}>
                                  <td colSpan={5} className="px-2.5 py-2 text-center text-[11px] font-semibold text-slate-400">
                                    No properties defined for this test
                                  </td>
                                </tr>,
                              ]
                            }
                            return [
                              head,
                              ...entry.props.map((prop, i) => {
                                const key = `${tid}:${prop.TestPropertyId}`
                                const e = editVals[key] ?? { value: '', barcode: '', lis: '', alert: '' }
                                const set = (k: 'value' | 'lis') => (ev: React.ChangeEvent<HTMLInputElement>) =>
                                  setEditVals((prev) => ({ ...prev, [key]: { ...e, [k]: ev.target.value } }))
                                return (
                                  <tr key={`${key}-${i}`} className={`border-t border-slate-100 ${i % 2 ? 'bg-slate-50/40' : ''}`}>
                                    <td className="px-2.5 py-1.5">
                                      <div className="font-semibold text-slate-700">{prop.TestProperty ?? ''}</div>
                                      {[
                                        prop.ComMin || prop.ComMax
                                          ? `${prop.ComMin ?? ''} - ${prop.ComMax ?? ''}`
                                          : '',
                                      ]
                                        .filter(Boolean)
                                        .map((rr) => (
                                          <div key={rr} className="text-[10px] font-semibold text-slate-400 tabular-nums">
                                            Ref: {rr}
                                          </div>
                                        ))}
                                    </td>
                                    <td className="px-2.5 py-1.5">
                                      <input
                                        value={e.value}
                                        onChange={set('value')}
                                        placeholder="Enter result"
                                        className="h-8 w-full min-w-[150px] rounded-lg border border-sky-200 bg-white px-2 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                                      />
                                    </td>
                                    <td className="px-2.5 py-1.5 font-semibold text-slate-500">{prop.Uom ?? ''}</td>
                                    <td className="px-2.5 py-1.5">
                                      <input
                                        value={e.lis}
                                        onChange={set('lis')}
                                        placeholder="—"
                                        className="h-8 w-full min-w-[150px] rounded-lg border border-emerald-200 bg-white px-2 font-mono text-[11px] text-slate-600 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                                      />
                                    </td>
                                    <td className="px-2.5 py-1.5 text-center">
                                      <button
                                        type="button"
                                        onClick={() => void saveOneResult(tid, prop)}
                                        disabled={savingResults || propLoading}
                                        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-black whitespace-nowrap text-white shadow-sm transition-all hover:bg-emerald-600 active:scale-95 disabled:opacity-50"
                                      >
                                        Edit & Save
                                      </button>
                                    </td>
                                  </tr>
                                )
                              }),
                            ]
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                  {saveNote && (
                    <p className={`mt-2 text-xs font-bold ${saveNote.ok ? 'text-emerald-600' : 'text-red-600'}`}>
                      {saveNote.text}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void printGeneralResults()}
                      disabled={printingSheet || propLoading}
                      className={`${btnBase} border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-100 disabled:opacity-50`}
                    >
                      {printingSheet ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Printer className="h-3.5 w-3.5" />
                      )}
                      {printingSheet ? 'Printing…' : 'Print'}
                    </button>
                    <div className="ml-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-right shadow-sm">
                      <p className="mb-2 text-[11px] font-bold text-red-600">
                        ⚠️ Always Use This for First Time Entry
                      </p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => void saveGeneralResults()}
                          disabled={savingResults || propLoading}
                          className={`${btnBase} bg-blue-600 text-white shadow-blue-600/25 hover:bg-blue-700 disabled:opacity-50`}
                        >
                          {savingResults ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          {savingResults ? 'Saving…' : '💾 Save All'}
                        </button>
                        <button type="button" onClick={closeTestPopup} className={btnGhost}>
                          Close
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {testPopup.kind === 'descriptive' && (
                <>
                  <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 text-xs leading-relaxed text-indigo-900">
                    <p className="font-black">Descriptive report opens in Google Docs</p>
                    <p className="mt-0.5 font-semibold text-indigo-700">
                      The document is created with the patient header (name, ID, age/sex, phone,
                      case no, date, doctor) on top of the test format — edit it in Google Docs,
                      then sync the changes back here.
                    </p>
                  </div>
                  {/* patient header preview — what the Google Doc carries on top */}
                  <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-gradient-to-r from-indigo-600 to-violet-600 text-left text-[10px] font-black uppercase tracking-wider text-white">
                          <th className="px-2.5 py-2" colSpan={4}>Patient header (sent to Google Doc)</th>
                        </tr>
                      </thead>
                      <tbody className="text-slate-700">
                        <tr className="border-t border-slate-100">
                          <td className="px-2.5 py-1.5 font-black text-indigo-700">Patient</td>
                          <td className="px-2.5 py-1.5 font-bold">{formData?.PatientName ?? '—'}</td>
                          <td className="px-2.5 py-1.5 font-black text-indigo-700">Patient ID</td>
                          <td className="px-2.5 py-1.5 font-semibold">{formData?.PatientId ?? '—'}</td>
                        </tr>
                        <tr className="border-t border-slate-100 bg-slate-50/40">
                          <td className="px-2.5 py-1.5 font-black text-indigo-700">Age / Sex</td>
                          <td className="px-2.5 py-1.5 font-semibold tabular-nums">
                            {(formData?.Age ?? '—') as string} / {formData?.Sex ?? '—'}
                          </td>
                          <td className="px-2.5 py-1.5 font-black text-indigo-700">Phone</td>
                          <td className="px-2.5 py-1.5 font-mono text-[11px]">{formData?.MobileNo ?? formData?.Phone ?? '—'}</td>
                        </tr>
                        <tr className="border-t border-slate-100">
                          <td className="px-2.5 py-1.5 font-black text-indigo-700">Case No</td>
                          <td className="px-2.5 py-1.5 font-semibold">{formData?.CaseNo ?? formData?.CaseId ?? '—'}</td>
                          <td className="px-2.5 py-1.5 font-black text-indigo-700">Test</td>
                          <td className="px-2.5 py-1.5 font-bold">{testPopup.test.TestName ?? '—'}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="text-[11px] font-bold text-slate-600">Pathologist</label>
                    <select value={popupPatho} onChange={(e) => setPopupPatho(e.target.value)} className={`${input} !w-[200px]`}>
                      <option value="NONE">---</option>
                      {signatories.map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    {descId && (
                      <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-[10px] font-black text-indigo-700 tabular-nums">
                        Report #{descId}
                        {descUpdatedAt ? ` · saved ${shortDate(descUpdatedAt)}` : ''}
                        {descDocId ? ' · Google Doc linked' : ''}
                      </span>
                    )}
                    {descLoading && (
                      <span className="text-[11px] font-bold text-slate-400">
                        <Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" /> Checking saved report…
                      </span>
                    )}
                  </div>
                  {descNote && (
                    <p className={`mt-2 text-xs font-bold ${descNote.ok ? 'text-emerald-600' : 'text-red-600'}`}>
                      {descNote.text}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => void openDescriptiveDoc()}
                      disabled={gdocBusy !== null || descLoading}
                      className={`${btnBase} bg-gradient-to-b from-indigo-500 to-violet-600 text-white shadow-indigo-600/25 hover:brightness-110 disabled:opacity-50`}
                    >
                      {gdocBusy === 'open' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileText className="h-3.5 w-3.5" />
                      )}
                      {gdocBusy === 'open' ? 'Opening…' : descDocId ? 'Open in Google Docs' : 'Create & Open in Google Docs'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void syncDescriptiveDoc()}
                      disabled={gdocBusy !== null || descLoading || !descDocId}
                      title={!descDocId ? 'Open the document first' : 'Pull Google Docs edits back into the report'}
                      className={`${btnBase} bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-emerald-600/25 hover:brightness-110 disabled:opacity-50`}
                    >
                      {gdocBusy === 'sync' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      {gdocBusy === 'sync' ? 'Syncing…' : 'Sync from Google'}
                    </button>
                    <button type="button" onClick={closeTestPopup} className={btnGhost}>
                      Close
                    </button>
                  </div>
                </>
              )}

              {testPopup.kind === 'blood' && (
                <>
                  {bloodRows.length > 1 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase">
                        Reports:
                      </span>
                      {bloodRows.map((b, i) => {
                        const id = String(b.BloodId ?? '')
                        const isActive = bloodEditId === id
                        return (
                          <button
                            key={id || i}
                            type="button"
                            onClick={() => {
                              setBloodEditId(id || null)
                              setBloodNote(null)
                            }}
                            title={shortDate(b.ReportDt)}
                            className={`rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-bold transition-all ${
                              isActive
                                ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                                : 'border border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50'
                            }`}
                          >
                            {id || `#${i + 1}`}
                          </button>
                        )
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          setBloodEditId(null)
                          setBloodNote(null)
                        }}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-black transition-all ${
                          bloodEditId === null
                            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                            : 'border border-dashed border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        + New
                      </button>
                    </div>
                  )}
                  {bloodNote && (
                    <p className={`mt-2 text-xs font-bold ${bloodNote.ok ? 'text-emerald-600' : 'text-red-600'}`}>
                      {bloodNote.text}
                    </p>
                  )}
                  {bloodLoading ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-8 text-center text-xs font-semibold text-slate-400">
                      <Loader2 className="mr-1.5 inline h-3.5 w-3.5 animate-spin" /> Loading blood report…
                    </div>
                  ) : (
                    <div className="mt-3">
                      <BloodReportForm
                        key={bloodEditId ?? 'new'}
                        caseNo={String(formData?.CaseNo ?? formData?.CaseId ?? '')}
                        patientName={String(formData?.PatientName ?? '')}
                        initial={
                          (bloodRows.find((b) => String(b.BloodId ?? '') === bloodEditId) ?? null) as Record<string, unknown> | null
                        }
                        signatories={signatories}
                        users={bloodUsers}
                        saving={bloodSaving}
                        statusText={
                          bloodLoading
                            ? 'Checking for an existing blood report…'
                            : bloodEditId
                              ? null
                              : 'No blood report on file for this case yet — fill the form to create one.'
                        }
                        onSave={(payload) => void saveBlood(payload)}
                        onExit={closeTestPopup}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Money Receipts popup */}
      {mrCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={closeMrPopup} />
          <div className="relative flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-3 text-white">
              <Receipt className="h-4 w-4" />
              <h3 className="text-sm font-black uppercase tracking-wide">Money Receipts</h3>
              <span className="ml-2 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-black">
                {mrCase.caseId}{mrCase.patientName ? ` · ${mrCase.patientName}` : ''}
              </span>
              <button
                type="button"
                onClick={closeMrPopup}
                aria-label="Close"
                className="ml-auto rounded-lg bg-white/15 p-1.5 transition hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="theme-scroll min-h-0 flex-1 overflow-auto">
              {mrEdit ? (
                <div className="p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-sm font-black uppercase tracking-wide text-slate-700">
                      Edit Receipt {mrEdit.ReceiptNo || mrEdit.ReceiptId}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setMrEdit(null)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-500 transition hover:bg-slate-50"
                    >
                      ← Back
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                    <div>
                      <label className={flabel}>Receipt Date</label>
                      <input type="date" className={`${input} !w-full`} value={mrEdit.ReceiptDate ?? ''}
                        onChange={(e) => setMrEditField('ReceiptDate', e.target.value)} />
                    </div>
                    <div>
                      <label className={flabel}>Time</label>
                      <input className={`${input} !w-full`} value={mrEdit.ReceiptTime ?? ''}
                        onChange={(e) => setMrEditField('ReceiptTime', e.target.value)} />
                    </div>
                    <div>
                      <label className={flabel}>Bill Amount</label>
                      <input type="number" className={`${input} !w-full`} value={mrEdit.BillAmount ?? ''}
                        onChange={(e) => setMrEditField('BillAmount', e.target.value)} />
                    </div>
                    <div>
                      <label className={flabel}>Amount Paid</label>
                      <input type="number" className={`${input} !w-full`} value={mrEdit.Amount ?? ''}
                        onChange={(e) => setMrEditField('Amount', e.target.value)} />
                    </div>
                    <div>
                      <label className={flabel}>Discount</label>
                      <input type="number" className={`${input} !w-full`} value={mrEdit.DiscAmt ?? ''}
                        onChange={(e) => setMrEditField('DiscAmt', e.target.value)} />
                    </div>
                    <div>
                      <label className={flabel}>Balance</label>
                      <input type="number" className={`${input} !w-full`} value={mrEdit.CBalAmt ?? mrEdit.BalanceAmt ?? ''}
                        onChange={(e) => setMrEditField('CBalAmt', e.target.value)} />
                    </div>
                    <div>
                      <label className={flabel}>Bank Name</label>
                      <input className={`${input} !w-full`} value={mrEdit.BankName ?? ''}
                        onChange={(e) => setMrEditField('BankName', e.target.value)} />
                    </div>
                    <div>
                      <label className={flabel}>Cheque No</label>
                      <input className={`${input} !w-full`} value={mrEdit.ChequeNo ?? ''}
                        onChange={(e) => setMrEditField('ChequeNo', e.target.value)} />
                    </div>
                    <div>
                      <label className={flabel}>Narration</label>
                      <input className={`${input} !w-full`} value={mrEdit.Narration ?? ''}
                        onChange={(e) => setMrEditField('Narration', e.target.value)} />
                    </div>
                    <div className="col-span-2">
                      <label className={flabel}>Remarks</label>
                      <textarea className={`${input} !w-full`} rows={2} value={mrEdit.Remarks ?? ''}
                        onChange={(e) => setMrEditField('Remarks', e.target.value)} />
                    </div>
                  </div>
                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setMrEdit(null)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void saveMrEdit()}
                      disabled={mrBusy}
                      className="rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-500 px-4 py-1.5 text-xs font-black text-white transition hover:brightness-110 disabled:opacity-50"
                    >
                      {mrBusy ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </div>
              ) : mrView ? (
                <div className="p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-sm font-black uppercase tracking-wide text-slate-700">Full Receipt</h4>
                    <button
                      type="button"
                      onClick={() => setMrView(null)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-500 transition hover:bg-slate-50"
                    >
                      ← Back
                    </button>
                  </div>
                  {mrView.__loading ? (
                    <div className="flex items-center justify-center gap-2 py-8 text-sm font-semibold text-slate-400">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                    </div>
                  ) : mrView.__error ? (
                    <div className="py-8 text-center text-sm font-semibold text-rose-600">{String(mrView.__error ?? '')}</div>
                  ) : (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs md:grid-cols-3">
                      {(
                        [
                          ['Receipt No', mrView.ReceiptNo ?? mrView.ReceiptId],
                          ['Receipt Id', mrView.ReceiptId],
                          ['Case No', mrView.ReffId],
                          ['Date', `${shortDate(mrView.ReceiptDate)} ${mrView.ReceiptTime ?? ''}`.trim()],
                          ['Patient', mrView.PatientName],
                          ['Phone', mrView.Phone],
                          ['Bill Amount', money(Number(mrView.BillAmount ?? 0))],
                          ['Gross Amt', money(Number(mrView.GrossAmt ?? mrView.BillAmount ?? 0))],
                          ['Amount Paid', money(Number(mrView.Amount ?? 0))],
                          ['Discount', money(Number(mrView.DiscAmt ?? 0))],
                          ['Balance', money(Number(mrView.CBalAmt ?? mrView.Balance ?? 0))],
                          ['Method', fmtMrMethods(mrView.paymentMethods)],
                          ['Bank / Chq', [mrView.BankName, mrView.ChequeNo].filter(Boolean).join(' / ')],
                          ['Narration', mrView.Narration],
                          ['Remarks', mrView.Remarks],
                          ['User Id', mrView.UserId],
                        ] as Array<[string, unknown]>
                      )
                        .filter(([, v]) => v !== null && v !== undefined && v !== '')
                        .map(([k, v]) => (
                          <div key={k}>
                            <div className={flabel}>{k}</div>
                            <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                              {String(v)}
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              ) : mrLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm font-semibold text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading receipts…
                </div>
              ) : mrRows.length === 0 ? (
                <div className="py-10 text-center text-sm font-semibold text-slate-400">
                  No money receipts found for this case.
                </div>
              ) : (
                <table className="w-full min-w-[680px] border-collapse text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-gradient-to-r from-indigo-700 via-indigo-600 to-cyan-600 text-left text-[10px] font-black uppercase tracking-wider text-white">
                      <th className="px-2 py-2 text-center">Actions</th>
                      <th className="px-3 py-2">Receipt No</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Time</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2 text-right">Disc</th>
                      <th className="px-3 py-2 text-right">Balance</th>
                      <th className="px-3 py-2">Method</th>
                      <th className="px-3 py-2">Bank / Chq</th>
                      <th className="px-3 py-2">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mrRows.map((r, i) => (
                      <tr key={`${r.ReceiptId ?? i}-${i}`} className={`border-b border-slate-100 ${i % 2 ? 'bg-slate-50/40' : ''}`}>
                        <td className="px-2 py-1.5">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              title="View full receipt"
                              onClick={() => void openMrView(String(r.ReceiptId ?? ''))}
                              className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 transition hover:border-indigo-300 hover:text-indigo-600"
                            >
                              <Eye className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Edit receipt"
                              onClick={() => openMrEdit(r)}
                              className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 transition hover:border-amber-300 hover:text-amber-600"
                            >
                              <PencilLine className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Print receipt"
                              onClick={() => void printMr(r)}
                              className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 transition hover:border-emerald-300 hover:text-emerald-600"
                            >
                              <Printer className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-1.5 font-semibold text-slate-700">{r.ReceiptNo || r.ReceiptId || '-'}</td>
                        <td className="px-3 py-1.5 text-slate-600 tabular-nums">{shortDate(r.ReceiptDate)}</td>
                        <td className="px-3 py-1.5 text-slate-600">{r.ReceiptTime || '-'}</td>
                        <td className="px-3 py-1.5 text-right font-bold text-emerald-700 tabular-nums">{money(Number(r.Amount ?? 0))}</td>
                        <td className="px-3 py-1.5 text-right text-slate-600 tabular-nums">{money(Number(r.DiscAmt ?? 0))}</td>
                        <td className="px-3 py-1.5 text-right text-slate-600 tabular-nums">{money(Number(r.CBalAmt ?? r.BalanceAmt ?? 0))}</td>
                        <td className="px-3 py-1.5 text-slate-600">{fmtMrMethods(r.paymentMethods)}</td>
                        <td className="px-3 py-1.5 text-slate-600">
                          {r.BankName ? `${r.BankName}${r.ChequeNo ? ` / ${r.ChequeNo}` : ''}` : r.ChequeNo || '-'}
                        </td>
                        <td className="max-w-[160px] truncate px-3 py-1.5 text-slate-500" title={r.Remarks ?? ''}>
                          {r.Remarks || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-2.5">
              <span className="text-[11px] font-bold text-slate-600 tabular-nums">
                Total Paid: <span className="text-emerald-700">{money(mrRows.reduce((s, r) => s + Number(r.Amount ?? 0), 0))}</span>
              </span>
              <button
                type="button"
                onClick={closeMrPopup}
                className="ml-auto rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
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
