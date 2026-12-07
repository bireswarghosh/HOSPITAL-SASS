'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Search, Plus, Trash2, MessageCircle, HandCoins, ArrowLeft, Eye, PencilLine,
  X, Printer, History, Loader2, ChevronDown, Phone,
} from 'lucide-react'
import { swalAlert } from '@/lib/swal'
import CardRedemptionWidget, { type CardMeta } from '@/components/cards/card-redemption-widget'

/* ------------------------------------------------------------------ types */

type ChargeRow = {
  OutBillId?: string | null
  OutBillNo?: string | null
  AdmitionId?: string | number | null
  RegistrationId?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  Age?: number | null
  Sex?: string | null
  Add1?: string | null
  AdmitionDate?: string | null
  Amount?: number | null
  PaidAmt?: number | null
  DueAmt?: number | null
  PVisitDate?: string | null
  GurdianName?: string | null
  BedId?: string | null
  Status?: string | null
  CompanyId?: string | number | null
  DepartmentId?: string | number | null
  SpecialityName?: string | null
  DoctorName?: string | null
  PVisitId?: number | null
}

type BillItem = {
  OtherChId: string
  OtherCharge: string
  UNIT: string
  Rate: string
  Qty: string
  Amount: number
}

type AvailCharge = { OtherChId: number; OtherCharge: string; Rate: number | null; UNIT: string | null }
type Doctor = { DoctorId: number; Doctor: string }
type Religion = { ReligionId: number; Religion: string }
type Speciality = { SpecialityId: number; Speciality: string }
type RegOpt = {
  RegistrationId: string
  PatientName: string | null
  Age: number | null
  AgeN: number | null
  AgeD: number | null
  Sex: string | null
  PhoneNo: string | null
  ReligionId: number | null
  AreaId: number | null
  Add1: string | null
  Add2: string | null
  Add3: string | null
  MStatus: string | null
}
type HistoryBill = {
  OutBillId: string
  OutBillNo: string | null
  OutBillDate: string | null
  GTotal: number | null
  paidamt: number | null
  dueamt: number | null
  items: { OtherCharge?: string | null; ChargeName?: string | null; Qty?: number | null; Amount?: number | null }[] | string
}

type DrawerMode = 'add' | 'edit' | 'view'

const istDate = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const istTime = () =>
  new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false })
const fmtDate = (v: unknown) => {
  if (!v) return ''
  const s = String(v)
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  try {
    const d = new Date(s)
    if (Number.isNaN(d.getTime())) return s.split('T')[0]
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  } catch {
    return s.split('T')[0]
  }
}
const money = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const num = (v: unknown) => {
  const n = Number(v)
  return Number.isNaN(n) ? 0 : n
}

/** Blank in-popup patient registration (UniversalPReg-style fields). */
const blankRegForm = () => ({
  PatientName: '',
  Age: '',
  Sex: '',
  careOf: '',
  GurdianName: '',
  MStatus: '',
  Add1: '',
  AreaId: '',
  PhoneNo: '',
  ReligionId: '',
})
const patientInitials = (name: string | null | undefined) => {
  const clean = String(name || '').trim()
  if (!clean) return '-'
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}
/** Stable avatar colour per patient, so the list reads as people, not rows. */
const AVATAR_TONES = [
  'from-amber-400 to-orange-500 shadow-orange-500/25',
  'from-sky-400 to-blue-600 shadow-blue-500/25',
  'from-emerald-400 to-teal-600 shadow-emerald-500/25',
  'from-violet-400 to-purple-600 shadow-violet-500/25',
  'from-rose-400 to-pink-600 shadow-rose-500/25',
  'from-cyan-400 to-sky-600 shadow-cyan-500/25',
]
const avatarTone = (seed: string) => {
  let n = 0
  for (let i = 0; i < seed.length; i += 1) n = (n + seed.charCodeAt(i)) % 9973
  return AVATAR_TONES[n % AVATAR_TONES.length]
}

const field =
  'h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-amber-500 focus:ring-2 focus:ring-amber-100 disabled:bg-slate-100 disabled:text-slate-500'
const flabel = 'mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-500'
const secTitle = 'border-b border-blue-100 pb-2 text-sm font-bold text-blue-600'

function emptyForm() {
  return {
    OutBillId: '',
    RegistrationId: '',
    OutBillNo: '',
    OutBillDate: istDate(),
    OutBillTime: istTime(),
    otbookdate: istDate(),
    otbooktime: istTime(),
    Amount: 0,
    DiscAmt: 0,
    GTotal: 0,
    paidamt: 0,
    dueamt: 0,
    PaymentType: 0,
    BANK: '',
    Cheque: '',
    narration: '',
    newRegYN: 'Y',
    companyYN: 'N',
    CompanyId: '',
    PatientName: '',
    Age: '',
    AgeN: '',
    AgeD: '',
    Sex: '',
    MStatus: '',
    PhoneNo: '',
    ReligionId: '',
    AreaId: '',
    Add1: '',
    Add2: '',
    Add3: '',
    department: '',
    DoctorId: '' as string | number,
    assdoc: '' as string | number,
    refdoc: '' as string | number,
    ansdoc: '' as string | number,
  }
}
type FormState = ReturnType<typeof emptyForm>

/* ---------------------------------------------------------- doctor search */

