'use client'

/**
 * Case Entry screen - modern tabbed layout that fits the viewport with no
 * page scroll (the shell scrolls the window, so this form locks its own
 * height on desktop and scrolls only inside the test list when needed).
 *
 * Tabs: Case & Patient | Tests & Billing | Payment & Receipt, with an
 * always-visible bottom bar carrying the live totals plus Bill and Save.
 *
 * Field inventory and persistence match the legacy form one-for-one (see the
 * port notes in git history): flags, case info, patient, collection,
 * branch/doctor, per-test delivery + In-Pkg + Net Rate, Desc % <-> Amt,
 * services scratch (display-only), payment, receipt bar, DueBillPrint.
 * DueOnAc / ReportUpload / BranchName / New UID / Card Expiry stay UI-only
 * exactly as in legacy (stripped before save).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import JsBarcode from 'jsbarcode'
import { swalInfo } from '@/lib/swal'
import {
  FlaskConical,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  FilePlus2,
  Trash2,
  UserRound,
  Wallet,
  X,
} from 'lucide-react'
import { swalAlert, swalConfirm } from '@/lib/swal'
import CardPrivilegesInline from '@/components/cards/card-privileges-inline'

type TestOpt = {
  TestId: number
  Test: string
  Rate?: number | null
  BRate?: number | null
  IsProfile?: number | null
  SubDepartmentId?: number | null
}

type DoctorOpt = { DoctorId: number; Doctor: string }
type CollectorOpt = { CollectorId: number; Collector: string }
type AgentOpt = { AgentId: number; Agent: string }
type CompanyOpt = { PartyId: number; PartyName: string }

type SelectedTest = {
  TestId: number
  TestName: string
  Rate: number
  OriginalRate?: number
  Cancelled: number
  DeliveryDate: string
  DeliveryTime: string
  ComYN: 'Y' | 'N'
  SubDepartmentId?: number | null
}
type ServiceRow = { serviceType: string; serviceRate: string }

/* Modern compact controls */
const field =
  'h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-400'
const flabel = 'mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400'
const card = 'rounded-2xl border border-slate-200 bg-white p-3 shadow-sm'
const cardTitle = 'mb-2 text-[11px] font-black uppercase tracking-wider text-slate-500'

/* Classic desktop tokens (Old design) - exact legacy look: 24px square
   inputs with navy borders, navy labels */
const box =
  'h-6 w-full rounded-md border border-slate-300 bg-white px-1.5 text-[11px] font-semibold text-slate-800 shadow-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-200 disabled:bg-slate-100 disabled:text-[#777]'
const lab = 'text-[11px] font-bold whitespace-nowrap text-slate-600'
const req = <span className="font-black text-red-600">**</span>
const panel = 'rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm'
const greenBtn =
  'h-6 rounded-md bg-gradient-to-b from-emerald-400 to-green-700 px-2 text-[12px] font-bold text-white shadow-md transition hover:brightness-110 active:scale-95 disabled:opacity-50'
const redBtn =
  'h-6 rounded-md bg-gradient-to-b from-rose-500 to-red-700 px-2 text-[12px] font-bold text-white shadow-md transition hover:brightness-110 active:scale-95 disabled:opacity-50'
const ghostBtn =
  'h-6 rounded-md border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-600 shadow-sm transition hover:bg-slate-50 active:scale-95 disabled:opacity-50'

const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const nowTime = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
const money = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const numv = (v: string) => {
  const n = Number(v)
  return Number.isNaN(n) ? 0 : n
}
const round2 = (n: number) => Math.round(n * 100) / 100
const netOf = (t: SelectedTest) => (t.ComYN === 'Y' ? 0 : numv(String(t.Rate)))

const PAY_LABEL: Record<string, string> = {
  C: 'Cash',
  B: 'Bank',
  D: 'Credit Card',
  CR: 'Card',
  A: 'Agent',
  W: 'UPI',
}
const PAY_METHOD: Record<string, string> = { C: 'Cash', B: 'Bank', D: 'Card', CR: 'Card', A: 'Cash', W: 'UPI' }

function YnToggle({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <span className="flex gap-1">
      {(['Y', 'N'] as const).map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={`h-8 flex-1 rounded-lg text-xs font-black transition ${
            value === v ? 'bg-blue-700 text-white shadow' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
          }`}
        >
          {v}
        </button>
      ))}
    </span>
  )
}

/** Classic Y/N segmented pair for the Old design. */
function yn(value: string, on: (x: string) => void) {
  return (
    <span className="flex shrink-0 gap-1 rounded-full bg-slate-200/70 p-0.5">
      <button
        type="button"
        onClick={() => on('Y')}
        className={`w-9 rounded-full py-[2px] text-[11px] font-black transition active:scale-95 ${value === 'Y' ? 'bg-emerald-600 text-white shadow' : 'text-slate-500 hover:bg-white'}`}
      >
        Y
      </button>
      <button
        type="button"
        onClick={() => on('N')}
        className={`w-9 rounded-full py-[2px] text-[11px] font-black transition active:scale-95 ${value === 'N' ? 'bg-slate-500 text-white shadow' : 'text-slate-500 hover:bg-white'}`}
      >
        N
      </button>
    </span>
  )
}

