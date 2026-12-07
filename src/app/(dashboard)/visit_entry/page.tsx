'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, usePathname, useParams } from 'next/navigation'
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  Clock,
  Search,
  UserRound,
  Phone,
  Save,
  ShieldAlert,
  Plus,
  Trash2,
  Stethoscope,
  IdCard,
  Wallet,
  IndianRupee,
} from 'lucide-react'

type Option = { value: string; label: string }
type PaymentRow = {
  type: string
  amount: string
  upiApp: string
  utrNumber: string
  bankName: string
  chequeNumber: string
}

const BLANK_PAYMENT: PaymentRow = { type: '0', amount: '', upiApp: '', utrNumber: '', bankName: '', chequeNumber: '' }

/** Saved `paymentMethods` (array or JSON string, legacy or current shape) → editable rows. */
const parsePaymentRows = (v: unknown): PaymentRow[] => {
  let arr: unknown = v
  if (typeof v === 'string') {
    try {
      arr = JSON.parse(v)
    } catch {
      return []
    }
  }
  if (!Array.isArray(arr)) return []
  const codeOf = (t: unknown): string => {
    const s = String(t ?? '0').trim().toUpperCase()
    if (/^[0-4]$/.test(s)) return s
    return { CASH: '0', CHEQUE: '1', CARD: '2', UPI: '3', ONLINE: '4' }[s] ?? '0'
  }
  return arr.map((m) => {
    const o = (m ?? {}) as Record<string, unknown>
    return {
      type: codeOf(o.type ?? o.Method ?? o.method),
      amount: String(o.amount ?? o.Amount ?? ''),
      upiApp: String(o.upiApp ?? o.UpiApp ?? ''),
      utrNumber: String(o.utrNumber ?? o.UtrNumber ?? ''),
      bankName: String(o.bankName ?? o.BankName ?? ''),
      chequeNumber: String(o.chequeNumber ?? o.ChequeNumber ?? ''),
    }
  })
}

type PatientRecord = {
  RegistrationId: string
  RegistrationNo?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  Sex?: string | null
  MStatus?: string | null
  Age?: number | null
  AgeType?: string | null
  Dob?: string | null
  GurdianName?: string | null
  CareOf?: string | null
  EMailId?: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  ReligionId?: number | null
  Weight?: number | null
  Height?: number | null
  BloodGroup?: string | null
  bpmin?: number | null
  bpmax?: number | null
  PPr?: string | null
}

const todayStr = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const nowTimeStr = () => {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

const toTimeInput = (value: string) => {
  if (!value) return ''
  if (/^\d{2}:\d{2}$/.test(value)) return value
  const m = value.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)/i)
  if (m) {
    let h = parseInt(m[1], 10)
    const mins = m[2]
    const ap = m[3].toUpperCase()
    if (ap === 'PM' && h < 12) h += 12
    if (ap === 'AM' && h === 12) h = 0
    return `${String(h).padStart(2, '0')}:${mins}`
  }
  const m2 = value.match(/^(\d{1,2}):(\d{2})/)
  if (m2) return `${m2[1].padStart(2, '0')}:${m2[2]}`
  return value
}
const fromTimeInput = (value: string) => {
  if (!value) return ''
  const [hStr, mStr] = value.split(':')
  let h = parseInt(hStr, 10)
  const ap = h >= 12 ? 'PM' : 'AM'
  if (h === 0) h = 12
  else if (h > 12) h -= 12
  return `${String(h).padStart(2, '0')}:${mStr} ${ap}`
}

const inputCls =
  'w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[13px] leading-5 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'
const labelCls = 'block text-[11px] font-semibold uppercase tracking-wide text-slate-500'

function Field({
  label,
  children,
  alert,
}: {
  label: string
  children: React.ReactNode
  alert?: string
}) {
  return (
    <label className="block">
      <span className={labelCls}>
        <span className="inline-flex items-center gap-1">
          {label}
          {alert && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-600 ring-1 ring-red-200" title={alert}>
              <ShieldAlert className="h-3 w-3" /> Not in DB
            </span>
          )}
        </span>
      </span>
      <div className={`mt-1 ${alert ? '[&>input]:!border-red-300 [&>input]:!bg-red-50/40 [&>select]:!border-red-300 [&>select]:!bg-red-50/40' : ''}`}>{children}</div>
    </label>
  )
}

function Section({ title, icon, children, cols, defaultOpen = true }: { title: string; icon: React.ReactNode; children: React.ReactNode; cols?: number; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2.5 border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-blue-50/40 px-3.5 py-2.5 text-left transition-colors hover:from-white hover:to-blue-50/60"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-md shadow-blue-500/20 [&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</span>
        <h2 className="flex-1 text-[13px] font-bold tracking-wide text-slate-800">{title}</h2>
        <span className={`flex h-6 w-6 items-center justify-center rounded-md border bg-white text-slate-500 shadow-sm transition-transform ${open ? 'rotate-180' : ''}`}>
          <ChevronDown className="h-3.5 w-3.5" />
        </span>
      </button>
      {open && <div className={`grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3 ${cols === 5 ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`}>{children}</div>}
    </section>
  )
}