function DoctorSearch({
  label,
  value,
  doctors,
  disabled,
  placeholder,
  onPick,
}: {
  label: string
  value: string | number
  doctors: Doctor[]
  disabled?: boolean
  placeholder?: string
  onPick: (id: number | '') => void
}) {
  const [text, setText] = useState('')
  const [prevValue, setPrevValue] = useState<string | number>(value)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement | null>(null)
  const current = doctors.find((d) => String(d.DoctorId) === String(value))
  // Sync the visible text when the id changes from outside (bill load / reset).
  if (prevValue !== value) {
    setPrevValue(value)
    setText(current ? current.Doctor : '')
  }

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const list = (text
    ? doctors.filter((d) => d.Doctor.toLowerCase().includes(text.toLowerCase()))
    : doctors
  ).slice(0, 20)

  return (
    <div ref={ref} className="relative">
      <label className={flabel}>{label}</label>
      <input
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          if (e.target.value === '') onPick('')
        }}
        onFocus={() => !disabled && setOpen(true)}
        placeholder={placeholder ?? `Search ${label.toLowerCase()}...`}
        disabled={disabled}
        className={field}
      />
      {open && !disabled && (
        <div className="theme-scroll absolute right-0 left-0 z-30 mt-1 max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
          {list.length === 0 ? (
            <p className="px-2.5 py-2 text-[11px] text-slate-400">No doctor found</p>
          ) : (
            list.map((d) => (
              <button
                key={d.DoctorId}
                type="button"
                onClick={() => {
                  onPick(d.DoctorId)
                  setText(d.Doctor)
                  setOpen(false)
                }}
                className="block w-full px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-blue-50"
              >
                {d.Doctor}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ page */

export default function OpdOtherChargesPage() {
  const [rows, setRows] = useState<ChargeRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalItems, setTotalItems] = useState(0)
  const [searchName, setSearchName] = useState('')
  const [searchPhone, setSearchPhone] = useState('')
  const [registrationId, setRegistrationId] = useState('')
  const [outBillNo, setOutBillNo] = useState('')
  const [minAmount, setMinAmount] = useState('')
  const [maxAmount, setMaxAmount] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [pageSize, setPageSize] = useState(20)
  const [ready, setReady] = useState(false)

  // List filters persist across visits until Clear. Restore runs after mount
  // so server and client render identically (no hydration mismatch).
  useEffect(() => {
    try {
      const raw = localStorage.getItem('opd-other-charges-filters:v1')
      const j = raw ? JSON.parse(raw) : null
      if (j && typeof j === 'object') {
        const s = (v: unknown) => (typeof v === 'string' ? v : '')
        // Restoring remembered filters is a one-off hydration-safe sync.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSearchName(s(j.searchName))
        setSearchPhone(s(j.searchPhone))
        setRegistrationId(s(j.registrationId))
        setOutBillNo(s(j.outBillNo))
        setMinAmount(s(j.minAmount))
        setMaxAmount(s(j.maxAmount))
        setFromDate(s(j.fromDate))
        setToDate(s(j.toDate))
        const size = Number(j.pageSize)
        if (Number.isFinite(size) && size >= 10 && size <= 100) setPageSize(size)
      }
    } catch {}
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    try {
      localStorage.setItem(
        'opd-other-charges-filters:v1',
        JSON.stringify({
          searchName,
          searchPhone,
          registrationId,
          outBillNo,
          minAmount,
          maxAmount,
          fromDate,
          toDate,
          pageSize,
        })
      )
    } catch {}
  }, [
    ready,
    searchName,
    searchPhone,
    registrationId,
    outBillNo,
    minAmount,
    maxAmount,
    fromDate,
    toDate,
    pageSize,
  ])

  // drawer + form
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [mode, setMode] = useState<DrawerMode>('add')
  const [form, setForm] = useState<FormState>(emptyForm)
  const [items, setItems] = useState<BillItem[]>([])
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [paymentRows, setPaymentRows] = useState<Array<{ type: string; amount: string; upiApp: string; utrNumber: string; bankName: string; chequeNumber: string }>>([
    { type: '0', amount: '', upiApp: '', utrNumber: '', bankName: '', chequeNumber: '' },
  ])
  const [loadingBill, setLoadingBill] = useState(false)

  // lookups
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [religions, setReligions] = useState<Religion[]>([])
  const [specialities, setSpecialities] = useState<Speciality[]>([])
  const [availCharges, setAvailCharges] = useState<AvailCharge[]>([])
  const [areas, setAreas] = useState<Array<{ AreaId: number; Area: string }>>([])
  const [regText, setRegText] = useState('')
  const [regOpts, setRegOpts] = useState<RegOpt[]>([])
  const [regOpen, setRegOpen] = useState(false)
  const regRef = useRef<HTMLDivElement | null>(null)

  // In-popup patient registration (New Registration = Y in add mode)
  const [regForm, setRegForm] = useState(blankRegForm)
  const [regSaving, setRegSaving] = useState(false)
  const showRegPanel = mode === 'add' && form.newRegYN === 'Y'

  // Header phone search (New Registration = N): multi-record numbers open
  // a select popup, a single match fills the form directly.
  const [phoneQuery, setPhoneQuery] = useState('')
  const [phoneResults, setPhoneResults] = useState<RegOpt[]>([])
  const [phoneSearching, setPhoneSearching] = useState(false)
  const [showPhonePopup, setShowPhonePopup] = useState(false)

  const searchByPhone = async () => {
    const q = phoneQuery.replace(/[+\s-]/g, '')
    if (!q) {
      setFormError('Enter a phone number to search.')
      return
    }
    setPhoneSearching(true)
    try {
      const j = await fetch(
        `/api/patientregistration?phone=${encodeURIComponent(q)}&limit=20`
      ).then((r) => r.json())
      const list = (j.success && Array.isArray(j.data) ? j.data : []) as RegOpt[]
      if (list.length === 0) {
        setFormError('No patient found for this phone number.')
        return
      }
      if (list.length === 1) {
        pickRegistration(list[0])
        setShowPhonePopup(false)
        setFormError('')
        return
      }
      setPhoneResults(list)
      setShowPhonePopup(true)
      setFormError('')
    } catch {
      setFormError('Error searching by phone number.')
    } finally {
      setPhoneSearching(false)
    }
  }

  // history
  const [history, setHistory] = useState<HistoryBill[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [deleteBillId, setDeleteBillId] = useState<string | null>(null)

  // Cards & loyalty privilege chosen on this bill (applied to DiscAmt, then
  // settled server-side after the bill is created).
  const [activeCardMeta, setActiveCardMeta] = useState<CardMeta | null>(null)
  const appliedCardRef = useRef(0)

  /**
   * `discount` is the absolute card discount, so switching between the health
   * card and loyalty (or removing it) moves `DiscAmt` by the difference rather
   * than stacking discounts on top of each other.
   */
  const applyCardDiscount = (discount: number, meta: CardMeta | null) => {
    const delta = discount - appliedCardRef.current
    appliedCardRef.current = discount
    setActiveCardMeta(meta)
    setForm((p) => {
      const nextDiscount = Math.max(0, num(p.DiscAmt) + delta)
      const grossTotal = num(p.Amount) - nextDiscount
      return { ...p, DiscAmt: nextDiscount, GTotal: grossTotal, dueamt: grossTotal - num(p.paidamt) }
    })
  }

  const resetCardDiscount = () => {
    appliedCardRef.current = 0
    setActiveCardMeta(null)
  }

  /** Writes the privilege use to the card/loyalty ledger after the bill exists. */
  const settleCardBenefit = async (meta: CardMeta, billNo: string, billAmount: number) => {
    try {
      if (meta.type === 'HEALTH_CARD') {
        await fetch('/api/v1/health-cards/apply-benefit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            card_number: meta.card_number,
            member_id: meta.member_id ?? null,
            department: 'OPD',
            bill_no: billNo,
            bill_amount: billAmount,
            use_free_consultation: Boolean(meta.use_free_visit),
            served_by: 'OPD Other Charges',
          }),
        })
      } else {
        await fetch('/api/v1/loyalty/ledger/redeem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            card_number: meta.card_number,
            points: meta.points_redeemed ?? 0,
            bill_source: 'OPD',
            bill_no: billNo,
            bill_amount: billAmount,
            remarks: 'OPD Other Charges',
            created_by: 'OPD Other Charges',
          }),
        })
      }
    } catch (e) {
      // Never block the bill: the discount is already recorded on it.
      console.warn('Card privilege settlement note:', e)
    }
  }

  // collapsible detail sections
  const [openSec, setOpenSec] = useState<Record<string, boolean>>({
    registration: true,
    patient: true,
    opd: true,
  })
  const toggleSec = (key: string) => setOpenSec((p) => ({ ...p, [key]: !p[key] }))

  const readOnly = mode === 'view'
  // Popup scrollbar follows the drawer header: amber/orange in view mode,
  // blue/cyan while adding or editing.
  const scrollTheme = mode === 'view' ? 'scroll-warm' : 'scroll-cool'
  const set = (patch: Partial<FormState>) => setForm((p) => ({ ...p, ...patch }))

  /* ------------------------------------------------------------ list */

  const fetchCharges = useCallback(
    async (p = 1, size = pageSize) => {
      setLoading(true)
      setError('')
      try {
        // Server-side list: filters + pagination happen in SQL, so the screen
        // never has to download the whole bill table to search it.
        const qs = new URLSearchParams({ page: String(p), limit: String(size) })
        if (searchName.trim()) qs.set('patientName', searchName.trim())
        if (searchPhone.trim()) qs.set('phone', searchPhone.trim())
        if (registrationId.trim()) qs.set('registrationId', registrationId.trim())
        if (outBillNo.trim()) qs.set('outBillNo', outBillNo.trim())
        if (fromDate) qs.set('startDate', fromDate)
        if (toDate) qs.set('endDate', toDate)
        if (minAmount.trim()) qs.set('minAmount', minAmount.trim())
        if (maxAmount.trim()) qs.set('maxAmount', maxAmount.trim())

        const j = await fetch(`/api/opd-other-charges-with-items?${qs.toString()}`, {
          cache: 'no-store',
        }).then((r) => r.json())
        if (!j.success) throw new Error(j.message || 'Failed to load')

        const bills: ChargeRow[] = (j.data ?? []).map((x: Record<string, unknown>) => ({
          OutBillId: x.OutBillId as string,
          OutBillNo: x.OutBillNo as string,
          AdmitionId: x.RegistrationId as string,
          RegistrationId: x.RegistrationId as string,
          PatientName: x.PatientName as string,
          PhoneNo: x.PhoneNo as string,
          Age: x.Age as number,
          Sex: x.Sex as string,
          Add1: x.Add1 as string,
          AdmitionDate: x.OutBillDate as string,
          Amount: x.Amount as number,
          PaidAmt: x.paidamt as number,
          DueAmt: x.dueamt as number,
          GurdianName: '',
          BedId: '-',
          Status: 'OPD',
          CompanyId: (x.CompanyId as string) || '-',
          DepartmentId: x.department != null ? String(x.department) : '-',
        }))
        setRows(bills)
        setTotalItems(Number(j.pagination?.total ?? bills.length))
        setTotalPages(Number(j.pagination?.totalPages ?? 1) || 1)
        setPage(Number(j.pagination?.page ?? p) || 1)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load')
      } finally {
        setLoading(false)
      }
    },
    [
      searchName,
      searchPhone,
      registrationId,
      outBillNo,
      minAmount,
      maxAmount,
      fromDate,
      toDate,
      pageSize,
    ]
  )

  // Fetch once on mount (after the remembered filters are restored); searches
  // run from the Search button / Enter, like the legacy screen.
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => fetchCharges(1), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  useEffect(() => {
    const t = setTimeout(() => {
      Promise.all([
        fetch('/api/doctors?status=on').then((r) => r.json()).catch(() => null),
        fetch('/api/religion?limit=50').then((r) => r.json()).catch(() => null),
        fetch('/api/speciality').then((r) => r.json()).catch(() => null),
        fetch('/api/other-charges-list').then((r) => r.json()).catch(() => null),
      ]).then(([d, rel, spec, ch]) => {
        if (d?.success || Array.isArray(d?.data)) setDoctors(d.data ?? [])
        if (rel?.success || Array.isArray(rel?.data)) setReligions(rel.data ?? [])
        if (spec?.success || Array.isArray(spec?.data)) setSpecialities(spec.data ?? [])
        if (ch?.success || Array.isArray(ch?.data)) setAvailCharges(ch.data ?? [])
      })
    }, 0)
    return () => clearTimeout(t)
  }, [])

  // registration autocomplete
  useEffect(() => {
    if (regText.trim().length < 2) return
    const t = setTimeout(() => {
      fetch(`/api/patientregistration?${new URLSearchParams({ search: regText.trim(), limit: '20' })}`)
        .then((r) => r.json())
        .then((j) => setRegOpts(j.success ? j.data ?? [] : []))
        .catch(() => setRegOpts([]))
    }, 300)
    return () => clearTimeout(t)
  }, [regText])

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (regRef.current && !regRef.current.contains(e.target as Node)) setRegOpen(false)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  /* ------------------------------------------------------------ history */

  const fetchHistory = useCallback(async (regId: string): Promise<HistoryBill[]> => {
    if (!regId) {
      setHistory([])
      return []
    }
    setHistoryLoading(true)
    try {
      const j = await fetch(
        `/api/opd-other-charges-with-items?${new URLSearchParams({
          registrationId: regId,
          withItems: '1',
          limit: '200',
        })}`,
        { cache: 'no-store' }
      ).then((r) => r.json())
      const bills: HistoryBill[] = j.success ? j.data ?? [] : []
      setHistory(bills)
      return bills
    } catch {
      setHistory([])
      return []
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  /* ------------------------------------------------------------ drawer open */

  const prefillFromRow = (row: ChargeRow): FormState => {
    const base = emptyForm()
    const spec = specialities.find(
      (s) => s.Speciality.toLowerCase() === String(row.SpecialityName ?? '').toLowerCase()
    )
    return {
      ...base,
      RegistrationId: String(row.RegistrationId || row.AdmitionId || ''),
      PatientName: String(row.PatientName || ''),
      Age: row.Age != null ? String(row.Age) : '',
      Sex: String(row.Sex ?? ''),
      PhoneNo: String(row.PhoneNo || ''),
      Add1: String(row.Add1 || ''),
      CompanyId: String(row.CompanyId && row.CompanyId !== '-' ? row.CompanyId : ''),
      department: spec ? String(spec.SpecialityId) : '',
    }
  }

  // Seed the registration panel once per open (carries typed name/phone
  // across) and lazy-load areas for the Area / P.S. select.
  const regSeeded = useRef(false)
  useEffect(() => {
    if (!showRegPanel) {
      regSeeded.current = false
      return
    }
    if (regSeeded.current) return
    regSeeded.current = true
    setRegForm((prev) => ({
      ...prev,
      PatientName: form.PatientName || prev.PatientName,
      Age: form.Age || prev.Age,
      Sex: form.Sex || prev.Sex,
      PhoneNo: form.PhoneNo || prev.PhoneNo,
      ReligionId: form.ReligionId || prev.ReligionId,
      Add1: form.Add1 || prev.Add1,
    }))
    fetch('/api/area?limit=1000')
      .then((r) => r.json())
      .then((j) => {
        if (j.success && Array.isArray(j.data)) {
          setAreas(j.data.map((a: { AreaId: number; Area: string }) => ({ AreaId: a.AreaId, Area: a.Area })))
        }
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showRegPanel])

  const setReg = (key: keyof ReturnType<typeof blankRegForm>) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => setRegForm((p) => ({ ...p, [key]: e.target.value }))

  // Save the in-popup registration, then flip to charge entry: refresh the
  // list (show all records), link the new patient and let admin continue.
  const saveRegistration = async () => {
    if (!regForm.PatientName.trim()) {
      setFormError('Patient name is required for registration.')
      return
    }
    setRegSaving(true)
    setFormError('')
    try {
      const body: Record<string, unknown> = { PatientName: regForm.PatientName.trim() }
      if (regForm.Age !== '') body.Age = Number(regForm.Age)
      if (regForm.Sex) body.Sex = regForm.Sex
      if (regForm.GurdianName.trim()) body.GurdianName = regForm.GurdianName.trim()
      if (regForm.MStatus) body.MStatus = regForm.MStatus
      if (regForm.Add1.trim()) body.Add1 = regForm.Add1.trim()
      if (regForm.AreaId) body.AreaId = Number(regForm.AreaId)
      if (regForm.PhoneNo.trim()) body.PhoneNo = regForm.PhoneNo.trim()
      if (regForm.ReligionId) body.ReligionId = Number(regForm.ReligionId)
      const j = await fetch('/api/patientregistration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }).then((r) => r.json())
      if (!j.success || !j.data) {
        setFormError(j.message || 'Registration failed')
        return
      }
      const created = j.data as Record<string, unknown>
      const newId = String(created.RegistrationId ?? '')
      setForm((p) => ({
        ...p,
        RegistrationId: newId,
        PatientName: String(created.PatientName ?? regForm.PatientName),
        Age: created.Age != null ? String(created.Age) : regForm.Age,
        Sex: String(created.Sex ?? regForm.Sex),
        PhoneNo: String(created.PhoneNo ?? regForm.PhoneNo),
        ReligionId: created.ReligionId != null ? String(created.ReligionId) : regForm.ReligionId,
        Add1: String(created.Add1 ?? regForm.Add1),
        GurdianName: String(created.GurdianName ?? regForm.GurdianName),
        MStatus: String(created.MStatus ?? regForm.MStatus),
        newRegYN: 'N',
      }))
      setRegText(newId)
      setRegForm(blankRegForm())
      if (newId) fetchHistory(newId)
      fetchCharges(1)
    } catch {
      setFormError('Network error during registration')
    } finally {
      setRegSaving(false)
    }
  }

  const openAdd = (row?: ChargeRow) => {
    setForm(row ? prefillFromRow(row) : emptyForm())
    resetCardDiscount()
    setRegForm(blankRegForm())
    setItems([])
    setFormError('')
    setRegText(row ? String(row.RegistrationId || row.AdmitionId || '') : '')
    setMode('add')
    setDrawerOpen(true)
    if (row) fetchHistory(String(row.RegistrationId || row.AdmitionId || ''))
    else setHistory([])
  }

  const openViewEdit = async (row: ChargeRow, m: 'view' | 'edit') => {
    // row IS a bill — load its exact OutBillId so all old values appear
    if (row.OutBillId) {
      await fillBillForm(row.OutBillId, m)
      return
    }
    const reg = String(row.RegistrationId || row.AdmitionId || '')
    setForm(prefillFromRow(row))
    setItems([])
    setFormError('')
    setRegText(reg)
    setMode(m)
    setDrawerOpen(true)
    const bills = await fetchHistory(reg)
    if (bills.length > 0) {
      await fillBillForm(bills[0].OutBillId, m)
    }
  }

  const fillBillForm = async (outBillId: string, m: DrawerMode = 'view') => {
    setMode(m)
    setDrawerOpen(true)
    resetCardDiscount()
    setLoadingBill(true)
    setFormError('')
    try {
      const j = await fetch(
        `/api/opd-other-charges-with-items/${encodeURIComponent(outBillId)}`
      ).then((r) => r.json())
      if (!j.success) {
        setFormError(j.message || 'Failed to load record')
        return
      }
      const d = j.data as Record<string, unknown>
      const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
      setForm({
        ...emptyForm(),
        OutBillId: str(d.OutBillId),
        RegistrationId: str(d.RegistrationId),
        OutBillNo: str(d.OutBillNo),
        OutBillDate: fmtDate(d.OutBillDate) || istDate(),
        otbookdate: fmtDate(d.otbookdate) || istDate(),
        otbooktime: str(d.otbooktime) || istTime(),
        Amount: num(d.Amount),
        DiscAmt: num(d.DiscAmt),
        GTotal: num(d.GTotal),
        paidamt: num(d.paidamt),
        dueamt: num(d.dueamt),
        PaymentType: d.PaymentType === null || d.PaymentType === undefined ? 0 : Number(d.PaymentType),
        BANK: str(d.BANK),
        Cheque: str(d.Cheque),
        narration: str(d.narration),
        CompanyId: str(d.CompanyId),
        PatientName: str(d.PatientName),
        Age: d.Age === null || d.Age === undefined ? '' : str(d.Age),
        Sex: str(d.Sex),
        PhoneNo: str(d.PhoneNo),
        ReligionId: str(d.ReligionId),
        Add1: str(d.Add1),
        Add2: str(d.Add2),
        Add3: str(d.Add3),
        department: str(d.department),
        DoctorId: d.DoctorId === null || d.DoctorId === undefined ? '' : Number(d.DoctorId),
        assdoc: d.assdoc === null || d.assdoc === undefined ? '' : Number(d.assdoc),
        refdoc: d.refdoc === null || d.refdoc === undefined ? '' : Number(d.refdoc),
        ansdoc: d.ansdoc === null || d.ansdoc === undefined ? '' : Number(d.ansdoc),
      })
      const loaded: BillItem[] = ((d.chargeItems as Record<string, unknown>[]) ?? []).map((it) => {
        const qty = num(it.Qty) || 1
        const amt = num(it.Amount)
        return {
          OtherChId: str(it.OtherChId),
          OtherCharge: str(it.OtherCharge),
          UNIT: str(it.UNIT),
          Rate: amt > 0 && qty > 0 ? String(amt / qty) : str(it.Rate),
          Qty: String(qty),
          Amount: amt,
        }
      })
      setItems(loaded)
      setRegText(str(d.RegistrationId))
      fetchHistory(str(d.RegistrationId))
    } catch {
      setFormError('Network error loading record')
    } finally {
      setLoadingBill(false)
    }
  }

  const loadBill = async (outBillId: string, m: DrawerMode) => {
    await fillBillForm(outBillId, m)
  }

  /* ------------------------------------------------------------ items + totals */

  const retotal = (list: BillItem[]) => {
    const total = list.reduce((s, it) => s + (num(it.Amount) || 0), 0)
    setForm((p) => {
      const disc = num(p.DiscAmt)
      const paid = num(p.paidamt)
      const g = total - disc
      return { ...p, Amount: total, GTotal: g, dueamt: g - paid }
    })
  }

  const addChargeItem = () =>
    setItems((p) => [...p, { OtherChId: '', OtherCharge: '', UNIT: '', Rate: '0', Qty: '1', Amount: 0 }])

  const removeChargeItem = (index: number) => {
    setItems((p) => {
      const next = p.filter((_, i) => i !== index)
      setTimeout(() => retotal(next), 0)
      return next
    })
  }

  const updateChargeItem = (index: number, f: 'OtherChId' | 'Rate' | 'Qty', value: string) => {
    setItems((p) => {
      const next = p.map((it, i) => (i === index ? { ...it } : it))
      const row = next[index]
      if (f === 'OtherChId') {
        row.OtherChId = value
        const sel = availCharges.find((c) => String(c.OtherChId) === value)
        if (sel) {
          const rate = num(sel.Rate)
          const qty = num(row.Qty) || 1
          row.OtherCharge = sel.OtherCharge
          row.Rate = String(rate)
          row.UNIT = sel.UNIT ?? ''
          row.Amount = rate * qty
        }
      } else if (f === 'Rate') {
        row.Rate = value
        row.Amount = (num(value) || 0) * (num(row.Qty) || 0)
      } else {
        row.Qty = value
        row.Amount = (num(row.Rate) || 0) * (num(value) || 0)
      }
      setTimeout(() => retotal(next), 0)
      return next
    })
  }

  const onDiscPaid = (name: 'DiscAmt' | 'paidamt', value: string) => {
    setForm((p) => {
      const next = { ...p, [name]: num(value) }
      if (name === 'DiscAmt') {
        next.GTotal = num(next.Amount) - num(value)
        next.dueamt = next.GTotal - num(next.paidamt)
      } else {
        next.dueamt = num(next.GTotal) - num(value)
      }
      return next
    })
  }

  /* ------------------------------------------------------------ save */

  const buildPayload = () => {
    const {
      PatientName, Age, Sex, PhoneNo, ReligionId, AreaId, Add1, Add2, Add3, AgeD, AgeN, MStatus,
      newRegYN, companyYN, OutBillTime, OutBillId, OutBillNo, ...payload
    } = form
    void PatientName; void Age; void Sex; void PhoneNo; void ReligionId; void AreaId
    void Add1; void Add2; void Add3; void AgeD; void AgeN; void MStatus
    void newRegYN; void companyYN; void OutBillTime; void OutBillNo; void OutBillId
    return {
      ...payload,
      DoctorId: form.DoctorId === '' ? null : Number(form.DoctorId),
      assdoc: form.assdoc === '' ? null : Number(form.assdoc),
      refdoc: form.refdoc === '' ? null : Number(form.refdoc),
      ansdoc: form.ansdoc === '' ? null : Number(form.ansdoc),
      department: form.department === '' ? null : Number(form.department),
      CompanyId: form.CompanyId === '' ? 0 : Number(form.CompanyId),
      PaymentType: Number(paymentRows[0]?.type ?? form.PaymentType ?? 0),
      BANK: paymentRows[0]?.bankName || paymentRows[0]?.upiApp || form.BANK || '',
      Cheque: paymentRows[0]?.chequeNumber || paymentRows[0]?.utrNumber || form.Cheque || '',
      paymentMethods: paymentRows,
      chargeItems: items.map((it) => ({
        OtherChId: it.OtherChId === '' ? null : Number(it.OtherChId),
        Rate: num(it.Rate),
        Qty: num(it.Qty) || 1,
        Amount: num(it.Amount),
      })),
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (form.PaymentType === undefined || form.PaymentType === null) {
      setFormError('Please select a payment method.')
      return
    }
    if (!(num(form.paidamt) > 0)) {
      setFormError('Please enter a valid paid amount greater than 0.')
      return
    }
    if (items.length === 0) {
      setFormError('Add at least one charge item.')
      return
    }
    setSaving(true)
    try {
      const payload = buildPayload()
      const j =
        mode === 'edit' && form.OutBillId
          ? await fetch(`/api/opd-other-charges-with-items/${encodeURIComponent(form.OutBillId)}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }).then((r) => r.json())
          : await fetch('/api/opd-other-charges-with-items', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            }).then((r) => r.json())
      if (!j.success) {
        setFormError(j.message || 'Failed to save')
        return
      }
      // Record the privilege use against the new bill, then reset the panel.
      if (mode !== 'edit' && activeCardMeta) {
        const createdId = String((j.data as { OutBillId?: string } | undefined)?.OutBillId ?? '')
        void settleCardBenefit(activeCardMeta, createdId, num(form.Amount))
      }
      resetCardDiscount()
      setDrawerOpen(false)
      fetchCharges(page)
    } catch {
      setFormError('Network error while saving')
    } finally {
      setSaving(false)
    }
  }

  const confirmDeleteBill = async () => {
    if (!deleteBillId) return
    try {
      const j = await fetch(
        `/api/opd-other-charges-with-items/${encodeURIComponent(deleteBillId)}`,
        { method: 'DELETE' }
      ).then((r) => r.json())
      if (!j.success) {
        setFormError(j.message || 'Delete failed')
      } else {
        // Refresh both the list (row delete) and the drawer history (if open).
        if (form.RegistrationId) fetchHistory(form.RegistrationId)
        fetchCharges(page)
      }
    } catch {
      setFormError('Network error during delete')
    } finally {
      setDeleteBillId(null)
    }
  }

  /**
   * Sends the same `payment_received` WhatsApp template the React screen uses,
   * through this app's gateway route (`/api/whatsapp-settings/send`). The
   * route keeps the provider credentials server-side and respects the
   * WHATSAPP_SEND_ENABLED switch, so a disabled gateway reports a clear reason
   * instead of silently failing.
   */
  const [waSending, setWaSending] = useState<string | null>(null)
  const handleWhatsApp = async (row: ChargeRow) => {
    let phone = String(row.PhoneNo || '').replace(/\D/g, '')
    if (!phone) {
      swalAlert('No phone number for this patient.')
      return
    }
    if (phone.length === 10) phone = '91' + phone

    const patientName = row.PatientName || 'Patient'
    const billDateStr = row.AdmitionDate
      ? new Date(row.AdmitionDate).toLocaleDateString('en-IN')
      : new Date().toLocaleDateString('en-IN')

    setWaSending(String(row.OutBillId ?? ''))
    try {
      const j = await fetch('/api/whatsapp-settings/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactNo: phone,
          messageType: 'template',
          templateName: 'payment_received',
          templateComponents: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: patientName },
                { type: 'text', text: String(row.Amount ?? '0') },
                { type: 'text', text: String(row.OutBillNo ?? 'N/A') },
                { type: 'text', text: billDateStr },
              ],
            },
          ],
          recipientRole: 'patient',
          recipientName: patientName,
        }),
      }).then((r) => r.json())
      if (!j.success) throw new Error(j.message || 'Failed to send WhatsApp')
      swalAlert(`WhatsApp sent to ${patientName}.`)
    } catch (e) {
      swalAlert(`WhatsApp send failed: ${e instanceof Error ? e.message : 'unknown error'}`)
    } finally {
      setWaSending(null)
    }
  }

  const handlePrint = async () => {
    const win = window.open('', '_blank', 'width=900,height=650')
    if (!win || win.closed || typeof win.closed === 'undefined') {
      swalAlert('Please allow popups for this site to print.')
      return
    }
    let billedBy = ''
    try {
      const me = await fetch('/api/auth/me').then((r) => r.json()).catch(() => null)
      billedBy =
        (me?.user?.userName as string | undefined) ||
        (me?.user?.UserName as string | undefined) ||
        (me?.user?.username as string | undefined) ||
        (me?.user?.email as string | undefined) ||
        ''
    } catch {
      billedBy = ''
    }
    const esc = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
    const fmt2 = (v: unknown) => Number(v || 0).toFixed(2)
    const doctorName = doctors.find((d) => String(d.DoctorId) === String(form.DoctorId))?.Doctor ?? ''
    const address = [form.Add1, form.Add2, form.Add3].filter((x) => String(x || '').trim() !== '').join(' ')
    const ROWS_PER_PAGE = 6
    const pageCount = Math.max(1, Math.ceil(items.length / ROWS_PER_PAGE))
    const itemRows = (chunk: typeof items, offset: number) =>
      chunk
        .map(
          (it, i) =>
            `<tr><td style="border:1px solid #000;padding:6px;">${offset + i + 1}. ${esc(it.OtherCharge)}</td>` +
            `<td style="border:1px solid #000;padding:6px;text-align:right;">${fmt2(it.Amount)}</td></tr>`
        )
        .join('')
    const blankRow = (count: number) =>
      Array.from(
        { length: Math.max(0, count) },
        () =>
          `<tr><td style="border:1px solid #000;padding:6px;">&nbsp;</td>` +
          `<td style="border:1px solid #000;padding:6px;">&nbsp;</td></tr>`
      ).join('')
    const hospRes = await fetch('/api/hospital-settings').then((r) => r.json()).catch(() => null)
    const hosp = hospRes?.data ?? hospRes?.settings ?? null
    const hospName = hosp?.hospitalName || 'HOSPITAL MANAGEMENT SYSTEM'
    const hospAddress = hosp?.address || hosp?.hospitalAddress || ''
    const hospPhone = [hosp?.phone ? `Phone: ${hosp.phone}` : '', hosp?.helpline ? `HELPLINE: ${hosp.helpline}` : ''].filter(Boolean).join(' | ')
    const hospLogo = hosp?.logoUrl || hosp?.logo || `${window.location.origin}/assets/lords.png`
    const pageHtml = (page: number) => {
      const chunk = items.slice(page * ROWS_PER_PAGE, page * ROWS_PER_PAGE + ROWS_PER_PAGE)
      const isLast = page === pageCount - 1
      const head =
        page === 0
          ? `<div style="display:flex;align-items:center;gap:12px;margin-bottom:4px;">` +
            `<div><img src="${esc(hospLogo)}" alt="logo" style="width:64px;object-fit:contain;" /></div>` +
            `<div style="flex:1;text-align:center;">` +
            `<h2 style="margin:0;font-weight:bold;">${esc(hospName)}</h2>` +
            (hospAddress ? `<p style="margin:0;">${esc(hospAddress)}</p>` : '') +
            (hospPhone ? `<p style="margin:0;">${esc(hospPhone)}</p>` : '') +
            `</div>` +
            `<div style="width:64px;"></div>` +
            `</div>` +
            `<h4 style="text-align:center;margin:4px 0;font-weight:bold;">OUTDOOR BILL CUM RECEIPT</h4>` +
            `<table style="width:100%;max-width:100%;border:1px solid #000;table-layout:fixed;"><tbody>` +
            `<tr><td style="padding:4px;"><b>Registration No:</b> ${esc(form.RegistrationId)}</td>` +
            `<td style="padding:4px;"><b>Date:</b> ${esc(form.OutBillDate)}</td></tr>` +
            `<tr><td style="padding:4px;"><b>Patient Name:</b> ${esc(form.PatientName)}</td>` +
            `<td style="padding:4px;"><b>Bill No:</b> ${esc(form.OutBillNo)}</td></tr>` +
            `<tr><td style="padding:4px;"><b>Address:</b> ${esc(address)}</td>` +
            `<td style="padding:4px;"><b>Phone:</b> ${esc(form.PhoneNo)}</td></tr>` +
            `<tr><td style="padding:4px;"><b>Doctor:</b> ${esc(doctorName)}</td>` +
            `<td style="padding:4px;"><b>Age:</b> ${esc(form.Age)}Y</td>` +
            `<td style="padding:4px;"><b>Sex:</b> ${esc(form.Sex)}</td></tr>` +
            `</tbody></table>`
          : `<div style="display:flex;justify-content:space-between;align-items:center;font-weight:bold;border-bottom:1px solid #000;padding-bottom:4px;margin-bottom:4px;">` +
            `<span>OUTDOOR BILL CUM RECEIPT — ${esc(form.OutBillNo || '')}</span>` +
            `<span>Page ${page + 1} of ${pageCount}</span>` +
            `</div>`
      const foot = isLast
        ? `<div style="width:100%;margin-top:12px;display:flex;justify-content:flex-end;">` +
          `<table style="width:40%;"><tbody>` +
          `<tr><td><b>Less Discount:</b></td><td style="text-align:right;">${fmt2(form.DiscAmt)}</td></tr>` +
          `<tr><td><b>PAID AMOUNT:</b></td><td style="text-align:right;">${fmt2(form.paidamt)}</td></tr>` +
          `</tbody></table></div>` +
          `<p style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;"><span><b>PRINT DATE & TIME :</b> ${esc(new Date().toLocaleString())}</span><span style="white-space:nowrap;"><b>Billed By :</b> ${esc(billedBy)}</span></p>`
        : `<p style="font-style:italic;color:#666;">Continued on next page…</p>`
      return `<div class="page">${head}` +
        `<table style="width:100%;max-width:100%;border:1px solid #000;margin-top:10px;table-layout:fixed;"><thead><tr>` +
        `<th style="border:1px solid #000;padding:5px;text-align:left;">PARTICULARS</th>` +
        `<th style="border:1px solid #000;padding:5px;width:120px;text-align:right;">Amount</th>` +
        `</tr></thead><tbody>${itemRows(chunk, page * ROWS_PER_PAGE)}${blankRow(ROWS_PER_PAGE - chunk.length)}</tbody></table>${foot}</div>`
    }
    win.document.write(
      `<html><head><title>Bill-${esc(form.OutBillNo || form.OutBillId)}</title><style>` +
        `@page { size: A5 landscape; margin: 0 0.4in; }` +
        `@media print { body { margin: 0; } }` +
        `table, th, td { border-collapse: collapse; }` +
        `.page { page-break-after: always; }` +
        `.page:last-child { page-break-after: auto; }` +
        `tr { page-break-inside: avoid; }` +
        `td, th { word-wrap: break-word; overflow-wrap: anywhere; }` +
        `</style></head><body>` +
        `<div style="padding:20px;width:100%;max-width:100%;margin:0 auto;font-family:Arial;font-size:14px;box-sizing:border-box;">` +
        `${Array.from({ length: pageCount }, (_, p) => pageHtml(p)).join('')}` +
        `</div></body></html>`
    )
    win.document.close()
    win.focus()
    setTimeout(() => {
      win.print()
      win.close()
    }, 50)
  }

  const pickRegistration = (opt: RegOpt) => {
    setForm((p) => ({
      ...p,
      RegistrationId: opt.RegistrationId,
      PatientName: opt.PatientName ?? '',
      Age: opt.Age != null ? String(opt.Age) : '',
      AgeN: opt.AgeN != null ? String(opt.AgeN) : '',
      AgeD: opt.AgeD != null ? String(opt.AgeD) : '',
      Sex: opt.Sex ?? '',
      PhoneNo: opt.PhoneNo ?? '',
      ReligionId: opt.ReligionId != null ? String(opt.ReligionId) : '',
      Add1: opt.Add1 ?? '',
      Add2: opt.Add2 ?? '',
      Add3: opt.Add3 ?? '',
      MStatus: opt.MStatus ?? '',
    }))
    setRegText(opt.RegistrationId)
    setRegOpen(false)
    fetchHistory(opt.RegistrationId)
  }

  const histItems = (h: HistoryBill): { OtherCharge?: string | null; ChargeName?: string | null; Qty?: number | null; Amount?: number | null }[] =>
    Array.isArray(h.items) ? h.items : []

  const hasFilters = Boolean(
    searchName.trim() ||
      searchPhone.trim() ||
      registrationId.trim() ||
      outBillNo.trim() ||
      minAmount.trim() ||
      maxAmount.trim() ||
      fromDate ||
      toDate
  )

  /* ---------------------------------------------------------------- render */

  return (
    <div
      className="flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col gap-2 overflow-hidden"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
      {/* command bar: title + filters in one premium card */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl border border-white/10 bg-[#0d0803] px-4 py-3.5 text-white shadow-xl shadow-amber-950/30 sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:34px_34px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb left-[2%] top-[-110%] h-[15rem] w-[15rem] bg-amber-500/30" />
          <div className="orb right-[8%] top-[-80%] h-[11rem] w-[11rem] bg-orange-600/25" style={{ animationDelay: '-4s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center gap-2.5">
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-lg shadow-amber-500/40">
            <HandCoins className="h-5 w-5" />
            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0d0803] bg-emerald-400" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-base font-black tracking-tight">
              Other Charges{' '}
              <span className="bg-gradient-to-r from-amber-300 to-orange-300 bg-clip-text text-transparent">
                OPD
              </span>
            </h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-200/70">
              <span className="rounded-full bg-white/10 px-2 py-0.5 tabular-nums text-amber-100 ring-1 ring-white/15">
                {rows.length} shown
              </span>
              {hasFilters && (
                <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-200 ring-1 ring-amber-300/30">
                  Custom filters · remembered
                </span>
              )}
              {totalPages > 1 && (
                <span className="tabular-nums">
                  page {page}/{totalPages} · {totalItems.toLocaleString('en-IN')} bills
                </span>
              )}
            </p>
          </div>
          <div className="relative w-[170px] shrink-0 sm:w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-amber-200/60" />
            <input
              value={searchName}
              onChange={(e) => setSearchName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchCharges(1)}
              placeholder="Search name/reg…"
              className="h-9 w-full rounded-2xl border border-white/15 bg-white/[0.07] pl-9 pr-2 text-xs font-semibold text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-amber-100/50 focus:border-amber-300/60 focus:bg-white/[0.1] focus:ring-4 focus:ring-amber-400/15"
            />
          </div>
          <input
            value={searchPhone}
            onChange={(e) => setSearchPhone(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchCharges(1)}
            placeholder="Phone…"
            className="h-9 w-[110px] rounded-2xl border border-white/15 bg-white/[0.07] px-3 text-xs font-semibold text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-amber-100/50 focus:border-amber-300/60 focus:ring-4 focus:ring-amber-400/15"
          />
          <input
            value={registrationId}
            onChange={(e) => setRegistrationId(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchCharges(1)}
            placeholder="Reg ID"
            className="h-9 w-[120px] rounded-2xl border border-white/15 bg-white/[0.07] px-3 text-xs font-semibold text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-amber-100/50 focus:border-amber-300/60 focus:ring-4 focus:ring-amber-400/15"
          />
          <input
            value={outBillNo}
            onChange={(e) => setOutBillNo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchCharges(1)}
            placeholder="Bill No"
            className="h-9 w-[110px] rounded-2xl border border-white/15 bg-white/[0.07] px-3 text-xs font-semibold text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-amber-100/50 focus:border-amber-300/60 focus:ring-4 focus:ring-amber-400/15"
          />
          <input
            type="number"
            inputMode="decimal"
            value={minAmount}
            onChange={(e) => setMinAmount(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchCharges(1)}
            placeholder="Min ₹"
            className="h-9 w-[90px] rounded-2xl border border-white/15 bg-white/[0.07] px-3 text-xs font-semibold text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-amber-100/50 focus:border-amber-300/60 focus:ring-4 focus:ring-amber-400/15"
          />
          <input
            type="number"
            inputMode="decimal"
            value={maxAmount}
            onChange={(e) => setMaxAmount(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchCharges(1)}
            placeholder="Max ₹"
            className="h-9 w-[90px] rounded-2xl border border-white/15 bg-white/[0.07] px-3 text-xs font-semibold text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-amber-100/50 focus:border-amber-300/60 focus:ring-4 focus:ring-amber-400/15"
          />
          <span className="hidden items-center gap-1 text-[11px] font-bold text-amber-100/70 sm:inline-flex">
            From
          </span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-9 w-[132px] rounded-2xl border border-white/15 bg-white/[0.07] px-2 text-[11px] font-bold text-white shadow-inner outline-none backdrop-blur transition-all [color-scheme:dark] focus:border-amber-300/60 focus:ring-4 focus:ring-amber-400/15"
          />
          <span className="hidden items-center gap-1 text-[11px] font-bold text-amber-100/70 sm:inline-flex">
            To
          </span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-9 w-[132px] rounded-2xl border border-white/15 bg-white/[0.07] px-2 text-[11px] font-bold text-white shadow-inner outline-none backdrop-blur transition-all [color-scheme:dark] focus:border-amber-300/60 focus:ring-4 focus:ring-amber-400/15"
          />
          <button
            type="button"
            onClick={() => fetchCharges(1)}
            className="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Search className="h-3.5 w-3.5" /> Search
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchName('')
              setSearchPhone('')
              setRegistrationId('')
              setOutBillNo('')
              setMinAmount('')
              setMaxAmount('')
              setFromDate('')
              setToDate('')
              setTimeout(() => fetchCharges(1), 0)
            }}
            className="h-9 rounded-2xl border border-white/15 bg-white/[0.07] px-4 text-[11px] font-black text-amber-100/90 backdrop-blur transition-all hover:bg-white/15 hover:text-white active:scale-[0.97]"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => openAdd()}
            title="Add Other Charge"
            className="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-white px-4 text-[11px] font-black text-orange-700 shadow-lg transition-all hover:bg-amber-100 active:scale-95"
          >
            <Plus className="h-4 w-4" strokeWidth={3} /> Add Other Charge
          </button>
          <Link
            href="/table-data"
            title="Back"
            className="flex h-9 w-9 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.07] text-amber-100/90 backdrop-blur transition-all hover:bg-white/15 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex shrink-0 items-center gap-2.5 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-2.5 text-[11px] font-bold text-red-700 shadow-sm">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white shadow-md shadow-red-500/30">
            <X className="h-3.5 w-3.5" />
          </span>
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-black text-red-500 transition-colors hover:bg-red-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* table — fills viewport, scrolls inside only vertically */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)]">
        <div className="scroll-blue min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-left text-[10px] font-black uppercase tracking-[0.14em] text-white shadow-[0_2px_0_0_rgba(249,115,22,0.55)]">
                <th className="sticky left-0 border-r border-white/20 bg-orange-500 px-3 py-3">Action</th>
                <th className="border-r border-white/20 px-2 py-3 text-center">SL</th>
                <th className="border-r border-white/20 px-2 py-3">Bill No</th>
                <th className="border-r border-white/20 px-2 py-3">Patient</th>
                <th className="border-r border-white/20 px-2 py-3 text-center">Age/Sex</th>
                <th className="border-r border-white/20 px-2 py-3 text-right">Amount</th>
                <th className="border-r border-white/20 px-2 py-3">Reg ID</th>
                <th className="border-r border-white/20 px-2 py-3">Address</th>
                <th className="border-r border-white/20 px-2 py-3 text-center">Status</th>
                <th className="border-r border-white/20 px-2 py-3">Company</th>
                <th className="px-2 py-3">Department</th>
              </tr>
            </thead>
            <tbody className="[&_td]:border-r [&_td]:border-slate-100">
              {loading ? (
                [0, 1, 2, 3, 4, 5].map((i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td className="px-3 py-2.5">
                      <div className="flex animate-pulse gap-1">
                        <div className="h-8 w-8 rounded-full bg-slate-100" />
                        <div className="h-8 w-8 rounded-full bg-slate-100" />
                        <div className="h-8 w-8 rounded-full bg-slate-100" />
                      </div>
                    </td>
                    <td className="px-2 py-2.5"><div className="mx-auto h-3.5 w-6 animate-pulse rounded bg-slate-100" /></td>
                    <td className="px-2 py-2.5"><div className="h-3.5 w-20 animate-pulse rounded bg-slate-100" /></td>
                    <td className="px-2 py-2.5">
                      <div className="flex animate-pulse items-center gap-2">
                        <div className="h-8 w-8 rounded-full bg-slate-100" />
                        <div className="h-3.5 w-28 rounded bg-slate-100" />
                      </div>
                    </td>
                    <td className="px-2 py-2.5"><div className="mx-auto h-5 w-14 animate-pulse rounded-full bg-slate-100" /></td>
                    <td className="px-2 py-2.5"><div className="ml-auto h-5 w-20 animate-pulse rounded-lg bg-slate-100" /></td>
                    <td className="px-2 py-2.5"><div className="h-3.5 w-16 animate-pulse rounded bg-slate-100" /></td>
                    <td className="px-2 py-2.5"><div className="h-3.5 w-24 animate-pulse rounded bg-slate-100" /></td>
                    <td className="px-2 py-2.5"><div className="mx-auto h-5 w-14 animate-pulse rounded-full bg-slate-100" /></td>
                    <td className="px-2 py-2.5"><div className="h-3.5 w-14 animate-pulse rounded bg-slate-100" /></td>
                    <td className="px-2 py-2.5"><div className="h-3.5 w-16 animate-pulse rounded bg-slate-100" /></td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-14 text-center">
                    <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-500">
                      <HandCoins className="h-6 w-6" />
                    </span>
                    <p className="mt-3 text-sm font-black text-slate-700">No Other Charges records found</p>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                      Try widening the date filter or clearing the search.
                    </p>
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr
                    key={`${r.OutBillId}-${idx}`}
                    className={`group border-b border-slate-100 transition-colors last:border-0 ${idx % 2 ? 'bg-amber-50/30' : 'bg-white'} hover:bg-orange-50/70`}
                  >
                    <td className="sticky left-0 bg-inherit px-2 py-1.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openViewEdit(r, 'view')}
                          title="View bill"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500 text-white shadow-md shadow-sky-500/30 transition-all hover:-translate-y-0.5 hover:bg-sky-600 hover:shadow-lg"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openViewEdit(r, 'edit')}
                          title="Edit bill"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500 text-white shadow-md shadow-indigo-500/30 transition-all hover:-translate-y-0.5 hover:bg-indigo-600 hover:shadow-lg"
                        >
                          <PencilLine className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleWhatsApp(r)}
                          disabled={waSending === String(r.OutBillId ?? '')}
                          title="Send payment-received WhatsApp"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md shadow-emerald-500/30 transition-all hover:-translate-y-0.5 hover:bg-emerald-600 hover:shadow-lg disabled:translate-y-0 disabled:opacity-50"
                        >
                          {waSending === String(r.OutBillId ?? '') ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <MessageCircle className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteBillId(String(r.OutBillId ?? ''))}
                          title="Delete bill"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500 text-white shadow-md shadow-rose-500/30 transition-all hover:-translate-y-0.5 hover:bg-rose-600 hover:shadow-lg"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-2 py-2 text-center">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-gradient-to-br from-slate-100 to-slate-200 px-1.5 text-[10px] font-black tabular-nums text-slate-600 ring-1 ring-slate-200">
                        {(page - 1) * pageSize + idx + 1}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      <span className="inline-block rounded-lg bg-orange-50 px-2 py-0.5 font-mono text-[11px] font-black text-orange-700 ring-1 ring-orange-200">
                        {String(r.OutBillNo || r.OutBillId || '-')}
                      </span>
                      <span className="mt-1 block text-[10px] font-semibold text-slate-400 tabular-nums">
                        {fmtDate(r.AdmitionDate)}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      <span className="flex items-center gap-2">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-[10px] font-black text-white shadow-md ${avatarTone(String(r.RegistrationId || r.PatientName || ''))}`}
                        >
                          {patientInitials(r.PatientName)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-bold text-slate-900">{r.PatientName || '-'}</span>
                          <span className="block text-[10px] font-semibold text-slate-400 tabular-nums">
                            {r.PhoneNo || ''}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="px-2 py-2 text-center whitespace-nowrap">
                      <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-black text-violet-700 ring-1 ring-violet-200 tabular-nums">
                        {r.Age ?? '-'} / {r.Sex || '-'}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right">
                      <span className="inline-block rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 px-2 py-0.5 text-[11px] font-black text-white shadow-sm shadow-emerald-500/25 tabular-nums">
                        ₹{money(num(r.Amount))}
                      </span>
                      {num(r.DueAmt) > 0 ? (
                        <span className="mt-1 block text-[9.5px] font-black text-rose-600 tabular-nums">
                          Due ₹{money(num(r.DueAmt))}
                        </span>
                      ) : (
                        <span className="mt-1 block text-[9.5px] font-bold text-emerald-600">Paid</span>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      <span className="block font-mono text-[11px] font-bold text-slate-900">
                        {String(r.RegistrationId || r.AdmitionId || '-')}
                      </span>
                      {r.DepartmentId && r.DepartmentId !== '-' ? (
                        <span className="mt-0.5 inline-block rounded-md bg-indigo-50 px-1.5 py-px text-[9px] font-black text-indigo-600 ring-1 ring-indigo-100">
                          Dept: {r.DepartmentId}
                        </span>
                      ) : null}
                    </td>
                    <td className="max-w-[170px] truncate px-2 py-2 font-medium text-slate-500" title={r.Add1 || ''}>
                      {r.Add1 || '-'}
                    </td>
                    <td className="px-2 py-2 text-center">
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-black text-sky-700 ring-1 ring-sky-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                        {r.Status || 'OPD'}
                      </span>
                    </td>
                    <td className="max-w-[90px] truncate px-2 py-2 font-semibold text-slate-500">{String(r.CompanyId || '-')}</td>
                    <td className="max-w-[130px] truncate px-2 py-2 font-semibold text-slate-500" title={String(r.DepartmentId || '')}>{String(r.DepartmentId || '-')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-amber-100 bg-gradient-to-r from-amber-50/70 via-white to-orange-50/70 px-4 py-2.5 text-[11px]">
          <span className="font-semibold text-slate-500 tabular-nums">
            Showing{' '}
            <strong className="font-black text-slate-900">
              {totalItems === 0 ? 0 : (page - 1) * pageSize + 1}–
              {Math.min(page * pageSize, totalItems)}
            </strong>{' '}
            of <strong className="font-black text-slate-900">{totalItems.toLocaleString('en-IN')}</strong> bills
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-2 py-1 font-bold text-slate-500 shadow-sm">
              Rows
              <select
                value={pageSize}
                onChange={(e) => {
                  const size = Number(e.target.value)
                  setPageSize(size)
                  void fetchCharges(1, size)
                }}
                className="cursor-pointer rounded-lg bg-transparent py-0.5 pl-1 pr-1 text-[11px] font-black text-slate-800 outline-none"
              >
                {[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => fetchCharges(page - 1)}
                className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-white px-3 py-1.5 font-black text-amber-700 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-amber-50 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronDown className="h-3.5 w-3.5 rotate-90" /> Prev
              </button>
              <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-2 font-black text-white shadow-md shadow-orange-500/25 tabular-nums">
                {page}
              </span>
              <span className="px-0.5 font-bold text-slate-400">/ {totalPages}</span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => fetchCharges(page + 1)}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 font-black text-white shadow-md transition-all hover:-translate-y-0.5 hover:bg-gradient-to-r hover:from-amber-500 hover:to-orange-500 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next <ChevronDown className="h-3.5 w-3.5 -rotate-90" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------ full drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div
              className={`px-5 py-3.5 text-white ${
                mode === 'view'
                  ? 'bg-gradient-to-br from-amber-500 to-orange-500'
                  : 'bg-gradient-to-br from-blue-600 to-cyan-500'
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-black">
                    {mode === 'add' ? 'Add Other Charge' : mode === 'edit' ? (form.OutBillId ? `Edit Bill ${form.OutBillNo || form.OutBillId}` : 'Edit Other Charge') : `Other Charge — View ${form.OutBillNo || form.OutBillId || ''}`}
                  </h3>
                  <p className="truncate text-[11px] opacity-80">
                    {form.PatientName || '—'} · {form.RegistrationId || '—'} · {form.OutBillDate}
                  </p>
                </div>
                {mode === 'add' && form.newRegYN === 'N' && (
                  <div className="relative flex shrink-0 items-center gap-2">
                    <div className="relative w-[150px] sm:w-[180px]">
                      <Phone className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/50" />
                      <input
                        value={phoneQuery}
                        onChange={(e) => setPhoneQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            void searchByPhone()
                          }
                        }}
                        placeholder="Phone…"
                        inputMode="tel"
                        className="h-8 w-full rounded-xl border border-white/15 bg-white/10 pl-8 pr-2 text-xs font-semibold text-white outline-none backdrop-blur transition placeholder:text-white/50 focus:border-white/40 focus:bg-white/15"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void searchByPhone()}
                      disabled={phoneSearching}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-black text-blue-700 shadow transition hover:bg-blue-50 active:scale-[0.97] disabled:opacity-60"
                    >
                      {phoneSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                      Search
                    </button>
                  </div>
                )}
                <div className="flex shrink-0 gap-1.5">
                  {mode === 'view' && (
                    <button
                      type="button"
                      onClick={handlePrint}
                      title="Print"
                      className="rounded-xl bg-white/20 p-2 hover:bg-white/30"
                    >
                      <Printer className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Close"
                    className="rounded-xl bg-white/20 p-2 hover:bg-white/30"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {formError && (
              <p className="shrink-0 border-b border-red-200 bg-red-50 px-5 py-2 text-[11px] font-bold text-red-700">
                {formError}
              </p>
            )}
            {loadingBill && (
              <p className="shrink-0 border-b border-blue-200 bg-blue-50 px-5 py-2 text-[11px] font-bold text-blue-700">
                <Loader2 className="mr-1.5 inline h-3.5 w-3.5 animate-spin" /> Loading bill…
              </p>
            )}

            <form onSubmit={handleSave} className="theme-scroll min-h-0 flex-1 overflow-y-auto p-3">
              <div className="grid grid-cols-12 items-start gap-3">
                <div className="col-span-12 space-y-3 lg:col-span-8">
                  {/* Registration Detail — same fields as legacy */}
                  <section className="shrink-0 rounded-xl border border-slate-200 bg-white p-3">
                    <button type="button" onClick={() => toggleSec('registration')} className="flex w-full items-center justify-between border-b border-blue-100 pb-1.5 text-sm font-bold text-blue-600">
                      Registration Detail
                      <ChevronDown className={`h-4 w-4 text-blue-400 transition-transform ${openSec.registration ? '' : 'rotate-180'}`} />
                    </button>
                    {openSec.registration && (
                    <div className="mt-2 grid grid-cols-12 gap-2">
                      <div className="col-span-4 md:col-span-3">
                        <label className={flabel}>New Registration</label>
                        <select value={form.newRegYN} onChange={(e) => set({ newRegYN: e.target.value })} disabled={readOnly} className={field}>
                          <option value="N">N</option>
                          <option value="Y">Y</option>
                        </select>
                      </div>
                      <div className="col-span-4 md:col-span-5">
                        <label className={flabel}>Date</label>
                        <input type="date" value={form.OutBillDate} onChange={(e) => set({ OutBillDate: e.target.value })} disabled={readOnly} className={field} />
                      </div>
                      <div className="col-span-4 md:col-span-4">
                        <label className={flabel}>Time</label>
                        <input type="time" value={form.OutBillTime} onChange={(e) => set({ OutBillTime: e.target.value })} disabled={readOnly} className={field} />
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <label className={flabel}>Patient Name</label>
                        <input value={form.PatientName} onChange={(e) => set({ PatientName: e.target.value })} disabled={readOnly} className={field} />
                      </div>
                      <div ref={regRef} className="relative col-span-6 md:col-span-3">
                        <label className={flabel}>Registration No</label>
                        <input
                          value={regText}
                          onChange={(e) => {
                            setRegText(e.target.value)
                            if (e.target.value.trim().length < 2) setRegOpts([])
                            setRegOpen(true)
                          }}
                          onFocus={() => !readOnly && setRegOpen(true)}
                          placeholder="Search registration…"
                          disabled={readOnly}
                          className={`${field} font-mono`}
                        />
                        {regOpen && !readOnly && regOpts.length > 0 && (
                          <div className="theme-scroll absolute right-0 left-0 z-30 mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
                            {regOpts.map((o) => (
                              <button
                                key={o.RegistrationId}
                                type="button"
                                onClick={() => pickRegistration(o)}
                                className="block w-full px-2.5 py-1.5 text-left hover:bg-blue-50"
                              >
                                <span className="block font-mono text-xs font-bold text-slate-800">{o.RegistrationId}</span>
                                <span className="block truncate text-[11px] text-slate-500">{o.PatientName} · {o.PhoneNo}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <label className={flabel}>Company Name</label>
                        <select value={form.companyYN} onChange={(e) => set({ companyYN: e.target.value })} disabled={readOnly} className={field}>
                          <option value="N">N</option>
                          <option value="Y">Y</option>
                        </select>
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <label className={flabel}>-</label>
                        <input value={form.CompanyId} onChange={(e) => set({ CompanyId: e.target.value })} disabled={readOnly || form.companyYN === 'N'} className={field} />
                      </div>
                    </div>
                    )}
                  </section>

                  {/* In-popup patient registration (New Registration = Y) */}
                  {showRegPanel && (
                    <section className="shrink-0 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                      <h6 className="border-b border-emerald-200 pb-1.5 text-sm font-bold text-emerald-700">
                        Patient Registration
                      </h6>
                      <p className="mt-1.5 text-[11px] font-semibold text-emerald-900/60">
                        Register the patient first — after save, the list refreshes and you continue adding charges.
                      </p>
                      <div className="mt-2 grid grid-cols-12 gap-2">
                        <div className="col-span-6 md:col-span-3">
                          <label className={flabel}>Patient&apos;s Name</label>
                          <input value={regForm.PatientName} onChange={setReg('PatientName')} className={field} style={{ textTransform: 'uppercase' }} />
                        </div>
                        <div className="col-span-3 md:col-span-1">
                          <label className={flabel}>Age</label>
                          <input type="number" value={regForm.Age} onChange={setReg('Age')} className={field} />
                        </div>
                        <div className="col-span-3 md:col-span-1">
                          <label className={flabel}>Sex</label>
                          <select value={regForm.Sex} onChange={setReg('Sex')} className={field}>
                            <option value="">Select</option>
                            <option value="M">M</option>
                            <option value="F">F</option>
                          </select>
                        </div>
                        <div className="col-span-6 md:col-span-2">
                          <label className={flabel}>C / O</label>
                          <select value={regForm.careOf} onChange={setReg('careOf')} className={field}>
                            <option value="">Select</option>
                            <option value="S/O">S / O</option>
                            <option value="D/O">D / O</option>
                            <option value="W/O">W / O</option>
                          </select>
                        </div>
                        <div className="col-span-6 md:col-span-2">
                          <label className={flabel}>Guardian Name</label>
                          <input value={regForm.GurdianName} onChange={setReg('GurdianName')} className={field} style={{ textTransform: 'uppercase' }} />
                        </div>
                        <div className="col-span-6 md:col-span-3">
                          <label className={flabel}>Marital Status</label>
                          <select value={regForm.MStatus} onChange={setReg('MStatus')} className={field}>
                            <option value="">Select</option>
                            <option value="M">Married</option>
                            <option value="U">Unmarried</option>
                          </select>
                        </div>
                        <div className="col-span-6 md:col-span-5">
                          <label className={flabel}>Address</label>
                          <textarea rows={1} value={regForm.Add1} onChange={setReg('Add1')} className={field} />
                        </div>
                        <div className="col-span-6 md:col-span-3">
                          <label className={flabel}>Area / P.S.</label>
                          <select value={regForm.AreaId} onChange={setReg('AreaId')} className={field}>
                            <option value="">Select</option>
                            {areas.map((a) => (
                              <option key={a.AreaId} value={a.AreaId}>{a.Area}</option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-6 md:col-span-2">
                          <label className={flabel}>Phone</label>
                          <input value={regForm.PhoneNo} onChange={setReg('PhoneNo')} className={field} />
                        </div>
                        <div className="col-span-6 md:col-span-2">
                          <label className={flabel}>Religion</label>
                          <select value={regForm.ReligionId} onChange={setReg('ReligionId')} className={field}>
                            <option value="">Select</option>
                            {religions.map((r) => (
                              <option key={r.ReligionId} value={r.ReligionId}>{r.Religion}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => void saveRegistration()}
                          disabled={regSaving}
                          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white shadow-md hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {regSaving ? 'Saving…' : 'Save Registration'}
                        </button>
                      </div>
                    </section>
                  )}

                  {!showRegPanel && (
                  <>
                  {/* Patient Detail — same fields as legacy */}
                  <section className="shrink-0 rounded-xl border border-slate-200 bg-white p-3">
                    <button type="button" onClick={() => toggleSec('patient')} className="flex w-full items-center justify-between border-b border-blue-100 pb-1.5 text-sm font-bold text-blue-600">
                      Patient Detail
                      <ChevronDown className={`h-4 w-4 text-blue-400 transition-transform ${openSec.patient ? '' : 'rotate-180'}`} />
                    </button>
                    {openSec.patient && (
                    <div className="mt-2 grid grid-cols-12 gap-2">
                      <div className="col-span-4 md:col-span-2">
                        <label className={flabel}>Age (Y)</label>
                        <input value={form.Age} onChange={(e) => set({ Age: e.target.value })} disabled={readOnly} inputMode="numeric" className={field} />
                      </div>
                      <div className="col-span-4 md:col-span-2">
                        <label className={flabel}>Age (M)</label>
                        <input value={form.AgeN} onChange={(e) => set({ AgeN: e.target.value })} disabled={readOnly} inputMode="numeric" className={field} />
                      </div>
                      <div className="col-span-4 md:col-span-2">
                        <label className={flabel}>Age (D)</label>
                        <input value={form.AgeD} onChange={(e) => set({ AgeD: e.target.value })} disabled={readOnly} inputMode="numeric" className={field} />
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <label className={flabel}>Sex</label>
                        <select value={form.Sex} onChange={(e) => set({ Sex: e.target.value })} disabled={readOnly} className={field}>
                          <option value="">Select</option>
                          <option value="M">M</option>
                          <option value="F">F</option>
                          <option value="O">O</option>
                        </select>
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <label className={flabel}>Marital Status</label>
                        <select value={form.MStatus} onChange={(e) => set({ MStatus: e.target.value })} disabled={readOnly} className={field}>
                          <option value="">Select</option>
                          <option value="M">M</option>
                          <option value="U">U</option>
                        </select>
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <label className={flabel}>Phone</label>
                        <input value={form.PhoneNo} onChange={(e) => set({ PhoneNo: e.target.value })} disabled={readOnly} inputMode="tel" className={field} />
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <label className={flabel}>Religion</label>
                        <select value={form.ReligionId} onChange={(e) => set({ ReligionId: e.target.value })} disabled={readOnly} className={field}>
                          <option value="">Select</option>
                          {religions.map((r) => (
                            <option key={r.ReligionId} value={r.ReligionId}>
                              {r.Religion}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-4 md:col-span-2">
                        <label className={flabel}>Address 1</label>
                        <textarea rows={2} value={form.Add1} onChange={(e) => set({ Add1: e.target.value })} disabled={readOnly} className={`${field} h-auto min-h-8 py-1.5`} />
                      </div>
                      <div className="col-span-4 md:col-span-2">
                        <label className={flabel}>Address 2</label>
                        <textarea rows={2} value={form.Add2} onChange={(e) => set({ Add2: e.target.value })} disabled={readOnly} className={`${field} h-auto min-h-8 py-1.5`} />
                      </div>
                      <div className="col-span-4 md:col-span-2">
                        <label className={flabel}>Address 3</label>
                        <textarea rows={2} value={form.Add3} onChange={(e) => set({ Add3: e.target.value })} disabled={readOnly} className={`${field} h-auto min-h-8 py-1.5`} />
                      </div>
                    </div>
                    )}
                  </section>

                  {/* OPD / Bill Detail — same fields as legacy */}
                  <section className="shrink-0 rounded-xl border border-slate-200 bg-white p-3">
                    <button type="button" onClick={() => toggleSec('opd')} className="flex w-full items-center justify-between border-b border-blue-100 pb-1.5 text-sm font-bold text-blue-600">
                      OPD / Bill Detail
                      <ChevronDown className={`h-4 w-4 text-blue-400 transition-transform ${openSec.opd ? '' : 'rotate-180'}`} />
                    </button>
                    {openSec.opd && (
                    <div className="mt-2 grid grid-cols-12 gap-2">
                      <div className="col-span-6 md:col-span-2">
                        <label className={flabel}>Department</label>
                        <select
                          value={form.department}
                          onChange={(e) => {
                            set({ department: e.target.value })
                            if (e.target.value) {
                              fetch(`/api/doctors?status=on`)
                                .then((r) => r.json())
                                .then((j) => setDoctors(j.data ?? []))
                                .catch(() => {})
                            }
                          }}
                          disabled={readOnly}
                          className={field}
                        >
                          <option value="">Select</option>
                          {specialities.map((d) => (
                            <option key={d.SpecialityId} value={d.SpecialityId}>
                              {d.Speciality}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <DoctorSearch label="Doctor" value={form.DoctorId} doctors={doctors} disabled={readOnly} placeholder="Search doctor..." onPick={(id) => set({ DoctorId: id })} />
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <DoctorSearch label="Assistant" value={form.assdoc} doctors={doctors} disabled={readOnly} placeholder="Search assistant..." onPick={(id) => set({ assdoc: id })} />
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <DoctorSearch label="Ref Doctor" value={form.refdoc} doctors={doctors} disabled={readOnly} placeholder="Search Ref Doctor..." onPick={(id) => set({ refdoc: id })} />
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <DoctorSearch label="Anesthetist" value={form.ansdoc} doctors={doctors} disabled={readOnly} placeholder="Search doctor..." onPick={(id) => set({ ansdoc: id })} />
                      </div>
                      <div className="col-span-6 md:col-span-2">
                        <label className={flabel}>Bill No</label>
                        <input value={form.OutBillNo || '(auto)'} disabled className={`${field} font-mono`} />
                      </div>
                      <div className="col-span-4 md:col-span-5">
                        <label className={flabel}>OT Book Date</label>
                        <input type="date" value={form.otbookdate} onChange={(e) => set({ otbookdate: e.target.value })} disabled={readOnly} className={field} />
                      </div>
                      <div className="col-span-4 md:col-span-4">
                        <label className={flabel}>Book Time</label>
                        <input type="time" value={form.otbooktime} onChange={(e) => set({ otbooktime: e.target.value })} disabled={readOnly} className={field} />
                      </div>
                    </div>
                    )}
                  </section>

                  {/* Charge Items — same columns as legacy, scrolls internally */}
                  <section className="overflow-hidden rounded-xl border border-slate-200 bg-white p-3">
                    <h6 className="border-b border-blue-100 pb-1.5 text-sm font-bold text-blue-600">
                      Charge Items
                    </h6>
                    <div className={`${scrollTheme} mt-2 max-h-[44vh] overflow-y-auto`}>
                    <table className="w-full table-fixed border-collapse text-xs" style={{ tableLayout: 'fixed' }}>
                      <thead>
                        <tr className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                          <th className="border px-1.5 py-2 text-center" style={{ width: '30%' }}>Particular</th>
                          <th className="border px-1.5 py-2 text-center" style={{ width: '15%' }}>Unit</th>
                          <th className="border px-1.5 py-2 text-center" style={{ width: '15%' }}>Rate</th>
                          <th className="border px-1.5 py-2 text-center" style={{ width: '15%' }}>Qty</th>
                          <th className="border px-1.5 py-2 text-center" style={{ width: '15%' }}>Amount</th>
                          {!readOnly && (
                            <th className="border px-1.5 py-2 text-center" style={{ width: '10%' }}>Action</th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {items.length === 0 && (
                          <tr>
                            <td colSpan={readOnly ? 5 : 6} className="border px-2 py-4 text-center text-slate-400">
                              No charge items yet.
                            </td>
                          </tr>
                        )}
                        {items.map((it, i) => (
                          <tr key={i}>
                            <td className="border px-1 py-1">
                              <select
                                value={it.OtherChId}
                                onChange={(e) => updateChargeItem(i, 'OtherChId', e.target.value)}
                                disabled={readOnly}
                                className="h-7 w-full rounded-md border-0 bg-transparent px-1 text-xs font-semibold outline-none disabled:text-slate-600"
                              >
                                <option value="">Select Charge</option>
                                {availCharges.map((c) => (
                                  <option key={c.OtherChId} value={c.OtherChId}>
                                    {c.OtherCharge}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="border px-1.5 py-1 text-center text-slate-600">{it.UNIT || ''}</td>
                            <td className="border px-1 py-1">
                              <input
                                type="number"
                                value={it.Rate}
                                onChange={(e) => updateChargeItem(i, 'Rate', e.target.value)}
                                disabled={readOnly}
                                className="h-7 w-full rounded-md border-0 bg-transparent px-1 text-right text-xs font-bold outline-none"
                              />
                            </td>
                            <td className="border px-1 py-1">
                              <input
                                type="number"
                                value={it.Qty}
                                onChange={(e) => updateChargeItem(i, 'Qty', e.target.value)}
                                disabled={readOnly}
                                className="h-7 w-full rounded-md border-0 bg-transparent px-1 text-center text-xs font-bold outline-none"
                              />
                            </td>
                            <td className="border px-1.5 py-1 text-right font-bold tabular-nums">{money(num(it.Amount))}</td>
                            {!readOnly && (
                              <td className="border px-1 py-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => removeChargeItem(i)}
                                  title="Remove"
                                  className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                    {!readOnly && (
                      <div className="mt-2 shrink-0 text-right">
                        <button
                          type="button"
                          onClick={addChargeItem}
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11px] font-black text-emerald-700 hover:bg-emerald-100"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Charge Item
                        </button>
                      </div>
                    )}
                  </section>
                  </>
                  )}

                  {/* Cards & Loyalty Privileges — same placement as the legacy drawer */}
                  <CardRedemptionWidget
                    phone={String(form.PhoneNo || '')}
                    patientName={String(form.PatientName || '')}
                    billAmount={num(form.Amount)}
                    department="OPD"
                    disabled={readOnly}
                    onApplyDiscount={applyCardDiscount}
                  />

                  <div className="sticky bottom-0 flex shrink-0 gap-2 border-t border-slate-100 bg-white/95 py-2 backdrop-blur">
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      className="flex-1 rounded-xl bg-slate-200 py-2.5 text-xs font-black text-slate-700 hover:bg-slate-300"
                    >
                      Cancel
                    </button>
                    {!readOnly && !showRegPanel && (
                      <button
                        type="submit"
                        disabled={saving}
                        className="flex-1 rounded-xl bg-blue-600 py-2.5 text-xs font-black text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {saving ? 'Saving…' : 'Save'}
                      </button>
                    )}
                    {readOnly && (
                      <button
                        type="button"
                        onClick={handlePrint}
                        className="flex-1 rounded-xl bg-amber-500 py-2.5 text-xs font-black text-white hover:bg-amber-600"
                      >
                        🖨 Print
                      </button>
                    )}
                  </div>
                </div>

                {/* history rail + amount summary + payment — same as legacy */}
                <div className="col-span-12 flex flex-col gap-3 lg:col-span-4 lg:min-h-0 lg:overflow-hidden">
                  <div className="rounded-xl border border-amber-200 bg-gradient-to-b from-amber-50 to-white p-3 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-hidden">
                    <h6 className="flex shrink-0 items-center gap-2 border-b border-amber-200 pb-2 text-sm font-bold text-amber-700">
                      <History className="h-4 w-4" /> Existing Charges History
                    </h6>
                    <div className={`${scrollTheme} mt-3 max-h-[30vh] space-y-2.5 overflow-y-auto pr-0.5`}>
                      {historyLoading ? (
                        <p className="py-6 text-center text-xs text-slate-400">
                          <Loader2 className="mr-1.5 inline h-4 w-4 animate-spin" /> Loading…
                        </p>
                      ) : history.length === 0 ? (
                        <p className="py-6 text-center text-xs text-slate-500">
                          No past other charges recorded for this patient.
                        </p>
                      ) : (
                        history.map((h) => {
                          const list = histItems(h)
                          const grand = num(h.GTotal)
                          const paid = num(h.paidamt)
                          const due = num(h.dueamt)
                          return (
                            <div key={h.OutBillId} className="rounded-xl bg-slate-900 p-3 text-white shadow-sm">
                              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                <button
                                  type="button"
                                  onClick={() => loadBill(h.OutBillId, 'view')}
                                  title="Open bill"
                                  className="font-mono text-xs font-black text-amber-400 hover:underline"
                                >
                                  {h.OutBillNo || h.OutBillId}
                                </button>
                                <span className="flex items-center gap-1.5">
                                  <span className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-bold">
                                    {fmtDate(h.OutBillDate)}
                                  </span>
                                  {!readOnly && (
                                    <button
                                      type="button"
                                      title="Delete bill"
                                      onClick={() => setDeleteBillId(h.OutBillId)}
                                      className="rounded bg-white/10 p-1 text-red-300 hover:bg-red-500 hover:text-white"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )}
                                </span>
                              </div>
                              {list.map((it, i) => (
                                <div key={i} className="mt-1.5 flex items-center justify-between text-[11px]">
                                  <span className="truncate">• {it.OtherCharge ?? it.ChargeName ?? ''}</span>
                                  <span className="shrink-0 font-bold text-cyan-400 tabular-nums">
                                    ₹{money(num(it.Amount))}
                                  </span>
                                </div>
                              ))}
                              <div className="mt-1.5 flex items-center justify-between border-t border-white/10 pt-1.5 text-[11px]">
                                <span>Grand Total:</span>
                                <span className="font-black text-emerald-400 tabular-nums">₹{money(grand)}</span>
                              </div>
                              <div className="flex items-center justify-between text-[11px]">
                                <span>Paid / Due:</span>
                                <span className="font-bold tabular-nums">
                                  ₹{money(paid)} / <span className="text-emerald-400">₹{money(due)}</span>
                                </span>
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>
                  </div>

                  {/* Amount Summary — below history */}
                  <section className="rounded-xl border border-slate-200 bg-white p-3">
                    <h6 className={secTitle}>Amount Summary</h6>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <div>
                        <label className={flabel}>Total</label>
                        <input value={money(num(form.Amount))} disabled className={`${field} text-right font-bold tabular-nums`} />
                      </div>
                      <div>
                        <label className={flabel}>Discount</label>
                        <input
                          type="number"
                          value={form.DiscAmt}
                          onChange={(e) => onDiscPaid('DiscAmt', e.target.value)}
                          disabled={readOnly}
                          className={`${field} text-right tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className={flabel}>Grand Total</label>
                        <input value={money(num(form.GTotal))} disabled className={`${field} text-right font-bold tabular-nums`} />
                      </div>
                      <div>
                        <label className={flabel}>Paid</label>
                        <input
                          type="number"
                          value={form.paidamt}
                          onChange={(e) => onDiscPaid('paidamt', e.target.value)}
                          disabled={readOnly}
                          className={`${field} text-right font-bold tabular-nums`}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className={flabel}>Due</label>
                        <input value={money(num(form.dueamt))} disabled className={`${field} text-right font-bold tabular-nums`} />
                      </div>
                    </div>
                  </section>

                  {/* Payment — below history */}
                  <section className="rounded-xl border border-slate-200 bg-white p-3">
                    <h6 className={secTitle}>Payment</h6>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <div className="col-span-full space-y-2">
                        <div className="flex items-center justify-between">
                          <label className={flabel}>Payment Methods</label>
                          {!readOnly ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPaymentRows((prev) => [
                                  ...prev,
                                  { type: '0', amount: '', upiApp: '', utrNumber: '', bankName: '', chequeNumber: '' },
                                ])
                              }
                              className="rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-700"
                            >
                              + Add Payment
                            </button>
                          ) : null}
                        </div>
                        {paymentRows.map((pr, idx) => (
                          <div key={idx} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:grid-cols-4">
                            <div>
                              <label className={flabel}>Type #{idx + 1}</label>
                              <select
                                value={pr.type === '3' || pr.type === '4' ? '1' : pr.type}
                                onChange={(e) => {
                                  const nextType = e.target.value
                                  setPaymentRows((prev) =>
                                    prev.map((row, i) => (i === idx ? { ...row, type: nextType } : row))
                                  )
                                  if (idx === 0) set({ PaymentType: Number(nextType) })
                                }}
                                disabled={readOnly}
                                className={field}
                              >
                                <option value="0">Cash</option>
                                <option value="1">UPI / Online</option>
                                <option value="2">Bank / Card / Cheque</option>
                              </select>
                            </div>
                            <div>
                              <label className={flabel}>Amount</label>
                              <input
                                type="number"
                                value={pr.amount}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setPaymentRows((prev) => {
                                    const next = prev.map((row, i) => (i === idx ? { ...row, amount: val } : row))
                                    const sum = next.reduce((s, r) => s + (Number(r.amount) || 0), 0)
                                    if (sum > 0) set({ paidamt: sum })
                                    return next
                                  })
                                }}
                                placeholder={String(form.paidamt || 0)}
                                disabled={readOnly}
                                className={`${field} font-mono`}
                              />
                            </div>
                            {pr.type === '1' || pr.type === '3' || pr.type === '4' ? (
                              <>
                                <div>
                                  <label className={flabel}>UPI / Online App</label>
                                  <input
                                    value={pr.upiApp}
                                    onChange={(e) =>
                                      setPaymentRows((prev) =>
                                        prev.map((row, i) => (i === idx ? { ...row, upiApp: e.target.value } : row))
                                      )
                                    }
                                    placeholder="GPay / PhonePe"
                                    disabled={readOnly}
                                    className={field}
                                  />
                                </div>
                                <div className="flex items-end gap-1.5">
                                  <div className="flex-1">
                                    <label className={flabel}>UTR / Transaction No</label>
                                    <input
                                      value={pr.utrNumber}
                                      onChange={(e) =>
                                        setPaymentRows((prev) =>
                                          prev.map((row, i) => (i === idx ? { ...row, utrNumber: e.target.value } : row))
                                        )
                                      }
                                      placeholder="UTR / Ref No"
                                      disabled={readOnly}
                                      className={`${field} font-mono`}
                                    />
                                  </div>
                                  {!readOnly && paymentRows.length > 1 ? (
                                    <button
                                      type="button"
                                      onClick={() => setPaymentRows((prev) => prev.filter((_, i) => i !== idx))}
                                      className="mb-0.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100"
                                    >
                                      ✕
                                    </button>
                                  ) : null}
                                </div>
                              </>
                            ) : pr.type === '2' ? (
                              <>
                                <div>
                                  <label className={flabel}>Bank Name</label>
                                  <input
                                    value={pr.bankName}
                                    onChange={(e) =>
                                      setPaymentRows((prev) =>
                                        prev.map((row, i) => (i === idx ? { ...row, bankName: e.target.value } : row))
                                      )
                                    }
                                    placeholder="Bank Name"
                                    disabled={readOnly}
                                    className={field}
                                  />
                                </div>
                                <div className="flex items-end gap-1.5">
                                  <div className="flex-1">
                                    <label className={flabel}>Cheque / Card / Ref No</label>
                                    <input
                                      value={pr.chequeNumber}
                                      onChange={(e) =>
                                        setPaymentRows((prev) =>
                                          prev.map((row, i) => (i === idx ? { ...row, chequeNumber: e.target.value } : row))
                                        )
                                      }
                                      placeholder="Cheque / Card No"
                                      disabled={readOnly}
                                      className={`${field} font-mono`}
                                    />
                                  </div>
                                  {!readOnly && paymentRows.length > 1 ? (
                                    <button
                                      type="button"
                                      onClick={() => setPaymentRows((prev) => prev.filter((_, i) => i !== idx))}
                                      className="mb-0.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100"
                                    >
                                      ✕
                                    </button>
                                  ) : null}
                                </div>
                              </>
                            ) : !readOnly && paymentRows.length > 1 ? (
                              <div className="flex items-end sm:col-span-2">
                                <button
                                  type="button"
                                  onClick={() => setPaymentRows((prev) => prev.filter((_, i) => i !== idx))}
                                  className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100"
                                >
                                  Remove
                                </button>
                              </div>
                            ) : null}
                          </div>
                        ))}
                      </div>
                      <div>
                        <label className={flabel}>Narration</label>
                        <input value={form.narration} onChange={(e) => set({ narration: e.target.value })} disabled={readOnly} className={field} />
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* bill delete confirm */}
      {deleteBillId !== null && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4" onClick={() => setDeleteBillId(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-black">Delete bill {deleteBillId}?</h3>
            <p className="mt-1 text-xs text-slate-500">This will permanently delete the bill and its items.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteBillId(null)} className="rounded-xl border px-4 py-2 text-xs font-bold">
                Cancel
              </button>
              <button type="button" onClick={confirmDeleteBill} className="rounded-xl bg-red-600 px-4 py-2 text-xs font-black text-white">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* phone search results — pick one of several matching patients */}
      {showPhonePopup && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onClick={() => setShowPhonePopup(false)}>
          <div className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-3 text-white">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20">
                <Phone className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-black">Select Patient</h3>
                <p className="truncate text-[11px] text-blue-100">
                  {phoneResults.length} record{phoneResults.length === 1 ? '' : 's'} for {phoneQuery}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPhonePopup(false)}
                aria-label="Close"
                className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="theme-scroll min-h-0 flex-1 overflow-y-auto p-3">
              {phoneResults.length === 0 ? (
                <p className="py-8 text-center text-xs font-semibold text-slate-400">No records found.</p>
              ) : (
                <div className="space-y-2">
                  {phoneResults.map((r) => (
                    <div
                      key={r.RegistrationId}
                      className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-blue-300 hover:shadow"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 text-[11px] font-black text-white">
                        {(r.PatientName || '?').trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-slate-800">{r.PatientName || 'Unknown'}</span>
                        <span className="block truncate font-mono text-[11px] text-slate-500">
                          {r.RegistrationId}
                          {r.Age != null ? ` · ${r.Age}Y` : ''}{r.Sex ? `/${r.Sex}` : ''}
                          {r.PhoneNo ? ` · ${r.PhoneNo}` : ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          pickRegistration(r)
                          setShowPhonePopup(false)
                        }}
                        className="shrink-0 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-black text-white shadow transition hover:bg-blue-700 active:scale-[0.97]"
                      >
                        Select
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