export default function CaseEntryForm({
  editId: editIdProp,
  readOnly = false,
  embedded = false,
  onClose,
}: {
  editId?: string | null
  /** Render the whole form non-editable, like legacy `mode === "view"`. */
  readOnly?: boolean
  /** Shown inside a popup: the Exit link becomes a Close button. */
  embedded?: boolean
  onClose?: () => void
}) {
  const router = useRouter()
  const editId = editIdProp || null
  const nameRef = useRef<HTMLInputElement | null>(null)
  const mobileRef = useRef<HTMLInputElement | null>(null)

  const [design, setDesign] = useState<'new' | 'old'>('old')
  const [loading, setLoading] = useState(Boolean(editId))
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [currentUser, setCurrentUser] = useState('')

  // lookup option lists
  const [doctors, setDoctors] = useState<DoctorOpt[]>([])
  const [collectors, setCollectors] = useState<CollectorOpt[]>([])
  const [collectorSearch, setCollectorSearch] = useState('')
  const [agents, setAgents] = useState<AgentOpt[]>([])
  const [companies, setCompanies] = useState<CompanyOpt[]>([])

  // top flags
  const [companyYN, setCompanyYN] = useState('N')
  const [bookingYN, setBookingYN] = useState('N')
  const [indoorYN, setIndoorYN] = useState('N')
  const [opdYN, setOpdYN] = useState('Y')

  // case info
  const [caseDate, setCaseDate] = useState(todayStr())
  const [caseTime, setCaseTime] = useState(nowTime())
  const [clearingDate, setClearingDate] = useState('')
  const [caseS, setCaseS] = useState('')
  const [receivedBy, setReceivedBy] = useState('')
  const [slipNo, setSlipNo] = useState('')
  const [bookingId, setBookingId] = useState('')
  const [admitionId, setAdmitionId] = useState('')
  const [opdid, setOpdid] = useState('')

  // patient
  const [cardNo, setCardNo] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [newUid, setNewUid] = useState(false)
  const [ppr, setPpr] = useState('')
  const [patientName, setPatientName] = useState('')
  const [age, setAge] = useState('')
  const [ageType, setAgeType] = useState('Y')
  const [age2, setAge2] = useState('')
  const [age2Type, setAge2Type] = useState('')
  const [sex, setSex] = useState('M')
  const [mobileNo, setMobileNo] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [dueOnAc, setDueOnAc] = useState('')
  const [fname, setFname] = useState('')
  const [chm, setChm] = useState('')
  const [chf, setChf] = useState('')
  const [reportUpload, setReportUpload] = useState(false)
  const [address, setAddress] = useState('')
  const [add2, setAdd2] = useState('')
  const [add3, setAdd3] = useState('')
  const [remarks, setRemarks] = useState('')

  // collection
  const [allChecked, setAllChecked] = useState(false)
  const [showServices, setShowServices] = useState(true)
  const [collectorId, setCollectorId] = useState('')
  const [collDt, setCollDt] = useState('')
  const [collTime, setCollTime] = useState('')
  const [area, setArea] = useState('')

  // branch + doctor
  const [branchName, setBranchName] = useState('N')
  const [agentId, setAgentId] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [requisition, setRequisition] = useState(false)
  const [osFlag, setOsFlag] = useState(false)

  // tests
  const [testSearch, setTestSearch] = useState('')
  const [testResults, setTestResults] = useState<TestOpt[]>([])
  const [testLoading, setTestLoading] = useState(false)
  const [activeIdx, setActiveIdx] = useState(0)
  const [selectedTests, setSelectedTests] = useState<SelectedTest[]>([])

  // bill summary
  const [descPct, setDescPct] = useState('')
  const [descAmt, setDescAmt] = useState('0')
  const [advance, setAdvance] = useState('0')
  const [subPaid, setSubPaid] = useState(0)
  const [subDisc, setSubDisc] = useState(0)

  // services scratch table (display-only, as in legacy)
  const [services, setServices] = useState<ServiceRow[]>([{ serviceType: '', serviceRate: '' }])

  // payment
  const [isOpd, setIsOpd] = useState(true)
  const [paymentType, setPaymentType] = useState('C')
  const [bankName, setBankName] = useState('')
  const [chequeNo, setChequeNo] = useState('')
  const [dueBillPrint, setDueBillPrint] = useState(false)
  const [barcodeCopies, setBarcodeCopies] = useState('1')

  // receipt viewer
  const [receiptList, setReceiptList] = useState<{ ReceiptNo?: string | null; ReceiptId?: string | null; ReceiptDate?: string | null; Amount?: number | null; DiscAmt?: number | null }[] | null>(null)

  // ---- lookups: Booking / Indoor (admission) / OPD (registration) / Patient / Card ----
  type LookupRow = Record<string, unknown>
  const [bookingQ, setBookingQ] = useState('')
  const [bookingRows, setBookingRows] = useState<LookupRow[]>([])
  const [bookingLoading, setBookingLoading] = useState(false)
  const [bookingOpen, setBookingOpen] = useState(false)
  const [indoorRows, setIndoorRows] = useState<LookupRow[]>([])
  const [indoorLoading, setIndoorLoading] = useState(false)
  const [indoorOpen, setIndoorOpen] = useState(false)
  const [opdRows, setOpdRows] = useState<LookupRow[]>([])
  const [opdLoading, setOpdLoading] = useState(false)
  const [opdOpen, setOpdOpen] = useState(false)
  const [patientQ, setPatientQ] = useState('')
  const [patientRows, setPatientRows] = useState<LookupRow[]>([])
  const [patientLoading, setPatientLoading] = useState(false)
  const [patientOpen, setPatientOpen] = useState(false)
  const [cardRows, setCardRows] = useState<LookupRow[]>([])
  const [cardLoading, setCardLoading] = useState(false)
  const [cardOpen, setCardOpen] = useState(false)
  // searchable dropdown filters (new + old designs share these)
  const [doctorQ, setDoctorQ] = useState('')
  const [agentQ, setAgentQ] = useState('')
  const [companyQ, setCompanyQ] = useState('')
  // department id -> name map (for Dep Print PDF)
  const [deptNames, setDeptNames] = useState<Record<number, string>>({})
  const [pdfBusy, setPdfBusy] = useState(false)
  // Dep Print sub-department picker
  const [depPickOpen, setDepPickOpen] = useState(false)
  const [depPickIds, setDepPickIds] = useState<number[]>([])
  // logged-in operator
  const [currentUserId, setCurrentUserId] = useState('')
  // admission package info (optdiagoinc / PackagesList / package windows)
  const [admPkg, setAdmPkg] = useState<Record<string, unknown>>({})
  const [cashLessId, setCashLessId] = useState(0)

  const sval = (v: unknown, fb = '') => (v === null || v === undefined ? fb : String(v))

  // ---- Diagnostic package logic (legacy CaseEntry) ----
  const parseDateSafely = (dateVal: unknown): Date | null => {
    if (!dateVal) return null
    const d = new Date(String(dateVal))
    if (Number.isNaN(d.getTime())) return null
    d.setHours(0, 0, 0, 0)
    return d
  }

  const getActivePackagesList = (adm: Record<string, unknown>): Record<string, unknown>[] => {
    if (!adm) return []
    let list: Record<string, unknown>[] = []
    try {
      if (adm.PackagesList) list = JSON.parse(String(adm.PackagesList))
    } catch {
      list = []
    }
    if (list.length === 0) {
      for (let i = 1; i <= 4; i++) {
        const pid = adm[`PackageId${i === 1 ? '' : i}`]
        if (pid && Number(pid) !== 0) {
          list.push({
            PackageId: pid,
            PackageAmount: adm[`PackageAmount${i === 1 ? '' : i}`] || 0,
            packagestart: adm[`packagestart${i === 1 ? '' : i}`],
            packagevalid: adm[`packagevalid${i === 1 ? '' : i}`],
          })
        }
      }
    }
    return list
  }

  const isDiagPackageActive = (): boolean => {
    if (!admitionId || Number(admPkg.optdiagoinc ?? 0) !== 1) return false
    const caseDay = parseDateSafely(caseDate)
    if (!caseDay) return false
    for (const pkg of getActivePackagesList(admPkg)) {
      if (pkg.PackageId && Number(pkg.PackageId) !== 0) {
        const s = parseDateSafely(pkg.packagestart)
        const e = parseDateSafely(pkg.packagevalid)
        if (s && e) {
          const start = s < e ? s : e
          const end = s > e ? s : e
          if (caseDay >= start && caseDay <= end) return true
        }
      }
    }
    return false
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pkgActive = useMemo(() => isDiagPackageActive(), [admitionId, caseDate, admPkg])

  const loadAdmissionPackage = async (admId: string) => {
    try {
      const res = await fetch(`/api/admissions/${encodeURIComponent(admId)}`).then((r) => r.json())
      if (!res.success) return
      const a = (res.data?.admission ?? {}) as Record<string, unknown>
      setAdmPkg(a)
      setCashLessId(Number(a.CashLessId ?? 0))
      setIsOpd(Number(a.CashLessId ?? 0) === 63 ? true : false)
    } catch {
      /* keep existing package state */
    }
  }

  // Legacy applies the package flag to every added test whenever the active
  // package state flips: rate zeroed + In-Pkg, and restored when it clears.
  useEffect(() => {
    setSelectedTests((prev) =>
      prev.map((t) => ({
        ...t,
        ComYN: pkgActive ? 'Y' : 'N',
        Rate: pkgActive ? 0 : Number(t.OriginalRate ?? t.Rate),
      }))
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkgActive])

  // Company / Booking / Indoor / OPD are mutually exclusive: turning one Y
  // forces the other three to N (and clears their ids). One must always stay
  // Y - turning the last Y to N is blocked with an alert. Default is OPD = Y.
  const setVisitFlag = (kind: 'company' | 'booking' | 'indoor' | 'opd', v: string) => {
    if (v === 'Y') {
      setCompanyYN(kind === 'company' ? 'Y' : 'N')
      setBookingYN(kind === 'booking' ? 'Y' : 'N')
      setIndoorYN(kind === 'indoor' ? 'Y' : 'N')
      setOpdYN(kind === 'opd' ? 'Y' : 'N')
      if (kind !== 'company') setCompanyId('')
      if (kind !== 'booking') { setBookingId(''); setBookingRows([]); setBookingOpen(false); setBookingQ('') }
      if (kind !== 'indoor') { setAdmitionId(''); setIndoorRows([]); setIndoorOpen(false) }
      if (kind !== 'opd') { setOpdid(''); setOpdRows([]); setOpdOpen(false) }
      return
    }
    const othersOn =
      (kind !== 'company' && companyYN === 'Y') ||
      (kind !== 'booking' && bookingYN === 'Y') ||
      (kind !== 'indoor' && indoorYN === 'Y') ||
      (kind !== 'opd' && opdYN === 'Y')
    if (!othersOn) {
      swalAlert('One of Company / Booking / Indoor / OPD must stay Y. To switch, set another one to Y first.')
      setError('One of Company / Booking / Indoor / OPD must stay Y')
      return
    }
    if (kind === 'company') { setCompanyYN('N'); setCompanyId('') }
    else if (kind === 'booking') { setBookingYN('N'); setBookingId(''); setBookingRows([]); setBookingOpen(false) }
    else if (kind === 'indoor') { setIndoorYN('N'); setAdmitionId(''); setIndoorRows([]); setIndoorOpen(false) }
    else { setOpdYN('N'); setOpdid(''); setOpdRows([]); setOpdOpen(false) }
  }

  const applyPatient = (p: { name?: unknown; add1?: unknown; add2?: unknown; add3?: unknown; age?: unknown; ageType?: unknown; sex?: unknown; mobile?: unknown; phone?: unknown; email?: unknown; fname?: unknown; doctorId?: unknown; agentId?: unknown; companyId?: unknown; cardNo?: unknown }) => {
    if (p.name !== undefined) setPatientName(sval(p.name))
    if (p.add1 !== undefined) setAddress(sval(p.add1))
    if (p.add2 !== undefined) setAdd2(sval(p.add2))
    if (p.add3 !== undefined) setAdd3(sval(p.add3))
    if (p.age !== undefined && sval(p.age) !== '') setAge(sval(p.age))
    if (p.ageType !== undefined && sval(p.ageType) !== '') setAgeType(sval(p.ageType, 'Y'))
    if (p.sex !== undefined && sval(p.sex) !== '') setSex(sval(p.sex, 'M').slice(0, 1).toUpperCase())
    if (p.mobile !== undefined && sval(p.mobile) !== '') setMobileNo(sval(p.mobile))
    if (p.phone !== undefined && sval(p.phone) !== '') setPhone(sval(p.phone))
    if (p.email !== undefined) setEmail(sval(p.email))
    if (p.fname !== undefined) setFname(sval(p.fname))
    if (p.doctorId !== undefined && sval(p.doctorId) !== '') setDoctorId(sval(p.doctorId))
    if (p.agentId !== undefined && sval(p.agentId) !== '') { setAgentId(sval(p.agentId)); setBranchName('Y') }
    if (p.companyId !== undefined && sval(p.companyId) !== '') setCompanyId(sval(p.companyId))
    if (p.cardNo !== undefined && sval(p.cardNo) !== '') setCardNo(sval(p.cardNo))
  }

  const pickBooking = (b: LookupRow) => {
    setVisitFlag('booking', 'Y')
    setBookingId(sval(b.BookingId))
    applyPatient({ name: b.PatientName, add1: b.Add1, add2: b.Add2, add3: b.Add3, age: b.Age, ageType: b.AgeType, sex: b.Sex, mobile: b.Phone, email: (b as Record<string, unknown>).EmailId, fname: (b as Record<string, unknown>).GurdianName, doctorId: b.DoctorId, agentId: b.AgentId, companyId: b.CompanyId, cardNo: b.CardNo })
    setBookingRows([]); setBookingOpen(false); setBookingQ('')
    setError('')
  }
  const pickIndoor = (a: LookupRow) => {
    setVisitFlag('indoor', 'Y')
    setAdmitionId(sval(a.AdmitionId))
    applyPatient({ name: a.PatientName, add1: a.Add1, add2: a.Add2, add3: a.Add3, age: a.Age, ageType: a.AgeType, sex: a.Sex, mobile: a.PhoneNo, fname: a.GurdianName, doctorId: (a as Record<string, unknown>).DoctorId ?? (a as Record<string, unknown>).RefDoctorId, companyId: a.CompanyId, cardNo: a.CardNo })
    void loadAdmissionPackage(sval(a.AdmitionId))
    setIndoorRows([]); setIndoorOpen(false)
    setError('')
  }
  const pickOpd = (p: LookupRow) => {
    setVisitFlag('opd', 'Y')
    setOpdid(sval(p.RegistrationId ?? p.RegistrationNo))
    applyPatient({ name: p.PatientName, add1: p.Add1, add2: p.Add2, add3: p.Add3, age: p.Age, ageType: p.AgeType, sex: p.Sex, mobile: p.PhoneNo, email: p.EMailId, fname: p.GurdianName, doctorId: p.DoctorId, cardNo: (p as Record<string, unknown>).CardNo })
    setOpdRows([]); setOpdOpen(false)
    setError('')
  }
  const pickPatient = (p: LookupRow) => {
    // from previous case or registration: fill demographics only, keep ids
    applyPatient({ name: p.PatientName, add1: p.Add1, add2: p.Add2, add3: p.Add3, age: p.Age, ageType: p.AgeType, sex: (p.Sex ?? p.Gender), mobile: (p.MobileNo ?? p.PhoneNo ?? p.Phone), phone: (p.Phone ?? p.PhoneNo), email: (p.Email ?? p.EMailId), fname: (p.FName ?? p.GurdianName), doctorId: p.DoctorId, agentId: p.AgentId, companyId: p.CompanyId, cardNo: p.CardNo })
    setPatientRows([]); setPatientOpen(false); setPatientQ('')
    setError('')
  }

  const searchBookings = async (q: string) => {
    const query = q.trim()
    if (query.length < 2) { setBookingRows([]); return }
    setBookingLoading(true)
    try {
      const res = await fetch(`/api/bookings/search?search=${encodeURIComponent(query)}`).then((r) => r.json())
      if (res.success) setBookingRows((res.data ?? []).slice(0, 10))
    } catch { /* keep old rows */ } finally { setBookingLoading(false) }
  }
  const searchIndoors = async (q: string) => {
    const query = q.trim()
    if (query.length < 2) { setIndoorRows([]); return }
    setIndoorLoading(true)
    try {
      const res = await fetch(`/api/admissions?search=${encodeURIComponent(query)}&limit=10`).then((r) => r.json())
      if (res.success) setIndoorRows((res.data ?? []).slice(0, 10))
    } catch { /* noop */ } finally { setIndoorLoading(false) }
  }
  const searchOpds = async (q: string) => {
    const query = q.trim()
    if (query.length < 2) { setOpdRows([]); return }
    setOpdLoading(true)
    try {
      const res = await fetch(`/api/patientregistration?search=${encodeURIComponent(query)}&limit=10`).then((r) => r.json())
      if (res.success) setOpdRows((res.data ?? res.Data ?? []).slice(0, 10))
      else {
        const alt = await fetch(`/api/patient-registration-list?q=${encodeURIComponent(query)}&limit=10`).then((r) => r.json())
        if (alt.success) setOpdRows((alt.data ?? []).slice(0, 10))
      }
    } catch { /* noop */ } finally { setOpdLoading(false) }
  }
  const searchPatients = async (q: string) => {
    const query = q.trim()
    if (query.length < 2) { setPatientRows([]); return }
    setPatientLoading(true)
    try {
      const [regs, cases] = await Promise.all([
        fetch(`/api/patientregistration?search=${encodeURIComponent(query)}&limit=6`).then((r) => r.json()).catch(() => null),
        fetch(`/api/cases?search=${encodeURIComponent(query)}&limit=6`).then((r) => r.json()).catch(() => null),
      ])
      const out: LookupRow[] = []
      if (regs?.success) out.push(...(regs.data ?? regs.Data ?? []).slice(0, 6).map((r: LookupRow) => ({ ...r, _src: 'REG' })))
      if (cases?.success) out.push(...(cases.data ?? []).slice(0, 6).map((r: LookupRow) => ({ ...r, _src: 'CASE' })))
      setPatientRows(out.slice(0, 12))
    } catch { /* noop */ } finally { setPatientLoading(false) }
  }
  const searchCards = async (q: string) => {
    const query = q.trim()
    if (query.length < 1) { setCardRows([]); return }
    setCardLoading(true)
    try {
      const res = await fetch(`/api/cases?search=${encodeURIComponent(query)}&limit=8`).then((r) => r.json())
      if (res.success) setCardRows((res.data ?? []).slice(0, 8))
    } catch { /* noop */ } finally { setCardLoading(false) }
  }

  // legacy totals: Total covers ALL rows, cancelled part is split out below
  const total = selectedTests.reduce((s, t) => s + netOf(t), 0)
  const cTestAmt = selectedTests.filter((t) => t.Cancelled === 1).reduce((s, t) => s + netOf(t), 0)
  const grossAmt = Math.max(0, total - numv(descAmt) - cTestAmt)
  const balance = Math.max(0, grossAmt - numv(advance) - subPaid - subDisc)
  const hasMultipleReceipts = Boolean(editId && (receiptList?.length ?? 0) > 1)
  const serviceTotal = services.reduce((s, r) => s + numv(r.serviceRate), 0)

  useEffect(() => {
    const t = setTimeout(() => {
      Promise.all([
        fetch('/api/doctors?status=on').then((r) => r.json()),
        fetch('/api/collectors?search=&limit=200').then((r) => r.json()),
        fetch('/api/agents?search=&limit=200').then((r) => r.json()),
        fetch('/api/companies?partyType=D').then((r) => r.json()),
        fetch('/api/diagnostic-subdepartments').then((r) => r.json()).catch(() => ({ success: false })),
        fetch('/api/auth/me').then((r) => r.json()).catch(() => null),
      ])
        .then(([d, c, a, co, depts, me]) => {
          if (d.success) setDoctors(d.data ?? [])
          if (c.success) setCollectors(c.data ?? [])
          if (a.success) setAgents(a.data ?? [])
          if (co.success) setCompanies(co.data ?? [])
          if (depts.success) {
            const map: Record<number, string> = {}
            for (const row of (depts.data ?? []) as { SubDepartmentId?: number; SubDepartment?: string }[]) {
              if (row.SubDepartmentId != null) map[row.SubDepartmentId] = row.SubDepartment ?? `Dept ${row.SubDepartmentId}`
            }
            setDeptNames(map)
          }
          if (me?.user?.userName) setCurrentUser(String(me.user.userName))
          if (me?.user?.userId) {
            setCurrentUserId(String(me.user.userId))
            setReceivedBy((prev) => prev || String(me.user.userId))
          }
        })
        .catch(() => setError('Failed to load reference data'))
    }, 0)
    return () => clearTimeout(t)
  }, [])

  const resetForm = () => {
    setCompanyYN('N'); setBookingYN('N'); setIndoorYN('N'); setOpdYN('Y')
    setCaseDate(todayStr()); setCaseTime(nowTime()); setClearingDate('')
    setCaseS(''); setReceivedBy(''); setSlipNo('')
    setBookingId(''); setAdmitionId(''); setOpdid('')
    setCardNo(''); setCardExpiry(''); setNewUid(false); setPpr(''); setPatientName('')
    setAge(''); setAgeType('Y'); setAge2(''); setAge2Type(''); setSex('M')
    setMobileNo(''); setPhone(''); setEmail(''); setDueOnAc('')
    setFname(''); setChm(''); setChf(''); setReportUpload(false)
    setAddress(''); setAdd2(''); setAdd3(''); setRemarks('')
    setCollectorId(''); setCollDt(''); setCollTime(''); setArea('')
    setBranchName('N'); setAgentId(''); setDoctorId(''); setCompanyId('')
    setRequisition(false); setOsFlag(false)
    setTestSearch(''); setTestResults([]); setSelectedTests([])
    setDescPct(''); setDescAmt('0'); setAdvance('0'); setSubPaid(0); setSubDisc(0)
    setServices([{ serviceType: '', serviceRate: '' }])
    setIsOpd(true); setPaymentType('C'); setBankName(''); setChequeNo('')
    setDueBillPrint(false); setReceiptList(null)
    setBookingQ(''); setBookingRows([]); setBookingOpen(false)
    setIndoorRows([]); setIndoorOpen(false); setOpdRows([]); setOpdOpen(false)
    setPatientQ(''); setPatientRows([]); setPatientOpen(false)
    setCardRows([]); setCardOpen(false)
    setDoctorQ(''); setAgentQ(''); setCompanyQ(''); setCollectorSearch('')
    setError('')
  }

  const fillFromCase = (c: Record<string, unknown>) => {
    const str = (v: unknown, fb = '') => (v === null || v === undefined ? fb : String(v))
    setCompanyYN(c.CompanyId ? 'Y' : 'N')
    setBookingYN(c.BookingId ? 'Y' : 'N')
    setIndoorYN(String(c.AdmitionYN ?? 'N') === 'Y' ? 'Y' : 'N')
    setOpdYN(String(c.OPDYN ?? 'Y'))
    setCaseDate(String(c.CaseDate ? String(c.CaseDate).slice(0, 10) : todayStr()))
    setCaseTime(String(c.CaseTime ?? nowTime()).slice(0, 5))
    setClearingDate(c.ClearingDate ? String(c.ClearingDate).slice(0, 10) : '')
    setCaseS(str(c.CaseS))
    setReceivedBy(str(c.ValueEntryBy))
    setSlipNo(str(c.SlipNo))
    setBookingId(str(c.BookingId))
    setAdmitionId(str(c.AdmitionId))
    setOpdid(str(c.OPDID))
    setCardNo(str(c.CardNo))
    setPpr(str(c.PPr))
    setPatientName(str(c.PatientName))
    setAge(str(c.Age))
    setAgeType(str(c.AgeType, 'Y'))
    setAge2(str(c.AgeD))
    setAge2Type(str(c.AgeTypeD))
    setSex(str(c.Sex, 'M'))
    setMobileNo(str(c.MobileNo))
    setPhone(str(c.Phone))
    setEmail(str(c.Email))
    setFname(str(c.FName))
    setChm(str(c.CHM))
    setChf(str(c.CHF))
    setAddress(str(c.Add1))
    setAdd2(str(c.Add2))
    setAdd3(str(c.Add3))
    setRemarks(str(c.Remarks))
    setCollectorId(str(c.CollectorId))
    setCollDt(c.CollDt ? String(c.CollDt).slice(0, 10) : '')
    setCollTime(str(c.CollTime))
    setArea(str(c.Area))
    setBranchName(c.AgentId ? 'Y' : 'N')
    setAgentId(str(c.AgentId))
    setDoctorId(str(c.DoctorId))
    setCompanyId(str(c.CompanyId))
    setRequisition(String(c.req ?? '0') === '1')
    setOsFlag(String(c.OutSideSmple ?? '0') === '1')
    setIsOpd(c.CaseP !== 'IP')
    setPaymentType(str(c.PaymentType, 'C'))
    setBankName(str(c.BankName))
    setChequeNo(str(c.ChequeNo))
    setDueBillPrint(Number(c.DueBillPrint ?? 0) === 1)
    const pct = str(c.Desc)
    setDescPct(pct === '0' ? '' : pct)
    setDescAmt(str(c.DescAmt, '0'))
    const tests = ((c.tests ?? []) as Record<string, unknown>[]).map((t) => ({
      TestId: Number(t.TestId ?? 0),
      TestName: String(t.TestName || `Test #${t.TestId}`),
      Rate: Number(t.Rate ?? 0),
      Cancelled: Number(t.CancelTast) === 1 ? 1 : 0,
      DeliveryDate: t.DeliveryDate ? String(t.DeliveryDate).slice(0, 10) : todayStr(),
      DeliveryTime: String(t.DeliveryTime ?? '07:00 PM'),
      ComYN: (String(t.ComYN ?? 'N').toUpperCase() === 'Y' ? 'Y' : 'N') as 'Y' | 'N',
      SubDepartmentId: t.SubDepartmentId ? Number(t.SubDepartmentId) : null,
    }))
    setSelectedTests(tests)
    const receipts = (c.receipts ?? []) as { ReceiptNo?: string | null; ReceiptId?: string | null; ReceiptDate?: string | null; Amount?: number | null; DiscAmt?: number | null }[]
    setReceiptList(receipts)
    const adv = receipts.length > 0 ? Number(receipts[0].Amount ?? 0) : Number(c.Advance ?? 0)
    const laterPaid = receipts.slice(1).reduce((s, r) => s + Number(r.Amount ?? 0), 0)
    const laterDisc = receipts.slice(1).reduce((s, r) => s + Number(r.DiscAmt ?? 0), 0)
    setAdvance(String(adv))
    setSubPaid(laterPaid)
    setSubDisc(laterDisc)
  }

  useEffect(() => {
    if (!editId) return
    const t = setTimeout(() => {
      fetch(`/api/cases/${editId}`)
        .then((r) => r.json())
        .then((res) => {
          if (!res.success) {
            setError(res.message || 'Failed to load case')
            setLoading(false)
            return
          }
          fillFromCase(res.data ?? {})
          // IPD cases pull the admission's package info (optdiagoinc /
          // PackagesList / package windows) so the package flag works.
          const c = (res.data ?? {}) as Record<string, unknown>
          if (c.AdmitionId) {
            void loadAdmissionPackage(String(c.AdmitionId))
          }
          setLoading(false)
        })
        .catch(() => {
          setError('Network error loading case')
          setLoading(false)
        })
    }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId])

  // PackageManagement → “Case Entry” carries the package booking through
  // sessionStorage (Next has no router state). Prefill the patient and map the
  // package inclusions onto real test-master rows so the case can be saved.
  useEffect(() => {
    if (editId) return
    let raw: string | null = null
    try {
      raw = sessionStorage.getItem('lords:package-entry-prefill')
    } catch {
      /* ignore */
    }
    if (!raw) return
    try {
      sessionStorage.removeItem('lords:package-entry-prefill')
    } catch {
      /* ignore */
    }
    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(raw)
    } catch {
      return
    }
    const pd = (parsed?.packageData ?? null) as Record<string, unknown> | null
    if (!pd) return

    let cancelled = false
    const timer = setTimeout(() => {
      if (cancelled) return
      setPatientName(String(pd.patient_name ?? ''))
      setMobileNo(String(pd.patient_phone ?? ''))
      setEmail(String(pd.patient_email ?? ''))
      setAddress(String(pd.patient_address ?? ''))
      if (pd.patient_age !== undefined && pd.patient_age !== null && String(pd.patient_age) !== '') {
        setAge(String(pd.patient_age))
      }
      const gender = String(pd.patient_gender ?? '').toLowerCase()
      setSex(gender.startsWith('f') ? 'F' : gender.startsWith('m') ? 'M' : '')

      if (pd.package_name) {
        setRemarks(`Package Booking #${pd.id || ""}: ${pd.package_name}`)
      }

      const inclusions = (pd.tests ?? pd.services ?? []) as Record<string, unknown>[]
      const names = inclusions
        .map((s) => s.test_name ?? s.serviceName ?? s.name ?? s.TestName)
        .map((n) => String(n ?? "").trim())
        .filter(Boolean)
      if (names.length === 0) return

      // Legacy CaseEntry adds the package's tests immediately, even when the
      // name cannot be matched to the test master. Do the same so every test
      // name appears in the ledger; then upgrade to real test-master rows when
      // a match is found.
      const baseDate = todayStr()
      const fallbackRows: SelectedTest[] = inclusions
        .map((s, idx) => {
          // `s.id` is the package-service row id, not a test-master id.
          const rawId = Number(s.TestId ?? s.test_id)
          const name = String(
            s.test_name ?? s.serviceName ?? s.name ?? s.TestName ?? ""
          ).trim()
          if (!name) return null
          return {
            TestId: Number.isFinite(rawId) && rawId > 0 ? rawId : -(idx + 1),
            TestName: name,
            Rate: 0,
            OriginalRate: 0,
            Cancelled: 0,
            DeliveryDate: baseDate,
            DeliveryTime: "07:00 PM",
            ComYN: pkgActive ? "Y" : "N",
            SubDepartmentId: null,
          } as SelectedTest
        })
        .filter(Boolean) as SelectedTest[]

      if (fallbackRows.length > 0) {
        setSelectedTests((prev) => {
          const existing = new Set(prev.map((t) => String(t.TestName).toLowerCase()))
          return [
            ...prev,
            ...fallbackRows.filter((t) => !existing.has(t.TestName.toLowerCase())),
          ]
        })
      }

      void (async () => {
        const resolved = new Map<string, TestOpt>()
        for (const name of names) {
          // Try the full label first, then progressively simpler keywords so
          // names like "CBC (Complete Haemogram)" still resolve to the master
          // test "CBC (COMPLETE BLOOD COUNT)".
          const queries = Array.from(
            new Set(
              [
                name,
                name.replace(/\([^)]*\)/g, "").trim(),
                ...name
                  .split(/[^A-Za-z0-9]+/)
                  .map((w) => w.trim())
                  .filter((w) => w.length >= 3)
                  .slice(0, 2),
              ].filter(Boolean)
            )
          )
          for (const q of queries) {
            try {
              const res = await fetch(
                `/api/tests?page=1&limit=5&test=${encodeURIComponent(q)}`
              ).then((r) => r.json())
              const t = (res.data ?? [])[0] as TestOpt | undefined
              if (t) {
                resolved.set(name.toLowerCase(), t)
                break
              }
            } catch {
              /* keep trying simpler keywords */
            }
          }
        }
        if (cancelled || resolved.size === 0) return
        setSelectedTests((prev) => {
          const used = new Set(
            prev.map((t) => Number(t.TestId)).filter((id) => Number.isFinite(id) && id > 0)
          )
          return prev.map((row) => {
            if (Number(row.TestId) > 0) return row
            const hit = resolved.get(String(row.TestName).toLowerCase())
            if (!hit) return row
            const id = Number(hit.TestId)
            if (!Number.isFinite(id) || used.has(id)) return row
            used.add(id)
            const rate = Number(hit.Rate ?? 0)
            return {
              ...row,
              TestId: id,
              TestName: hit.Test || row.TestName,
              Rate: pkgActive ? 0 : rate,
              OriginalRate: rate,
              SubDepartmentId: hit.SubDepartmentId ? Number(hit.SubDepartmentId) : null,
            }
          })
        })
      })()
    }, 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId])

  // Legacy recomputes the discount amount from the % whenever the total moves.
  useEffect(() => {
    if (numv(descPct) > 0 && total > 0) {
      setDescAmt(String(round2((total * numv(descPct)) / 100)))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total])

  const onDescPct = (v: string) => {
    setDescPct(v)
    if (total > 0 && numv(v) >= 0) setDescAmt(String(round2((total * numv(v)) / 100)))
    else if (numv(v) === 0) setDescAmt('0')
  }
  const onDescAmt = (v: string) => {
    setDescAmt(v)
    setDescPct(total > 0 && numv(v) > 0 ? String(round2((numv(v) * 100) / total * 10) / 10) : '')
  }

  // Receipt Amt / Advance can never exceed the bill amount (Due would go
  // negative). Clamp + show an auto-dismissing info alert.
  const onAdvanceChange = (v: string) => {
    const maxAdv = Math.max(0, grossAmt - subPaid - subDisc)
    if (numv(v) > maxAdv) {
      swalInfo('Receipt amount cannot be more than the bill (due) amount')
      setAdvance(String(maxAdv))
      return
    }
    setAdvance(v)
  }

  const searchTests = useCallback(
    async (page = 1) => {
      if (!testSearch.trim()) {
        setTestResults([])
        return
      }
      setTestLoading(true)
      try {
        const qs = new URLSearchParams({ page: String(page), limit: '10', test: testSearch.trim() })
        const res = await fetch(`/api/tests?${qs.toString()}`).then((r) => r.json())
        if (res.success) setTestResults(res.data ?? [])
      } catch {
        setError('Failed to search tests')
      } finally {
        setTestLoading(false)
      }
    },
    [testSearch]
  )

  const addTest = (t: TestOpt) => {
    if (selectedTests.some((s) => s.TestId === t.TestId)) {
      setError('This test is already added')
      return
    }
    // Indoor admissions bill at BRate, outdoor at Rate (legacy inOutRate).
    const rate = indoorYN === 'Y' ? Number(t.BRate ?? t.Rate ?? 0) : Number(t.Rate ?? 0)
    setSelectedTests((prev) => [
      ...prev,
      {
        TestId: t.TestId,
        TestName: t.Test || `Test #${t.TestId}`,
        Rate: pkgActive ? 0 : rate,
        OriginalRate: rate,
        Cancelled: 0,
        DeliveryDate: todayStr(),
        DeliveryTime: '07:00 PM',
        ComYN: pkgActive ? 'Y' : 'N',
        SubDepartmentId: t.SubDepartmentId ? Number(t.SubDepartmentId) : null,
      },
    ])
    setError('')
  }

  // Suggestions hide already-added tests so Enter/clicks can add many in a row.
  const visibleResults = useMemo(
    () => testResults.filter((t) => !selectedTests.some((s) => s.TestId === t.TestId)),
    [testResults, selectedTests]
  )
  const hi = visibleResults.length > 0 ? Math.min(activeIdx, visibleResults.length - 1) : 0

  // Typeahead: start filtering once 2 letters are typed.
  useEffect(() => {
    const q = testSearch.trim()
    if (q.length < 2) {
      setTestResults([])
      return
    }
    const timer = setTimeout(() => {
      searchTests(1)
    }, 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testSearch])

  useEffect(() => {
    setActiveIdx(0)
  }, [testResults])

  const handleTestKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIdx((i) => Math.min(i + 1, Math.max(visibleResults.length - 1, 0)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIdx((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      if (visibleResults.length > 0) {
        e.preventDefault()
        addTest(visibleResults[hi])
      } else {
        searchTests(1)
      }
    } else if (e.key === 'Escape') {
      setTestResults([])
    }
  }

  const closeResultsOnBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTestResults([])
  }

  const updateTest = (idx: number, patch: Partial<SelectedTest>) => {
    setSelectedTests((prev) => prev.map((t, i) => (i === idx ? { ...t, ...patch } : t)))
  }
  const removeTest = (idx: number) => {
    setSelectedTests((prev) => prev.filter((_, i) => i !== idx))
  }
  const cancelAllTests = () => {
    setSelectedTests((prev) => {
      const anyOpen = prev.some((t) => t.Cancelled !== 1)
      return prev.map((t) => ({ ...t, Cancelled: anyOpen ? 1 : 0 }))
    })
  }

  const updateService = (idx: number, patch: Partial<ServiceRow>) =>
    setServices((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)))

  const intOrNull = (v: string) => {
    const t = v.trim()
    if (!t) return null
    const n = Number(t)
    return Number.isNaN(n) ? null : Math.trunc(n)
  }

  const buildCaseBody = () => ({
    // Indoor = IP unless the admission is a cashless (63) counter case (legacy).
    CaseP: indoorYN === 'Y' && cashLessId !== 63 ? 'IP' : isOpd ? 'OP' : 'IP',
    CaseS: caseS.trim() || (indoorYN === 'Y' && cashLessId !== 63 ? 'I' : isOpd ? 'O' : 'I'),
    PatientP: indoorYN === 'Y' && cashLessId !== 63 ? 'IP' : isOpd ? 'OP' : 'IP',
    PatientS: indoorYN === 'Y' && cashLessId !== 63 ? 'IP' : isOpd ? 'OP' : 'IP',
    CaseDate: caseDate,
    CaseTime: caseTime || null,
    ClearingDate: clearingDate || null,
    ValueEntryBy: currentUserId ? Number(currentUserId) : intOrNull(receivedBy),
    SlipNo: intOrNull(slipNo),
    BookingId: bookingYN === 'Y' ? bookingId.trim() || null : null,
    AdmitionYN: indoorYN,
    AdmitionId: indoorYN === 'Y' ? admitionId.trim() || null : null,
    OPDYN: opdYN,
    OPDID: opdYN === 'Y' ? opdid.trim() || null : null,
    CardNo: cardNo.trim() || null,
    PPr: ppr || null,
    PaymentType: paymentType,
    PatientName: patientName || null,
    FName: fname || null,
    MobileNo: mobileNo.trim() || null,
    Phone: phone.trim() || null,
    Email: email || null,
    Age: age ? numv(age) : null,
    AgeType: ageType,
    AgeD: age2 ? numv(age2) : null,
    AgeTypeD: age2Type || null,
    Sex: sex,
    Add1: address || null,
    Add2: add2 || null,
    Add3: add3 || null,
    CHM: chm ? numv(chm) : null,
    CHF: chf ? numv(chf) : null,
    DoctorId: doctorId ? numv(doctorId) : null,
    AgentId: agentId ? numv(agentId) : null,
    CollectorId: collectorId ? numv(collectorId) : null,
    CollDt: collDt || null,
    CollTime: collTime.trim() || null,
    Area: area.trim() || null,
    CompanyId: companyYN === 'Y' && companyId ? numv(companyId) : null,
    BankName: bankName.trim() || null,
    ChequeNo: chequeNo.trim() || null,
    DueBillPrint: dueBillPrint ? 1 : 0,
    req: requisition ? '1' : '0',
    OutSideSmple: osFlag ? '1' : '0',
    Total: round2(total),
    Desc: numv(descPct),
    DescAmt: numv(descAmt),
    CTestAmt: round2(cTestAmt),
    GrossAmt: grossAmt,
    Advance: numv(advance),
    Balance: balance,
    Remarks: remarks || null,
    Cashless: 0,
  })

  const validate = () => {
    if (companyYN !== 'Y' && bookingYN !== 'Y' && indoorYN !== 'Y' && opdYN !== 'Y')
      return { section: 'sec-case', message: 'One of Company / Booking / Indoor / OPD must be Y' }
    if (!patientName.trim()) return { section: 'sec-case', message: 'Patient name is required' }
    if (!(numv(age) > 0)) return { section: 'sec-case', message: 'Age must be greater than 0' }
    if (!sex.trim()) return { section: 'sec-case', message: 'Sex is required' }
    if (!address.trim() && !add2.trim() && !add3.trim())
      return { section: 'sec-case', message: 'At least one address line is required' }
    if (selectedTests.length === 0) return { section: 'sec-tests', message: 'Add at least one test' }
    return null
  }

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const save = async () => {
    const problem = validate()
    if (problem) {
      scrollToSection(problem.section)
      setError(problem.message)
      return
    }
    setSaving(true)
    setError('')
    try {
      const caseBody = buildCaseBody()
      let caseId = editId
      if (editId) {
        const res = await fetch(`/api/cases/${editId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(caseBody),
        }).then((r) => r.json())
        if (!res.success) {
          setError(res.message || 'Failed to update case')
          return
        }
      } else {
        const res = await fetch('/api/cases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(caseBody),
        }).then((r) => r.json())
        if (!res.success || !res.data?.CaseId) {
          setError(res.message || 'Failed to create case')
          return
        }
        caseId = res.data.CaseId
      }

      const testRows = selectedTests.map((t) => ({
        TestId: t.TestId,
        Rate: netOf(t),
        NetRate: netOf(t),
        CancelTast: t.Cancelled === 1 ? 1 : 2,
        DeliveryDate: t.DeliveryDate || null,
        DeliveryTime: t.DeliveryTime.trim() || null,
        ComYN: t.ComYN,
        Profile: 'N',
        Remarks: null,
      }))
      const tRes = await fetch(`/api/cases/${caseId!}/tests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testRows),
      }).then((r) => r.json())
      if (!tRes.success) {
        setError(tRes.message || 'Failed to save test details')
        return
      }

      const advanceAmt = numv(advance)
      const method = PAY_METHOD[paymentType] ?? 'Cash'
      const mrPayload = {
        Amount: advanceAmt,
        BillAmount: grossAmt,
        Desc: numv(descPct),
        DiscAmt: numv(descAmt),
        CBalAmt: grossAmt,
        BalanceAmt: Math.max(0, grossAmt - advanceAmt),
        TypeofReceipt: 1,
        DiscOtherId: 1,
        DiscChk: 'Y',
        HeadId: 'HEAD001',
        ReffType: paymentType,
        MRType: paymentType,
        AgentDiscId: 1,
        TDS: 0,
        AdjAmt: 0,
        BankName: bankName.trim() || null,
        ChequeNo: chequeNo.trim() || null,
        paymentMethods: [{ method, amount: advanceAmt }],
        Narration: advanceAmt > 0 ? `${method} ${money(advanceAmt)}` : null,
      }
      if (editId) {
        const detail = await fetch(`/api/cases/${editId}`).then((r) => r.json())
        const receipts = detail.success ? detail.data?.receipts ?? [] : []
        if (receipts.length > 0) {
          const rid = receipts[0].ReceiptId
          await fetch(`/api/money-receipts/${rid}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(mrPayload),
          })
        } else {
          await fetch('/api/money-receipts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ReffId: editId,
              ReceiptDate: caseDate,
              Remarks: remarks || 'Receipt',
              ...mrPayload,
            }),
          })
        }
      } else if (caseId) {
        // Legacy CaseEntry always creates the 1st Money Receipt even when Advance is 0
        const res = await fetch('/api/money-receipts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ReffId: caseId,
            ReceiptDate: caseDate,
            Remarks: remarks || 'Receipt',
            ...mrPayload,
          }),
        }).then((r) => r.json())
        if (!res.success) {
          setError('Case saved but receipt failed: ' + (res.message || 'unknown error'))
          return
        }
      }

      router.push('/CaseList')
    } catch {
      setError('Network error while saving')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!editId) return
    if (!(await swalConfirm(`Delete case ${editId}?`))) return
    setDeleting(true)
    setError('')
    try {
      const res = await fetch(`/api/cases/${editId}`, { method: 'DELETE' }).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Delete failed')
        return
      }
      router.push('/CaseList')
    } catch {
      setError('Network error during delete')
    } finally {
      setDeleting(false)
    }
  }

  const handleUndo = async () => {
    if (!editId) {
      resetForm()
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`/api/cases/${editId}`).then((r) => r.json())
      if (res.success) fillFromCase(res.data ?? {})
    } catch {
      setError('Network error reloading case')
    } finally {
      setLoading(false)
    }
  }

  const loadReceipts = async () => {
    if (!editId) {
      setReceiptList([])
      return
    }
    try {
      const res = await fetch(`/api/cases/${editId}`).then((r) => r.json())
      setReceiptList(res.success ? (res.data?.receipts ?? []) : [])
    } catch {
      setReceiptList([])
    }
  }

  const doctorName = doctors.find((d) => String(d.DoctorId) === doctorId)?.Doctor ?? ''
  const modeLabel = PAY_LABEL[paymentType] ?? paymentType

  const companyName =
    companies.find((x) => String(x.PartyId) === String(companyId))?.PartyName ?? ''

  /** Header PDF buttons: Bill / Com Bill / Dep Print — prints the legacy layout. */
  const openDepPicker = () => {
    const problem = validate()
    if (problem) {
      scrollToSection(problem.section)
      setError(problem.message)
      return
    }
    const ids = [...new Set(selectedTests.map((t) => Number(t.SubDepartmentId ?? 0)))]
    if (ids.length === 0) {
      setError('No sub-departments to print')
      return
    }
    setDepPickIds(ids)
    setDepPickOpen(true)
  }

  const handlePdfPrint = async (kind: 'bill' | 'com' | 'dep', deptIds?: number[]) => {
    const problem = validate()
    if (problem) {
      scrollToSection(problem.section)
      setError(problem.message)
      return
    }
    setPdfBusy(true)
    setError('')
    try {
      const settings = await (async () => {
        try {
          const res = await fetch('/api/hospital-settings')
          const json = await res.json()
          if (res.ok && json?.success && json?.data) return json.data as Record<string, unknown>
        } catch {}
        return {}
      })()
      const { buildCasePrintHtml } = await import('@/lib/case-print-html')
      const html = buildCasePrintHtml(
        {
          kind,
          CaseId: editId ?? null,
          CaseNo: editId ?? null,
          CaseDate: caseDate,
          CaseTime: caseTime,
          PatientName: patientName,
          MobileNo: mobileNo || phone,
          Add1: address,
          Add2: add2,
          Add3: add3,
          Age: age,
          AgeType: ageType,
          Sex: sex,
          DoctorName: doctorName,
          CompanyName: companyName,
          PaymentMode: modeLabel,
          BankName: bankName,
          ChequeNo: chequeNo,
          Total: total,
          DescPct: numv(descPct),
          DescAmt: numv(descAmt),
          CancelAmt: cTestAmt,
          Gross: grossAmt,
          Advance: numv(advance),
          Balance: balance,
          lines: selectedTests.map((t) => ({
            TestName: t.TestName,
            NetRate: netOf(t),
            CancelTast: t.Cancelled === 1 ? 1 : 0,
            DeliveryDate: t.DeliveryDate,
            SubDepartmentId: t.SubDepartmentId ?? null,
          })),
          deptNames,
          PrintedBy: currentUser || 'Admin',
          SelectedDepts: deptIds,
        },
        {
          hospitalName: String(settings.hospitalName ?? ''),
          address: String(settings.address ?? ''),
          phone: String(settings.phone ?? ''),
          email: String(settings.email ?? ''),
          website: String(settings.website ?? ''),
          logoTimestamp: Number(settings.logoTimestamp) || undefined,
        }
      )
      const win = window.open('', '_blank')
      if (!win) {
        setError('Popup blocked - allow popups to print')
        return
      }
      win.document.open()
      win.document.write(html)
      win.document.close()
      win.onload = () => win.print()
    } catch (e) {
      console.error('Print failed:', e)
      setError(e instanceof Error ? e.message : 'Could not print')
    } finally {
      setPdfBusy(false)
    }
  }

  /** BarCode Print — renders CODE128 barcodes for the case no (legacy design). */
  const handleBarcodePrint = () => {
    const caseNo = editId || caseS || patientName || ''
    if (!caseNo) {
      swalInfo('Case No not available')
      return
    }
    const count = Math.max(1, Number(barcodeCopies) || 1)
    const boxes = Array.from({ length: count }, (_, i) => `
      <div class="barcode-container"><svg id="barcode-${i}"></svg><div class="barcode-text">${caseNo.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div></div>`).join('')
    const html = `<!DOCTYPE html>
      <html>
      <head>
        <title>Barcode - ${caseNo}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          @page { size: A4 portrait; margin: 10mm; }
          body { margin: 0; padding: 0; background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; gap: 40px; }
          .barcode-container { text-align: center; }
          .barcode-text { font-family: monospace; font-size: 14px; margin-top: 5px; }
        </style>
      </head>
      <body>
        ${boxes}
      </body>
      </html>`
    const win = window.open('', '', 'width=600,height=500')
    if (!win) {
      setError('Popup blocked - allow popups to print')
      return
    }
    win.document.open()
    win.document.write(html)
    win.document.close()
    // Render barcodes directly into the child window's SVG elements.
    for (let i = 0; i < count; i++) {
      const el = win.document.getElementById(`barcode-${i}`)
      if (el) {
        try {
          JsBarcode(el, caseNo, {
            format: 'CODE128',
            width: 2,
            height: 80,
            displayValue: false,
            margin: 0,
          })
        } catch {
          /* never break the print over a render failure */
        }
      }
    }
    setTimeout(() => {
      win.print()
      win.close()
    }, 400)
  }

  const handleBillPrint = async () => {
    const problem = validate()
    if (problem) {
      scrollToSection(problem.section)
      setError(problem.message)
      return
    }
    setPdfBusy(true)
    setError('')
    try {
      const settings = await (async () => {
        try {
          const res = await fetch('/api/hospital-settings')
          const json = await res.json()
          if (res.ok && json?.success && json?.data) return json.data as Record<string, unknown>
        } catch {}
        return {}
      })()
      const { buildCasePrintHtml } = await import('@/lib/case-print-html')
      const html = buildCasePrintHtml(
        {
          kind: 'bill',
          CaseId: editId ?? null,
          CaseNo: editId ?? null,
          CaseDate: caseDate,
          CaseTime: caseTime,
          PatientName: patientName,
          MobileNo: mobileNo || phone,
          Add1: address,
          Add2: add2,
          Add3: add3,
          Age: age,
          AgeType: ageType,
          Sex: sex,
          DoctorName: doctorName,
          CompanyName: companyName,
          PaymentMode: modeLabel,
          BankName: bankName,
          ChequeNo: chequeNo,
          Total: total,
          DescPct: numv(descPct),
          DescAmt: numv(descAmt),
          CancelAmt: cTestAmt,
          Gross: grossAmt,
          Advance: numv(advance),
          Balance: balance,
          lines: selectedTests.map((t) => ({
            TestName: t.TestName,
            NetRate: netOf(t),
            CancelTast: t.Cancelled === 1 ? 1 : 0,
            DeliveryDate: t.DeliveryDate,
            SubDepartmentId: t.SubDepartmentId ?? null,
          })),
          deptNames,
          PrintedBy: currentUser || 'Admin',
        },
        {
          hospitalName: String(settings.hospitalName ?? ''),
          address: String(settings.address ?? ''),
          phone: String(settings.phone ?? ''),
          email: String(settings.email ?? ''),
          website: String(settings.website ?? ''),
          logoTimestamp: Number(settings.logoTimestamp) || undefined,
        }
      )
      const win = window.open('', '', 'width=820,height=900')
      if (!win) {
        setError('Popup blocked - allow popups to print')
        return
      }
      win.document.open()
      win.document.write(html)
      win.document.close()
      win.onload = () => win.print()
    } catch (e) {
      console.error('Bill print failed:', e)
      setError(e instanceof Error ? e.message : 'Could not print the bill')
    } finally {
      setPdfBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-slate-400">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading case...
      </div>
    )
  }

  const sections = [
    { id: 'sec-case', label: 'Case & Patient', Icon: UserRound },
    { id: 'sec-tests', label: 'Tests & Billing', Icon: FlaskConical },
    { id: 'sec-payment', label: 'Payment & Receipt', Icon: Wallet },
  ]

  return (
    <div
      className="-mt-2 flex min-h-0 flex-col gap-2 lg:-mt-4"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
      {/* ---------------------------------------------------------- shared hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-sky-950 via-blue-900 to-indigo-800 px-3 py-2 text-white shadow-lg">
        <div className="orb left-[6%] top-[-70%] h-[18rem] w-[18rem] bg-cyan-400/25" aria-hidden />
        <div className="orb right-[-3%] bottom-[-90%] h-[20rem] w-[20rem] bg-indigo-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex items-center gap-2 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex min-w-0 shrink-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 shadow-inner backdrop-blur">
              <FilePlus2 className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[13px] leading-tight font-black tracking-wide uppercase">
                {editId ? `Case Entry - ${editId}` : 'New Case Entry'}
              </h1>
              <p className="hidden truncate text-[10px] leading-tight font-semibold text-sky-100 lg:block">
                {patientName || 'No patient yet'}
                {currentUser ? ` · by ${currentUser}` : ''}
              </p>
            </div>
          </div>
          <div className="hidden min-w-0 items-center gap-1.5 text-[10px] font-bold md:flex">
            <span className="rounded-full bg-white/15 px-2 py-0.5 whitespace-nowrap tabular-nums backdrop-blur">
              {selectedTests.length} test{selectedTests.length === 1 ? '' : 's'}
            </span>
            <span className="hidden rounded-full bg-white/15 px-2 py-0.5 whitespace-nowrap tabular-nums backdrop-blur xl:block">
              Total ₹{money(total)}
            </span>
            <span className="hidden rounded-full bg-white/15 px-2 py-0.5 whitespace-nowrap tabular-nums backdrop-blur xl:block">
              Gross ₹{money(grossAmt)}
            </span>
            <span className={`rounded-full px-2 py-0.5 whitespace-nowrap tabular-nums backdrop-blur ${balance > 0 ? 'bg-amber-400 font-black text-amber-950' : 'bg-white/15'}`}>
              Due ₹{money(balance)}
            </span>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <span className="flex rounded-lg bg-black/25 p-0.5" title="Design">
              {(['old', 'new'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDesign(d)}
                  className={`rounded-md px-2 py-1 text-[10px] font-black whitespace-nowrap transition ${
                    design === d ? 'bg-white text-blue-950 shadow' : 'text-white/70 hover:text-white'
                  }`}
                >
                  {d === 'new' ? 'New' : 'Old'}
                </button>
              ))}
            </span>
            <span className="flex rounded-lg bg-black/25 p-0.5" title="Print PDF">
              {(['bill', 'com', 'dep'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={pdfBusy}
                  onClick={() => (k === 'dep' ? openDepPicker() : handlePdfPrint(k))}
                  className="rounded-md px-2 py-1 text-[10px] font-black whitespace-nowrap transition hover:bg-white/20 disabled:opacity-50"
                >
                  {pdfBusy ? '…' : k === 'bill' ? 'Bill' : k === 'com' ? 'Com Bill' : 'Dep Print'}
                </button>
              ))}
            </span>
            {!readOnly && (
              <>
                <button type="button" onClick={resetForm} title="New (clear form)"
                  className="rounded-lg bg-white/15 px-2 py-1.5 text-[10px] font-black transition hover:bg-white/30">
                  New
                </button>
                <button type="button" onClick={handleUndo} title="Undo (reload)"
                  className="rounded-lg bg-white/15 px-2 py-1.5 text-[10px] font-black transition hover:bg-white/30">
                  Undo
                </button>
              </>
            )}
            {editId && !readOnly && (
              <button type="button" onClick={handleDelete} disabled={deleting} title="Delete"
                className="rounded-lg bg-red-500/80 px-2 py-1.5 text-[10px] font-black transition hover:bg-red-500 disabled:opacity-50">
                {deleting ? '…' : 'Delete'}
              </button>
            )}
            {embedded ? (
              <button type="button" onClick={onClose} title="Close"
                className="rounded-lg bg-white/15 px-2 py-1.5 text-[10px] font-black transition hover:bg-white/30">
                Close
              </button>
            ) : (
              <Link href="/CaseList" title="Exit"
                className="rounded-lg bg-white/15 px-2 py-1.5 text-[10px] font-black transition hover:bg-white/30">
                Exit
              </Link>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {depPickOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDepPickOpen(false)}>
          <div className="w-[360px] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-2 text-[12px] font-black uppercase tracking-wider text-slate-700">
              Select Sub Department
            </h3>
            <div className="max-h-56 space-y-1 overflow-y-auto">
              {depPickIds.map((id) => {
                const name = deptNames[id] || (id === 0 ? 'GENERAL' : `Dept ${id}`)
                return (
                  <label key={id} className="flex cursor-pointer items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5 text-[12px] font-bold text-slate-700 hover:bg-slate-100">
                    <input type="checkbox" className="h-4 w-4 accent-blue-600"
                      checked={depPickIds.includes(id)}
                      onChange={(e) =>
                        setDepPickIds((prev) =>
                          e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
                        )
                      } />
                    {name}
                  </label>
                )
              })}
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setDepPickOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-[11px] font-black text-slate-600 hover:bg-slate-50">
                Cancel
              </button>
              <button type="button" onClick={() => { setDepPickOpen(false); handlePdfPrint('dep', depPickIds) }}
                className="rounded-lg bg-blue-700 px-4 py-1.5 text-[11px] font-black text-white hover:bg-blue-800">
                Print
              </button>
            </div>
          </div>
        </div>
      )}

      {/*
        Cards & Loyalty Privileges - the same panel the indoor receipt screen
        embeds, shown here because a diagnostic case is billed against the
        patient's health card / loyalty account. It is informational: the OPD
        bill applies the actual discount. Read-only mode keeps it visible but
        cannot enrol a new member.
      */}
      <CardPrivilegesInline
        phone={mobileNo || phone}
        patientName={patientName}
        amount={grossAmt}
        disabled={readOnly}
        context="OPD"
      />

      {/*
        Read-only mode uses a disabled <fieldset> exactly like the legacy form's
        `mode === "view"` branch: every input, select, textarea and button in the
        form body is disabled in one place, with no per-control flag to forget.
        `contents` keeps the children in the parent's flex flow.
      */}
      <fieldset disabled={readOnly} className="contents min-w-0 border-0 p-0">
      {design === 'new' ? (
        <>
      {/* --------------------------------------------- section jump chips */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div className="flex rounded-xl bg-slate-200/70 p-1">
          {sections.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => scrollToSection(id)}
              className="flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[11px] font-black whitespace-nowrap text-slate-500 transition hover:bg-white hover:text-blue-800 hover:shadow"
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
        <span className="hidden text-[11px] font-semibold text-slate-400 sm:block">
          {selectedTests.length} test{selectedTests.length === 1 ? '' : 's'} · {patientName || 'unnamed patient'}
        </span>
      </div>

      {/* ---------------------------------------------------------- single form */}
      <div className="flex min-h-0 flex-col gap-2">
        <div id="sec-case">
          <div className="grid min-h-0 grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {/* visit */}
            <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className={cardTitle}>Visit</h2>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={flabel}>Patient Type</label>
                  <select className={field} value={isOpd ? 'OP' : 'IP'} onChange={(e) => setIsOpd(e.target.value === 'OP')}>
                    <option value="OP">OPD</option>
                    <option value="IP">IPD</option>
                  </select>
                </div>
                <div>
                  <label className={flabel}>Company 🔍</label>
                  <div className="flex gap-1">
                    <YnToggle value={companyYN} onChange={(x) => setVisitFlag('company', x)} />
                    <input className={field} value={companyQ} disabled={companyYN !== 'Y'} onChange={(e) => setCompanyQ(e.target.value)} placeholder="Search..." title="Type to filter companies" />
                  </div>
                  <select className={field + ' mt-1'} value={companyId} disabled={companyYN !== 'Y'} onChange={(e) => setCompanyId(e.target.value)}>
                    <option value="">--</option>
                    {companies.filter((c) => !companyQ.trim() || c.PartyName.toLowerCase().includes(companyQ.trim().toLowerCase())).slice(0, 100).map((c) => (
                      <option key={String(c.PartyId).replace(/\s/g, '')} value={c.PartyId}>{c.PartyName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={flabel}>Case Date</label>
                  <input type="date" className={field} value={caseDate} onChange={(e) => setCaseDate(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Time</label>
                  <input type="time" className={field} value={caseTime} onChange={(e) => setCaseTime(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Clearing Date</label>
                  <input type="date" className={field} value={clearingDate} onChange={(e) => setClearingDate(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Sample ID</label>
                  <input className={field} value={caseS} onChange={(e) => setCaseS(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Received By</label>
                  <input className={field} value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} inputMode="numeric" placeholder="User id" />
                </div>
                <div>
                  <label className={flabel}>Slip No</label>
                  <input className={field} value={slipNo} onChange={(e) => setSlipNo(e.target.value)} inputMode="numeric" />
                </div>
                <div className="relative">
                  <label className={flabel}>Booking 🔍</label>
                  <div className="flex gap-1">
                    <YnToggle value={bookingYN} onChange={(x) => setVisitFlag('booking', x)} />
                    <input className={field} value={bookingId} disabled={bookingYN !== 'Y'}
                      onChange={(e) => { setBookingId(e.target.value); setBookingQ(e.target.value); setBookingOpen(true); searchBookings(e.target.value) }}
                      onFocus={() => { if (bookingYN === 'Y') setBookingOpen(true) }}
                      onBlur={() => setTimeout(() => setBookingOpen(false), 150)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchBookings(bookingId); setBookingOpen(true) } }}
                      placeholder="ID / name / phone" />
                  </div>
                  {bookingOpen && bookingYN === 'Y' && bookingRows.length > 0 && (
                    <div className="absolute z-30 mt-1 max-h-44 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                      {bookingRows.map((b) => (
                        <button key={String(b.BookingId)} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickBooking(b)}
                          className="block w-full px-2 py-1 text-left text-[11px] hover:bg-blue-50">
                          <span className="font-bold">{String(b.BookingId)}</span> · {String(b.PatientName ?? '')} · {String(b.Phone ?? '')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative">
                  <label className={flabel}>Indoor (Adm) 🔍</label>
                  <div className="flex gap-1">
                    <YnToggle value={indoorYN} onChange={(x) => setVisitFlag('indoor', x)} />
                    <input className={field} value={admitionId} disabled={indoorYN !== 'Y'}
                      onChange={(e) => { setAdmitionId(e.target.value); setIndoorOpen(true); searchIndoors(e.target.value) }}
                      onFocus={() => { if (indoorYN === 'Y') setIndoorOpen(true) }}
                      onBlur={() => setTimeout(() => setIndoorOpen(false), 150)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchIndoors(admitionId); setIndoorOpen(true) } }}
                      placeholder="ID / name / phone" />
                  </div>
                  {indoorOpen && indoorYN === 'Y' && indoorRows.length > 0 && (
                    <div className="absolute z-30 mt-1 max-h-44 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                      {indoorRows.map((a) => (
                        <button key={String(a.AdmitionId)} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickIndoor(a)}
                          className="block w-full px-2 py-1 text-left text-[11px] hover:bg-blue-50">
                          <span className="font-bold">{String(a.AdmitionId)}</span> · {String(a.PatientName ?? '')} · {String(a.PhoneNo ?? '')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative col-span-2">
                  <label className={flabel}>OPD 🔍</label>
                  <div className="flex gap-1">
                    <YnToggle value={opdYN} onChange={(x) => setVisitFlag('opd', x)} />
                    <input className={field} value={opdid} disabled={opdYN !== 'Y'}
                      onChange={(e) => { setOpdid(e.target.value); setOpdOpen(true); searchOpds(e.target.value) }}
                      onFocus={() => { if (opdYN === 'Y') setOpdOpen(true) }}
                      onBlur={() => setTimeout(() => setOpdOpen(false), 150)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchOpds(opdid); setOpdOpen(true) } }}
                      placeholder="Reg ID / name / phone" />
                  </div>
                  {opdOpen && opdYN === 'Y' && opdRows.length > 0 && (
                    <div className="absolute z-30 mt-1 max-h-44 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                      {opdRows.map((p) => (
                        <button key={String(p.RegistrationId ?? p.RegistrationNo)} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickOpd(p)}
                          className="block w-full px-2 py-1 text-left text-[11px] hover:bg-blue-50">
                          <span className="font-bold">{String(p.RegistrationId ?? p.RegistrationNo)}</span> · {String(p.PatientName ?? '')} · {String(p.PhoneNo ?? '')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* patient */}
            <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className={cardTitle + ' !mb-0'}>Patient</h2>
                <span className="relative flex flex-1 items-center gap-1">
                  <input className={field} value={patientQ} onChange={(e) => { setPatientQ(e.target.value); setPatientOpen(true); searchPatients(e.target.value) }}
                    onFocus={() => setPatientOpen(true)} onBlur={() => setTimeout(() => setPatientOpen(false), 150)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchPatients(patientQ || patientName || mobileNo); setPatientOpen(true) } }}
                    placeholder="Search prev patient: name / phone / card..." title="Search old cases + registrations" />
                  <button type="button" onClick={() => { searchPatients(patientQ || patientName || mobileNo || 'a'); setPatientOpen(true) }}
                    className="rounded-lg bg-slate-900 px-2 py-1 text-[10px] font-black text-white hover:bg-slate-700" title="Search patients">{patientLoading ? '…' : '🔍'}</button>
                  {patientOpen && patientRows.length > 0 && (
                    <div className="absolute top-full right-0 z-30 mt-1 max-h-52 w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                      {patientRows.map((p, i) => (
                        <button key={`${String(p.CaseId ?? p.RegistrationId ?? i)}-${i}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickPatient(p)}
                          className="block w-full px-2 py-1 text-left text-[11px] hover:bg-blue-50">
                          <span className="rounded bg-slate-100 px-1 text-[9px] font-black">{String((p as Record<string, unknown>)._src ?? '')}</span>{' '}
                          <span className="font-bold">{String(p.PatientName ?? '')}</span> · {String(p.MobileNo ?? p.PhoneNo ?? p.Phone ?? '')} · {String(p.CardNo ?? '')}
                        </button>
                      ))}
                    </div>
                  )}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="relative">
                  <label className={flabel}>Card No 🔍</label>
                  <div onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setCardOpen(false) }}>
                    <input className={field} value={cardNo}
                      onChange={(e) => { setCardNo(e.target.value); setCardOpen(true); searchCards(e.target.value) }}
                      onFocus={() => setCardOpen(true)} onBlur={() => setTimeout(() => setCardOpen(false), 150)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchCards(cardNo); setCardOpen(true) } }}
                      placeholder={cardLoading ? 'Searching...' : 'Card no + Enter'} />
                    {cardOpen && cardRows.length > 0 && (
                      <div className="absolute z-30 mt-1 max-h-44 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
                        {cardRows.map((c) => (
                          <button key={String(c.CaseId)} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { pickPatient(c as Record<string, unknown>); setCardNo(sval((c as Record<string, unknown>).CardNo)); setCardOpen(false) }}
                            className="block w-full px-2 py-1 text-left text-[11px] hover:bg-blue-50">
                            <span className="font-bold">{String((c as Record<string, unknown>).CardNo ?? '')}</span> · {String((c as Record<string, unknown>).PatientName ?? '')} · {String((c as Record<string, unknown>).CaseId ?? '')}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <label className={flabel}>Card Expiry</label>
                  <input type="date" className={field} value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value)} />
                </div>
                <div className="col-span-2 grid grid-cols-[64px_1fr] gap-2">
                  <div>
                    <label className={flabel}>Title</label>
                    <select className={field} value={ppr} onChange={(e) => setPpr(e.target.value)}>
                      <option value="">---</option><option value="MAST">Mast.</option><option value="MISS">Miss.</option>
                      <option value="MR">Mr.</option><option value="MRS">Mrs.</option>
                    </select>
                  </div>
                  <div>
                    <label className={flabel}>Patient Name *</label>
                    <input ref={nameRef} className={field + ' font-bold'} value={patientName} onChange={(e) => setPatientName(e.target.value)} placeholder="e.g. Rahim Uddin" />
                  </div>
                </div>
                <div className="col-span-2 grid grid-cols-[1fr_52px_1fr_52px_64px] gap-1.5">
                  <div>
                    <label className={flabel}>Age *</label>
                    <input className={field} value={age} onChange={(e) => setAge(e.target.value)} inputMode="decimal" />
                  </div>
                  <div>
                    <label className={flabel}>T</label>
                    <select className={field} value={ageType} onChange={(e) => setAgeType(e.target.value)}>
                      <option value="">---</option><option value="Y">Y</option><option value="M">M</option><option value="D">D</option>
                    </select>
                  </div>
                  <div>
                    <label className={flabel}>Age2</label>
                    <input className={field} value={age2} onChange={(e) => setAge2(e.target.value)} inputMode="decimal" />
                  </div>
                  <div>
                    <label className={flabel}>T2</label>
                    <select className={field} value={age2Type} onChange={(e) => setAge2Type(e.target.value)}>
                      <option value="">---</option><option value="Y">Y</option><option value="M">M</option><option value="D">D</option>
                    </select>
                  </div>
                  <div>
                    <label className={flabel}>Sex</label>
                    <select className={field} value={sex} onChange={(e) => setSex(e.target.value)}>
                      <option value="M">M</option><option value="F">F</option><option value="T">T</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className={flabel}>Mobile No</label>
                  <input ref={mobileRef} className={field} value={mobileNo} onChange={(e) => setMobileNo(e.target.value)} inputMode="tel" />
                </div>
                <div>
                  <label className={flabel}>C/O Phone</label>
                  <input className={field} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
                </div>
                <div>
                  <label className={flabel}>Email</label>
                  <input type="email" className={field} value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Due on A/c</label>
                  <input className={field} value={dueOnAc} onChange={(e) => setDueOnAc(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Guardian Name</label>
                  <input className={field} value={fname} onChange={(e) => setFname(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={flabel}>Child (M)</label>
                    <input className={field} value={chm} onChange={(e) => setChm(e.target.value)} inputMode="numeric" />
                  </div>
                  <div>
                    <label className={flabel}>Child (F)</label>
                    <input className={field} value={chf} onChange={(e) => setChf(e.target.value)} inputMode="numeric" />
                  </div>
                </div>
                <div className="col-span-2">
                  <label className={flabel}>Address *</label>
                  <input className={field} value={address} onChange={(e) => setAddress(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Address 2</label>
                  <input className={field} value={add2} onChange={(e) => setAdd2(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Address 3</label>
                  <input className={field} value={add3} onChange={(e) => setAdd3(e.target.value)} />
                </div>
                <div className="col-span-2">
                  <label className={flabel}>Notes</label>
                  <input className={field} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
                </div>
                <label className="col-span-2 flex cursor-pointer items-center gap-2 text-[11px] font-bold text-slate-600">
                  <input type="checkbox" checked={reportUpload} onChange={(e) => setReportUpload(e.target.checked)} className="h-3.5 w-3.5 accent-blue-600" />
                  Report Upload on Portal
                  <span className="ml-auto flex cursor-pointer items-center gap-1 font-bold">
                    <input type="checkbox" checked={newUid} onChange={(e) => setNewUid(e.target.checked)} className="h-3.5 w-3.5 accent-blue-600" />
                    New UID
                  </span>
                </label>
              </div>
            </section>

            {/* collection & referral */}
            <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm md:col-span-2 xl:col-span-1">
              <h2 className={cardTitle}>Collection & Referral</h2>
              <div className="grid grid-cols-2 gap-2 xl:grid-cols-1">
                <div>
                  <label className={flabel}>Collector 🔍</label>
                  <input className={field} value={collectorSearch} onChange={(e) => setCollectorSearch(e.target.value)} placeholder="Search collector..." />
                  <select className={field + ' mt-1'} value={collectorId}
                    onChange={(e) => setCollectorId(e.target.value)}>
                    <option value="">-- Select --</option>
                    {collectors
                      .filter((c) => !collectorSearch.trim() || c.Collector.toLowerCase().includes(collectorSearch.trim().toLowerCase()))
                      .slice(0, 100)
                      .map((c) => (
                        <option key={String(c.CollectorId).replace(/\s/g, '') || c.Collector} value={c.CollectorId}>
                          {c.Collector}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={flabel}>Coll. Date</label>
                    <input type="date" className={field} value={collDt} onChange={(e) => setCollDt(e.target.value)} />
                  </div>
                  <div>
                    <label className={flabel}>Coll. Time</label>
                    <input className={field} value={collTime} onChange={(e) => setCollTime(e.target.value)} placeholder="HH:MM" />
                  </div>
                </div>
                <div>
                  <label className={flabel}>Area</label>
                  <input className={field} value={area} onChange={(e) => setArea(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Branch</label>
                  <YnToggle value={branchName} onChange={(x) => { setBranchName(x); if (x === 'N') setAgentId('') }} />
                </div>
                {(branchName === 'Y' || agentId) && (
                  <div>
                    <label className={flabel}>Agent 🔍</label>
                    <input className={field} value={agentQ} onChange={(e) => setAgentQ(e.target.value)} placeholder="Search agent..." />
                    <select className={field + ' mt-1'} value={agentId} onChange={(e) => setAgentId(e.target.value)}>
                      <option value="">-- Select --</option>
                      {agents.filter((a) => !agentQ.trim() || a.Agent.toLowerCase().includes(agentQ.trim().toLowerCase())).slice(0, 100).map((a) => (
                        <option key={String(a.AgentId).replace(/\s/g, '') || a.Agent} value={a.AgentId}>{a.Agent}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className={flabel}>Doctor 🔍</label>
                  <input className={field} value={doctorQ} onChange={(e) => setDoctorQ(e.target.value)} placeholder="Search doctor..." />
                  <select className={field + ' mt-1'} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                    <option value="">-- Select --</option>
                    {doctors.filter((d) => !doctorQ.trim() || d.Doctor.toLowerCase().includes(doctorQ.trim().toLowerCase())).slice(0, 100).map((d) => (
                      <option key={d.DoctorId} value={d.DoctorId}>{d.Doctor}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end gap-3 pb-1">
                  <label className="flex cursor-pointer items-center gap-1.5 bg-white text-[11px] font-bold text-black" title="Requisition">
                    <input type="checkbox" checked={requisition} onChange={(e) => setRequisition(e.target.checked)} className="h-3.5 w-3.5 accent-blue-600" />
                    Requisition
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-slate-600" title="Out Station">
                    <input type="checkbox" checked={osFlag} onChange={(e) => setOsFlag(e.target.checked)} className="h-3.5 w-3.5 accent-blue-600" />
                    O.S
                  </label>
                </div>
              </div>
            </section>
          </div>
        </div>

        <div id="sec-tests">
          <div className="grid min-h-0 grid-cols-1 gap-2 xl:grid-cols-3">
            <section className="flex min-h-0 flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-sm xl:col-span-2">
              <div className="mb-2 shrink-0" onBlur={closeResultsOnBlur}>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    className={field + ' pl-8'}
                    placeholder={hasMultipleReceipts ? 'Add Test locked (2+ money receipts exist)' : 'Search test... (type 2+ letters, Enter adds)'}
                    value={testSearch}
                    onChange={(e) => setTestSearch(e.target.value)}
                    onKeyDown={handleTestKeyDown}
                    disabled={hasMultipleReceipts}
                  />
                </div>
                <button type="button" onClick={() => searchTests(1)} disabled={testLoading || hasMultipleReceipts}
                  className="h-8 shrink-0 rounded-lg bg-slate-900 px-3.5 text-[11px] font-black text-white transition hover:bg-slate-700 disabled:opacity-50">
                  {testLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Search'}
                </button>
                <button type="button" onClick={cancelAllTests} title="Toggle cancel on all rows"
                  className="h-8 shrink-0 rounded-lg bg-red-50 px-3 text-[11px] font-black text-red-600 transition hover:bg-red-100">
                  Cancel Test
                </button>
              </div>

              {visibleResults.length > 0 && (
                <div className="mb-2 max-h-28 shrink-0 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                  {visibleResults.map((t, idx) => (
                    <button key={t.TestId} type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => addTest(t)}
                      className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-[12px] ${idx === hi ? 'bg-blue-100' : 'hover:bg-blue-50'}`}>
                      <span className="truncate font-semibold text-slate-700">{t.Test}</span>
                      <span className="shrink-0 font-black text-blue-700 tabular-nums">{money(Number(t.Rate ?? 0))} +</span>
                    </button>
                  ))}
                </div>
              )}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[720px] border-collapse text-[12px]">
                  <thead className="sticky top-0">
                    <tr className="bg-slate-900 text-left text-[10px] font-black uppercase tracking-wider text-white">
                      <th className="px-2 py-2 text-center">Del</th>
                      <th className="px-2 py-2 text-center">Cancel</th>
                      <th className="px-2 py-2">Test Name</th>
                      <th className="px-2 py-2 text-right">Rate</th>
                      <th className="px-2 py-2 text-center">Delivery</th>
                      <th className="px-2 py-2 text-center">In Pkg</th>
                      <th className="px-2 py-2 text-right">Net Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedTests.length === 0 ? (
                      <tr><td colSpan={7} className="px-3 py-8 text-center font-semibold text-slate-400">No tests added yet.</td></tr>
                    ) : (
                      selectedTests.map((t, i) => (
                        <tr key={`${t.TestId}-${i}`} className={`border-t border-slate-100 ${t.Cancelled === 1 ? 'bg-red-50/60' : i % 2 ? 'bg-slate-50/50' : ''}`}>
                          <td className="px-2 py-1.5 text-center">
                            <button type="button" onClick={() => removeTest(i)}
                              className="rounded-lg bg-red-600 p-1 text-white transition hover:bg-red-700">
                              <X className="h-3 w-3" />
                            </button>
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <button type="button" onClick={() => updateTest(i, { Cancelled: t.Cancelled === 1 ? 0 : 1 })} title="Toggle cancel"
                              className={`inline-block h-5 w-9 rounded-full p-[2px] transition ${t.Cancelled === 1 ? 'bg-red-600' : 'bg-slate-300'}`}>
                              <span className={`block h-4 w-4 rounded-full bg-white shadow transition ${t.Cancelled === 1 ? 'ml-4' : 'ml-0'}`} />
                            </button>
                          </td>
                          <td className="px-2 py-1.5 font-bold text-slate-800">
                            {t.TestName}
                            {t.Cancelled === 1 && <span className="ml-1.5 rounded-full bg-red-100 px-1.5 py-px text-[9px] font-black text-red-600">CANCELLED</span>}
                            {t.ComYN === 'Y' && <span className="ml-1.5 rounded-full bg-violet-100 px-1.5 py-px text-[9px] font-black text-violet-700">PKG</span>}
                          </td>
                          <td className="px-2 py-1.5">
                            <input className="ml-auto block h-7 w-24 rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-right text-xs font-bold tabular-nums outline-none focus:border-blue-500 focus:bg-white"
                              value={String(t.Rate)} onChange={(e) => updateTest(i, { Rate: numv(e.target.value) })} inputMode="decimal" />
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <input type="date" value={t.DeliveryDate} onChange={(e) => updateTest(i, { DeliveryDate: e.target.value })}
                              className="h-7 rounded-lg border border-slate-200 bg-slate-50 px-1 text-[11px] font-semibold outline-none focus:border-blue-500 focus:bg-white" />
                            <input value={t.DeliveryTime} onChange={(e) => updateTest(i, { DeliveryTime: e.target.value })}
                              placeholder="07:00 PM"
                              className="ml-1 h-7 w-[76px] rounded-lg border border-slate-200 bg-slate-50 px-1 text-center text-[11px] font-semibold outline-none focus:border-blue-500 focus:bg-white" />
                          </td>
                          <td className="px-2 py-1.5 text-center">
                            <button type="button" onClick={() => updateTest(i, { ComYN: t.ComYN === 'Y' ? 'N' : 'Y' })} title="In package (contributes 0)"
                              className={`inline-block h-5 w-9 rounded-full p-[2px] transition ${t.ComYN === 'Y' ? 'bg-violet-600' : 'bg-slate-300'}`}>
                              <span className={`block h-4 w-4 rounded-full bg-white shadow transition ${t.ComYN === 'Y' ? 'ml-4' : 'ml-0'}`} />
                            </button>
                          </td>
                          <td className="px-2 py-1.5 text-right font-black text-slate-900 tabular-nums">{money(netOf(t))}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="flex min-h-0 flex-col gap-2 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className={cardTitle}>Bill Summary</h2>
              {[
                { k: 'Total', v: `₹${money(total)}`, cls: 'text-slate-900' },
                { k: 'Cancel Amount', v: `₹${money(cTestAmt)}`, cls: 'text-red-500' },
                { k: 'G Total', v: `₹${money(grossAmt)}`, cls: 'text-blue-700' },
                { k: 'Due Balance', v: `₹${money(balance)}`, cls: 'text-amber-600' },
              ].map((r) => (
                <div key={r.k} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                  <span className="text-[11px] font-bold text-slate-500">{r.k}</span>
                  <span className={`text-[15px] font-black tabular-nums ${r.cls}`}>{r.v}</span>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={flabel}>Discount %</label>
                  <input className={field} value={descPct} onChange={(e) => onDescPct(e.target.value)} inputMode="decimal" placeholder="%" disabled={hasMultipleReceipts} />
                </div>
                <div>
                  <label className={flabel}>Discount Amt</label>
                  <input className={field} value={descAmt} onChange={(e) => onDescAmt(e.target.value)} inputMode="decimal" disabled={hasMultipleReceipts} />
                </div>
              </div>
              <div>
                <label className={flabel}>Advance (Receipt Amt)</label>
                <input className={field + ' font-black tabular-nums'} value={advance} onChange={(e) => onAdvanceChange(e.target.value)} inputMode="decimal" disabled={hasMultipleReceipts} />
              </div>
            </section>
          </div>
        </div>

        <div id="sec-payment">
          <div className="grid min-h-0 grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className={cardTitle}>Payment</h2>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={flabel}>Mode of Payment</label>
                  <select className={field} value={paymentType} onChange={(e) => setPaymentType(e.target.value)}>
                    <option value="C">Cash</option><option value="B">Bank</option><option value="D">Card</option>
                  </select>
                </div>
                <div>
                  <label className={flabel}>Bank</label>
                  <input className={field} value={bankName} onChange={(e) => setBankName(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Cheque / Card No</label>
                  <input className={field} value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} />
                </div>
                <label className="flex cursor-pointer items-end gap-2 pb-1 text-[11px] font-bold text-slate-600">
                  <input type="checkbox" checked={dueBillPrint} onChange={(e) => setDueBillPrint(e.target.checked)} className="h-4 w-4 accent-blue-600" />
                  Due Bill Print
                </label>
                <div className="col-span-2">
                  <label className={flabel}>Narration</label>
                  <input className={field} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Coll. Date</label>
                  <input type="date" className={field} value={collDt} onChange={(e) => setCollDt(e.target.value)} />
                </div>
                <div>
                  <label className={flabel}>Coll. Time</label>
                  <input className={field} value={collTime} onChange={(e) => setCollTime(e.target.value)} placeholder="HH:MM" />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className={cardTitle}>Services <span className="font-semibold normal-case text-slate-400">(not saved)</span></h2>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    <th className="px-1 py-1">Service Type</th>
                    <th className="px-1 py-1 text-right">Service Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((s, i) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="px-1 py-1">
                        <input className={field} value={s.serviceType}
                          onChange={(e) => updateService(i, { serviceType: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              if (i === services.length - 1) setServices((p) => [...p, { serviceType: '', serviceRate: '' }])
                            }
                          }} />
                      </td>
                      <td className="px-1 py-1">
                        <input className={field + ' text-right tabular-nums'} value={s.serviceRate}
                          onChange={(e) => updateService(i, { serviceRate: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              if (i === services.length - 1) setServices((p) => [...p, { serviceType: '', serviceRate: '' }])
                            }
                          }}
                          inputMode="decimal" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-1 rounded-xl bg-slate-900 p-2 text-right text-sm font-black text-white tabular-nums">
                ₹{money(serviceTotal)}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm md:col-span-2 xl:col-span-1">
              <div className="mb-2 flex items-center justify-between">
                <h2 className={cardTitle + ' !mb-0'}>Receipt Detail</h2>
                <button type="button" onClick={loadReceipts} disabled={!editId}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-black text-white transition hover:bg-slate-700 disabled:opacity-40">
                  {receiptList === null ? 'Load' : 'Reload'}
                </button>
              </div>
              {receiptList === null ? (
                <p className="rounded-xl bg-slate-50 px-3 py-6 text-center text-[11px] font-semibold text-slate-400">
                  {editId ? 'Load previous receipts for this case.' : 'Available after the case is saved.'}
                </p>
              ) : receiptList.length === 0 ? (
                <p className="rounded-xl bg-slate-50 px-3 py-6 text-center text-[11px] font-semibold text-slate-400">
                  No receipts on this case yet.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {receiptList.map((r, i) => (
                    <li key={i} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-[12px]">
                      <span className="font-bold text-slate-700">
                        {String(r.ReceiptNo ?? r.ReceiptId ?? '-')}
                        <span className="ml-2 font-semibold text-slate-400">
                          {r.ReceiptDate ? String(r.ReceiptDate).slice(0, 10) : ''}
                        </span>
                      </span>
                      <span className="font-black tabular-nums text-emerald-700">₹{money(Number(r.Amount ?? 0))}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
        </>
      ) : (
        <>
      {/* ================================================= Old classic design - 3 sections like legacy */}
      <div className="theme-scroll min-h-0 flex-1 overflow-y-auto rounded-[3px]">
      <div className="space-y-1 border-0 bg-slate-100 p-1.5" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 11 }}>
        {/* SECTION 1: flags + case info */}
        <div className="grid grid-cols-12 gap-1">
          <div className={`${panel} col-span-12 space-y-1 p-1.5 lg:col-span-5`}>
            <div className="flex items-center gap-1.5">
              <span className={`${lab} w-14 shrink-0`}>Company</span>
              {yn(companyYN, (x) => setVisitFlag('company', x))}
              <select className={box} value={companyId} disabled={companyYN !== 'Y'}
                onChange={(e) => setCompanyId(e.target.value)}>
                <option value="">--select--</option>
                {companies.slice(0, 300).map((c) => (
                  <option key={String(c.PartyId).replace(/\s/g, '')} value={c.PartyId}>{c.PartyName}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`${lab} w-14 shrink-0`}>Booking</span>
              {yn(bookingYN, (x) => setVisitFlag('booking', x))}
              <div className="relative min-w-0 flex-1" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setBookingOpen(false) }}>
                <div className="flex gap-1">
                  <input className={box} value={bookingOpen && bookingQ !== '' ? bookingQ : bookingId} disabled={bookingYN !== 'Y'}
                    onFocus={() => { if (bookingYN === 'Y') setBookingOpen(true) }}
                    onChange={(e) => { const v = e.target.value; setBookingId(v); setBookingQ(v); setBookingOpen(true); searchBookings(v) }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchBookings(bookingQ || bookingId); setBookingOpen(true) } if (e.key === 'Escape') setBookingOpen(false) }}
                    placeholder="Search booking id / name / phone..." />
                  <button type="button" disabled={bookingYN !== 'Y'} onClick={() => { searchBookings(bookingQ || bookingId || 'a'); setBookingOpen(true) }} className={ghostBtn} title="Search bookings">{bookingLoading ? '…' : '🔍'}</button>
                </div>
                {bookingOpen && bookingYN === 'Y' && bookingRows.length > 0 && (
                  <div className="absolute z-30 max-h-44 w-full overflow-y-auto rounded-md border border-slate-400 bg-white shadow-lg">
                    {bookingRows.map((b) => (
                      <button key={String(b.BookingId)} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickBooking(b)}
                        className="block w-full px-1.5 py-1 text-left text-[11px] hover:bg-blue-100">
                        <span className="font-bold">{String(b.BookingId)}</span> · {String(b.PatientName ?? '')} · {String(b.Phone ?? '')}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`${lab} w-14 shrink-0`}>Indoor</span>
              {yn(indoorYN, (x) => setVisitFlag('indoor', x))}
              <div className="relative min-w-0 flex-1" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIndoorOpen(false) }}>
                <div className="flex gap-1">
                  <input className={box} value={admitionId} disabled={indoorYN !== 'Y'}
                    onFocus={() => { if (indoorYN === 'Y') setIndoorOpen(true) }}
                    onChange={(e) => { setAdmitionId(e.target.value); setIndoorOpen(true); searchIndoors(e.target.value) }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchIndoors(admitionId); setIndoorOpen(true) } if (e.key === 'Escape') setIndoorOpen(false) }}
                    placeholder="Search Indoor id / name / phone..." />
                  <button type="button" disabled={indoorYN !== 'Y'} onClick={() => { searchIndoors(admitionId || 'a'); setIndoorOpen(true) }} className={ghostBtn} title="Search indoor admissions">{indoorLoading ? '…' : '🔍'}</button>
                </div>
                {indoorOpen && indoorYN === 'Y' && indoorRows.length > 0 && (
                  <div className="absolute z-30 max-h-44 w-full overflow-y-auto rounded-md border border-slate-400 bg-white shadow-lg">
                    {indoorRows.map((a) => (
                      <button key={String(a.AdmitionId)} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickIndoor(a)}
                        className="block w-full px-1.5 py-1 text-left text-[11px] hover:bg-blue-100">
                        <span className="font-bold">{String(a.AdmitionId)}</span> · {String(a.PatientName ?? '')} · {String(a.PhoneNo ?? '')}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`${lab} w-14 shrink-0`}>OPD</span>
              {yn(opdYN, (x) => setVisitFlag('opd', x))}
              <div className="relative min-w-0 flex-1" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpdOpen(false) }}>
                <div className="flex gap-1">
                  <input className={box} value={opdid} disabled={opdYN !== 'Y'}
                    onFocus={() => { if (opdYN === 'Y') setOpdOpen(true) }}
                    onChange={(e) => { setOpdid(e.target.value); setOpdOpen(true); searchOpds(e.target.value) }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchOpds(opdid); setOpdOpen(true) } if (e.key === 'Escape') setOpdOpen(false) }}
                    placeholder="Search OPD reg id / name / phone..." />
                  <button type="button" disabled={opdYN !== 'Y'} onClick={() => { searchOpds(opdid || 'a'); setOpdOpen(true) }} className={ghostBtn} title="Search OPD registrations">{opdLoading ? '…' : '🔍'}</button>
                </div>
                {opdOpen && opdYN === 'Y' && opdRows.length > 0 && (
                  <div className="absolute z-30 max-h-44 w-full overflow-y-auto rounded-md border border-slate-400 bg-white shadow-lg">
                    {opdRows.map((p) => (
                      <button key={String(p.RegistrationId ?? p.RegistrationNo)} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickOpd(p)}
                        className="block w-full px-1.5 py-1 text-left text-[11px] hover:bg-blue-100">
                        <span className="font-bold">{String(p.RegistrationId ?? p.RegistrationNo)}</span> · {String(p.PatientName ?? '')} · {String(p.PhoneNo ?? '')}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className={`${panel} col-span-12 space-y-1 p-1.5 lg:col-span-7`}>
            <div className="grid grid-cols-2 gap-1 md:grid-cols-4">
              <div className="flex items-center gap-1"><span className={lab}>Time</span>
                <input type="time" className={box} value={caseTime} onChange={(e) => setCaseTime(e.target.value)} /></div>
              <div className="flex items-center gap-1"><span className={lab}>Date</span>
                <input type="date" className={box} value={caseDate} onChange={(e) => setCaseDate(e.target.value)} /></div>
              <div className="flex items-center gap-1"><span className={lab}>Clear Date</span>
                <input type="date" className={box} value={clearingDate} onChange={(e) => setClearingDate(e.target.value)} /></div>
              <div />
            </div>
            <div className="grid grid-cols-2 gap-1 md:grid-cols-4">
              <div className="flex items-center gap-1 md:col-span-2"><span className={`${lab} shrink-0`}>Case No</span>
                <input className={box} value={editId ?? 'Auto on save'} disabled readOnly /></div>
              <div className="flex items-center gap-1"><span className={`${lab} shrink-0`}>Sample ID</span>
                <input className={box} value={caseS} onChange={(e) => setCaseS(e.target.value)} /></div>
              <div />
            </div>
            <div className="grid grid-cols-2 gap-1 md:grid-cols-4">
              <div className="flex items-center gap-1"><span className={`${lab} shrink-0`}>Received By</span>
                <input className={box} value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} inputMode="numeric" /></div>
              <div className="flex items-center gap-1"><span className={`${lab} shrink-0`}>Current User</span>
                <input className={box} value={currentUser || 'Admin'} disabled readOnly /></div>
              <div className="flex items-center gap-1"><span className={`${lab} shrink-0`}>Slip No</span>
                <input className={box} value={slipNo} onChange={(e) => setSlipNo(e.target.value)} inputMode="numeric" /></div>
              <label className="flex cursor-pointer items-center gap-1 text-[11px] font-bold">
                <input type="checkbox" checked={newUid} onChange={(e) => setNewUid(e.target.checked)} className="h-3.5 w-3.5 accent-green-700" />
                New UID
              </label>
            </div>
          </div>
        </div>

        {/* SECTION 2: patient + rail */}
        <div className="grid grid-cols-12 gap-1">
          <div className="col-span-12 rounded-md border border-blue-200 bg-gradient-to-b from-[#eff6ff] to-[#dbeafe] shadow-sm p-1.5 lg:col-span-10">
            <div className="grid grid-cols-12 items-center gap-1">
              <span className={`${lab} col-span-2 sm:col-span-1`}>Card No</span>
              <div className="relative col-span-4 sm:col-span-2" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setCardOpen(false) }}>
                <input className={box} value={cardNo}
                  onChange={(e) => { setCardNo(e.target.value); setCardOpen(true); searchCards(e.target.value) }}
                  onFocus={() => setCardOpen(true)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchCards(cardNo); setCardOpen(true) } if (e.key === 'Escape') setCardOpen(false) }}
                  placeholder="Card + Enter 🔍" />
                {cardOpen && cardRows.length > 0 && (
                  <div className="absolute z-30 max-h-44 w-64 overflow-y-auto rounded border border-slate-400 bg-white shadow-lg">
                    {cardRows.map((c) => (
                      <button key={String(c.CaseId)} type="button" onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { pickPatient(c as Record<string, unknown>); setCardNo(sval((c as Record<string, unknown>).CardNo)); setCardOpen(false) }}
                        className="block w-full px-1.5 py-1 text-left text-[11px] hover:bg-blue-100">
                        <span className="font-bold">{String((c as Record<string, unknown>).CardNo ?? '')}</span> · {String((c as Record<string, unknown>).PatientName ?? '')}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <input type="date" className={`${box} col-span-4 sm:col-span-2`} value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value)} />
              <span className="col-span-12 rounded px-1.5 py-[3px] text-center text-[11px] font-black text-black shadow-sm sm:col-span-2" style={{ background: 'linear-gradient(to bottom,#f7b955,#e8960f)' }}>Card Expiry Date :</span>
              <div className="relative col-span-6 flex gap-1 sm:col-span-2" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPatientOpen(false) }}>
                <input className={box} value={patientQ} onChange={(e) => { setPatientQ(e.target.value); setPatientOpen(true); searchPatients(e.target.value) }}
                  onFocus={() => setPatientOpen(true)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); searchPatients(patientQ || mobileNo || patientName); setPatientOpen(true) } if (e.key === 'Escape') setPatientOpen(false) }}
                  placeholder="Ph / Name 🔍" title="Search old patients" />
                <button type="button" onClick={() => { searchPatients(patientQ || mobileNo || patientName || 'a'); setPatientOpen(true); mobileRef.current?.focus() }} className="rounded-[2px] bg-slate-500 px-2 py-[3px] text-[11px] font-black text-white shadow-sm transition hover:bg-slate-600" title="Search by phone">Ph?</button>
                <button type="button" onClick={() => { searchPatients(patientQ || patientName || mobileNo || 'a'); setPatientOpen(true); nameRef.current?.focus() }} className="rounded-[2px] bg-slate-500 px-2 py-[3px] text-[11px] font-black text-white shadow-sm transition hover:bg-slate-600" title="Search by name">Name?</button>
                {patientOpen && patientRows.length > 0 && (
                  <div className="absolute top-full right-0 z-30 max-h-52 w-72 overflow-y-auto rounded border border-slate-400 bg-white shadow-lg">
                    {patientRows.map((p, i) => (
                      <button key={`${String(p.CaseId ?? p.RegistrationId ?? i)}-${i}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickPatient(p)}
                        className="block w-full px-1.5 py-1 text-left text-[11px] hover:bg-blue-100">
                        <span className="font-bold">{String(p.PatientName ?? '')}</span> · {String(p.MobileNo ?? p.PhoneNo ?? p.Phone ?? '')} · {String(p.CardNo ?? '')}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <span className={`${lab} col-span-2 sm:col-span-1`}>P Id</span>
              <input className={`${box} col-span-4 sm:col-span-1`} value={editId ?? ''} disabled readOnly />
              <input className={`${box} col-span-6 sm:col-span-1`} value={editId ?? ''} disabled readOnly title="Case No" />
            </div>
            <div className="mt-1 grid grid-cols-12 items-center gap-1">
              <span className={`${lab} col-span-3 sm:col-span-1`}>Patient Name</span>
              <select className={`${box} col-span-2 !px-0.5 sm:col-span-1`} value={ppr} onChange={(e) => setPpr(e.target.value)}>
                <option value="">---</option><option value="MAST">Mast.</option><option value="MISS">Miss.</option>
                <option value="MR">Mr.</option><option value="MRS">Mrs.</option>
              </select>
              <input ref={nameRef} className={`${box} col-span-7 font-bold sm:col-span-4`} value={patientName} onChange={(e) => setPatientName(e.target.value)} />
              <span className="col-span-1 text-red-600">{req}</span>
              <span className={`${lab} col-span-2 sm:col-span-1`}>Address</span>
              <input className={`${box} col-span-9 sm:col-span-3`} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address Line 1" />
              <span className="col-span-1 text-red-600">{req}</span>
            </div>
            <div className="mt-1 grid grid-cols-12 items-center gap-1">
              <span className={`${lab} col-span-2 sm:col-span-1`}>Age</span>
              <input className={`${box} col-span-2 text-right sm:col-span-1`} value={age} onChange={(e) => setAge(e.target.value)} inputMode="decimal" />
              <select className={`${box} col-span-2 sm:col-span-1`} value={ageType} onChange={(e) => setAgeType(e.target.value)}>
                <option value="">---</option><option value="Y">Y</option><option value="M">M</option><option value="D">D</option>
              </select>
              <input className={`${box} col-span-2 text-right sm:col-span-1`} value={age2} onChange={(e) => setAge2(e.target.value)} inputMode="decimal" />
              <select className={`${box} col-span-2 sm:col-span-1`} value={age2Type} onChange={(e) => setAge2Type(e.target.value)}>
                <option value="">---</option><option value="Y">Y</option><option value="M">M</option><option value="D">D</option>
              </select>
              <span className="col-span-1 text-red-600">{req}</span>
              <span className={`${lab} col-span-2 sm:col-span-1`}>Sex</span>
              <select className={`${box} col-span-3 sm:col-span-1`} value={sex} onChange={(e) => setSex(e.target.value)}>
                <option value="">---</option><option value="M">M</option><option value="F">F</option><option value="T">T</option>
              </select>
              <input className={`${box} col-span-9 hidden sm:col-span-3 sm:block`} value={add2} onChange={(e) => setAdd2(e.target.value)} placeholder="Address Line 2" />
            </div>
            <div className="mt-1 grid grid-cols-12 items-center gap-1">
              <span className={`${lab} col-span-3 sm:col-span-1`}>Mobile No.</span>
              <input ref={mobileRef} className={`${box} col-span-9 font-bold sm:col-span-4`} value={mobileNo} onChange={(e) => setMobileNo(e.target.value)} inputMode="tel" />
              <span className="col-span-1 hidden text-red-600 sm:block">{req}</span>
              <span className={`${lab} col-span-3 sm:col-span-1`}>C/O Phone</span>
              <input className={`${box} col-span-9 sm:col-span-2`} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
              <input className={`${box} col-span-12 sm:col-span-3`} value={add3} onChange={(e) => setAdd3(e.target.value)} placeholder="Address Line 3" />
            </div>
            <div className="mt-1 grid grid-cols-12 items-center gap-1">
              <span className={`${lab} col-span-2 sm:col-span-1`}>e-mail</span>
              <input type="email" className={`${box} col-span-10 sm:col-span-4`} value={email} onChange={(e) => setEmail(e.target.value)} />
              <span className={`${lab} col-span-3 sm:col-span-1`}>Due on A/c</span>
              <input className={`${box} col-span-3 sm:col-span-1`} value={dueOnAc} onChange={(e) => setDueOnAc(e.target.value)} />
              <span className={`${lab} col-span-2 sm:col-span-1`}>Notes</span>
              <input className={`${box} col-span-10 sm:col-span-3`} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            </div>
            <div className="mt-1 grid grid-cols-12 items-center gap-1">
              <span className={`${lab} col-span-3 sm:col-span-1`}>Guardian Name</span>
              <input className={`${box} col-span-9 sm:col-span-5`} value={fname} onChange={(e) => setFname(e.target.value)} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={lab}>No of Child (M)</span>
              <input className={`${box} !w-14`} value={chm} onChange={(e) => setChm(e.target.value)} inputMode="numeric" />
              <span className={lab}>No of Child (F)</span>
              <input className={`${box} !w-14`} value={chf} onChange={(e) => setChf(e.target.value)} inputMode="numeric" />
              <label className="flex cursor-pointer items-center gap-1 text-[11px] font-bold text-[#1a7a1e]">
                <input type="checkbox" checked={reportUpload} onChange={(e) => setReportUpload(e.target.checked)} className="h-3.5 w-3.5 accent-green-700" />
                Report Upload on Portal
              </label>
            </div>
          </div>

          {/* action rail */}
          <div className={`${panel} col-span-12 space-y-1 p-1.5 lg:col-span-2`}>
            <label className="flex cursor-pointer items-center justify-end gap-1 text-[11px] font-bold">
              <input type="checkbox" checked={allChecked} onChange={(e) => setAllChecked(e.target.checked)} className="h-3.5 w-3.5" />
              All
            </label>
            <button type="button" onClick={() => setShowServices((v) => !v)} className={`${greenBtn} w-full`}>Details</button>
            <button type="button" onClick={cancelAllTests} className={`${redBtn} w-full`}
              title="Mark all added tests cancelled (again to restore)">
              Cancel Test
            </button>
            <div>
              <span className={lab}>Collector: 🔍</span>
              <input className={`${box} mt-0.5`} value={collectorSearch} onChange={(e) => setCollectorSearch(e.target.value)} placeholder="Search..." />
              <select className={`${box} mt-0.5`} value={collectorId}
                onChange={(e) => setCollectorId(e.target.value)}>
                <option value="">--select--</option>
                {collectors
                  .filter((c) => !collectorSearch.trim() || c.Collector.toLowerCase().includes(collectorSearch.trim().toLowerCase()))
                  .slice(0, 100)
                  .map((c) => (
                    <option key={String(c.CollectorId).replace(/\s/g, '') || c.Collector} value={c.CollectorId}>
                      {c.Collector}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <span className={lab}>Collector Dt:</span>
              <input type="date" className={`${box} mt-0.5`} value={collDt} onChange={(e) => setCollDt(e.target.value)} />
            </div>
            <div>
              <span className={lab}>Area:</span>
              <input className={`${box} mt-0.5`} value={area} onChange={(e) => setArea(e.target.value)} />
            </div>
          </div>
        </div>

        {/* SECTION 3a: branch + doctor bar */}
        <div className="flex flex-wrap items-center gap-2 rounded-[3px] border-0 bg-white p-1.5">
          <span className={lab}>Branch Name</span>
          <select className={`${box} !w-16`} value={branchName}
            onChange={(e) => { setBranchName(e.target.value); if (e.target.value === 'N') setAgentId('') }}>
            <option value="N">N</option><option value="Y">Y</option>
          </select>
          {(branchName === 'Y' || agentId) && (
            <select className={`${box} min-w-0 flex-1`} value={agentId} onChange={(e) => setAgentId(e.target.value)} title="Agent">
              <option value="">--agent--</option>
              {agents.slice(0, 200).map((a) => (
                <option key={String(a.AgentId).replace(/\s/g, '') || a.Agent} value={a.AgentId}>{a.Agent}</option>
              ))}
            </select>
          )}
          <span className={lab}>Doctor Name</span>
          <select className={`${box} min-w-0 flex-1`} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            <option value="">--select--</option>
            {doctors.slice(0, 200).map((d) => (<option key={d.DoctorId} value={d.DoctorId}>{d.Doctor}</option>))}
          </select>
          <label className="flex cursor-pointer items-center gap-1 border border-slate-300 bg-white px-1.5 py-[3px] text-[11px] font-black text-black" title="Requisition">
            <input type="checkbox" checked={requisition} onChange={(e) => setRequisition(e.target.checked)} className="h-3.5 w-3.5 accent-red-600" />
            Requisition
          </label>
          <span className="font-black text-red-600">**</span>
          <label className="flex cursor-pointer items-center gap-1 text-[11px] font-bold" title="Out Station">
            <input type="checkbox" checked={osFlag} onChange={(e) => setOsFlag(e.target.checked)} className="h-3.5 w-3.5" />
            O.S
          </label>
        </div>

        {/* SECTION 3b: tests + summary + services */}
        <div className="grid grid-cols-12 gap-1">
          <div className="theme-scroll col-span-12 max-h-[260px] overflow-auto rounded-[3px] border border-[#5a5a5a] bg-white lg:col-span-7">
            <table className="w-full min-w-[760px] border-collapse text-[11px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-gradient-to-b from-slate-700 to-slate-900 text-left font-black text-white">
                  <th className="border border-slate-400 px-1 py-1 text-center">Del</th>
                  <th className="border border-slate-400 px-1 py-1 text-center">Cancel</th>
                  <th className="border border-slate-400 px-1 py-1">Test Name</th>
                  <th className="border border-slate-400 px-1 py-1 text-right">Rate</th>
                  <th className="border border-slate-400 px-1 py-1 text-center">Delivery Date</th>
                  <th className="border border-slate-400 px-1 py-1 text-center">Delivery Time</th>
                  <th className="border border-slate-400 px-1 py-1 text-center">In Pkg</th>
                  <th className="border border-slate-400 px-1 py-1 text-right">Net Rate</th>
                  <th className="border border-slate-400 px-1 py-1 text-center">IsisDisc</th>
                  <th className="border border-slate-400 px-1 py-1 text-center">Type</th>
                </tr>
              </thead>
              <tbody>
                {selectedTests.length === 0 ? (
                  <tr><td colSpan={10} className="px-2 py-4 text-center text-[#777]">No tests added yet.</td></tr>
                ) : (
                  selectedTests.map((t, i) => (
                    <tr key={`${t.TestId}-${i}`} className={t.Cancelled === 1 ? 'bg-[#fbdfe0]' : 'bg-[#d8f5df]'}>
                      <td className="border border-slate-300 px-1 py-0.5 text-center">
                        <button type="button" onClick={() => removeTest(i)} title="Delete row"
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-b from-rose-500 to-red-700 text-[10px] font-black text-white shadow transition hover:brightness-110 active:scale-90">
                          <X className="h-3 w-3" />
                        </button>
                      </td>
                      <td className="border border-slate-300 px-1 py-0.5 text-center">
                        <button type="button" onClick={() => updateTest(i, { Cancelled: t.Cancelled === 1 ? 0 : 1 })} title="Toggle cancel"
                          className={`inline-block h-4 w-8 rounded-full p-[1px] shadow-inner ring-1 transition ${t.Cancelled === 1 ? 'bg-red-600 ring-red-300' : 'bg-slate-300 ring-slate-200'}`}>
                          <span className={`block h-3 w-3 rounded-full bg-white shadow transition ${t.Cancelled === 1 ? 'ml-4' : 'ml-0'}`} />
                        </button>
                      </td>
                      <td className="border border-slate-300 px-1 py-0.5 font-bold">{t.TestName}</td>
                      <td className="border border-slate-300 px-1 py-0.5">
                        <input className="w-16 bg-transparent text-right outline-none" value={String(t.Rate)}
                          onChange={(e) => updateTest(i, { Rate: numv(e.target.value) })} inputMode="decimal" />
                      </td>
                      <td className="border border-slate-300 px-1 py-0.5 text-center">
                        <input type="date" className="bg-transparent text-[11px] outline-none" value={t.DeliveryDate}
                          onChange={(e) => updateTest(i, { DeliveryDate: e.target.value })} />
                      </td>
                      <td className="border border-slate-300 px-1 py-0.5 text-center">
                        <input className="w-[70px] bg-transparent text-center text-[11px] outline-none" value={t.DeliveryTime}
                          onChange={(e) => updateTest(i, { DeliveryTime: e.target.value })} />
                      </td>
                      <td className="border border-slate-300 px-1 py-0.5 text-center">
                        <button type="button" onClick={() => updateTest(i, { ComYN: t.ComYN === 'Y' ? 'N' : 'Y' })} title="In package"
                          className={`inline-block h-4 w-8 rounded-full p-[1px] shadow-inner ring-1 transition ${t.ComYN === 'Y' ? 'bg-violet-600 ring-violet-300' : 'bg-slate-300 ring-slate-200'}`}>
                          <span className={`block h-3 w-3 rounded-full bg-white shadow transition ${t.ComYN === 'Y' ? 'ml-4' : 'ml-0'}`} />
                        </button>
                      </td>
                      <td className="border border-slate-300 px-1 py-0.5 text-right font-black">{money(netOf(t))}</td>
                      <td className="border border-slate-300 px-1 py-0.5 text-center">N</td>
                      <td className="border border-slate-300 px-1 py-0.5 text-center">Test</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className={`${panel} col-span-12 space-y-1 p-1.5 lg:col-span-3`} onBlur={closeResultsOnBlur}>
            <div className="relative">
              <input className={box} placeholder="Search test... (2+ letters, Enter adds)"
                value={testSearch}
                onChange={(e) => setTestSearch(e.target.value)}
                onKeyDown={handleTestKeyDown} />
              {testLoading && <Loader2 className="absolute top-1/2 right-1.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin" />}
            </div>
            {visibleResults.length > 0 && (
              <div className="max-h-28 divide-y divide-slate-200 overflow-y-auto rounded-[2px] border border-[#7a7a7a] bg-white">
                {visibleResults.map((t, idx) => (
                  <button key={t.TestId} type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => addTest(t)}
                    className={`flex w-full items-center justify-between px-1.5 py-1 text-left text-[11px] ${idx === hi ? 'bg-blue-100' : 'hover:bg-blue-50'}`}>
                    <span className="min-w-0 truncate">{t.Test}</span>
                    <span className="shrink-0 font-bold text-blue-700">{money(Number(t.Rate ?? 0))} +</span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-[#000080]">Total</span>
              <span className="min-w-[90px] rounded border border-slate-300 bg-white px-1.5 py-[3px] text-right text-[11px] shadow-sm tabular-nums">{money(total)}</span>
            </div>
            {/* Discount % + Amount on one row, right-aligned like the other totals */}
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="text-[11px] font-bold text-[#000080]">Discount</span>
              <span className="flex items-center gap-x-1.5">
                <input
                  className="w-11 rounded border border-slate-300 bg-white px-1 py-[3px] text-center text-[11px] shadow-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200 disabled:bg-slate-100"
                  value={descPct}
                  onChange={(e) => onDescPct(e.target.value)}
                  inputMode="decimal"
                  title="Discount %"
                  disabled={hasMultipleReceipts}
                />
                <b className="text-red-600">%</b>
                <span className="text-[11px] font-bold text-[#000080]">Amount</span>
                <input
                  className="min-w-[90px] rounded border border-slate-300 bg-white px-1.5 py-[3px] text-right text-[11px] shadow-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-200 disabled:bg-slate-100"
                  value={descAmt}
                  onChange={(e) => onDescAmt(e.target.value)}
                  inputMode="decimal"
                  title="Discount amount"
                  disabled={hasMultipleReceipts}
                />
              </span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-[#000080]">Cancel Test Amount</span>
              <span className="min-w-[90px] rounded border border-slate-300 bg-white px-1.5 py-[3px] text-right text-[11px] shadow-sm tabular-nums">{money(cTestAmt)}</span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-black text-[#000080]">G Total</span>
              <span className="min-w-[90px] rounded border border-slate-300 bg-white px-1.5 py-[3px] text-right text-[11px] font-black shadow-sm tabular-nums">{money(grossAmt)}</span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-black text-red-600">Receipt Amt</span>
              <input className={`${box} !w-24 text-right font-black text-red-600 disabled:bg-slate-100`} value={advance} onChange={(e) => onAdvanceChange(e.target.value)} inputMode="decimal" disabled={hasMultipleReceipts} />
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-black text-[#000080]">Due Balance</span>
              <span className="min-w-[90px] rounded border border-slate-300 bg-white px-1.5 py-[3px] text-right text-[11px] font-black text-[#000080] shadow-sm tabular-nums">{money(balance)}</span>
            </div>
          </div>

          {showServices && (
            <div className="col-span-12 overflow-hidden rounded-[3px] border border-slate-300 bg-white lg:col-span-2">
              <table className="w-full border-collapse bg-white text-[11px] text-black">
                <thead><tr className="bg-white">
                  <th className="border border-slate-300 px-1 py-1 text-left text-black">Service Type</th>
                  <th className="border border-slate-300 px-1 py-1 text-right text-black">Service Rate</th>
                </tr></thead>
                <tbody>
                  {services.map((s, i) => (
                    <tr key={i} className="bg-white">
                      <td className="border border-slate-300 px-1 py-0.5">
                        <input className="w-full bg-white text-black outline-none" value={s.serviceType}
                          onChange={(e) => updateService(i, { serviceType: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              if (i === services.length - 1) setServices((p) => [...p, { serviceType: '', serviceRate: '' }])
                            }
                          }} />
                      </td>
                      <td className="border border-slate-300 px-1 py-0.5">
                        <input className="w-full bg-white text-right text-black outline-none" value={s.serviceRate}
                          onChange={(e) => updateService(i, { serviceRate: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              if (i === services.length - 1) setServices((p) => [...p, { serviceType: '', serviceRate: '' }])
                            }
                          }}
                          inputMode="decimal" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="border-t border-slate-300 bg-white p-1 text-right text-[12px] font-black text-black">{money(serviceTotal)}</div>
            </div>
          )}
        </div>

        {/* payment row */}
        <div className={`${panel} grid grid-cols-1 gap-1 p-1.5 md:grid-cols-3`}>
          <div className="flex items-center gap-1"><span className={`${lab} shrink-0`}>Mode of Payment</span>
            <select className={box} value={paymentType} onChange={(e) => setPaymentType(e.target.value)}>
              <option value="C">Cash</option><option value="B">Bank</option><option value="D">Card</option>
            </select></div>
          <div className="flex items-center gap-1"><span className={`${lab} shrink-0`}>Bank</span>
            <input className={box} value={bankName} onChange={(e) => setBankName(e.target.value)} /></div>
          <div className="flex items-center gap-1"><span className={`${lab} shrink-0`}>Cheque / Card No</span>
            <input className={box} value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} /></div>
        </div>

        {/* SECTION 3c: receipt + barcode */}
        <div className="grid grid-cols-12 gap-1">
          <div className="col-span-12 flex flex-wrap items-center gap-1.5 rounded-md border border-blue-200 bg-gradient-to-b from-[#eff6ff] to-[#dbeafe] shadow-sm p-1.5 lg:col-span-8">
            <button type="button" onClick={() => { if (editId) loadReceipts(); }} className={greenBtn + ' whitespace-nowrap'} title="Receipt Detail">
              Receipt Detail
            </button>
            <span className="shrink-0 text-[11px] font-black text-red-600">Narration</span>
            <input className={`${box} w-40 min-w-0 flex-none lg:w-52`} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            <span className={lab}>Coll Dt.</span>
            <input type="date" className={`${box} !w-auto`} value={collDt} onChange={(e) => setCollDt(e.target.value)} />
            <span className={lab}>Coll Time</span>
            <input type="time" className={`${box} !w-auto`} value={collTime} onChange={(e) => setCollTime(e.target.value)} />
          </div>
          <div className="col-span-12 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-slate-200 bg-gradient-to-b from-slate-50 to-slate-100 shadow-sm p-1.5 lg:col-span-4">
            <span className="text-[11px] font-black">BarCode Print</span>
            <span className={lab}>No of Copy</span>
            <input className={`${box} !w-12 text-center`} value={barcodeCopies} onChange={(e) => setBarcodeCopies(e.target.value)} inputMode="numeric" />
            <button type="button" onClick={handleBarcodePrint}
              className="rounded-[2px] bg-gradient-to-b from-[#f5b942] to-[#e08a00] px-2 py-1 text-[11px] font-black text-black shadow-sm hover:brightness-110">
              BarCode Print
            </button>
            <label className="flex cursor-pointer items-center gap-1 text-[11px] font-bold text-[#000080]">
              <input type="checkbox" checked={dueBillPrint} onChange={(e) => setDueBillPrint(e.target.checked)} className="h-3.5 w-3.5" />
              Due Bill Print
            </label>
          </div>
        </div>

        {receiptList !== null && (
          <div className={`${panel} space-y-1 p-1.5`}>
            <p className="text-[11px] font-black">Previous Receipts ({receiptList.length})</p>
            {receiptList.length === 0 ? (
              <p className="text-[11px] text-[#555]">No receipts on this case yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse bg-white text-[11px]">
                  <thead><tr className="bg-[#2b2b2b] text-left text-white">
                    <th className="border border-slate-400 px-1 py-1">Receipt No</th>
                    <th className="border border-slate-400 px-1 py-1">Date</th>
                    <th className="border border-slate-400 px-1 py-1 text-right">Amount</th>
                    <th className="border border-slate-400 px-1 py-1 text-right">Discount</th>
                  </tr></thead>
                  <tbody>
                    {receiptList.map((r, i) => (
                      <tr key={i} className="border-b border-slate-200">
                        <td className="border border-slate-300 px-1 py-0.5 font-bold">{r.ReceiptNo ?? r.ReceiptId ?? '-'}</td>
                        <td className="border border-slate-300 px-1 py-0.5">{r.ReceiptDate ? String(r.ReceiptDate).slice(0, 10) : '-'}</td>
                        <td className="border border-slate-300 px-1 py-0.5 text-right tabular-nums">{money(Number(r.Amount ?? 0))}</td>
                        <td className="border border-slate-300 px-1 py-0.5 text-right tabular-nums">{money(Number(r.DiscAmt ?? 0))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
      </div>
        </>
      )}
      </fieldset>

      {/* ---------------------------------------------------------- bottom bar
          Rendered for both designs. It used to live inside the `new` branch
          only, so the default "Old" design shipped without any Save or Bill
          control at all. */}
      <div className="sticky bottom-3 z-10 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-blue-100 bg-white/90 px-4 py-2.5 shadow-[0_12px_32px_-12px_rgba(29,78,216,0.45)] backdrop-blur">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-bold text-slate-500 tabular-nums">
          <span>Total <strong className="text-slate-900">₹{money(total)}</strong></span>
          <span>Disc <strong className="text-slate-900">₹{money(numv(descAmt))}</strong></span>
          <span>Gross <strong className="text-blue-700">₹{money(grossAmt)}</strong></span>
          <span>Adv <strong className="text-emerald-700">₹{money(numv(advance))}</strong></span>
          <span>Due <strong className="text-amber-600">₹{money(balance)}</strong></span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={handleBillPrint}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[12px] font-black text-slate-600 transition hover:bg-slate-100">
            <Printer className="h-3.5 w-3.5" /> Bill
          </button>
          {!readOnly && (
            <button type="button" onClick={save} disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-6 py-2 text-[12px] font-black text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-800 disabled:opacity-50">
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {saving ? 'Saving…' : 'Save Case'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