export default function VisitEntryPage() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useParams() as { id?: string }
  const isEdit = pathname?.startsWith('/visit_entry/edit') ?? false
  const editIdFromParams = params?.id ? String(params.id) : undefined

  const [religions, setReligions] = useState<Option[]>([])
  const [departments, setDepartments] = useState<Option[]>([])
  const [doctors, setDoctors] = useState<Option[]>([])
  const [visitTypes, setVisitTypes] = useState<Option[]>([])
  const [cashlessList, setCashlessList] = useState<Option[]>([])
  const [companyList, setCompanyList] = useState<Option[]>([])
  const [rates, setRates] = useState<Record<string, { Rate: number; ServiceCh: number }>>({})

  const [form, setForm] = useState({
    RegistrationDate: todayStr(),
    RegistrationTime: nowTimeStr(),
    BookingYN: 'N',
    QNo: '',
    quota: false,
    OPD: 'Y',
    PatientName: '',
    PhoneNo: '',
    Sex: '',
    MStatus: '',
    Age: '',
    AgeType: 'Y',
    AgeM: '',
    AgeD: '',
    Dob: '',
    GurdianName: '',
    Relation: '',
    PPr: '',
    email: '',
    BloodGroup: '',
    Add1: '',
    Add2: '',
    Add3: '',
    ReligionId: '',
    DepartmentId: '',
    doctorId: '',
    VisitTypeId: '',
    Rate: '',
    RegCh: '',
    svrCh: '',
    SrvChDisc: '',
    Discount: '',
    RateYN: 'N',
    narration: '',
    vTime: nowTimeStr(),
    Weight: '',
    Hight: '',
    BpMin: '',
    BpMax: '',
    Temperatare: '',
    CompanyYN: 'N',
    CompanyId: '',
    Cashless: 'N',
    CashLessId: '',
    existingRegId: '',
  })

  const [paymentRows, setPaymentRows] = useState<PaymentRow[]>([
    { ...BLANK_PAYMENT },
  ])

  const [modalOpen, setModalOpen] = useState(false)
  const [modalPhone, setModalPhone] = useState('')
  const [modalName, setModalName] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchResults, setSearchResults] = useState<PatientRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [info, setInfo] = useState('')

  const loadLookups = useCallback(async () => {
    const [rel, dept, vt, cash, comp] = await Promise.all([
      fetch('/api/religion').then((r) => r.json()),
      fetch('/api/speciality').then((r) => r.json()),
      fetch('/api/visittype').then((r) => r.json()),
      fetch('/api/cashless').then((r) => r.json()).catch(() => ({ success: false })),
      fetch('/api/companies').then((r) => r.json()).catch(() => ({ success: false })),
    ])
    if (rel.success) setReligions((rel.data ?? []).map((r: { ReligionId: number; Religion: string }) => ({ value: String(r.ReligionId), label: r.Religion })))
    if (dept.success) setDepartments((dept.data ?? []).map((d: { SpecialityId: number; Speciality: string }) => ({ value: String(d.SpecialityId), label: d.Speciality })))
    if (vt.success) setVisitTypes((vt.data ?? []).map((v: { VisitTypeId: number; VisitType: string }) => ({ value: String(v.VisitTypeId), label: v.VisitType })))
    if (cash.success) setCashlessList((cash.data ?? []).map((c: { CashlessId: number; Cashless: string }) => ({ value: String(c.CashlessId), label: c.Cashless })))
    if (comp.success) setCompanyList((comp.data ?? []).map((c: { DescId?: number; CompanyId?: number; id?: number; Desc?: string; Company?: string; name?: string }) => ({ value: String(c.DescId ?? c.CompanyId ?? c.id), label: c.Desc ?? c.Company ?? c.name ?? String(c.DescId ?? c.CompanyId ?? c.id) })))
  }, [])

  useEffect(() => {
    const t = setTimeout(() => loadLookups(), 0)
    return () => clearTimeout(t)
  }, [loadLookups])

  const loadDoctorsForDept = useCallback(async (deptId: string) => {
    if (!deptId) {
      setDoctors([])
      return
    }
    try {
      const res = await fetch(`/api/doctors/opd/department/${deptId}`).then((r) => r.json())
      const list = res.success && Array.isArray(res.data) && res.data.length
        ? res.data
        : (await fetch(`/api/doctors?specialityId=${deptId}`).then((r) => r.json()).then((r) => (r.success ? r.data : [])))
      setDoctors((list ?? []).map((d: { DoctorId: number; Doctor: string }) => ({ value: String(d.DoctorId), label: d.Doctor })))
    } catch {
      setDoctors([])
    }
  }, [])

  const loadRates = useCallback(async (doctorId: string) => {
    if (!doctorId) {
      setRates({})
      return
    }
    try {
      const res = await fetch(`/api/doctors/${doctorId}/rates`).then((r) => r.json())
      const map: Record<string, { Rate: number; ServiceCh: number }> = {}
      if (res.success) {
        for (const row of res.data ?? []) {
          if (row.VisitTypeId) map[String(row.VisitTypeId)] = { Rate: Number(row.Rate) || 0, ServiceCh: Number(row.ServiceCh) || 0 }
        }
      }
      setRates(map)
    } catch {
      setRates({})
    }
  }, [])

  // Load existing visit for edit mode — uses Next params to avoid hydration mismatch
  useEffect(() => {
    const id = editIdFromParams || pathname?.split('/').pop()
    if (!isEdit || !id || id === 'edit') return
    ;(async () => {
      try {
        const res = await fetch(`/api/patient-visits/${id}`).then((r) => r.json())
        if (!res.success || !res.data) return
        const d = res.data
        const p = d.patient ?? {}
        setForm((prev) => ({
          ...prev,
          RegistrationDate: formatYMD(d.PVisitDate) || todayStr(),
          vTime: d.vTime || nowTimeStr(),
          PatientName: d.PatientName ?? p.PatientName ?? '',
          PhoneNo: d.PatientPhoneNo ?? p.PhoneNo ?? '',
          Sex: p.Sex ?? '',
          MStatus: p.MStatus ?? '',
          Age: p.Age != null ? String(p.Age) : '',
          AgeType: p.AgeType || 'Y',
          Dob: p.Dob ? formatYMD(p.Dob) : '',
          GurdianName: p.GurdianName ?? '',
          Relation: p.CareOf ?? '',
          PPr: p.PPr ?? '',
          email: p.EMailId ?? '',
          BloodGroup: p.BloodGroup ?? '',
          Add1: p.Add1 ?? '',
          Add2: p.Add2 ?? '',
          Add3: p.Add3 ?? '',
          ReligionId: p.ReligionId ? String(p.ReligionId) : '',
          DepartmentId: d.SpecialityId ? String(d.SpecialityId) : p.SpecialityId ? String(p.SpecialityId) : '',
          doctorId: d.DoctorId ? String(d.DoctorId) : p.DoctorId ? String(p.DoctorId) : '',
          VisitTypeId: d.VisitTypeId ? String(d.VisitTypeId) : '',
          Rate: d.Rate != null ? String(d.Rate) : '',
          RegCh: d.RegCh != null ? String(d.RegCh) : '',
          svrCh: d.ServiceCh != null ? String(d.ServiceCh) : '',
          Discount: d.Discount != null ? String(d.Discount) : '',
          QNo: d.QNo ? String(d.QNo) : '',
          quota: Boolean(d.Quota),
          OPD: d.OPD ? String(d.OPD) : 'Y',
          narration: d.Narration || d.Remarks || '',
          Weight: d.Weight != null ? String(d.Weight) : '',
          Hight: d.Hight != null ? String(d.Hight) : '',
          BpMin: d.BpMin != null ? String(d.BpMin) : '',
          BpMax: d.BpMax != null ? String(d.BpMax) : '',
          Temperatare: d.Temperatare != null ? String(d.Temperatare) : '',
          AgeM: d.AgeD != null ? String(d.AgeD) : '',
          AgeD: d.AgeN != null ? String(d.AgeN) : '',
          Cashless: d.CashLess ? String(d.CashLess) : 'N',
          CashLessId: d.CashLessId != null ? String(d.CashLessId) : '',
          CompanyYN: d.CompanyId != null || d.m_CompanyId != null ? 'Y' : 'N',
          CompanyId: d.CompanyId != null ? String(d.CompanyId) : d.m_CompanyId != null ? String(d.m_CompanyId) : '',
          SrvChDisc: d.SrvChDisc != null ? String(d.SrvChDisc) : '',
          BookingYN: d.BookingYN ? String(d.BookingYN) : 'N',
          RegistrationTime: d.RegistrationTime ? String(d.RegistrationTime) : '',
          existingRegId: d.RegistrationId || '',
        }))
        const savedPayments = parsePaymentRows(d.paymentMethods)
        if (savedPayments.length > 0) {
          setPaymentRows(savedPayments)
        } else if (Number(d.RecAmt) > 0) {
          // Fallback for old single-payment records without a methods array.
          const payType = String(d.PaymentType ?? '0')
          setPaymentRows([
            {
              type: /^[0-4]$/.test(payType) ? payType : '0',
              amount: String(d.RecAmt ?? ''),
              upiApp: payType === '1' ? String(d.BANK ?? '') : '',
              utrNumber: payType === '1' ? String(d.Cheque ?? '') : '',
              bankName: payType === '2' ? String(d.BANK ?? '') : '',
              chequeNumber: payType === '2' ? String(d.Cheque ?? '') : '',
            },
          ])
        } else {
          setPaymentRows([{ ...BLANK_PAYMENT }])
        }
        if (d.SpecialityId) loadDoctorsForDept(String(d.SpecialityId))
        if (d.DoctorId) loadRates(String(d.DoctorId))
      } catch {
        // ignore
      }
    })()
  }, [loadDoctorsForDept, loadRates])

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const value = e.target.value
    setForm((prev) => {
      const next = { ...prev, [key]: value }
      if (key === 'DepartmentId' && value) {
        next.doctorId = ''
        loadDoctorsForDept(value)
      }
      if (key === 'doctorId') {
        loadRates(value)
      }
      return next
    })
  }

  const onVisitTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const vtId = e.target.value
    setForm((prev) => {
      const row = rates[vtId]
      return {
        ...prev,
        VisitTypeId: vtId,
        Rate: row ? String(row.Rate) : prev.Rate,
        svrCh: row ? String(row.ServiceCh) : prev.svrCh,
      }
    })
  }

  const totalAmount = useMemo(() => {
    const rc = Number(form.RegCh) || 0
    const rate = Number(form.Rate) || 0
    const svr = Number(form.svrCh) || 0
    const disc = Number(form.Discount) || 0
    const srvDisc = Number(form.SrvChDisc) || 0
    return Math.max(0, rc + rate + svr - disc - srvDisc)
  }, [form.RegCh, form.Rate, form.svrCh, form.Discount, form.SrvChDisc])

  const totalPaid = useMemo(() => paymentRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0), [paymentRows])

  const updatePaymentRow = (idx: number, patch: Partial<PaymentRow>) => {
    setPaymentRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)))
  }

  const addPaymentRow = () => {
    if (totalAmount > 0 && totalPaid >= totalAmount) {
      setSaveError(
        `Bill is fully paid (₹${totalPaid.toFixed(2)} of ₹${totalAmount.toFixed(2)}) — cannot add another payment.`
      )
      return
    }
    setSaveError('')
    setPaymentRows((prev) => [
      ...prev,
      { type: '0', amount: '', upiApp: '', utrNumber: '', bankName: '', chequeNumber: '' },
    ])
  }

  const removePaymentRow = (idx: number) => {
    setPaymentRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))
  }

  const runPatientSearch = async () => {
    if (!modalPhone && !modalName) return
    setSearching(true)
    setSearchResults([])
    try {
      const qs = new URLSearchParams()
      if (modalName) qs.set('name', modalName)
      if (modalPhone) qs.set('phone', modalPhone)
      const res = await fetch(`/api/patient-visits/search?${qs.toString()}`).then((r) => r.json())
      if (res.success) setSearchResults(res.data ?? [])
    } catch {
      // ignore
    } finally {
      setSearching(false)
    }
  }

  const selectPatient = async (p: PatientRecord) => {
    setModalOpen(false)
    setForm((prev) => ({
      ...prev,
      existingRegId: p.RegistrationId || '',
      PatientName: p.PatientName ?? '',
      PhoneNo: p.PhoneNo ?? '',
      Sex: p.Sex ?? '',
      MStatus: p.MStatus ?? '',
      Age: p.Age != null ? String(p.Age) : '',
      AgeType: p.AgeType || 'Y',
      Dob: p.Dob ? formatYMD(p.Dob) : '',
      GurdianName: p.GurdianName ?? '',
      Relation: p.CareOf ?? '',
      PPr: p.PPr ?? '',
      email: p.EMailId ?? '',
      BloodGroup: p.BloodGroup ?? '',
      Add1: p.Add1 ?? '',
      Add2: p.Add2 ?? '',
      Add3: p.Add3 ?? '',
      ReligionId: p.ReligionId ? String(p.ReligionId) : '',
      Weight: p.Weight != null ? String(p.Weight) : '',
      Hight: p.Height != null ? String(p.Height) : '',
      BpMin: p.bpmin != null ? String(p.bpmin) : '',
      BpMax: p.bpmax != null ? String(p.bpmax) : '',
    }))
    setInfo(`Patient loaded: ${p.PatientName} (${p.RegistrationNo ?? p.RegistrationId})`)
  }

  // Existing-patient search (Registration Type = Existing): uses the typed
  // name/phone. One match autofills; several open the picker popup.
  const searchExistingPatient = async () => {
    const name = form.PatientName.trim()
    const phone = form.PhoneNo.trim()
    if (!name && !phone) {
      setSaveError('Enter Name or Phone Number')
      return
    }
    setSearching(true)
    try {
      const qs = new URLSearchParams()
      if (name) qs.set('name', name)
      if (phone) qs.set('phone', phone)
      const res = await fetch(`/api/patient-visits/search?${qs.toString()}`).then((r) => r.json())
      const list = res.success && Array.isArray(res.data) ? res.data : []
      if (list.length === 0) {
        setSaveError('No matching patient found')
        return
      }
      if (list.length === 1) {
        selectPatient(list[0])
        setSaveError('')
        return
      }
      setSearchResults(list)
      setModalName(name)
      setModalPhone(phone)
      setModalOpen(true)
      setSaveError('')
    } catch {
      setSaveError('Error searching patient')
    } finally {
      setSearching(false)
    }
  }

  const buildPayload = () => {
    const main = paymentRows[0] ?? { type: '0', amount: '', upiApp: '', utrNumber: '', bankName: '', chequeNumber: '' }
    return {
      RegistrationId: form.existingRegId || undefined,
      PatientName: form.PatientName,
      PhoneNo: form.PhoneNo,
      Sex: form.Sex || undefined,
      MStatus: form.MStatus || undefined,
      Age: form.Age ? Number(form.Age) : undefined,
      AgeType: form.AgeType || 'Y',
      AgeD: form.AgeM ? Number(form.AgeM) : undefined,
      AgeTypeD: 'M',
      AgeN: form.AgeD ? Number(form.AgeD) : undefined,
      AgeTypeN: 'D',
      Dob: form.Dob || undefined,
      GurdianName: form.GurdianName || undefined,
      CareOf: form.Relation || undefined,
      PPr: form.PPr || undefined,
      OPD: form.OPD || undefined,
      EMailId: form.email || undefined,
      BloodGroup: form.BloodGroup || undefined,
      Add1: form.Add1 || undefined,
      Add2: form.Add2 || undefined,
      Add3: form.Add3 || undefined,
      ReligionId: form.ReligionId ? Number(form.ReligionId) : undefined,
      Weight: form.Weight ? Number(form.Weight) : undefined,
      Height: form.Weight ? Number(form.Weight) : undefined,
      Hight: form.Hight ? Number(form.Hight) : undefined,
      bpmin: form.BpMin ? Number(form.BpMin) : undefined,
      bpmax: form.BpMax ? Number(form.BpMax) : undefined,
      BpMin: form.BpMin ? Number(form.BpMin) : undefined,
      BpMax: form.BpMax ? Number(form.BpMax) : undefined,
      Temperatare: form.Temperatare ? Number(form.Temperatare) : undefined,
      PVisitDate: form.RegistrationDate,
      vTime: form.vTime || form.RegistrationTime || undefined,
      BTime: form.vTime || form.RegistrationTime || undefined,
      BDate: form.RegistrationDate || undefined,
      SpecialityId: form.DepartmentId ? Number(form.DepartmentId) : undefined,
      DoctorId: form.doctorId ? Number(form.doctorId) : undefined,
      VisitTypeId: form.VisitTypeId ? Number(form.VisitTypeId) : undefined,
      Rate: form.Rate ? Number(form.Rate) : undefined,
      RegCh: form.RegCh ? Number(form.RegCh) : undefined,
      ServiceCh: form.svrCh ? Number(form.svrCh) : undefined,
      SrvChDisc: form.SrvChDisc ? Number(form.SrvChDisc) : undefined,
      Discount: form.Discount ? Number(form.Discount) : undefined,
      TotAmount: totalAmount || undefined,
      AdvAmt: 0,
      RecAmt: totalPaid || undefined,
      DueAmt: Math.max(0, totalAmount - totalPaid) || undefined,
      FinalRecAmt: totalPaid || undefined,
      QNo: form.QNo ? Number(form.QNo) : undefined,
      Quota: form.quota ? 1 : 0,
      BookingYN: form.BookingYN,
      Narration: form.narration || undefined,
      Remarks: form.narration || undefined,
      PaymentType: Number(main.type ?? '0'),
      BANK: main.bankName || main.upiApp || undefined,
      Cheque: main.chequeNumber || main.utrNumber || undefined,
      CompanyId: form.CompanyYN === 'Y' && form.CompanyId ? Number(form.CompanyId) : undefined,
      m_CompanyId: form.CompanyYN === 'Y' && form.CompanyId ? Number(form.CompanyId) : undefined,
      CashLess: form.Cashless,
      CashLessId: form.Cashless === 'Y' && form.CashLessId ? Number(form.CashLessId) : undefined,
      REG: 'Y',
      paymentMethods: paymentRows,
    }
  }

  const handleSave = async () => {
    setSaveError('')
    if (!form.PatientName) {
      setSaveError('Patient name is required')
      return
    }
    if (!form.RegistrationDate) {
      setSaveError('Registration date is required')
      return
    }
    if (totalPaid > totalAmount) {
      setSaveError(
        `Paid amount ₹${totalPaid.toFixed(2)} exceeds bill amount ₹${totalAmount.toFixed(2)} — overpayment is not allowed.`
      )
      return
    }
    setLoading(true)
    try {
      const payload = buildPayload()
      const editId = editIdFromParams || pathname?.split('/').pop()
      const isEditSave = isEdit && editId && editId !== 'edit'
      const url = isEditSave ? `/api/patient-visits/${editId}` : '/api/patient-visits'
      const method = isEditSave ? 'PUT' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        setSaveError(data.message || 'Failed to save visit')
        return
      }
      router.push('/table-data')
      router.refresh()
    } catch {
      setSaveError('Network error while saving')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-3">
      {/* Header hero */}
      <div className="relative overflow-hidden rounded-3xl bg-[#0b1026] px-6 py-5 text-white shadow-xl shadow-indigo-950/30 sm:px-8">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-indigo-500/30" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-cyan-500/25" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center gap-4">
        <div className="flex min-w-[220px] items-center gap-3">
          <div className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg shadow-indigo-500/40 sm:flex">
            <Stethoscope className="h-6 w-6" />
          </div>
          <div>
            <Link
              href="/table-data"
              className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-200 ring-1 ring-white/15 transition hover:bg-white/20 hover:text-white"
            >
              <ArrowLeft className="h-3 w-3" /> Back to list
            </Link>
            <h1 className="mt-1 text-[22px] font-black leading-none tracking-tight">
              {isEdit ? 'Edit OPD Visit' : 'OPD Visit Entry'}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {form.existingRegId ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-400/15 px-2.5 py-1 text-[11px] font-bold text-cyan-200 ring-1 ring-cyan-300/30">
                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" /> Linked: {form.existingRegId}
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[11px] font-bold tracking-wide text-emerald-200 ring-1 ring-emerald-300/30">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.6)]" /> New patient registration
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Search existing patient — same line as title */}
        <div className="flex flex-1 items-end justify-center gap-2 sm:justify-end">
          <div className="w-full max-w-[380px]">
            <span className="mb-1.5 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">Search existing patient</span>
            <div className="mt-1 flex gap-2">
              <div className="relative flex-1">
                <Phone className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  className={`${inputCls} pl-8`}
                  placeholder="Phone (e.g. 9000000000)"
                  value={form.PhoneNo}
                  onChange={set('PhoneNo')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      setModalOpen(true)
                      setModalPhone(form.PhoneNo)
                    }
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(true)
                  setModalPhone(form.PhoneNo)
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-bold text-indigo-700 shadow-lg shadow-black/30 transition hover:bg-cyan-50"
              >
                <Search className="h-3.5 w-3.5" /> Find
              </button>
            </div>
          </div>
          {form.existingRegId && (
            <button
              type="button"
              onClick={() =>
                setForm((p) => ({
                  ...p,
                  existingRegId: '',
                  PatientName: '',
                  PhoneNo: '',
                  Sex: '',
                  MStatus: '',
                  Age: '',
                  Dob: '',
                  GurdianName: '',
                  Relation: '',
                  email: '',
                  BloodGroup: '',
                  Add1: '',
                  Add2: '',
                  Add3: '',
                  ReligionId: '',
                  Weight: '',
                  Hight: '',
                  BpMin: '',
                  BpMax: '',
                }))
              }
              className="hidden shrink-0 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200 transition hover:bg-white/10 hover:text-white sm:inline-flex"
              title="Clear and start new patient"
            >
              New
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 border-white/10 pl-4 sm:border-l">
          {info && <span className="hidden max-w-[160px] truncate rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-300/30 xl:inline">{info}</span>}
          <button
            type="button"
            onClick={handleSave}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2.5 text-xs font-extrabold tracking-wide text-white shadow-lg shadow-blue-500/30 transition-all hover:brightness-110 active:scale-[0.97] disabled:opacity-60"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/20">
              <Save className="h-3.5 w-3.5" />
            </span>{' '}
            {loading ? 'Saving...' : isEdit ? 'Update' : 'Save Visit'}
          </button>
        </div>
        </div>
      </div>

      {saveError && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" /> {saveError}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
      <Section title="Registration Info" icon={<CalendarDays className="h-4 w-4" />} cols={5}>
        <Field label="Registration Date">
          <input type="date" className={inputCls} value={form.RegistrationDate} onChange={set('RegistrationDate')} />
        </Field>
        <Field label="Visit Time">
          <input
            type="time"
            className={inputCls}
            value={toTimeInput(form.vTime)}
            onChange={(e) => setForm((p) => ({ ...p, vTime: fromTimeInput(e.target.value) }))}
          />
        </Field>
        <Field label="Booking">
          <select className={inputCls} value={form.BookingYN} onChange={set('BookingYN')}>
            <option value="N">No</option>
            <option value="Y">Yes</option>
          </select>
        </Field>
        <Field label="Queue No">
          <input type="number" min="0" className={inputCls} value={form.QNo} onChange={set('QNo')} />
        </Field>
        <label className="flex items-center gap-2 self-end rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={form.quota}
            onChange={(e) => setForm((p) => ({ ...p, quota: e.target.checked }))}
            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
          />
          Quota
        </label>
      </Section>

      <Section title="Patient Details" icon={<UserRound className="h-4 w-4" />}>
        <div className="col-span-full grid grid-cols-12 gap-3">
          <div className="col-span-12 sm:col-span-2">
            <Field label="Registration Type">
              <select className={inputCls} value={form.OPD} onChange={set('OPD')}>
                <option value="">Select</option>
                <option value="Y">New Registration</option>
                <option value="N">Existing Patient</option>
              </select>
            </Field>
          </div>
          <div className="col-span-6 sm:col-span-1">
            <Field label="Prefix">
              <select className={inputCls} value={form.PPr} onChange={set('PPr')}>
                <option value="">Select</option>
                <option value="Mr.">Mr.</option>
                <option value="Mrs.">Mrs.</option>
                <option value="Ms.">Ms.</option>
                <option value="Dr.">Dr.</option>
                <option value="Master">Master</option>
                <option value="Baby">Baby</option>
                <option value="B/O">B/O</option>
              </select>
            </Field>
          </div>
          <div className="col-span-12 sm:col-span-3">
            <Field label="Patient Name *">
              <input className={`${inputCls} uppercase`} value={form.PatientName} onChange={set('PatientName')} placeholder="Full name" style={{ textTransform: 'uppercase' }} />
            </Field>
          </div>
          <div className="col-span-6 sm:col-span-2">
            <Field label="Phone Number">
              <input className={inputCls} value={form.PhoneNo} onChange={set('PhoneNo')} placeholder="10-digit mobile" maxLength={12} />
            </Field>
          </div>
          {form.OPD === 'N' && (
            <div className="col-span-6 flex items-end sm:col-span-2">
              <button
                type="button"
                onClick={() => void searchExistingPatient()}
                disabled={searching}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 active:scale-[0.98] disabled:opacity-60"
              >
                <Search className="h-3.5 w-3.5" /> {searching ? 'Searching…' : 'Search'}
              </button>
            </div>
          )}
          <div className="col-span-6 sm:col-span-2">
            <Field label="Registration No">
              <input className={`${inputCls} bg-slate-50 font-mono text-xs`} value={form.existingRegId ? `S-${form.existingRegId}` : ''} readOnly placeholder="Auto on save" />
            </Field>
          </div>
          <div className="col-span-12 sm:col-span-2">
            <Field label="Barcode">
              <div className="flex h-[38px] items-center justify-center rounded-md border border-blue-200 bg-white p-1">
                {form.existingRegId ? (
                  <img src={`https://barcodeapi.org/api/128/${encodeURIComponent('S-' + form.existingRegId)}`} alt="Barcode" className="h-6 w-full object-contain" loading="lazy" />
                ) : (
                  <span className="text-xs text-slate-400">Auto</span>
                )}
              </div>
            </Field>
          </div>
        </div>
        <Field label="Sex">
          <select className={inputCls} value={form.Sex} onChange={set('Sex')}>
            <option value="">Select</option>
            <option value="M">Male</option>
            <option value="F">Female</option>
            <option value="O">Other</option>
          </select>
        </Field>
        <Field label="Marital Status">
          <select className={inputCls} value={form.MStatus} onChange={set('MStatus')}>
            <option value="">Select</option>
            <option value="M">Married</option>
            <option value="U">Unmarried</option>
            <option value="W">Widow/Widower</option>
          </select>
        </Field>
        <Field label="Age (Years)">
          <input type="number" min="0" className={inputCls} value={form.Age} onChange={set('Age')} placeholder="Years" />
        </Field>
        <Field label="Months">
          <input type="number" min="0" max="11" className={inputCls} value={form.AgeM} onChange={set('AgeM')} placeholder="0-11" />
        </Field>
        <Field label="Days">
          <input type="number" min="0" max="30" className={inputCls} value={form.AgeD} onChange={set('AgeD')} placeholder="0-30" />
        </Field>
        <Field label="Date of Birth">
          <input type="date" className={inputCls} value={form.Dob} onChange={set('Dob')} />
        </Field>
        <Field label="Guardian Name">
          <input className={inputCls} value={form.GurdianName} onChange={set('GurdianName')} />
        </Field>
        <Field label="Relation">
          <input className={inputCls} value={form.Relation} onChange={set('Relation')} placeholder="Father / Mother / ..." />
        </Field>

        <Field label="Email">
          <input type="email" className={inputCls} value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Blood Group">
          <select className={inputCls} value={form.BloodGroup} onChange={set('BloodGroup')}>
            <option value="">Select</option>
            {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Religion">
          <select className={inputCls} value={form.ReligionId} onChange={set('ReligionId')}>
            <option value="">Select</option>
            {religions.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Address Line 1">
          <input className={inputCls} value={form.Add1} onChange={set('Add1')} placeholder="House, street" />
        </Field>
        <Field label="Address Line 2">
          <input className={inputCls} value={form.Add2} onChange={set('Add2')} placeholder="Area, landmark" />
        </Field>
        <Field label="Address Line 3">
          <input className={inputCls} value={form.Add3} onChange={set('Add3')} placeholder="City, district" />
        </Field>
      </Section>

      <Section title="Cashless & Company" icon={<Stethoscope className="h-4 w-4" />}>
        <Field label="Cashless (Y/N)">
          <select className={inputCls} value={form.Cashless} onChange={set('Cashless')}>
            <option value="N">N</option>
            <option value="Y">Y</option>
          </select>
        </Field>
        <Field label="Cashless Name">
          <select className={inputCls} value={form.CashLessId} onChange={set('CashLessId')} disabled={form.Cashless !== 'Y'}>
            <option value="">Select Cashless</option>
            {cashlessList.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Company (Y/N)">
          <select className={inputCls} value={form.CompanyYN} onChange={set('CompanyYN')}>
            <option value="N">N</option>
            <option value="Y">Y</option>
          </select>
        </Field>
        <Field label="Company Name">
          <select className={inputCls} value={form.CompanyId} onChange={set('CompanyId')} disabled={form.CompanyYN !== 'Y'}>
            <option value="">Select Company</option>
            {companyList.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
      </Section>

      <Section title="OPD Details" icon={<Stethoscope className="h-4 w-4" />}>
        <Field label="Department">
          <select className={inputCls} value={form.DepartmentId} onChange={set('DepartmentId')}>
            <option value="">Select</option>
            {departments.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Doctor">
          <select className={inputCls} value={form.doctorId} onChange={set('doctorId')}>
            <option value="">Select</option>
            {doctors.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Visit Type">
          <select className={inputCls} value={form.VisitTypeId} onChange={onVisitTypeChange}>
            <option value="">Select</option>
            {visitTypes.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Consultation Rate">
          <input type="number" min="0" step="0.01" className={inputCls} value={form.Rate} onChange={set('Rate')} />
        </Field>
        <Field label="Registration Charge">
          <input type="number" min="0" step="0.01" className={inputCls} value={form.RegCh} onChange={set('RegCh')} />
        </Field>
        <Field label="Service Charge">
          <input type="number" min="0" step="0.01" className={inputCls} value={form.svrCh} onChange={set('svrCh')} />
        </Field>
        <Field label="Srv Ch Disc">
          <input type="number" min="0" step="0.01" className={inputCls} value={form.SrvChDisc} onChange={set('SrvChDisc')} placeholder="0.00" />
        </Field>
        <Field label="Discount">
          <input type="number" min="0" step="0.01" className={inputCls} value={form.Discount} onChange={set('Discount')} />
        </Field>
        <div className="flex items-center justify-between rounded-md bg-slate-100 px-3 py-1.5">
          <span className="text-xs font-semibold text-slate-600">Total</span>
          <span className="text-sm font-bold text-slate-900">₹{totalAmount.toFixed(2)}</span>
        </div>
        <Field label="Vital: Weight (kg)">
          <input type="number" step="0.1" className={inputCls} value={form.Weight} onChange={set('Weight')} />
        </Field>
        <Field label="Vital: Height (cm)">
          <input type="number" step="0.1" className={inputCls} value={form.Hight} onChange={set('Hight')} />
        </Field>
        <Field label="Vital: BP (min)">
          <input type="number" className={inputCls} value={form.BpMin} onChange={set('BpMin')} placeholder="e.g. 80" />
        </Field>
        <Field label="Vital: BP (max)">
          <input type="number" className={inputCls} value={form.BpMax} onChange={set('BpMax')} placeholder="e.g. 120" />
        </Field>
        <Field label="Vital: Temp (°F)">
          <input type="number" step="0.1" className={inputCls} value={form.Temperatare} onChange={set('Temperatare')} />
        </Field>
        <Field label="Narration / Remarks">
          <textarea className={inputCls} rows={2} value={form.narration} onChange={set('narration')} />
        </Field>
      </Section>
        </div>
        <div className="lg:col-span-4">
          <div className="max-h-[calc(100vh-6rem)] overflow-y-auto lg:sticky lg:top-20">
      <Section title="Payment" icon={<Save className="h-4 w-4" />}>
        {/* Summary banner — mirrors the final-bill settlement panel */}
        <div className="col-span-full relative overflow-hidden rounded-xl bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-500 px-4 py-3.5 text-white shadow-md">
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="orb right-[-3rem] top-[-4rem] h-40 w-40 bg-white/20" />
            <div className="orb bottom-[-5rem] left-[30%] h-40 w-40 bg-cyan-300/30" />
          </div>
          <div className="relative">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-blue-100">
                <Wallet size={13} /> Payment Summary
              </span>
              <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-bold">
                {paymentRows.length} method{paymentRows.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="mt-2 flex items-end justify-between">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-blue-100">Total Bill Amount</div>
                <div className="text-2xl font-black tabular-nums">₹{totalAmount.toFixed(2)}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-semibold text-blue-100">Paid Now</div>
                <div className="text-sm font-black tabular-nums">₹{totalPaid.toFixed(2)}</div>
              </div>
            </div>
            {totalAmount > 0 && (
              <div className="mt-2">
                <div className="mb-1 flex items-center justify-between text-[9px] font-black uppercase tracking-wider text-blue-100">
                  <span>Collected</span>
                  <span className="tabular-nums">{Math.min(100, Math.round((totalPaid / totalAmount) * 100))}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all"
                    style={{ width: `${Math.max(2, Math.min(100, (totalPaid / totalAmount) * 100))}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mini totals */}
        <div className="col-span-full grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-center">
            <div className="text-[9px] font-black uppercase tracking-wide text-slate-500">Total Bill</div>
            <div className="mt-0.5 text-sm font-black text-slate-800 tabular-nums">₹{totalAmount.toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-emerald-50 p-2 text-center">
            <div className="text-[9px] font-black uppercase tracking-wide text-emerald-600">Paid Now</div>
            <div className="mt-0.5 text-sm font-black text-emerald-700 tabular-nums">₹{totalPaid.toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-rose-50 p-2 text-center">
            <div className="text-[9px] font-black uppercase tracking-wide text-rose-500">Due</div>
            <div className="mt-0.5 text-sm font-black text-rose-600 tabular-nums">₹{Math.max(0, totalAmount - totalPaid).toFixed(2)}</div>
          </div>
        </div>

        {totalPaid > totalAmount && (
          <div className="col-span-full flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            Overpayment of ₹{(totalPaid - totalAmount).toFixed(2)} — reduce a payment amount to save.
          </div>
        )}

        {paymentRows.map((row, idx) => (
          <div key={idx} className="col-span-full rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500">
                <IndianRupee size={12} className="text-emerald-500" /> Payment #{idx + 1}
              </span>
              <button
                type="button"
                onClick={() => removePaymentRow(idx)}
                className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-red-50 hover:text-red-600"
                title="Remove"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-end gap-2">
            <div className="w-36">
              <Field label="Type">
                <select
                  className={inputCls}
                  value={row.type}
                  onChange={(e) => updatePaymentRow(idx, { type: e.target.value })}
                >
                  <option value="0">Cash</option>
                  <option value="1">UPI / Online</option>
                  <option value="2">Bank / Card / Cheque</option>
                </select>
              </Field>
            </div>
            <div className="w-36">
              <Field label="Amount">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className={inputCls}
                  value={row.amount}
                  onChange={(e) => updatePaymentRow(idx, { amount: e.target.value })}
                />
              </Field>
            </div>
            {row.type === '1' && (
              <>
                <div className="w-40">
                  <Field label="UPI App">
                    <input className={inputCls} value={row.upiApp} onChange={(e) => updatePaymentRow(idx, { upiApp: e.target.value })} />
                  </Field>
                </div>
                <div className="w-44">
                  <Field label="UTR Number">
                    <input className={inputCls} value={row.utrNumber} onChange={(e) => updatePaymentRow(idx, { utrNumber: e.target.value })} />
                  </Field>
                </div>
              </>
            )}
            {row.type === '2' && (
              <>
                <div className="w-40">
                  <Field label="Bank Name">
                    <input className={inputCls} value={row.bankName} onChange={(e) => updatePaymentRow(idx, { bankName: e.target.value })} />
                  </Field>
                </div>
                <div className="w-44">
                  <Field label="Cheque Number">
                    <input className={inputCls} value={row.chequeNumber} onChange={(e) => updatePaymentRow(idx, { chequeNumber: e.target.value })} />
                  </Field>
                </div>
              </>
            )}
            </div>
          </div>
        ))}
        <div className="col-span-full flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addPaymentRow}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2 text-xs font-black text-white shadow-md shadow-emerald-600/25 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Payment
          </button>
          <div className="ml-auto flex items-center gap-2">
            <span className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
              Paid: <b className="tabular-nums">₹{totalPaid.toFixed(2)}</b>
            </span>
            <span className="rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-600 ring-1 ring-rose-200">
              Due: <b className="tabular-nums">₹{Math.max(0, totalAmount - totalPaid).toFixed(2)}</b>
            </span>
          </div>
        </div>
      </Section>
          </div>
        </div>
      </div>

      {/* Patient search modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-4 pt-16" onClick={() => setModalOpen(false)}>
          <div
            className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Find Patient</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>
            <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input className={inputCls} placeholder="Name" value={modalName} onChange={(e) => setModalName(e.target.value)} />
              <input className={inputCls} placeholder="Phone" value={modalPhone} onChange={(e) => setModalPhone(e.target.value)} />
            </div>
            <div className="mb-4 flex justify-end">
              <button
                type="button"
                onClick={runPatientSearch}
                disabled={searching}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Search className="h-4 w-4" /> {searching ? 'Searching...' : 'Search'}
              </button>
            </div>
            {searchResults.length > 0 ? (
              <ul className="max-h-72 space-y-2 overflow-y-auto">
                {searchResults.map((p) => (
                  <li key={p.RegistrationId}>
                    <button
                      type="button"
                      onClick={() => selectPatient(p)}
                      className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3 text-left hover:border-blue-400 hover:bg-blue-50"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{p.PatientName || 'Unknown'}</p>
                        <p className="text-xs text-slate-500">
                          {p.RegistrationNo ?? p.RegistrationId} · {p.PhoneNo || 'no phone'} · {p.Age != null ? `${p.Age} yrs` : ''} · {p.Sex || ''}
                        </p>
                      </div>
                      <span className="text-xs text-blue-600">Select</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              !searching && (
                <p className="text-center text-sm text-slate-400">No patients found. Try a different phone or name.</p>
              )
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function formatYMD(value: unknown): string {
  if (!value) return ''
  try {
    const d = new Date(value as string | number)
    if (Number.isNaN(d.getTime())) {
      const s = String(value)
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
      if (m) return `${m[1]}-${m[2]}-${m[3]}`
      return ''
    }
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  } catch {
    return ''
  }
}