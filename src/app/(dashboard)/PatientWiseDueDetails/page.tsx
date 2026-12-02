'use client'

/**
 * IPD patient-wise due report - `/PatientWiseDueDetails`.
 *
 * Port of `FRONTEND/src/pages/PatientWiseDueDetails.jsx`: five censuses of the
 * selected date window (currently in bed, admissions, discharges, final bills,
 * discharged-without-final-bill), per-patient running bill breakdown, editable
 * pharmacy due (saved per admission/day), department chips + bed map, CSV
 * export and an A4 print sheet.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BedDouble,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  Phone,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Stethoscope,
  UserRound,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { swalError } from '@/lib/swal'

type Breakdown = {
  bedCharges?: number
  bedDays?: number
  othersCharges?: number
  otCharges?: number
  doctorCharges?: number
  diagnosticCharges?: number
  medicineCharges?: number
  serviceCharges?: number
  serviceChargePct?: number
  gstAmount?: number
  packageCharges?: number
  grossBill?: number
  lessAdvance?: number
  netPayable?: number
  finalBill?: {
    billNo?: string
    billDate?: string
    approval?: number
    discount?: number
    reciptAmt?: number
    patientPartyAmt?: number
  } | null
}

type DueRow = {
  admitionId: string
  admitionNo?: string
  dueDate?: string
  patientName: string
  patientNameWithWard?: string
  phoneNo?: string
  age?: number | string
  ageType?: string
  sex?: string
  currentBedId?: number
  currentBedName?: string
  currentDepartmentId?: number
  currentDepartmentName?: string
  underCareDoctor?: string
  type?: string
  status?: string
  daysStayed?: number
  hospitalDue?: string
  calculatedHospitalDue?: number
  pharmacyDue?: string | number
  totalAdvance?: number
  grossBill?: number
  isPackage?: boolean
  admitionDate?: string
  admitionTime?: string
  isSaved?: boolean
  dischargeInfo?: { disCerDate?: string; disCerNo?: string; disCerTime?: string; discType?: string } | null
  billBreakdown?: Breakdown
}

type SectionKey =
  | 'currentInBed'
  | 'admissionsInPeriod'
  | 'dischargedInPeriod'
  | 'finalBilledInPeriod'
  | 'dischargedPendingBill'

type Sections = Record<SectionKey, DueRow[]>

type Summary = Record<string, number>

type Payload = {
  success: boolean
  message?: string
  time?: string
  serviceChargePct?: number
  summary: Summary
  departmentBreakdown: Array<{
    departmentName: string
    departmentId?: number
    patientCount: number
    totalHospitalDue: number
    totalPharmacyDue: number
    beds: Array<{
      bedName?: string
      admitionNo?: string
      patientName?: string
      type?: string
      netPayable?: number
    }>
  }>
  sections: Sections
  data: DueRow[]
}

const TABS: Array<{ key: SectionKey; label: string }> = [
  { key: 'currentInBed', label: 'Current In-Bed' },
  { key: 'admissionsInPeriod', label: 'Admissions in Period' },
  { key: 'dischargedInPeriod', label: 'Discharged in Period' },
  { key: 'finalBilledInPeriod', label: 'Final Billed in Period' },
  { key: 'dischargedPendingBill', label: 'Discharged - Bill Pending' },
]

const EMPTY_SECTIONS: Sections = {
  currentInBed: [],
  admissionsInPeriod: [],
  dischargedInPeriod: [],
  finalBilledInPeriod: [],
  dischargedPendingBill: [],
}

const todayISO = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

const money = (v: unknown) =>
  `₹${Number(v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const parseAmount = (v: unknown): number => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  if (!v) return 0
  const m = String(v).replace(/,/g, '').match(/[-+]?[0-9]*\.?[0-9]+/)
  return m ? Number(m[0]) || 0 : 0
}

const fmtDate = (v: unknown) => {
  if (!v) return '—'
  const s = String(v).slice(0, 10)
  const d = new Date(`${s}T00:00:00`)
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

const statusChip = (status?: string) => {
  if (status === 'FINAL_BILLED') return 'bg-violet-100 text-violet-700 ring-violet-200'
  if (status === 'DISCHARGED_BILL_PENDING') return 'bg-amber-100 text-amber-700 ring-amber-200'
  return 'bg-sky-100 text-sky-700 ring-sky-200'
}
const statusLabel = (status?: string) => {
  if (status === 'FINAL_BILLED') return 'Final billed'
  if (status === 'DISCHARGED_BILL_PENDING') return 'Discharged · bill pending'
  return 'In bed'
}

const DEPT_THEMES = [
  {
    top: 'from-sky-500 to-blue-600',
    card: 'from-sky-50 to-blue-50/70 border-sky-200/70 hover:border-sky-300',
    icon: 'from-sky-500 to-blue-600',
    name: 'text-sky-950',
    due: 'text-sky-700',
    count: 'bg-sky-500',
    sub: 'text-sky-600/70',
  },
  {
    top: 'from-emerald-500 to-teal-600',
    card: 'from-emerald-50 to-teal-50/70 border-emerald-200/70 hover:border-emerald-300',
    icon: 'from-emerald-500 to-teal-600',
    name: 'text-emerald-950',
    due: 'text-emerald-700',
    count: 'bg-emerald-500',
    sub: 'text-emerald-600/70',
  },
  {
    top: 'from-violet-500 to-purple-600',
    card: 'from-violet-50 to-purple-50/70 border-violet-200/70 hover:border-violet-300',
    icon: 'from-violet-500 to-purple-600',
    name: 'text-violet-950',
    due: 'text-violet-700',
    count: 'bg-violet-500',
    sub: 'text-violet-600/70',
  },
  {
    top: 'from-amber-500 to-orange-600',
    card: 'from-amber-50 to-orange-50/70 border-amber-200/70 hover:border-amber-300',
    icon: 'from-amber-500 to-orange-600',
    name: 'text-amber-950',
    due: 'text-amber-700',
    count: 'bg-amber-500',
    sub: 'text-amber-600/70',
  },
  {
    top: 'from-rose-500 to-pink-600',
    card: 'from-rose-50 to-pink-50/70 border-rose-200/70 hover:border-rose-300',
    icon: 'from-rose-500 to-pink-600',
    name: 'text-rose-950',
    due: 'text-rose-700',
    count: 'bg-rose-500',
    sub: 'text-rose-600/70',
  },
  {
    top: 'from-cyan-500 to-sky-600',
    card: 'from-cyan-50 to-sky-50/70 border-cyan-200/70 hover:border-cyan-300',
    icon: 'from-cyan-500 to-sky-600',
    name: 'text-cyan-950',
    due: 'text-cyan-700',
    count: 'bg-cyan-500',
    sub: 'text-cyan-600/70',
  },
  {
    top: 'from-indigo-500 to-blue-700',
    card: 'from-indigo-50 to-blue-50/70 border-indigo-200/70 hover:border-indigo-300',
    icon: 'from-indigo-500 to-blue-700',
    name: 'text-indigo-950',
    due: 'text-indigo-700',
    count: 'bg-indigo-500',
    sub: 'text-indigo-600/70',
  },
  {
    top: 'from-fuchsia-500 to-pink-600',
    card: 'from-fuchsia-50 to-pink-50/70 border-fuchsia-200/70 hover:border-fuchsia-300',
    icon: 'from-fuchsia-500 to-pink-600',
    name: 'text-fuchsia-950',
    due: 'text-fuchsia-700',
    count: 'bg-fuchsia-500',
    sub: 'text-fuchsia-600/70',
  },
]

export default function PatientWiseDueDetailsPage() {
  const [dateFrom, setDateFrom] = useState(todayISO())
  const [dateTo, setDateTo] = useState(todayISO())
  const [activeTab, setActiveTab] = useState<SectionKey>('currentInBed')
  const [selectedDept, setSelectedDept] = useState('ALL')
  const [selectedType, setSelectedType] = useState('ALL')
  const [search, setSearch] = useState('')
  const [showBedMap, setShowBedMap] = useState(false)

  const [sections, setSections] = useState<Sections>(EMPTY_SECTIONS)
  const [summary, setSummary] = useState<Summary>({})
  const [departments, setDepartments] = useState<Payload['departmentBreakdown']>([])
  const [servicePct, setServicePct] = useState(0)
  const [reportTime, setReportTime] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [edits, setEdits] = useState<Record<string, string>>({})
  const [cellState, setCellState] = useState<Record<string, 'saving' | 'saved' | 'error'>>({})
  const [breakdown, setBreakdown] = useState<DueRow | null>(null)
  const [detail, setDetail] = useState<DueRow | null>(null)
  const [printOrientation, setPrintOrientation] = useState<'landscape' | 'portrait'>('landscape')

  const load = useCallback(
    async (from = dateFrom, to = dateTo) => {
      setLoading(true)
      setError('')
      try {
        const qs = new URLSearchParams({ startDate: from, endDate: to, filterMode: 'active' })
        const j = (await fetch(`/api/v1/patient-due-report?${qs.toString()}`, {
          cache: 'no-store',
        }).then((r) => r.json())) as Payload

        if (!j.success) throw new Error(j.message || 'Failed to load the report')

        const nextSections: Sections = {
          currentInBed: j.sections?.currentInBed ?? [],
          admissionsInPeriod: j.sections?.admissionsInPeriod ?? [],
          dischargedInPeriod: j.sections?.dischargedInPeriod ?? [],
          finalBilledInPeriod: j.sections?.finalBilledInPeriod ?? [],
          dischargedPendingBill: j.sections?.dischargedPendingBill ?? [],
        }
        setSections(nextSections)
        setSummary(j.summary ?? {})
        setDepartments(j.departmentBreakdown ?? [])
        setServicePct(Number(j.serviceChargePct ?? 0))
        setReportTime(j.time ?? '')

        const initialEdits: Record<string, string> = {}
        for (const list of Object.values(nextSections)) {
          for (const p of list) {
            if (!p?.admitionId) continue
            if (initialEdits[p.admitionId] === undefined) {
              initialEdits[p.admitionId] = p.pharmacyDue != null ? String(p.pharmacyDue) : ''
            }
          }
        }
        setEdits(initialEdits)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load the report')
      } finally {
        setLoading(false)
      }
    },
    [dateFrom, dateTo]
  )

  useEffect(() => {
    // Initial census for today; subsequent loads run from the toolbar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(dateFrom, dateTo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setPreset = (from: string, to: string) => {
    setDateFrom(from)
    setDateTo(to)
    setSelectedDept('ALL')
    setSelectedType('ALL')
    void load(from, to)
  }

  const activeRaw = useMemo(() => sections[activeTab] ?? [], [sections, activeTab])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return activeRaw.filter((p) => {
      if (selectedDept !== 'ALL' && (p.currentDepartmentName || 'General') !== selectedDept) return false
      if (selectedType !== 'ALL' && (p.type || 'CASH') !== selectedType) return false
      if (!term) return true
      return [p.patientName, p.patientNameWithWard, p.admitionNo, p.admitionId, p.currentBedName, p.currentDepartmentName, p.underCareDoctor]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term))
    })
  }, [activeRaw, selectedDept, selectedType, search])

  const totals = useMemo(() => {
    let gross = 0
    let advance = 0
    let hosp = 0
    let pharm = 0
    let cash = 0
    let tpa = 0
    for (const p of filtered) {
      gross += parseAmount(p.grossBill)
      advance += parseAmount(p.totalAdvance)
      hosp += parseAmount(p.calculatedHospitalDue)
      pharm += parseAmount(edits[p.admitionId] ?? p.pharmacyDue)
      if (p.type === 'TPA') tpa += 1
      else cash += 1
    }
    return { gross, advance, hosp, pharm, cash, tpa, net: hosp + pharm }
  }, [filtered, edits])

  const savePharmacy = async (row: DueRow) => {
    const key = `${row.admitionId}_pharmacyDue`
    const value = edits[row.admitionId] ?? ''
    if (String(value).trim() === String(row.pharmacyDue ?? '').trim() && row.isSaved) return
    setCellState((s) => ({ ...s, [key]: 'saving' }))
    try {
      const j = await fetch('/api/v1/patient-due-report/save-due', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          admitionId: row.admitionId,
          dueDate: row.dueDate || dateTo || dateFrom,
          pharmacyDue: value,
          hospitalDue: String(row.calculatedHospitalDue ?? row.hospitalDue ?? '0'),
          paymentType: row.type,
        }),
      }).then((r) => r.json())
      if (!j.success) throw new Error(j.message || 'Could not save pharmacy due')

      setSections((prev) => {
        const update = (arr: DueRow[]) =>
          arr.map((p) =>
            p.admitionId === row.admitionId ? { ...p, pharmacyDue: value, isSaved: true } : p
          )
        return {
          currentInBed: update(prev.currentInBed),
          admissionsInPeriod: update(prev.admissionsInPeriod),
          dischargedInPeriod: update(prev.dischargedInPeriod),
          finalBilledInPeriod: update(prev.finalBilledInPeriod),
          dischargedPendingBill: update(prev.dischargedPendingBill),
        }
      })
      setCellState((s) => ({ ...s, [key]: 'saved' }))
      setTimeout(() => {
        setCellState((s) => {
          const next = { ...s }
          delete next[key]
          return next
        })
      }, 2200)
    } catch (e) {
      setCellState((s) => ({ ...s, [key]: 'error' }))
      swalError(e instanceof Error ? e.message : 'Could not save pharmacy due')
    }
  }

  const activeTitle = TABS.find((t) => t.key === activeTab)?.label ?? ''

  const buildCsv = () => {
    const header = [
      'SL', 'IPD No', 'Patient', 'Department', 'Bed', 'Days', 'Doctor', 'Type', 'Status',
      'Gross Bill', 'Less Advance', 'Hospital Due', 'Pharmacy Due', 'Net Due',
    ]
    const lines = [header.join(',')]
    filtered.forEach((p, i) => {
      const pharm = parseAmount(edits[p.admitionId] ?? p.pharmacyDue)
      const hosp = parseAmount(p.calculatedHospitalDue)
      lines.push(
        [
          i + 1,
          p.admitionNo || p.admitionId,
          p.patientName,
          p.currentDepartmentName || 'General',
          p.currentBedName || '',
          p.daysStayed || 0,
          p.underCareDoctor || '',
          p.type || '',
          p.status || '',
          parseAmount(p.grossBill).toFixed(2),
          parseAmount(p.totalAdvance).toFixed(2),
          hosp.toFixed(2),
          pharm.toFixed(2),
          (hosp + pharm).toFixed(2),
        ]
          .map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`)
          .join(',')
      )
    })
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `IPD_Due_${activeTab}_${dateFrom}_to_${dateTo}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const printReport = async () => {
    let hospital = { name: 'LORDS HEALTH CARE', address: '', contact: '' }
    try {
      const j = await fetch('/api/hospital-settings', { cache: 'no-store' }).then((r) => r.json())
      if (j?.success && j.data) {
        hospital = {
          name: j.data.hospitalName || hospital.name,
          address: String(j.data.address || '').replace(/\s*\n\s*/g, ', '),
          contact: [j.data.phone, j.data.email, j.data.website].filter(Boolean).join('  |  '),
        }
      }
    } catch {
      // keep defaults
    }

    const esc = (v: unknown) =>
      String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const rows = filtered
      .map((p, i) => {
        const pharm = parseAmount(edits[p.admitionId] ?? p.pharmacyDue)
        const hosp = parseAmount(p.calculatedHospitalDue)
        return `<tr>
          <td class="c">${i + 1}</td>
          <td><b>${esc(p.patientName)}</b><div class="sub">${esc(p.admitionNo || p.admitionId)} · ${esc(p.admitionDate)}</div></td>
          <td>${esc(p.currentDepartmentName || 'General')}<div class="sub">${esc(p.currentBedName || '')} · ${esc(p.daysStayed || 0)}d</div></td>
          <td>${esc(p.underCareDoctor || 'N/A')}<div class="sub">${esc(p.type || '')}</div></td>
          <td class="r">${esc(money(p.grossBill))}</td>
          <td class="r">${esc(money(p.totalAdvance))}</td>
          <td class="r b">${esc(money(hosp))}</td>
          <td class="r">${esc(money(pharm))}</td>
          <td class="r b">${esc(money(hosp + pharm))}</td>
        </tr>`
      })
      .join('')

    const win = window.open('', '_blank', 'width=1100,height=800')
    if (!win) {
      swalError('Allow pop-ups to print the report.')
      return
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>${esc(activeTitle)} — ${esc(dateFrom)}</title>
      <style>
        @page { size: A4 ${printOrientation}; margin: 7mm; }
        body { font-family: "Segoe UI", Arial, sans-serif; color:#0f172a; font-size:10.5px; margin:10px; }
        .head { display:flex; justify-content:space-between; border-bottom:2px solid #1e1b4b; padding-bottom:6px; }
        .hosp { font-size:16px; font-weight:800; color:#1e1b4b; }
        .sub { font-size:9px; color:#64748b; }
        .title { text-align:right; font-size:12px; font-weight:800; color:#1d4ed8; }
        .kpis { display:flex; gap:8px; margin:8px 0; }
        .kpi { flex:1; border:1px solid #e2e8f0; border-radius:6px; padding:5px 7px; }
        .kpi b { display:block; font-size:13px; }
        table { width:100%; border-collapse:collapse; margin-top:4px; }
        th { background:#1e3a8a; color:#fff; font-size:8.5px; text-transform:uppercase; padding:4px; text-align:left; }
        td { border-bottom:1px solid #e2e8f0; padding:3.5px 4px; vertical-align:top; }
        .r { text-align:right; white-space:nowrap; } .c { text-align:center; } .b { font-weight:800; }
        tfoot td { background:#f1f5f9; font-weight:800; border-top:2px solid #94a3b8; }
        .sub { font-size:8.5px; color:#64748b; font-weight:600; }
        .foot { margin-top:10px; display:flex; justify-content:space-between; font-size:9px; color:#64748b; }
        @media print { .no-print { display:none } }
      </style></head><body>
      <div class="no-print" style="text-align:right;margin-bottom:6px"><button onclick="window.print()" style="padding:6px 16px;background:#1e1b4b;color:#fff;border:0;border-radius:4px;font-weight:700">Print</button></div>
      <div class="head">
        <div><div class="hosp">${esc(hospital.name)}</div>
          ${hospital.address ? `<div class="sub">${esc(hospital.address)}</div>` : ''}
          ${hospital.contact ? `<div class="sub">${esc(hospital.contact)}</div>` : ''}</div>
        <div><div class="title">${esc(activeTitle)}</div>
          <div class="sub">${esc(fmtDate(dateFrom))} — ${esc(fmtDate(dateTo))}</div>
          <div class="sub">${esc(selectedDept === 'ALL' ? 'All departments' : selectedDept)} · ${esc(reportTime)}</div></div>
      </div>
      <div class="kpis">
        <div class="kpi">Patients<b>${filtered.length}</b></div>
        <div class="kpi">Gross Bill<b>${esc(money(totals.gross))}</b></div>
        <div class="kpi">Advance<b>${esc(money(totals.advance))}</b></div>
        <div class="kpi">Hospital Due<b>${esc(money(totals.hosp))}</b></div>
        <div class="kpi">Pharmacy Due<b>${esc(money(totals.pharm))}</b></div>
        <div class="kpi">Net Outstanding<b>${esc(money(totals.net))}</b></div>
      </div>
      <table><thead><tr>
        <th>SL</th><th>Patient / IPD</th><th>Department / Bed</th><th>Doctor / Type</th>
        <th style="text-align:right">Gross</th><th style="text-align:right">Advance</th>
        <th style="text-align:right">Hospital Due</th><th style="text-align:right">Pharmacy</th>
        <th style="text-align:right">Net Due</th>
      </tr></thead><tbody>${rows}</tbody>
      <tfoot><tr>
        <td colspan="4">GRAND TOTAL (${filtered.length})</td>
        <td class="r">${esc(money(totals.gross))}</td>
        <td class="r">${esc(money(totals.advance))}</td>
        <td class="r">${esc(money(totals.hosp))}</td>
        <td class="r">${esc(money(totals.pharm))}</td>
        <td class="r">${esc(money(totals.net))}</td>
      </tr></tfoot></table>
      <div class="foot"><span>Generated ${esc(new Date().toLocaleString('en-IN'))}</span><span>Service charge ${esc(servicePct)}%</span></div>
      </body></html>`)
    win.document.close()
    win.focus()
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-3 pb-8" style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="absolute right-[6%] top-[-110%] h-[14rem] w-[14rem] rounded-full bg-sky-600/30 blur-3xl" />
          <div className="absolute bottom-[-130%] left-[38%] h-[12rem] w-[12rem] rounded-full bg-indigo-500/25 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 via-blue-500 to-indigo-500 shadow-md shadow-blue-500/40">
              <Building2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                IPD Patient-Wise <span className="bg-gradient-to-r from-sky-300 via-cyan-300 to-teal-300 bg-clip-text text-transparent">Due Details</span>
              </h1>
              <p className="truncate text-[10.5px] font-semibold text-sky-100/70">
                Census + exact final-bill-matched running dues · {reportTime || '—'} · service charge {servicePct}%
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href="/PatientRegistrationList"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
              title="Go to IPD admission list"
            >
              <UserRound className="h-3.5 w-3.5" /> Admission List
            </a>
            <a
              href="/discharge"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
              title="Go to discharge"
            >
              <FileText className="h-3.5 w-3.5" /> Discharge
            </a>
            <a
              href="/fina-bill-list2"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
              title="Go to final bill query"
            >
              <Receipt className="h-3.5 w-3.5" /> Final Bill Query
            </a>
            <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1 ring-1 ring-white/15">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-7 rounded-lg bg-transparent px-2 text-[11px] font-bold text-white outline-none [color-scheme:dark]"
              />
              <span className="text-white/40">→</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-7 rounded-lg bg-transparent px-2 text-[11px] font-bold text-white outline-none [color-scheme:dark]"
              />
            </div>
            <button
              type="button"
              onClick={() => setPreset(todayISO(), todayISO())}
              className="h-8 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                const d = new Date()
                d.setDate(d.getDate() - 1)
                const y = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d)
                setPreset(y, y)
              }}
              className="h-8 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
            >
              Yesterday
            </button>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-500 px-2.5 text-[10.5px] font-black text-white shadow-sm transition hover:bg-sky-400 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={buildCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-2.5 text-[10.5px] font-black text-white shadow-sm transition hover:bg-emerald-400"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => void printReport()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
              title="Open print preview"
            >
              <FileText className="h-3.5 w-3.5" /> Print Preview
            </button>
            <button
              type="button"
              onClick={() => setPrintOrientation((o) => (o === 'landscape' ? 'portrait' : 'landscape'))}
              className="h-8 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
              title="Toggle A4 print orientation"
            >
              A4: {printOrientation === 'landscape' ? 'Landscape' : 'Portrait'}
            </button>
            <button
              type="button"
              onClick={() => void printReport()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-[10.5px] font-black text-slate-800 shadow-sm transition hover:bg-slate-100"
            >
              <Printer className="h-3.5 w-3.5" /> Print A4 ({printOrientation === 'landscape' ? 'Landscape' : 'Portrait'})
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[11.5px] font-bold text-rose-700">
          <X className="h-4 w-4 shrink-0" /> <span className="flex-1">{error}</span>
          <button type="button" className="underline" onClick={() => setError('')}>Dismiss</button>
        </div>
      )}

      {/* KPI cards */}
      <section className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
        {[
          {
            key: 'currentInBed' as SectionKey,
            label: 'Current in-bed',
            value: String(summary.currentInBedCount ?? 0),
            sub: `${summary.currentInBedCashCount ?? 0} cash · ${summary.currentInBedTpaCount ?? 0} TPA`,
            foot: `Due ${money(summary.currentInBedTotalDue ?? 0)}`,
            icon: BedDouble,
            grad: 'from-sky-500 via-blue-600 to-indigo-700',
            glow: 'bg-sky-400/30',
            ring: 'ring-sky-200',
          },
          {
            key: 'admissionsInPeriod' as SectionKey,
            label: 'Admissions in period',
            value: String(summary.admissionsCount ?? 0),
            sub: `${summary.admissionsStillInBed ?? 0} still in bed · ${summary.admissionsFinalBilled ?? 0} billed`,
            foot: `${summary.admissionsCount ?? 0} admissions`,
            icon: Users,
            grad: 'from-emerald-500 via-teal-600 to-cyan-700',
            glow: 'bg-emerald-400/30',
            ring: 'ring-emerald-200',
          },
          {
            key: 'dischargedInPeriod' as SectionKey,
            label: 'Discharged in period',
            value: String(summary.dischargedCount ?? 0),
            sub: `${summary.dischargedWithBill ?? 0} with bill · ${summary.dischargedPendingBill ?? 0} pending`,
            foot: `${summary.dischargedWithBill ?? 0} billed`,
            icon: FileText,
            grad: 'from-cyan-500 via-sky-600 to-blue-700',
            glow: 'bg-cyan-400/30',
            ring: 'ring-cyan-200',
          },
          {
            key: 'finalBilledInPeriod' as SectionKey,
            label: 'Final billed',
            value: String(summary.finalBilledCount ?? 0),
            sub: `Net ${money(summary.finalBilledNetTotal ?? 0)}`,
            foot: `Disc ${money(summary.finalBilledDiscountTotal ?? 0)}`,
            icon: Wallet,
            grad: 'from-violet-500 via-purple-600 to-fuchsia-700',
            glow: 'bg-violet-400/30',
            ring: 'ring-violet-200',
          },
          {
            key: 'dischargedPendingBill' as SectionKey,
            label: 'Discharged · bill pending',
            value: String(summary.pendingFinalBillDischargedCount ?? 0),
            sub: 'Awaiting final bill',
            foot: 'Needs billing',
            icon: Stethoscope,
            grad: 'from-amber-500 via-orange-600 to-rose-600',
            glow: 'bg-amber-400/30',
            ring: 'ring-amber-200',
          },
        ].map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => {
              setActiveTab(c.key)
              setSelectedDept('ALL')
            }}
            className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br p-3 text-left text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg ${c.grad} ${
              activeTab === c.key ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900/10' : `ring-1 ${c.ring}`
            }`}
          >
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className={`absolute -right-6 -top-8 h-24 w-24 rounded-full blur-2xl ${c.glow}`} />
              <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.5)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.5)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_90%_100%_at_0%_0%,#000_30%,transparent_75%)]" />
            </div>
            <div className="relative flex items-center justify-between gap-2">
              <p className="text-[9.5px] font-black uppercase tracking-[0.14em] text-white/80">{c.label}</p>
              <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-white/20 text-white ring-1 ring-white/30 backdrop-blur">
                <c.icon className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="relative mt-1 text-2xl font-black tabular-nums leading-none drop-shadow-sm">{c.value}</p>
            <p className="relative mt-1 truncate text-[10px] font-bold text-white/85">{c.sub}</p>
            <p className="relative mt-1.5 inline-flex items-center rounded-full bg-black/20 px-2 py-0.5 text-[9px] font-black text-white ring-1 ring-white/20">
              {activeTab === c.key ? '● Viewing' : c.foot}
            </p>
          </button>
        ))}
      </section>

      {/* Money strip */}
      <section className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {[
          ['Gross bill', money(summary.currentInBedGrossBill ?? 0), 'text-slate-900'],
          ['Advance', money(summary.currentInBedAdvance ?? 0), 'text-emerald-700'],
          ['Hospital due', money(summary.currentInBedHospitalDue ?? 0), 'text-sky-700'],
          ['Pharmacy due', money(summary.currentInBedPharmacyDue ?? 0), 'text-amber-700'],
          ['Total net due', money(summary.currentInBedTotalDue ?? 0), 'text-indigo-700'],
        ].map(([label, value, cls]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
            <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{label}</p>
            <p className={`text-[15px] font-black tabular-nums ${cls}`}>{value}</p>
          </div>
        ))}
      </section>

      {/* Search + filters */}
      <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patient, IPD no, bed, department or doctor…"
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
          />
        </div>
        <select
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-[11.5px] font-bold text-slate-700 outline-none focus:border-sky-400"
        >
          <option value="ALL">All payment types</option>
          <option value="CASH">Cash</option>
          <option value="TPA">TPA</option>
        </select>
        {(search || selectedDept !== 'ALL' || selectedType !== 'ALL') && (
          <button
            type="button"
            onClick={() => {
              setSearch('')
              setSelectedDept('ALL')
              setSelectedType('ALL')
            }}
            className="h-9 rounded-xl border border-rose-200 bg-rose-50 px-3 text-[11px] font-black text-rose-600 transition hover:bg-rose-100"
          >
            Clear filters
          </button>
        )}
        <span className="ml-auto text-[11px] font-bold text-slate-400">
          Showing <b className="text-slate-700">{filtered.length}</b> of {activeRaw.length}
        </span>
      </section>

      {/* Department breakdown */}
      {activeTab === 'currentInBed' && departments.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
              <Building2 className="h-4 w-4 text-sky-600" /> Department breakdown
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black text-slate-500">
                {departments.length} departments
              </span>
            </h2>
            <button
              type="button"
              onClick={() => setShowBedMap((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[10.5px] font-black text-slate-600 transition hover:bg-slate-50"
            >
              {showBedMap ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              {showBedMap ? 'Hide bed-by-bed map' : 'Show department → bed → patient map'}
            </button>
          </div>
          <div className="mt-2 flex snap-x gap-2 overflow-x-auto pb-2">
            <button
              type="button"
              onClick={() => setSelectedDept('ALL')}
              className={`group relative w-[168px] shrink-0 snap-start overflow-hidden rounded-xl border bg-gradient-to-br p-2 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                selectedDept === 'ALL'
                  ? 'border-slate-900 from-slate-900 to-slate-800 ring-2 ring-slate-900 ring-offset-1'
                  : 'from-slate-800 to-slate-700 border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/15 text-white ring-1 ring-white/20">
                  <Building2 className="h-3 w-3" />
                </span>
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[9px] font-black tabular-nums text-slate-900">
                  {activeRaw.length}
                </span>
              </div>
              <p className="mt-1.5 truncate text-[11px] font-black text-white">
                All Departments {selectedDept === 'ALL' ? '✓' : ''}
              </p>
              <p className="truncate text-[9px] font-bold text-slate-300">Tap a card to filter</p>
            </button>
            {departments.map((d, i) => {
              const t = DEPT_THEMES[i % DEPT_THEMES.length]
              const active = selectedDept === d.departmentName
              return (
                <button
                  key={d.departmentName}
                  type="button"
                  onClick={() => setSelectedDept(active ? 'ALL' : d.departmentName)}
                  title={`${d.departmentName} · ${d.patientCount} patients · Hospital ${money(d.totalHospitalDue)} · Pharmacy ${money(d.totalPharmacyDue)}`}
                  className={`group relative w-[168px] shrink-0 snap-start overflow-hidden rounded-xl border bg-gradient-to-br p-2 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${t.card} ${
                    active ? 'ring-2 ring-slate-900 ring-offset-1' : ''
                  }`}
                >
                  <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${t.top}`} />
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br text-white shadow-sm ${t.icon}`}
                    >
                      <Building2 className="h-3 w-3" />
                    </span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[9px] font-black tabular-nums text-white shadow-sm ${t.count}`}
                    >
                      {d.patientCount} {d.patientCount === 1 ? 'pt' : 'pts'}
                    </span>
                  </div>
                  <p className={`mt-1.5 truncate text-[11px] font-black leading-tight ${t.name}`}>
                    {active ? '✓ ' : ''}{d.departmentName}
                  </p>
                  <p className={`truncate text-[12px] font-black tabular-nums leading-tight ${t.due}`}>
                    {money(d.totalHospitalDue)}
                  </p>
                  <p className={`truncate text-[9px] font-bold tabular-nums ${t.sub}`}>
                    + {money(d.totalPharmacyDue)} pharmacy
                  </p>
                </button>
              )
            })}
          </div>
          {showBedMap && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {departments.map((d) => (
                <div key={d.departmentName} className="rounded-xl border border-slate-200">
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-2.5 py-1.5">
                    <p className="text-[11px] font-black text-slate-700">
                      {d.departmentName} <span className="text-slate-400">({d.patientCount})</span>
                    </p>
                    <p className="text-[11px] font-black text-sky-700">{money(d.totalHospitalDue)}</p>
                  </div>
                  <div className="max-h-44 overflow-y-auto">
                    {d.beds.map((b) => (
                      <div key={b.admitionNo || b.patientName} className="flex items-center justify-between gap-2 border-b border-slate-50 px-2.5 py-1 last:border-0">
                        <div className="min-w-0">
                          <p className="truncate text-[10.5px] font-bold text-slate-700">
                            {b.bedName || '—'} · {b.patientName}
                          </p>
                          <p className="truncate text-[9px] font-semibold text-slate-400">{b.admitionNo}</p>
                        </div>
                        <span className="shrink-0 text-[10.5px] font-black text-slate-800">{money(b.netPayable)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tabs */}
      <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-2 py-2 shadow-sm">
        <div className="flex flex-wrap gap-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setActiveTab(t.key)
                setSelectedDept('ALL')
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-black transition ${
                activeTab === t.key
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
              <span
                className={`rounded px-1 text-[9.5px] ${
                  activeTab === t.key ? 'bg-white/20 text-white' : 'bg-white text-slate-500 ring-1 ring-slate-200'
                }`}
              >
                {(sections[t.key] ?? []).length}
              </span>
            </button>
          ))}
        </div>
        <span className="ml-auto text-[10.5px] font-bold text-slate-400">
          Service charge rate <b className="text-slate-700">{servicePct}%</b> (IPD parameters)
        </span>
      </section>

      {/* Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[12px] font-black text-slate-800">{activeTitle}</h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black text-slate-500">
              {filtered.length} of {activeRaw.length} patients
            </span>
            {selectedDept !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedDept('ALL')}
                className="rounded-full bg-blue-50 px-2 py-0.5 text-[9.5px] font-black text-blue-700 ring-1 ring-blue-200"
              >
                Dept: {selectedDept} ✕
              </button>
            )}
          </div>
          <p className="text-[10px] font-semibold text-slate-400">
            Click <b>IPD / patient name</b> for full details · <b>View breakdown</b> for bill heads.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
            <p className="text-[12px] font-bold">Calculating exact final bills &amp; live bed census…</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-center text-slate-400">
            <span className="text-3xl">📋</span>
            <p className="text-[13px] font-black text-slate-600">No patients found in “{activeTitle}”</p>
            <p className="max-w-md text-[11px] font-semibold">
              {search || selectedDept !== 'ALL' || selectedType !== 'ALL'
                ? 'Try clearing the search or department/type filters.'
                : 'No records match the selected date range.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                  <th className="w-10 px-2 py-2 text-center">SL</th>
                  <th className="px-2 py-2">Patient &amp; Admission</th>
                  <th className="px-2 py-2">Department &amp; Bed</th>
                  <th className="px-2 py-2">Doctor &amp; Type</th>
                  <th className="px-2 py-2 text-right">Gross bill</th>
                  <th className="px-2 py-2 text-right">Less advance</th>
                  <th className="px-2 py-2 text-right">Hospital due</th>
                  <th className="px-2 py-2 text-right">Pharmacy due</th>
                  <th className="px-2 py-2 text-right">Net due</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p, idx) => {
                  const b = p.billBreakdown ?? {}
                  const pharmVal = edits[p.admitionId] ?? (p.pharmacyDue != null ? String(p.pharmacyDue) : '')
                  const pharmNum = parseAmount(pharmVal)
                  const hosp = parseAmount(p.calculatedHospitalDue ?? p.hospitalDue)
                  const cellKey = `${p.admitionId}_pharmacyDue`
                  const cell = cellState[cellKey]
                  return (
                    <tr key={p.admitionId} className="border-b border-slate-100 align-top hover:bg-sky-50/40">
                      <td className="px-2 py-2 text-center">
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-slate-100 px-1 text-[9.5px] font-black text-slate-500">
                          {idx + 1}
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          onClick={() => setDetail(p)}
                          title="View full patient + admission details"
                          className="text-left text-[12px] font-black text-slate-800 underline-offset-2 hover:text-blue-700 hover:underline"
                        >
                          {p.patientName}
                        </button>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetail(p)}
                            title={`Open details for IPD ${p.admitionNo || p.admitionId}`}
                            className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-indigo-700 ring-1 ring-indigo-100 transition hover:bg-indigo-700 hover:text-white"
                          >
                            IPD {p.admitionNo || p.admitionId} ⧉
                          </button>
                          <span className="text-[9.5px] font-semibold text-slate-400">Adm {fmtDate(p.admitionDate)}</span>
                          <span className={`rounded px-1.5 py-0.5 text-[8.5px] font-black uppercase ring-1 ${statusChip(p.status)}`}>
                            {statusLabel(p.status)}
                          </span>
                        </div>
                        {p.dischargeInfo?.disCerDate && (
                          <p className="mt-0.5 text-[9.5px] font-bold text-amber-700">
                            Disch {fmtDate(p.dischargeInfo.disCerDate)} ({p.dischargeInfo.disCerNo})
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <p className="text-[10.5px] font-bold text-slate-700">{p.currentDepartmentName || 'General'}</p>
                        <p className="mt-0.5 text-[10px] font-semibold text-slate-500">
                          🛏️ {p.currentBedName || 'N/A'} <span className="text-slate-400">({p.daysStayed || 0}d)</span>
                        </p>
                      </td>
                      <td className="px-2 py-2">
                        <p className="text-[10.5px] font-bold text-slate-700">{p.underCareDoctor || 'N/A'}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[8.5px] font-black uppercase ${
                              p.type === 'TPA' ? 'bg-violet-100 text-violet-700' : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {p.type === 'TPA' ? '🛡️ TPA' : '💵 CASH'}
                          </span>
                          {p.isPackage && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[8.5px] font-black text-amber-700">PKG</span>
                          )}
                          {p.isSaved && <CheckCircle2 className="h-3 w-3 text-emerald-500" />}
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right">
                        <p className="text-[11.5px] font-black tabular-nums text-slate-900">{money(p.grossBill)}</p>
                        <button
                          type="button"
                          onClick={() => setBreakdown(p)}
                          className="mt-0.5 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[8.5px] font-black text-sky-700 transition hover:bg-sky-100"
                        >
                          View breakdown
                        </button>
                      </td>
                      <td className="px-2 py-2 text-right font-bold tabular-nums text-emerald-700">{money(p.totalAdvance)}</td>
                      <td className="px-2 py-2 text-right">
                        <p className={`text-[12.5px] font-black tabular-nums ${hosp < 0 ? 'text-emerald-700' : 'text-sky-700'}`}>
                          {money(hosp)}
                        </p>
                        {b.finalBill && (
                          <p className="text-[8.5px] font-bold text-violet-700">
                            Rec {money(b.finalBill.reciptAmt)}
                            {Number(b.finalBill.discount || 0) > 0 ? ` · Disc ${money(b.finalBill.discount)}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex items-center justify-end gap-1">
                          <div className="relative">
                            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-400">
                              ₹
                            </span>
                            <input
                              value={pharmVal}
                              onChange={(e) => setEdits((s) => ({ ...s, [p.admitionId]: e.target.value }))}
                              onBlur={() => void savePharmacy(p)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  void savePharmacy(p)
                                }
                              }}
                              placeholder="0.00"
                              title="Enter pharmacy due and press Enter to save"
                              className="h-7 w-[92px] rounded-lg border border-amber-200 bg-amber-50/60 pl-5 pr-2 text-right text-[11px] font-bold tabular-nums text-amber-800 outline-none transition focus:border-amber-400 focus:bg-white focus:ring-2 focus:ring-amber-100"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => void savePharmacy(p)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100"
                            title="Save pharmacy due"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {cell === 'saving' && <p className="mt-0.5 text-right text-[8.5px] font-black text-sky-600">Saving…</p>}
                        {cell === 'saved' && <p className="mt-0.5 text-right text-[8.5px] font-black text-emerald-600">✓ Saved</p>}
                        {cell === 'error' && <p className="mt-0.5 text-right text-[8.5px] font-black text-rose-600">✗ Error</p>}
                      </td>
                      <td className="px-2 py-2 text-right text-[13px] font-black tabular-nums text-slate-900">
                        {money(hosp + pharmNum)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-100 text-[11px] font-black text-slate-700">
                  <td colSpan={4} className="px-2 py-2">
                    GRAND TOTALS ({filtered.length} patients) · {totals.cash} cash | {totals.tpa} TPA
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(totals.gross)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-emerald-700">{money(totals.advance)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-sky-700">{money(totals.hosp)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-amber-700">{money(totals.pharm)}</td>
                  <td className="px-2 py-2 text-right text-[13px] tabular-nums text-indigo-800">{money(totals.net)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Patient detail popup (click IPD / name) */}
      {detail && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setDetail(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-[14px] font-black">{detail.patientName}</h3>
                  <span className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ring-1 ${statusChip(detail.status)}`}>
                    {statusLabel(detail.status)}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${
                      detail.type === 'TPA' ? 'bg-violet-500/30 text-violet-100' : 'bg-emerald-500/30 text-emerald-100'
                    }`}
                  >
                    {detail.type || 'CASH'}
                  </span>
                  {detail.isPackage && (
                    <span className="rounded bg-amber-400/30 px-1.5 py-0.5 text-[9px] font-black text-amber-100">PKG</span>
                  )}
                </div>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-semibold text-slate-300">
                  <span className="font-mono">IPD {detail.admitionNo || detail.admitionId}</span>
                  <span>· ID {detail.admitionId}</span>
                  <span>· Adm {fmtDate(detail.admitionDate)}{detail.admitionTime ? ` ${detail.admitionTime}` : ''}</span>
                  <span>· {detail.currentDepartmentName || 'General'} / {detail.currentBedName || 'N/A'}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="shrink-0 rounded-lg bg-white/10 p-1.5 text-white transition hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[70vh] flex-1 space-y-3 overflow-y-auto p-4">
              {/* Money strip */}
              {(() => {
                const hosp = parseAmount(detail.calculatedHospitalDue ?? detail.hospitalDue)
                const pharm = parseAmount(edits[detail.admitionId] ?? detail.pharmacyDue)
                return (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      ['Gross bill', money(detail.grossBill), 'bg-slate-900 text-white'],
                      ['Less advance', money(detail.totalAdvance), 'bg-emerald-600 text-white'],
                      ['Hospital due', money(hosp), 'bg-sky-600 text-white'],
                      ['Net due', money(hosp + pharm), 'bg-indigo-600 text-white'],
                    ].map(([l, v, cls]) => (
                      <div key={l} className={`rounded-xl px-3 py-2 shadow-sm ${cls}`}>
                        <p className="text-[9px] font-black uppercase tracking-wider opacity-80">{l}</p>
                        <p className="text-[14px] font-black tabular-nums">{v}</p>
                      </div>
                    ))}
                  </div>
                )
              })()}

              {/* Linked admission facts */}
              <div className="rounded-xl border border-slate-200">
                <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Admission · Stay · Contact
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-2.5 text-[11px] sm:grid-cols-3">
                  {[
                    { icon: Receipt, k: 'IPD No', v: String(detail.admitionNo || detail.admitionId || '—'), mono: true },
                    { icon: FileText, k: 'Admission ID', v: String(detail.admitionId || '—'), mono: true },
                    { icon: CalendarDays, k: 'Admitted', v: `${fmtDate(detail.admitionDate)}${detail.admitionTime ? ` · ${detail.admitionTime}` : ''}` },
                    { icon: UserRound, k: 'Age / Sex', v: `${detail.age ?? '—'} ${detail.ageType || ''} / ${detail.sex || '—'}` },
                    { icon: Phone, k: 'Phone', v: String(detail.phoneNo || '—'), mono: true },
                    { icon: Stethoscope, k: 'Doctor', v: String(detail.underCareDoctor || 'N/A') },
                    { icon: Building2, k: 'Department', v: String(detail.currentDepartmentName || 'General') },
                    { icon: MapPin, k: 'Bed', v: `${detail.currentBedName || 'N/A'}${detail.currentBedId ? ` (#${detail.currentBedId})` : ''} · ${detail.daysStayed || 0}d` },
                    { icon: CreditCard, k: 'Pay type', v: `${detail.type || 'CASH'}${detail.isSaved ? ' · pharmacy saved ✓' : ''}` },
                  ].map((f) => (
                    <div key={f.k} className="flex items-start gap-1.5">
                      <f.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{f.k}</p>
                        <p className={`truncate font-bold text-slate-700 ${f.mono ? 'font-mono' : ''}`} title={f.v}>{f.v}</p>
                      </div>
                    </div>
                  ))}
                </div>
                {detail.patientNameWithWard && (
                  <p className="border-t border-slate-100 px-3 py-1.5 text-[10px] font-semibold text-slate-500">
                    Ward label: <b className="text-slate-700">{detail.patientNameWithWard}</b>
                  </p>
                )}
              </div>

              {/* Discharge + final bill */}
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2">
                  <p className="text-[10px] font-black uppercase tracking-wider text-amber-600">Discharge</p>
                  {detail.dischargeInfo?.disCerDate ? (
                    <div className="mt-1 text-[11px] font-bold text-amber-900">
                      <p>Cert {detail.dischargeInfo.disCerNo || '—'} · {fmtDate(detail.dischargeInfo.disCerDate)}</p>
                      <p className="font-semibold text-amber-700">{detail.dischargeInfo.disCerTime || ''} {detail.dischargeInfo.discType ? `· ${detail.dischargeInfo.discType}` : ''}</p>
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] font-bold text-amber-700">Still admitted — no discharge certificate yet.</p>
                  )}
                </div>
                <div className="rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-2">
                  <p className="text-[10px] font-black uppercase tracking-wider text-violet-600">Saved final bill</p>
                  {detail.billBreakdown?.finalBill ? (
                    <div className="mt-1 text-[11px] font-bold text-violet-900">
                      <p>Bill {detail.billBreakdown.finalBill.billNo || '—'} · {fmtDate(detail.billBreakdown.finalBill.billDate)}</p>
                      <p className="font-semibold text-violet-700">
                        Approval {money(detail.billBreakdown.finalBill.approval)} · Discount {money(detail.billBreakdown.finalBill.discount)} · Receipt {money(detail.billBreakdown.finalBill.reciptAmt)}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] font-bold text-violet-700">No saved final bill — live calculation shown.</p>
                  )}
                </div>
              </div>

              {/* Bill breakup */}
              {(() => {
                const b = detail.billBreakdown ?? {}
                const rows: Array<[string, string, number]> = [
                  ['1', `Bed charges (${b.bedDays || 0} windows)`, Number(b.bedCharges ?? 0)],
                  ['2', 'Other charges', Number(b.othersCharges ?? 0)],
                  ['3', 'O.T. charges', Number(b.otCharges ?? 0)],
                  ['4', 'Doctor charges', Number(b.doctorCharges ?? 0)],
                  ['5', 'Diagnostic charges', Number(b.diagnosticCharges ?? 0)],
                  ['6', 'Medicine charges', Number(b.medicineCharges ?? 0)],
                  ['7', `Service charges (${b.serviceChargePct || 0}%)`, Number(b.serviceCharges ?? 0)],
                  ['8', 'GST', Number(b.gstAmount ?? 0)],
                ]
                if (Number(b.packageCharges || 0) > 0) rows.push(['+', 'Package charges', Number(b.packageCharges ?? 0)])
                return (
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Live bill breakup · Gross {money(b.grossBill)} · Advance {money(b.lessAdvance)} · Hospital due {money(b.netPayable)}
                    </p>
                    <table className="w-full border-collapse text-[11px]">
                      <tbody>
                        {rows.map(([sl, label, amt]) => (
                          <tr key={label} className="border-b border-slate-50 last:border-0">
                            <td className="w-8 px-3 py-1 text-slate-400">{sl}</td>
                            <td className="px-1 py-1 font-semibold text-slate-600">{label}</td>
                            <td className="px-3 py-1 text-right font-bold tabular-nums text-slate-800">{money(amt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              })()}

              {/* Quick links */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Open linked screens</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[
                    ['Admission list', '/PatientRegistrationList'],
                    ['Other charges', `/othercharges?admissionId=${encodeURIComponent(detail.admitionId)}`],
                    ['OT billing', `/OTBillingIpd?admissionId=${encodeURIComponent(detail.admitionId)}`],
                    ['Doctor visit', `/DoctorVisit?admissionId=${encodeURIComponent(detail.admitionId)}`],
                    ['Bed transfer', `/Bed-Transfer/${encodeURIComponent(detail.admitionId)}/edit`],
                    ['Discharge', `/discharge/add?admissionId=${encodeURIComponent(detail.admitionId)}`],
                    ['Final bills', '/fina-bill-list2'],
                  ].map(([label, href]) => (
                    <a
                      key={href}
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
                    >
                      {label} <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        void navigator.clipboard.writeText(detail.admitionNo || detail.admitionId || '')
                      } catch { /* clipboard unavailable */ }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
                  >
                    <Copy className="h-3 w-3" /> Copy IPD
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5">
              <button
                type="button"
                onClick={() => {
                  setBreakdown(detail)
                  setDetail(null)
                }}
                className="rounded-xl bg-blue-700 px-4 py-2 text-[11px] font-black text-white transition hover:bg-blue-600"
              >
                View full breakdown
              </button>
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

      {/* Breakdown modal */}
      {breakdown && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setBreakdown(null)}
        >
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <h3 className="text-[13px] font-black">🧾 Final bill calculation breakdown</h3>
                <p className="truncate text-[10.5px] font-semibold text-slate-300">
                  {breakdown.patientName} · IPD {breakdown.admitionNo || breakdown.admitionId} ·{' '}
                  {breakdown.currentDepartmentName} / {breakdown.currentBedName} · Adm {fmtDate(breakdown.admitionDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBreakdown(null)}
                className="rounded-lg bg-white/10 p-1.5 text-white transition hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-y-auto p-4">
              {(() => {
                const b = breakdown.billBreakdown ?? {}
                const pharm = parseAmount(edits[breakdown.admitionId] ?? breakdown.pharmacyDue)
                const rows: Array<[string, string, number, boolean?]> = [
                  ['1', `Bed charges (${b.bedDays || 0} windows, 12PM–11:59AM)`, b.bedCharges ?? 0],
                  ['2', 'Others charges (IPD other charges)', b.othersCharges ?? 0],
                  ['3', 'O.T. charges', b.otCharges ?? 0],
                  ['4', 'Doctor charges (visits)', b.doctorCharges ?? 0],
                  ['5', 'Diagnostic charges (unpaid case dues)', b.diagnosticCharges ?? 0],
                  ['6', 'Medicine charges', b.medicineCharges ?? 0],
                  ['7', `Service charges (${b.serviceChargePct || 0}% eligible)`, b.serviceCharges ?? 0],
                  ['8', 'GST amount', b.gstAmount ?? 0],
                ]
                if (Number(b.packageCharges || 0) > 0) rows.push(['+', 'Package charges', b.packageCharges ?? 0])
                return (
                  <>
                    <table className="w-full border-collapse text-[11.5px]">
                      <thead>
                        <tr className="bg-slate-100 text-[9px] font-black uppercase tracking-wider text-slate-500">
                          <th className="w-8 px-2 py-1.5">SL</th>
                          <th className="px-2 py-1.5 text-left">Final bill head</th>
                          <th className="px-2 py-1.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map(([sl, label, amount]) => (
                          <tr key={label} className="border-b border-slate-100">
                            <td className="px-2 py-1 text-slate-400">{sl}</td>
                            <td className="px-2 py-1 font-semibold text-slate-700">{label}</td>
                            <td className="px-2 py-1 text-right font-bold tabular-nums text-slate-800">{money(amount)}</td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50 font-black">
                          <td colSpan={2} className="px-2 py-1.5">Gross hospital bill</td>
                          <td className="px-2 py-1.5 text-right tabular-nums">{money(b.grossBill)}</td>
                        </tr>
                        <tr className="border-b border-slate-100">
                          <td className="px-2 py-1 text-emerald-600">9</td>
                          <td className="px-2 py-1 font-bold text-emerald-700">Less advance receipt</td>
                          <td className="px-2 py-1 text-right font-black tabular-nums text-emerald-700">
                            − {money(b.lessAdvance)}
                          </td>
                        </tr>
                        <tr className="bg-sky-50 font-black text-sky-800">
                          <td colSpan={2} className="px-2 py-1.5">Hospital due (net payable)</td>
                          <td className="px-2 py-1.5 text-right tabular-nums">{money(b.netPayable)}</td>
                        </tr>
                        <tr>
                          <td colSpan={2} className="px-2 py-1 font-bold text-amber-700">+ Pharmacy due (saved)</td>
                          <td className="px-2 py-1 text-right font-black tabular-nums text-amber-700">{money(pharm)}</td>
                        </tr>
                        <tr className="bg-indigo-50 font-black text-indigo-900">
                          <td colSpan={2} className="px-2 py-1.5">Grand total due (hospital + pharmacy)</td>
                          <td className="px-2 py-1.5 text-right tabular-nums">
                            {money(Number(b.netPayable || 0) + pharm)}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    {b.finalBill && (
                      <div className="mt-3 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-[11px] text-violet-900">
                        <p className="font-black">
                          Saved final bill: {b.finalBill.billNo} · {fmtDate(b.finalBill.billDate)}
                        </p>
                        <p className="mt-0.5 font-semibold">
                          TPA approval <b>{money(b.finalBill.approval)}</b> · Discount <b>{money(b.finalBill.discount)}</b> · Net
                          receipt <b>{money(b.finalBill.reciptAmt)}</b>
                        </p>
                      </div>
                    )}
                  </>
                )
              })()}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setBreakdown(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-50"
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
