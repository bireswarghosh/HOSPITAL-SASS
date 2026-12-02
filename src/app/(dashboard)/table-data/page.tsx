'use client'

import { useCallback, useEffect, useState, useMemo, useRef } from 'react'
import Link from 'next/link'
import QRCode from 'qrcode'
import { Search, PencilLine, Trash2, RefreshCw, Plus, Eye, FileText, IndianRupee, MessageCircle, FileBadge, CalendarDays, Wallet, AlertCircle, Trophy, Receipt, ChevronDown, History } from 'lucide-react'
import { swalAlert } from '@/lib/swal'
import CaseVersionDiffModal, { type AuditLogInput } from '@/components/audit/case-version-diff-modal'

const HOSPITAL_DEFAULTS = {
  hospitalName: 'LORDS HEALTH CARE (NURSING HOME)',
  address: '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur, Howrah-711 102, W.B.',
  phone: '8272904444 | HELPLINE-7003378414 | Toll Free No:-1800-309-0895',
  email: 'patientdesk@lordshealthcare.org',
  website: 'www.lordshealthcare.org',
}

const escHtml = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const cleanReceiptDate = (v: unknown): string =>
  String(v ?? '').replace(/\s*00:00:00\s*/g, '').trim()

/** Indian-numbering amount in words, mirroring the legacy receipt. */
function receiptAmountInWords(num: number): string {
  const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
  const teens = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
  if (num === 0) return 'zero only'
  const convertHundreds = (n: number): string => {
    let str = ''
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + ' hundred '
      n %= 100
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + ' '
      n %= 10
    } else if (n >= 10) {
      str += teens[n - 10] + ' '
      return str
    }
    if (n > 0) str += ones[n] + ' '
    return str
  }
  let rupees = Math.floor(num)
  const paise = Math.round((num - rupees) * 100)
  let result = ''
  if (rupees >= 10000000) {
    result += convertHundreds(Math.floor(rupees / 10000000)) + 'crore '
    rupees %= 10000000
  }
  if (rupees >= 100000) {
    result += convertHundreds(Math.floor(rupees / 100000)) + 'lakh '
    rupees %= 100000
  }
  if (rupees >= 1000) {
    result += convertHundreds(Math.floor(rupees / 1000)) + 'thousand '
    rupees %= 1000
  }
  if (rupees > 0) result += convertHundreds(rupees)
  result = result.trim()
  result += paise > 0 ? ` & ${convertHundreds(paise)}paise` : ' & zero paise'
  return `${result} only`
}


type VisitRow = {
  PVisitId: number
  RegistrationId?: string | null
  RegistrationNo?: string | null
  PVisitDate?: string | Date | null
  PatientName?: string | null
  PatientPhoneNo?: string | null
  PatientSex?: string | null
  PatientAge?: number | null
  DoctorName?: string | null
  SpecialityName?: string | null
  VisitTypeName?: string | null
  TotAmount?: number | null
  RecAmt?: number | null
  DueAmt?: number | null
  Rate?: number | null
  RegCh?: number | null
  ServiceCh?: number | null
  CancelYN?: number | null
}

type Paging = { page: number; limit: number; total: number; totalPages: number }

const inputCls =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'
const todayStr = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function fmtDate(value: unknown): string {
  if (!value) return ''
  try {
    const d = new Date(value as string | number)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
  } catch {
    return ''
  }
}

/** Collapsible card mirroring the visit_entry edit sections. */
function ModalSection({ title, icon, children, defaultOpen = true }: { title: string; icon: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean }) {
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
      {open && <div className="p-4">{children}</div>}
    </section>
  )
}

/** Overpayment shows as positive excess (+₹10.00), never as negative due. */
function fmtDue(value: unknown): string {
  const v = Number(value) || 0
  return v < 0 ? `+₹${Math.abs(v).toFixed(2)}` : `₹${v.toFixed(2)}`
}

const PAY_METHOD_LABELS: Record<string, string> = {
  '0': 'Cash',
  '1': 'Cheque',
  '2': 'Card',
  '3': 'UPI',
  '4': 'Online',
}

type PayMethod = { label: string; amount: number }

function parsePayMethods(v: unknown): PayMethod[] {
  let arr: unknown = v
  if (typeof v === 'string') {
    try {
      arr = JSON.parse(v)
    } catch {
      return []
    }
  }
  if (!Array.isArray(arr)) return []
  return arr.map((m) => {
    const o = (m ?? {}) as Record<string, unknown>
    const raw = o.type ?? o.Method ?? o.method ?? 'Cash'
    return {
      label: PAY_METHOD_LABELS[String(raw)] ?? String(raw),
      amount: Number(o.amount ?? o.Amount ?? 0) || 0,
    }
  })
}

const AVATAR_GRADIENTS = [
  'from-indigo-500 to-cyan-500',
  'from-emerald-500 to-teal-500',
  'from-violet-500 to-purple-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
  'from-sky-500 to-blue-500',
]

function initialsOf(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function avatarGradient(name?: string | null): string {
  const s = (name ?? '').trim()
  let h = 0
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length]
}

export default function VisitListPage() {
  const [rows, setRows] = useState<VisitRow[]>([])
  const [paging, setPaging] = useState<Paging>({ page: 1, limit: 10, total: 0, totalPages: 0 })
  const [loading, setLoading] = useState(true)
  // Filters persist across visits until the user presses Clear. They restore
  // after mount (never during SSR) so server and client render identically.
  const [search, setSearch] = useState('')
  const [fromDate, setFromDate] = useState(todayStr())
  const [toDate, setToDate] = useState(todayStr())
  const [doctorFilter, setDoctorFilter] = useState('')
  const [doctors, setDoctors] = useState<{ DoctorId: number; Doctor: string }[]>([])
  const [error, setError] = useState('')
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const [viewRow, setViewRow] = useState<VisitRow & { raw?: Record<string, unknown> } | null>(null)
  const [auditLog, setAuditLog] = useState<AuditLogInput | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [searchPhone, setSearchPhone] = useState('')
  const [searchRegId, setSearchRegId] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      const raw = localStorage.getItem('table-data-filters:v1')
      const j = raw ? JSON.parse(raw) : null
      if (j && typeof j === 'object') {
        if (typeof j.search === 'string') setSearch(j.search)
        if (typeof j.searchPhone === 'string') setSearchPhone(j.searchPhone)
        if (typeof j.searchRegId === 'string') setSearchRegId(j.searchRegId)
        if (typeof j.fromDate === 'string') setFromDate(j.fromDate)
        if (typeof j.toDate === 'string') setToDate(j.toDate)
        if (typeof j.doctorFilter === 'string') setDoctorFilter(j.doctorFilter)
      }
    } catch {}
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    try {
      localStorage.setItem('table-data-filters:v1', JSON.stringify({ search, searchPhone, searchRegId, fromDate, toDate, doctorFilter }))
    } catch {}
  }, [ready, search, searchPhone, searchRegId, fromDate, toDate, doctorFilter])

  const filtersActive =
    search.trim() !== '' || searchPhone.trim() !== '' || searchRegId.trim() !== '' ||
    doctorFilter !== '' || fromDate !== todayStr() || toDate !== todayStr()

  useEffect(() => {
    fetch('/api/doctors')
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.data)) setDoctors(d.data)
      })
      .catch(() => {})
  }, [])

  const load = useCallback(
    async (page = 1, opts?: { resetPage?: boolean }) => {
      setLoading(true)
      setError('')
      const qs = new URLSearchParams({
        page: String(opts?.resetPage ? 1 : page),
        limit: String(paging.limit),
      })
      if (search.trim()) qs.set('search', search.trim())
      if (fromDate) qs.set('fromDate', fromDate)
      if (toDate) qs.set('toDate', toDate)
      if (doctorFilter) qs.set('doctorId', doctorFilter)
      try {
        const res = await fetch(`/api/patient-visits?${qs.toString()}`).then((r) => r.json())
        if (!res.success) {
          setError(res.message || 'Failed to load visits')
          return
        }
        setRows(res.data ?? [])
        setPaging((p) => ({
          ...p,
          total: res.pagination?.total ?? 0,
          totalPages: res.pagination?.totalPages ?? 0,
          page: res.pagination?.page ?? 1,
        }))
      } catch {
        setError('Network error while loading visits')
      } finally {
        setLoading(false)
      }
    },
    [paging.limit, search, fromDate, toDate, doctorFilter]
  )

  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => load(1), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  const handleDelete = async (id: number) => {
    setConfirmId(null)
    try {
      const res = await fetch(`/api/patient-visits/${id}`, { method: 'DELETE' }).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Failed to delete visit')
        return
      }
      load(paging.page)
    } catch {
      setError('Network error while deleting')
    }
  }

  const handleView = async (id: number) => {
    try {
      const res = await fetch(`/api/patient-visits/${id}`).then((r) => r.json())
      if (!res.success) { setError(res.message || 'Failed to load visit'); return }
      await ensureMasterMaps()
      setViewRow(res.data)
    } catch { setError('Network error while loading visit') }
  }

  /**
   * Opens the full lifecycle / field-variance audit for one visit.
   *
   * The table row is enough to identify the record; the modal fetches the
   * complete audit chain itself. We also hydrate it with the full visit
   * payload so the single-version snapshot shows every stored field rather
   * than only the columns this table shows.
   */
  const openAudit = async (row: VisitRow) => {
    const base: AuditLogInput = {
      id: row.PVisitId,
      patientId: String(row.RegistrationId || row.PatientName || row.PVisitId),
      patientName: row.PatientName ?? null,
      username: 'Staff',
      action: 'visit',
      createdAt: row.PVisitDate ? String(row.PVisitDate) : null,
      fieldChanges: row,
      details: `OPD Visit for ${row.PatientName ?? 'Patient'} (Reg: ${row.RegistrationId ?? 'N/A'})`,
    }
    setAuditLog(base)
    try {
      const res = await fetch(`/api/patient-visits/${row.PVisitId}`, { cache: 'no-store' }).then((r) => r.json())
      if (res?.success && res.data) {
        setAuditLog((prev) =>
          prev && String(prev.id) === String(base.id) ? { ...prev, fieldChanges: res.data } : prev
        )
      }
    } catch {
      // The row snapshot is enough if this lookup fails.
    }
  }

  const masterCache = useRef<{ cashless: Record<string, string> | null; company: Record<string, string> | null }>({
    cashless: null,
    company: null,
  })

  const ensureMasterMaps = async () => {
    const jobs: Promise<void>[] = []
    if (!masterCache.current.cashless) {
      jobs.push(
        fetch('/api/cashless')
          .then((r) => r.json())
          .then((j) => {
            if (j.success && Array.isArray(j.data)) {
              const m: Record<string, string> = {}
              for (const c of j.data) m[String(c.CashlessId)] = String(c.Cashless ?? '')
              masterCache.current.cashless = m
            }
          })
          .catch(() => {})
      )
    }
    if (!masterCache.current.company) {
      jobs.push(
        fetch('/api/companies')
          .then((r) => r.json())
          .then((j) => {
            if (j.success && Array.isArray(j.data)) {
              const m: Record<string, string> = {}
              for (const c of j.data) m[String(c.PartyId ?? c.DescId)] = String(c.PartyName ?? c.Desc ?? '')
              masterCache.current.company = m
            }
          })
          .catch(() => {})
      )
    }
    await Promise.all(jobs)
  }

  const handleClear = () => {
    setSearch(''); setSearchPhone(''); setSearchRegId(''); setFromDate(todayStr()); setToDate(todayStr()); setDoctorFilter('')
    try { localStorage.removeItem('table-data-filters:v1') } catch {}
    setTimeout(() => load(1, { resetPage: true }), 0)
  }

  const openReceipt = async (row: VisitRow) => {
    try {
      setActionLoading(true)
      const [visitRes, settingsRes, meRes] = await Promise.all([
        fetch(`/api/patient-visits/${row.PVisitId}`).then((r) => r.json()),
        fetch('/api/hospital-settings').then((r) => r.json()).catch(() => null),
        fetch('/api/auth/me').then((r) => r.json()).catch(() => null),
      ])
      if (!visitRes.success) throw new Error(visitRes.message)
      const d = visitRes.data as Record<string, unknown>
      const patient = {
        RegistrationId: row.RegistrationId ?? '',
        RegDate: (d.RegDate as string | null) ?? null,
        RegTime: (d.RegTime as string | null) ?? null,
        PatientName: row.PatientName ?? (d.PatientName as string | null) ?? '',
        Add1: (d.Add1 as string | null) ?? '',
        DoctorName: row.DoctorName ?? (d.DoctorName as string | null) ?? '',
        Age: row.PatientAge ?? (d.Age as number | null) ?? null,
        Sex: row.PatientSex ?? (d.Sex as string | null) ?? null,
        PhoneNo: row.PatientPhoneNo ?? (d.PhoneNo as string | null) ?? null,
        SpecialityName: row.SpecialityName ?? (d.SpecialityName as string | null) ?? null,
      }

      const hospitalName = (settingsRes?.data?.hospitalName as string | undefined) || HOSPITAL_DEFAULTS.hospitalName
      const address = (settingsRes?.data?.address as string | undefined) || HOSPITAL_DEFAULTS.address
      const phone = (settingsRes?.data?.phone as string | undefined) || HOSPITAL_DEFAULTS.phone
      const email = (settingsRes?.data?.email as string | undefined) || HOSPITAL_DEFAULTS.email
      const website = (settingsRes?.data?.website as string | undefined) || HOSPITAL_DEFAULTS.website
      const logoTimestamp = (settingsRes?.data?.logoTimestamp as number | undefined) || Date.now()
      const printedBy =
        (meRes?.user?.userName as string | undefined) ||
        (meRes?.user?.UserName as string | undefined) ||
        (meRes?.user?.username as string | undefined) ||
        (meRes?.user?.email as string | undefined) ||
        'System'

      const regCh = Number(d.RegCh || 0)
      const svrCh = Number(d.ServiceCh || 0)
      const rate = Number(d.Rate || 0)
      const profDiscPer = Number(d.discp || 0)
      const totalDiscount = Number(d.Discount || 0) + Number(d.SrvChDisc || 0)
      const totalPaid = Number(d.RecAmt || 0)
      const items: { desc: string; amt: number }[] = []
      if (regCh > 0) items.push({ desc: 'Registration Charge', amt: regCh })
      if (svrCh > 0) items.push({ desc: 'Registration Fee', amt: svrCh })
      if (rate > 0) items.push({ desc: 'Consultation - Professional Charge', amt: rate })
      if (totalDiscount > 0) items.push({ desc: `Less Discount${profDiscPer > 0 ? ` (${profDiscPer}%)` : ''}`, amt: -totalDiscount })

      let qrDataUrl = ''
      try {
        qrDataUrl = await QRCode.toDataURL(`S-${patient.RegistrationId}`, { width: 100, margin: 1 })
      } catch {
        qrDataUrl = ''
      }

      const amountInWords = receiptAmountInWords(totalPaid)
      const printDateTime = new Date().toLocaleString('en-IN')
      const logoUrl = `${window.location.origin}/assets/lords.png?t=${logoTimestamp}`
      const prow = (label: string, value: string) =>
        `<div class="patient-row"><span class="patient-label">${label}</span>: <span class="patient-value">${escHtml(value)}</span></div>`
      const ROWS_PER_PAGE = 7
      const pageCount = Math.max(1, Math.ceil(items.length / ROWS_PER_PAGE))
      const tableHead = `<thead><tr><th style="width:50px;text-align:center;">Sl No</th><th>Particulars / Description</th><th style="text-align:right;width:120px;">Amount (Rs.)</th></tr></thead>`
      const pageHtml = (page: number) => {
        const chunk = items.slice(page * ROWS_PER_PAGE, page * ROWS_PER_PAGE + ROWS_PER_PAGE)
        const filler = Array.from(
          { length: ROWS_PER_PAGE - chunk.length },
          () => '<tr><td style="text-align:center;">&nbsp;</td><td>&nbsp;</td><td style="text-align:right;">&nbsp;</td></tr>'
        ).join('')
        const isLast = page === pageCount - 1
        const head = page === 0
          ? `<div class="top-header-row">
      <div class="top-favicon"><img src="${logoUrl}" alt="Logo"/></div>
      <div class="header">
        <div class="hospital-name">${escHtml(hospitalName)}</div>
        ${hospitalName.toUpperCase().includes('LORDS') ? '<div class="hospital-name" style="font-size:9px;">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>' : ''}
        <div class="address">${escHtml(address).replace(/\n/g, '<br/>')}</div>
        <div class="contact-info">Email: ${escHtml(email)} | Website: ${escHtml(website)}<br/>Phone: ${escHtml(phone)}</div>
      </div>
      <div class="qr-code">${qrDataUrl ? `<img src="${qrDataUrl}" style="width:60px;height:60px;" alt="QR"/>` : ''}</div>
    </div>
    <hr/><div class="title">BILL</div>
    <div class="patient-block"><div class="patient-col">
      ${prow('Registration ID', `S-${patient.RegistrationId}`)}
      ${prow('Registration Date', cleanReceiptDate(patient.RegDate))}
      ${prow('Booking Time', patient.RegTime || '08:20 AM')}
      ${prow('Patient Name', patient.PatientName)}
      ${prow('Address', patient.Add1 || 'HOWRAH')}
      ${prow('Consultant', `Dr. ${patient.DoctorName || 'ABHRA MUKHOPADHYAY'}`)}
    </div><div class="patient-col">
      ${prow('Visit ID', `V-${row.PVisitId}`)}
      ${prow('Visit Date', cleanReceiptDate(patient.RegDate))}
      ${prow('Visit Time', patient.RegTime || '8:20:00 AM')}
      ${prow('Age / Sex', `${patient.Age ?? '57'} Y / ${patient.Sex || 'Female'}`)}
      ${prow('Phone No.', patient.PhoneNo || 'N/A')}
      ${prow('Department', patient.SpecialityName || 'GENERAL MEDICINE')}
    </div></div>`
          : `<div class="cont-head"><span>${escHtml(hospitalName)}</span><span>Money Receipt - S-${escHtml(patient.RegistrationId)} · Page ${page + 1} of ${pageCount}</span></div>`
        const foot = isLast
          ? `<tfoot><tr style="font-weight:bold;background:#f0f0f0;"><td></td><td style="text-align:right;">TOTAL AMOUNT PAID :</td><td style="text-align:right;">Rs. ${totalPaid.toFixed(2)}</td></tr>
    <tr><td colspan="3" style="font-style:italic;">Amount in words: Rupees ${escHtml(amountInWords)}</td></tr></tfoot>`
          : `<tfoot><tr><td colspan="3" style="font-style:italic;color:#666;">Continued on next page…</td></tr></tfoot>`
        const tail = isLast
          ? `<div class="footer"><span>Printed By: ${escHtml(printedBy)}</span><span>Print Date & Time: ${escHtml(printDateTime)}</span></div>`
          : ''
        return `<div class="page">${head}
    <table>${tableHead}
    <tbody>${chunk.map((item, idx) => `<tr><td style="text-align:center;">${page * ROWS_PER_PAGE + idx + 1}</td><td>${escHtml(item.desc)}</td><td style="text-align:right;">${item.amt.toFixed(2)}</td></tr>`).join('')}${filler}</tbody>
    ${foot}</table>${tail}</div>`
      }
      const html = `<!DOCTYPE html><html><head><title>Money Receipt - S-${escHtml(patient.RegistrationId)}</title><style>
    @page { size: A5 landscape; margin: 0.4in; }
    body { font-family: Arial, sans-serif; font-size: 12px; font-weight: 700; margin: 0; padding: 0; width: 100%; }
    .bill-container { width: 100%; display: flex; flex-direction: column; }
    .page { page-break-after: always; }
    .page:last-child { page-break-after: auto; }
    .top-header-row { display: flex; justify-content: space-between; align-items: center; }
    .top-favicon img { width: 60px; height: auto; }
    .header { text-align: center; flex-grow: 1; }
    .hospital-name { font-size: 13px; font-weight: bold; margin: 2px 0; }
    .address, .contact-info { font-size: 8.5px; font-weight: bold; line-height: 1.2; }
    .title { text-align: center; font-weight: bold; font-size: 13px; margin: 4px 0; }
    .cont-head { display: flex; justify-content: space-between; align-items: center; font-size: 11px; font-weight: bold; border-bottom: 1px solid #000; padding-bottom: 4px; margin-bottom: 4px; }
    .patient-block { margin-top: 4px; display: flex; justify-content: space-between; gap: 10px; border: 1px solid #000; padding: 6px; background: #fafafa; }
    .patient-col { width: 48%; font-size: 11.5px; }
    .patient-row { display: flex; margin-bottom: 4px; }
    .patient-label { font-weight: bold; width: 130px; display: inline-block; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td { border: 1px solid #333; padding: 5px 6px; font-size: 11.5px; }
    th { background: #f0f0f0; font-weight: bold; }
    tr { page-break-inside: avoid; }
    .footer { display: flex; justify-content: space-between; font-size: 10px; font-weight: normal; margin-top: 15px; color: #666; }
    hr { margin: 2px 0; border: 0.5px solid #000; }
  </style></head><body><div class="bill-container">
    ${Array.from({ length: pageCount }, (_, p) => pageHtml(p)).join('')}
  </div><script>window.onload=()=>window.print()</script></body></html>`
      const w = window.open('', '_blank'); if (!w) throw new Error('Popup blocked'); w.document.write(html); w.document.close()
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to generate receipt') } finally { setActionLoading(false) }
  }

  const openDrPress = async (row: VisitRow) => {
    try {
      setActionLoading(true)
      const res = await fetch(`/api/patient-visits/${row.PVisitId}`).then((r) => r.json())
      if (!res.success) throw new Error(res.message)
      const d = res.data as Record<string, unknown>
      const p = (d.patient as Record<string, unknown> | null) ?? {}
      const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v))

      const registrationNo = `S-${row.RegistrationId ?? ''}`
      const visitDate = String(d.RegistrationDate ?? '').split('T')[0]
      const patientName = str(d.PatientName ?? row.PatientName)
      const age1 = str(d.Age ?? row.PatientAge ?? '')
      const ageY = str(d.AgeType ?? 'Y')
      const age2 = str(d.AgeD ?? '')
      const ageM = str(d.AgeTypeD ?? 'M')
      const age3 = str(d.AgeN ?? '')
      const ageD = str(d.AgeTypeN ?? 'D')
      const sex = str(d.Sex ?? row.PatientSex)
      const address = [d.PatientAdd1 ?? p.Add1, d.PatientAdd2 ?? p.Add2, d.PatientAdd3 ?? p.Add3]
        .map((x) => str(x).trim()).filter(Boolean).join(', ')
      const phone = str(d.PhoneNo ?? row.PatientPhoneNo)
      const regTimeRaw = str(d.RegistrationTime)
      let visitTime = ''
      {
        const parts = regTimeRaw.split(':')
        const h = Number(parts[0])
        if (regTimeRaw && parts.length >= 2 && Number.isFinite(h)) {
          visitTime = h > 12 ? `${h - 12}:${parts[1]} PM` : `${regTimeRaw} AM`
        }
      }
      const consultant = str(d.DoctorName ?? row.DoctorName)
      const department = str(d.SpecialityName ?? row.SpecialityName)
      let doctorRegNo = ''
      let qualification = ''
      if (d.DoctorId !== null && d.DoctorId !== undefined && String(d.DoctorId) !== '') {
        try {
          const dr = await fetch(`/api/doctors/${d.DoctorId}`).then((r) => r.json())
          if (dr.success && dr.data) {
            doctorRegNo = str(dr.data.RegistrationNo)
            qualification = str(dr.data.Qualification)
          }
        } catch {}
      }
      const bpMin = str(d.BpMin ?? d.bpmin)
      const bpMax = str(d.BpMax ?? d.bpmax)
      const vitals = {
        bp: bpMin || bpMax ? `${bpMin}/${bpMax}` : '',
        temp: str(d.Temperatare),
        height: str(d.Hight ?? d.Height),
        weight: str(d.Weight),
      }
      const settingsRes = await fetch('/api/hospital-settings').then((r) => r.json()).catch(() => null)
      const hospitalName = (settingsRes?.data?.hospitalName as string | undefined) || HOSPITAL_DEFAULTS.hospitalName
      const addressH = (settingsRes?.data?.address as string | undefined) || HOSPITAL_DEFAULTS.address
      const phoneH = (settingsRes?.data?.phone as string | undefined) || HOSPITAL_DEFAULTS.phone
      const emailH = (settingsRes?.data?.email as string | undefined) || HOSPITAL_DEFAULTS.email
      const websiteH = (settingsRes?.data?.website as string | undefined) || HOSPITAL_DEFAULTS.website
      const logoTimestamp = (settingsRes?.data?.logoTimestamp as number | undefined) || Date.now()

      let qrDataUrl = ''
      try {
        qrDataUrl = await QRCode.toDataURL(registrationNo, { width: 80, margin: 1 })
      } catch {
        qrDataUrl = ''
      }

      const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Prescription - ${escHtml(registrationNo)}</title><style>
          body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 20px; color: #000; font-size: 12px; }
          .header { text-align: center; margin-bottom: 12px; }
          .hospital-name { font-size: 15px; font-weight: 800; margin: 0; letter-spacing: 1px; }
          .address { font-size: 11px; font-weight: 700; margin: 2px 0; }
          .contact-info { font-size: 12px; margin-top: 2px; font-weight: bold; }
          .details-box { border: 2px solid #000; width: 100%; margin-bottom: 10px; }
          .details-box td { padding: 3px; font-weight: 700; }
          .label { font-weight: bold; display: inline-block; min-width: 90px; }
          .vitals-container { padding: 2px 0; margin-bottom: 20px; font-size: 12px; font-weight: 700; }
          .vital-item { margin-bottom: 6px; font-weight: 700; }
          .vital-item span { font-weight: 700; margin-left: 2px; }
          .prescription-title { text-align: center; font-weight: bold; color: red; font-size: 18px; text-decoration: underline; margin: 10px 0 20px 0; }
          .rx-area { min-height: 400px; width: 100%; }
          .footer { margin-top: 1px; text-align: right; padding-right: 20px; }
          .doc-name { font-weight: bold; font-size: 14px; margin-bottom: 2px; }
          .doc-qual { font-size: 11px; }
          .header-table { width: 100%; border-collapse: collapse; border: none; margin-bottom: 10px; }
          .header-table td { border: none; vertical-align: middle; }
          .logo-col { width: 80px; text-align: left; }
          .logo-col img { width: 80px; height: auto; display: block; }
          .barcode-col { width: 120px; text-align: right; }
          .barcode-col img { display: inline-block; width: 80px; height: 80px; }
          .info-col { text-align: center; padding: 0 10px; }
          @media print { body { margin: 0; padding: 10px; -webkit-print-color-adjust: exact; print-color-adjust: exact; } @page { size: A4 portrait; } }
        </style></head><body>
        <table class="header-table"><tr>
          <td class="logo-col"><img src="${window.location.origin}/assets/lords.png?t=${logoTimestamp}" alt="Logo"/></td>
          <td class="info-col">
            <div class="hospital-name">${escHtml(hospitalName)}</div>
            ${hospitalName.toUpperCase().includes('LORDS') ? '<div class="hospital-name">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>' : ''}
            <div class="address">${escHtml(addressH).replace(/\n/g, '<br/>')}</div>
            <div class="contact-info">Email: ${escHtml(emailH)} | Website: ${escHtml(websiteH)}<br/>Phone: ${escHtml(phoneH)}</div>
          </td>
          <td class="barcode-col">${qrDataUrl ? `<img src="${qrDataUrl}" alt="QR"/>` : ''}</td>
        </tr></table>
        <table class="details-box">
          <tr><td width="25%"><span class="label">Registration No</span></td><td width="25%">${escHtml(registrationNo)}</td><td width="25%"><span class="label">Visit Date</span></td><td width="25%">${escHtml(visitDate)}</td></tr>
          <tr><td><span class="label">Patient Name</span></td><td>${escHtml(patientName)}</td><td><span class="label">Visit Time</span></td><td>${escHtml(visitTime)}</td></tr>
          <tr><td><span class="label">Age</span></td><td><span>${escHtml(age1)}${escHtml(ageY)}-${escHtml(age2)}${escHtml(ageM)}-${escHtml(age3)}${escHtml(ageD)}</span></td><td><span class="label">Sex</span></td><td>${escHtml(sex)}</td></tr>
          <tr><td><span class="label">Phone No.</span></td><td>${escHtml(phone)}</td><td><span class="label">Doctor Reg. No.</span></td><td>${escHtml(doctorRegNo)}</td></tr>
          <tr><td><span class="label">Address</span></td><td colspan="3">${escHtml(address)}</td></tr>
          <tr><td><span class="label">CONSULTANT</span></td><td>${escHtml(consultant)}</td><td><span class="label">Department</span></td><td>${escHtml(department)}</td></tr>
          <tr><td><span class="label">Qualification</span></td><td colspan="3">${escHtml(qualification)}</td></tr>
        </table>
        <div class="prescription-title">PRESCRIPTION</div>
        <div style="font-weight:bold; margin-bottom:8px; font-size: 15px;">Vitals</div>
        <div class="vitals-container">
           <div class="vital-item">PR: <span></span></div>
           <div class="vital-item">RR: <span></span></div>
           <div class="vital-item">BP: <span>${escHtml(vitals.bp)}</span></div>
           <div class="vital-item">Temp: <span>${escHtml(vitals.temp)}</span></div>
           <div class="vital-item">Height: <span>${escHtml(vitals.height)}</span></div>
           <div class="vital-item">Weight: <span>${escHtml(vitals.weight)}</span></div>
           <div class="vital-item">BMI: <span></span></div>
           <div class="vital-item">Nutritional Status: <span>Obese / Normal / Malnourished</span></div>
           <div class="vital-item">Drug Allergies: <span>Yes / No</span></div>
        </div>
        <div class="rx-area"></div>
        <div class="footer"><div class="doc-name">${escHtml(consultant)}</div><div class="doc-qual">${escHtml(qualification)}</div></div>
        <script>setTimeout(() => { window.print(); setTimeout(() => window.close(), 100); }, 500);</script>
      </body></html>`
      const w = window.open('', '_blank'); if (!w) throw new Error('Popup blocked'); w.document.write(html); w.document.close()
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to generate prescription') } finally { setActionLoading(false) }
  }

  const sendWhatsApp = async (row: VisitRow, kind: 'receipt' | 'admission') => {
    setError(''); setActionLoading(true)
    try {
      const phone = String(row.PatientPhoneNo || '').replace(/[+\s-]/g, '')
      if (!phone) throw new Error('No phone number')
      swalAlert(`${kind === 'receipt' ? 'Receipt' : 'Admission confirmation'} WhatsApp to ${phone} — configure /api/whatsapp-new/send to enable delivery. Preview: ${row.PatientName} S-${row.RegistrationId} Dr. ${row.DoctorName}`)
    } catch (e) { setError(e instanceof Error ? e.message : 'WhatsApp failed') } finally { setActionLoading(false) }
  }

  const stats = useMemo(() => {
    const totalPaid = rows.reduce((s, r) => s + (Number(r.RecAmt) || 0), 0)
    const totalDue = rows.reduce((s, r) => s + (Number(r.DueAmt) || 0), 0)
    const totalAmount = rows.reduce((s, r) => s + (Number(r.TotAmount) || 0), 0)
    const paidCount = rows.filter((r) => Number(r.RecAmt) > 0).length
    const byDoctor: Record<string, number> = {}
    for (const r of rows) {
      const name = (r.DoctorName || 'Unknown').trim() || 'Unknown'
      byDoctor[name] = (byDoctor[name] || 0) + 1
    }
    let topDoctor = '—'; let topCount = 0
    for (const [name, cnt] of Object.entries(byDoctor)) { if (cnt > topCount) { topDoctor = name; topCount = cnt } }
    return { totalPaid, totalDue, totalAmount, paidCount, visitCount: rows.length, topDoctor, topCount }
  }, [rows])

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-3xl bg-[#0b1026] px-6 py-6 text-white shadow-xl shadow-indigo-950/30 sm:px-8">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-indigo-500/30" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-cyan-500/25" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-cyan-400 shadow-lg shadow-indigo-500/40">
              <CalendarDays className="h-7 w-7" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.28em] text-cyan-300">Outdoor · OPD</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-[28px]">
                OPD Visit{' '}
                <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-indigo-300 bg-clip-text text-transparent">
                  List
                </span>
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-slate-300">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-bold text-white ring-1 ring-white/15">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />{paging.total} visits
                </span>
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <CalendarDays className="h-3.5 w-3.5 text-cyan-300" />
                  {fromDate === toDate ? fmtDate(fromDate) : `${fmtDate(fromDate)} → ${fmtDate(toDate)}`}
                </span>
                {ready && filtersActive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-xs font-bold text-amber-200 ring-1 ring-amber-300/30">
                    Custom filters · remembered
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-stretch gap-2">
            <span className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow">
                <Wallet className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-lg leading-none font-black tabular-nums text-white">{stats.paidCount}</span>
                <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">Payments</span>
              </span>
              <span className="ml-1 block text-right">
                <span className="block text-[10px] font-black tracking-[0.14em] text-emerald-300 uppercase">Collected</span>
                <span className="mt-0.5 block text-sm font-black tabular-nums text-emerald-200">₹{stats.totalPaid.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </span>
            </span>
            <span className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow">
                <AlertCircle className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-lg leading-none font-black tabular-nums text-white">₹{stats.totalDue.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}</span>
                <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">Total Due</span>
              </span>
            </span>
            <span className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-500 text-white shadow">
                <Trophy className="h-4 w-4" />
              </span>
              <span className="min-w-0 max-w-[160px]">
                <span className="block truncate text-sm leading-none font-black text-white" title={stats.topDoctor}>{stats.topDoctor}</span>
                <span className="mt-1 block text-[10px] font-black tracking-[0.14em] text-slate-300 uppercase">{stats.topCount ? `${stats.topCount} bookings` : 'Top Doctor'}</span>
              </span>
            </span>
            <Link
              href="/visit_entry"
              className="inline-flex items-center gap-2 self-center rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-indigo-700 shadow-lg shadow-black/30 transition-all hover:bg-cyan-50 active:scale-[0.97]"
            >
              <Plus className="h-4 w-4" /> New Visit Entry
            </Link>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50/50 p-4 shadow-sm">
        <span className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-black uppercase tracking-wider text-white">
          <Search className="h-3.5 w-3.5" /> Filters
          <span className={`h-1.5 w-1.5 rounded-full ${ready && filtersActive ? 'bg-amber-400' : 'bg-emerald-400'}`} title={ready && filtersActive ? 'Custom filters — remembered until you press Clear' : 'Default filters'} />
        </span>
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className={`${inputCls} w-full pl-9`}
            placeholder="Search name/phone/reg no."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load(1, { resetPage: true })}
          />
        </div>
        <input type="text" className={`${inputCls} w-[140px]`} placeholder="Phone" value={searchPhone} onChange={(e) => setSearchPhone(e.target.value)} />
        <input type="text" className={`${inputCls} w-[140px]`} placeholder="Reg ID" value={searchRegId} onChange={(e) => setSearchRegId(e.target.value)} />
        <input type="date" className={inputCls} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        <span className="text-xs text-slate-400">to</span>
        <input type="date" className={inputCls} value={toDate} onChange={(e) => setToDate(e.target.value)} />
        <select className={inputCls} value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)}>
          <option value="">All Doctors</option>
          {doctors.map((d) => (
            <option key={d.DoctorId} value={String(d.DoctorId)}>
              {d.Doctor}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => { if (searchPhone) setSearch(searchPhone); if (searchRegId) setSearch(searchRegId); load(1, { resetPage: true }) }}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
        >
          <RefreshCw className="h-4 w-4" /> Search
        </button>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          Clear
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-gradient-to-r from-slate-50 via-slate-50 to-indigo-50/20 text-xs uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 text-left">Actions</th>
              <th className="px-4 py-3">Registration</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Doctor</th>
              <th className="px-4 py-3">Visit Type</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3 text-right">Due</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold"><RefreshCw className="h-4 w-4 animate-spin" /> Loading visits...</span>
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                  No visits found for this filter.
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const due = Number(r.DueAmt) || 0
                const paid = Number(r.RecAmt) || 0
                const cancelled = Number(r.CancelYN) === 1
                return (
                <tr key={r.PVisitId} className={`border-b border-slate-100 last:border-0 odd:bg-slate-50/50 transition-colors hover:bg-indigo-50/40 ${cancelled ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-3">
                    <div className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
                      <button type="button" title="View" onClick={() => handleView(r.PVisitId)} className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-all hover:bg-sky-500 hover:text-white hover:shadow-md hover:shadow-sky-500/30 active:scale-95"><Eye className="h-4 w-4" /></button>
                      <Link href={`/visit_entry/edit/${r.PVisitId}`} title="Edit" className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-all hover:bg-blue-500 hover:text-white hover:shadow-md hover:shadow-blue-500/30 active:scale-95"><PencilLine className="h-4 w-4" /></Link>
                      <button type="button" title="Version Control & Full Lifecycle Audit" onClick={() => openAudit(r)} className="flex h-8 w-8 items-center justify-center rounded-full text-amber-600 transition-all hover:bg-amber-500 hover:text-white hover:shadow-md hover:shadow-amber-500/30 active:scale-95"><History className="h-4 w-4" /></button>
                      <button type="button" title="Money Receipt" onClick={() => openReceipt(r)} disabled={actionLoading} className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-all hover:bg-emerald-500 hover:text-white hover:shadow-md hover:shadow-emerald-500/30 active:scale-95 disabled:opacity-40"><IndianRupee className="h-4 w-4" /></button>
                      <button type="button" title="Send Receipt WhatsApp" onClick={() => sendWhatsApp(r, 'receipt')} disabled={actionLoading} className="flex h-8 w-8 items-center justify-center rounded-full text-emerald-500 transition-all hover:bg-emerald-500 hover:text-white hover:shadow-md hover:shadow-emerald-500/30 active:scale-95 disabled:opacity-40"><MessageCircle className="h-4 w-4" /></button>
                      <button type="button" title="Dr Press (Prescription)" onClick={() => openDrPress(r)} disabled={actionLoading} className="flex h-8 w-8 items-center justify-center rounded-full text-amber-600 transition-all hover:bg-amber-500 hover:text-white hover:shadow-md hover:shadow-amber-500/30 active:scale-95 disabled:opacity-40"><FileBadge className="h-4 w-4" /></button>
                      <button type="button" title="Admission WhatsApp" onClick={() => sendWhatsApp(r, 'admission')} disabled={actionLoading} className="flex h-8 w-8 items-center justify-center rounded-full text-green-600 transition-all hover:bg-green-500 hover:text-white hover:shadow-md hover:shadow-green-500/30 active:scale-95 disabled:opacity-40"><FileText className="h-4 w-4" /></button>
                      <span className="mx-0.5 h-5 w-px bg-slate-200" aria-hidden />
                      <button type="button" title="Delete" onClick={() => setConfirmId(r.PVisitId)} className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition-all hover:bg-rose-500 hover:text-white hover:shadow-md hover:shadow-rose-500/30 active:scale-95"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex shrink-0 flex-col items-center gap-0.5 rounded-md border border-slate-200 bg-white px-1.5 py-1 shadow-sm" title={r.RegistrationNo ?? r.RegistrationId ?? ''}>
                        <img
                          src={`https://barcodeapi.org/api/128/${encodeURIComponent(String('S-' + (r.RegistrationId || '')))}`}
                          alt="Barcode"
                          className="h-7 w-20 object-contain"
                          loading="lazy"
                        />
                        <span className="font-mono text-[7px] font-bold tracking-widest text-slate-600">S-{String(r.RegistrationId || '')}</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-[11px] font-black text-white shadow ${avatarGradient(r.PatientName)}`}>
                        {initialsOf(r.PatientName)}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 truncate font-medium text-slate-900">
                          {r.PatientName ?? '-'}
                          {cancelled && (
                            <span className="rounded-full bg-slate-200 px-1.5 py-px text-[9px] font-black uppercase tracking-wide text-slate-500">
                              Cancelled
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-slate-400">
                          {r.PatientPhoneNo || 'no phone'} {r.PatientSex ? `· ${r.PatientSex}` : ''}
                        </span>
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.SpecialityName ?? '-'}</td>
                  <td className="px-4 py-3 text-slate-600">{r.DoctorName ?? '-'}</td>
                  <td className="px-4 py-3 text-slate-600">{r.VisitTypeName ?? '-'}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">{fmtDate(r.PVisitDate)}</td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-block rounded-lg bg-slate-100 px-2 py-0.5 font-semibold tabular-nums text-slate-800 ring-1 ring-inset ring-slate-200">
                      ₹{(Number(r.TotAmount) || 0).toFixed(2)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-block rounded-lg bg-emerald-50 px-2 py-0.5 font-semibold tabular-nums text-emerald-700 ring-1 ring-inset ring-emerald-200">
                      ₹{paid.toFixed(2)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {due > 0 ? (
                      <span className="inline-block rounded-lg bg-rose-50 px-2 py-0.5 font-semibold tabular-nums text-rose-700 ring-1 ring-inset ring-rose-200">
                        ₹{due.toFixed(2)}
                      </span>
                    ) : due < 0 ? (
                      <span className="inline-block rounded-lg bg-amber-50 px-2 py-0.5 font-semibold tabular-nums text-amber-700 ring-1 ring-inset ring-amber-200">
                        +₹{Math.abs(due).toFixed(2)}
                      </span>
                    ) : (
                      <span className="inline-block rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">
                        Clear
                      </span>
                    )}
                  </td>
                </tr>
                )
              })
            )}
          </tbody>
          {!loading && rows.length > 0 && (
            <tfoot>
              <tr className="bg-gradient-to-r from-indigo-50/80 via-slate-50 to-emerald-50/60 text-sm font-black text-slate-800">
                <td className="px-4 py-3" />
                <td colSpan={6} className="px-4 py-3">
                  <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs shadow-sm ring-1 ring-slate-200">
                    <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                    Page total · {stats.paidCount} payment{stats.paidCount === 1 ? '' : 's'} of {stats.visitCount} visit{stats.visitCount === 1 ? '' : 's'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">₹{stats.totalAmount.toFixed(2)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-emerald-700">₹{stats.totalPaid.toFixed(2)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-amber-700">₹{stats.totalDue.toFixed(2)}</td>
              </tr>
            </tfoot>
          )}
        </table>
        </div>
      </div>

      {paging.totalPages > 1 && (
        <>
          <div className="h-14" aria-hidden />
          <div className="fixed inset-x-3 bottom-3 z-40 sm:inset-x-auto sm:left-1/2 sm:w-auto sm:-translate-x-1/2">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#0b1026]/95 px-4 py-2.5 text-sm shadow-2xl shadow-black/40 backdrop-blur">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-300">
                Page <span className="rounded-lg bg-indigo-500 px-2 py-0.5 font-black text-white">{paging.page}</span> of
                <span className="font-black text-white">{paging.totalPages}</span> ·
                <span className="font-black text-white">{paging.total}</span> visits
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={paging.page <= 1}
                  onClick={() => load(paging.page - 1)}
                  className="rounded-xl border border-white/15 bg-white/10 px-4 py-1.5 font-bold text-white transition-all hover:bg-white/20 active:scale-[0.97] disabled:opacity-40"
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  disabled={paging.page >= paging.totalPages}
                  onClick={() => load(paging.page + 1)}
                  className="rounded-xl bg-white px-4 py-1.5 font-bold text-indigo-700 shadow transition-all hover:bg-cyan-50 active:scale-[0.97] disabled:opacity-40"
                >
                  Next →
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* View modal — nice detailed view like 5173/visit_entry read-only */}
      {viewRow && (() => {
        const v = viewRow as unknown as Record<string, unknown> & { patient?: Record<string, unknown> }
        const p = (v.patient as Record<string, unknown>) || {}
        const gv = (k: string) => v[k] ?? p[k]
        const fmt = (k: string) => { const val = gv(k); return val == null || val === '' ? '—' : String(val) }
        const payMethods = parsePayMethods(gv('paymentMethods'))
        const billTotal =
          (Number(gv('RegCh')) || 0) + (Number(gv('ServiceCh')) || 0) + (Number(gv('Rate')) || 0) -
          (Number(gv('Discount')) || 0) - (Number(gv('SrvChDisc')) || 0)
        const paidSum = payMethods.length > 0
          ? payMethods.reduce((s, m) => s + m.amount, 0)
          : (Number(gv('RecAmt')) || 0)
        const cashlessId = fmt('CashLessId')
        const cashlessName = (cashlessId !== '—' && masterCache.current.cashless?.[cashlessId]) || fmt('CashLess')
        const companyId = fmt('CompanyId') !== '—' ? fmt('CompanyId') : fmt('m_CompanyId')
        const companyName = ((companyId !== '—' && masterCache.current.company?.[companyId]) || '') || companyId
        const advBooking = fmt('Booking')
        const advBookingLabel = advBooking === 'Y' ? 'Yes' : advBooking === 'N' ? 'No' : advBooking
        const Field = ({ label, value }: { label: string; value: string }) => (
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span>
            <div className="mt-1 w-full truncate rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[13px] font-semibold leading-5 text-slate-900" title={value}>{value}</div>
          </label>
        )
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm" onClick={() => setViewRow(null)}>
            <div className="flex max-h-[90vh] w-full max-w-[868px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="relative shrink-0 overflow-hidden bg-[#0b1026] px-5 py-4 text-white">
                <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                  <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
                  <div className="orb right-[-4rem] top-[-5rem] h-48 w-48 bg-indigo-500/30" />
                  <div className="orb bottom-[-5rem] left-[35%] h-48 w-48 bg-cyan-500/25" />
                  <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
                </div>
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex min-w-0 gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg shadow-indigo-500/40"><Eye className="h-5 w-5" /></div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-[0.24em] text-cyan-300">Outdoor · OPD</p>
                      <h3 className="mt-0.5 truncate text-lg font-black leading-tight tracking-tight">Visit Detail</h3>
                      <p className="mt-1 truncate text-[13px] font-semibold text-slate-300">S-{String(v.RegistrationId || '')} · {String(v.PatientName || p.PatientName || '—')} · {fmtDate(v.PVisitDate as string)}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/15">Dr. {String(v.DoctorName || '—')}</span>
                        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/15">{String(v.SpecialityName || '—')}</span>
                        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/15">{String(v.VisitTypeName || (v.VisitTypeId ? `Type ${v.VisitTypeId}` : '—'))}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="hidden flex-col items-center gap-1 rounded-xl bg-white px-2 py-1.5 shadow-md sm:flex">
                      <img src={`https://barcodeapi.org/api/128/${encodeURIComponent(String('S-' + (v.RegistrationId || '')))}`} alt="Barcode" className="h-8 w-28 object-contain" loading="lazy" />
                      <span className="font-mono text-[8px] font-bold tracking-widest text-slate-700">S-{String(v.RegistrationId || '')}</span>
                    </div>
                    <button onClick={() => setViewRow(null)} className="rounded-xl border border-white/15 bg-white/5 p-2 text-white transition hover:bg-white/15" aria-label="Close">✕</button>
                  </div>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/30 p-4">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-2.5 text-center"><div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Total</div><div className="mt-1 text-base font-black text-slate-900">₹{Number((v.TotAmount as number) || 0).toFixed(2)}</div></div>
                  <div className="rounded-xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white p-2.5 text-center"><div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Paid</div><div className="mt-1 text-base font-black text-emerald-600">₹{Number((v.RecAmt as number) || 0).toFixed(2)}</div></div>
                  <div className="rounded-xl border border-amber-100 bg-gradient-to-br from-amber-50 to-white p-2.5 text-center"><div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Due</div><div className="mt-1 text-base font-black text-amber-600">{fmtDue(v.DueAmt as number)}</div></div>
                </div>

                <ModalSection title="Registration Info" icon={<CalendarDays className="h-3.5 w-3.5" />} defaultOpen={false}>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <Field label="Visit Date" value={fmtDate(v.PVisitDate as string) || '—'} />
                      <Field label="Visit Time" value={fmt('vTime') !== '—' ? fmt('vTime') : fmt('BTime')} />
                      <Field label="Advance Booking" value={advBookingLabel} />
                      <Field label="Prefix" value={fmt('PPr')} />
                      <Field label="Queue No" value={fmt('QNo')} />
                      <Field label="Quota" value={String(v.Quota ? 'Yes' : 'No')} />
                      <Field label="Registration ID" value={v.RegistrationId ? `S-${v.RegistrationId}` : '—'} />
                      <Field label="Patient ID" value={String(v.RegistrationId || '—')} />
                      <Field label="Booking" value={fmt('Booking')} />
                    </div>
                </ModalSection>

                <ModalSection title="Patient Details" icon={<Eye className="h-3.5 w-3.5" />} defaultOpen={false}>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Field label="Patient Name" value={fmt('PatientName')} />
                    <Field label="Phone" value={fmt('PhoneNo') !== '—' ? fmt('PhoneNo') : String(v.PatientPhoneNo || '—')} />
                    <Field label="Sex / Gender" value={fmt('Sex')} />
                    <Field label="Age (Y)" value={fmt('Age')} />
                    <Field label="Months" value={fmt('AgeD')} />
                    <Field label="Days" value={fmt('AgeN')} />
                    <Field label="DOB" value={fmt('Dob') !== '—' ? fmtDate(fmt('Dob')) : '—'} />
                    <Field label="Guardian" value={fmt('GurdianName')} />
                    <Field label="Care Of / Relation" value={fmt('CareOf')} />
                    <Field label="Marital Status" value={fmt('MStatus')} />
                    <Field label="Blood Group" value={fmt('BloodGroup')} />
                    <Field label="Religion" value={fmt('ReligionId')} />
                    <Field label="Email" value={String(v.EMailId || p.EMailId || '—')} />
                    <Field label="PPr" value={fmt('PPr')} />
                    <Field label="Weight / Height" value={`${fmt('Weight')} / ${fmt('Hight') || fmt('Height')}`} />
                    <Field label="BP Min / Max" value={`${fmt('BpMin') || fmt('bpmin')} / ${fmt('BpMax') || fmt('bpmax')}`} />
                    <Field label="Temp" value={fmt('Temperatare')} />
                  </div>
                </ModalSection>

                <ModalSection title="Address" icon={<FileText className="h-3.5 w-3.5" />} defaultOpen={false}>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Field label="Add1" value={fmt('Add1')} />
                    <Field label="Add2" value={fmt('Add2')} />
                    <Field label="Add3" value={fmt('Add3')} />
                  </div>
                </ModalSection>

                <ModalSection title="OPD Details" icon={<FileBadge className="h-3.5 w-3.5" />} defaultOpen={false}>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Field label="Department" value={String(v.SpecialityName || fmt('SpecialityId'))} />
                    <Field label="Doctor" value={String(v.DoctorName || fmt('DoctorId'))} />
                    <Field label="Visit Type" value={String(v.VisitTypeName || fmt('VisitTypeId'))} />
                    <Field label="Rate" value={fmt('Rate')} />
                    <Field label="Reg Charge" value={fmt('RegCh')} />
                    <Field label="Service Charge" value={fmt('ServiceCh')} />
                    <Field label="Srv Ch Disc" value={fmt('SrvChDisc')} />
                    <Field label="Discount" value={fmt('Discount')} />
                    <Field label="Narration" value={String(v.Narration || v.Remarks || '—')} />
                  </div>
                </ModalSection>

                <ModalSection title="Billing" icon={<Receipt className="h-3.5 w-3.5" />}>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Field label="Bill No" value={fmt('VNo')} />
                    <Field label="Bill Date" value={fmtDate(gv('BDate')) !== '' ? fmtDate(gv('BDate')) : fmtDate(v.PVisitDate as string) || '—'} />
                    <Field label="Bill Time" value={fmt('RegistrationTime')} />
                    <Field label="Visit Type" value={String(v.VisitTypeName || fmt('VisitTypeId'))} />
                    <Field label="Registration Charge" value={fmt('RegCh')} />
                    <Field label="Professional Charge" value={fmt('Rate')} />
                    <Field label="Registration Fee" value={fmt('ServiceCh')} />
                    <Field label="Professional Disc. (%)" value={fmt('discp')} />
                    <Field label="Professional Disc. Amt" value={fmt('Discount')} />
                    <Field label="Service Discount" value={fmt('SrvChDisc')} />
                    <Field label="Narration" value={String(v.Narration || v.Remarks || '—')} />
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Total Bill Amount</span>
                      <div className="mt-1 w-full truncate rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[13px] font-black leading-5 tabular-nums text-emerald-800" title={billTotal.toFixed(2)}>₹{billTotal.toFixed(2)}</div>
                    </label>
                  </div>
                </ModalSection>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <ModalSection title="Cashless & Company" icon={<Wallet className="h-3.5 w-3.5" />}>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Cashless" value={fmt('CashLess')} />
                      <Field label="CashLess ID" value={fmt('CashLessId')} />
                      <Field label="Cashless Name" value={cashlessName} />
                      <Field label="Company ID" value={fmt('CompanyId') !== '—' ? fmt('CompanyId') : fmt('m_CompanyId')} />
                      <Field label="Company (m_)" value={fmt('m_CompanyId')} />
                      <Field label="Company Name" value={companyName} />
                    </div>
                  </ModalSection>
                  <ModalSection title="Payment" icon={<IndianRupee className="h-3.5 w-3.5" />}>
                    {payMethods.length > 0 ? (
                      <div className="grid grid-cols-2 gap-2">
                        {payMethods.map((m, i) => (
                          <label key={i} className="block">
                            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">{m.label}</span>
                            <div className="mt-1 w-full truncate rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[13px] font-black leading-5 tabular-nums text-slate-900" title={m.amount.toFixed(2)}>₹{m.amount.toFixed(2)}</div>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs font-semibold text-slate-400">No split payments recorded.</p>
                    )}
                    <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Bill</span>
                        <div className="mt-1 w-full truncate rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[13px] font-black leading-5 tabular-nums text-slate-800" title={billTotal.toFixed(2)}>₹{billTotal.toFixed(2)}</div>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Paid</span>
                        <div className="mt-1 w-full truncate rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[13px] font-black leading-5 tabular-nums text-emerald-700" title={paidSum.toFixed(2)}>₹{paidSum.toFixed(2)}</div>
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-amber-700">Due</span>
                        <div className="mt-1 w-full truncate rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[13px] font-black leading-5 tabular-nums text-amber-700" title={typeof gv('DueAmt') === 'number' ? String(gv('DueAmt')) : String(billTotal - paidSum)}>{fmtDue(gv('DueAmt') ?? billTotal - paidSum)}</div>
                      </label>
                    </div>
                  </ModalSection>
                </div>


              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button onClick={() => setViewRow(null)} className="rounded-xl border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">Close</button>
                <Link href={`/visit_entry/edit/${v.PVisitId as number}`} className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2 text-sm font-bold text-white shadow-md hover:from-blue-700 hover:to-cyan-600">Edit Visit</Link>
                <button onClick={() => openReceipt(viewRow as VisitRow)} className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-black">Receipt</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Delete confirm */}
      {confirmId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="mb-2 text-lg font-bold text-slate-900">Delete visit?</h3>
            <p className="mb-4 text-sm text-slate-500">
              This will permanently delete the OPD visit. The patient registration will be kept.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmId(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(confirmId)}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Full lifecycle version control & field variance audit */}
      <CaseVersionDiffModal log={auditLog} onClose={() => setAuditLog(null)} />
    </div>
  )
}