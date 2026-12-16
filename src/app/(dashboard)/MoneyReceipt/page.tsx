'use client'

/**
 * Ported from legacy `templates/DiagnosisMaster/MoneyReceipt.jsx`
 * (route `/MoneyReceipt`, section `diagnosis_moneyReceipt`).
 *
 * Legacy shape kept: receipt register with search/date/refund filters, a
 * create/edit modal with split payment methods, and delete with confirm.
 * Added to close the legacy gaps this app's APIs already support:
 *
 * 1. Case lookup. Typing a CaseId and pressing Fetch pulls the case
 *    (`GET /api/cases/[caseId]`: patient, dues, previous receipts, test
 *    lines) and fills the bill/received amounts, like legacy's patient
 *    history fetch.
 * 2. Receipt print. Each row prints a full receipt document (letterhead,
 *    receipt/case/patient block, test lines with cancelled-at-zero, previous
 *    advance/discount, payment methods, balance due) instead of legacy's
 *    Bootstrap-CDN window. No external requests, works offline.
 * 3. PDF download. Same document through jsPDF (`money-receipt-pdf.ts`),
 *    saved as `MoneyReceipt_<no>.pdf`.
 *
 * Row actions mirror legacy: edit, view-only, trace flow (CaseFlowExplorer
 * deep-link), WhatsApp (via the case `payment_received` template on
 * `/api/cases/[caseId]/whatsapp`, honours WHATSAPP_SEND_ENABLED), full
 * receipt print, a second compact A5 gold-ribbon print layout, PDF download
 * and delete with confirm.
 *
 * Deliberately not ported: the external barcode image on legacy's print
 * (needs internet where the printer often has none).
 */

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  Banknote,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  History,
  Inbox,
  Loader2,
  Lock,
  MessageCircle,
  Network,
  PencilLine,
  Plus,
  Printer,
  Receipt,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  UserSearch,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import {
  generateMoneyReceiptPDF,
  type ReceiptCaseInfo,
  type ReceiptPrevRow,
  type ReceiptTestLine,
} from '@/components/money-receipt/money-receipt-pdf'
import { VersionHistoryModal } from '@/components/case-list/case-modals'
import CardPrivilegesInline from '@/components/cards/card-privileges-inline'

type ReceiptRow = {
  ReceiptId: string
  ReceiptNo?: string | null
  MRSeqNo?: number | string | null
  ReffId?: string | null
  PatientName?: string | null
  Phone?: string | null
  ReceiptDate?: string | Date | null
  ReceiptTime?: string | null
  BillAmount?: number | null
  /** Case-level discount from the list join (`c."DescAmt" AS "DescAmtCase"`). */
  DescAmtCase?: number | null
  Desc?: number | null
  DiscAmt?: number | null
  Amount?: number | null
  Balance?: number | null
  GrossAmt?: number | null
  Narration?: string | null
  paymentMethods?: unknown
}

type Paging = { page: number; limit: number; total: number; totalPages: number }
type PayMethod = { Method: string; Amount?: number }
type ViewHistRow = {
  ReceiptId: string
  ReceiptNo?: string | null
  ReceiptDate?: string | null
  ReceiptTime?: string | null
  Amount?: number | null
  DiscAmt?: number | null
}

type CaseDetail = {
  CaseId: string
  CaseNo?: string | null
  CaseDate?: string | null
  PatientName?: string | null
  Phone?: string | null
  /** `case01` keeps the mobile in either column depending on the entry path. */
  MobileNo?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  DoctorName?: string | null
  GrossAmt?: number | null
  DescAmt?: number | null
  Total?: number | null
  ReceiptPaid?: number | null
  ReceiptDiscount?: number | null
  clearedViaFB?: number | string | boolean | null
  tests?: ReceiptTestLine[]
  receipts?: ReceiptPrevRow[]
}

const DEFAULT_SETTINGS = {
  hospitalName: 'LORDS HEALTH CARE (NURSING HOME)',
  address:
    '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.',
  phone: '8272904444 | Helpline: 7003378414 | Toll Free: 1800-309-0895',
  email: 'patientdesk@lordshealthcare.org',
  website: 'www.lordshealthcare.org',
  logoTimestamp: Date.now(),
}

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100'
const labelCls = 'mb-1.5 block text-[10px] font-black tracking-wider text-slate-400 uppercase'

const num = (v: unknown) => {
  const n = Number(v ?? 0)
  return Number.isNaN(n) ? '0.00' : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
const numv = (v: string) => {
  const n = Number(v)
  return Number.isNaN(n) ? 0 : n
}
/** Amount in words (Indian numbering), for the compact A5 print layout. */
function amountInWords(value: unknown): string {
  const n = Math.abs(Number(value) || 0)
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen',
    'Eighteen', 'Nineteen',
  ]
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  const two = (x: number): string =>
    x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ''}`
  const three = (x: number): string =>
    `${ones[Math.floor(x / 100)]} Hundred${x % 100 ? ` ${two(x % 100)}` : ''}`
  const convert = (x: number): string => {
    if (x === 0) return ''
    if (x < 100) return two(x)
    if (x < 1000) return three(x)
    if (x < 100000) {
      const r = x % 1000
      return `${convert(Math.floor(x / 1000))} Thousand${r ? ` ${convert(r)}` : ''}`
    }
    if (x < 10000000) {
      const r = x % 100000
      return `${convert(Math.floor(x / 100000))} Lakh${r ? ` ${convert(r)}` : ''}`
    }
    const r = x % 10000000
    return `${convert(Math.floor(x / 10000000))} Crore${r ? ` ${convert(r)}` : ''}`
  }
  const rupees = Math.floor(n)
  const paise = Math.round((n - rupees) * 100)
  const rWords = convert(rupees) || 'Zero'
  const pWords = paise > 0 ? ` and ${convert(paise)} Paise` : ''
  return `Rupees ${rWords}${pWords} Only`.replace(/\s+/g, ' ').trim()
}
const fmtDate = (value: unknown) => {
  if (!value) return '—'
  const d = new Date(value as string | number)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const nowTime = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
function initialsOf(name: string | null | undefined) {
  const clean = String(name || '').trim()
  if (!clean) return '–'
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}
function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/** Compact Code-128-style barcode for a case / receipt, drawn as inline SVG. */
function CaseBarcode({ value, label, height = 40 }: { value: string; label?: string; height?: number }) {
  const src = value || 'N/A'
  let h = 0
  for (const ch of src) h = (h * 31 + ch.charCodeAt(0)) % 9973
  const bars: { x: number; w: number }[] = []
  let x = 0
  for (let i = 0; i < src.length; i++) {
    const v = (src.charCodeAt(i) * 7 + h + i * 13) % 9973
    const w = 1 + (v % 2) // 1–2px — very thin bars
    bars.push({ x, w })
    x += w + 1
  }
  const w = Math.min(340, x + 10)
  const ht = height
  const barH = ht - 14
  const textY = ht - 3
  return (
    <svg width={w} height={ht} viewBox={`0 0 ${w} ${ht}`} aria-label={`Barcode ${label ?? value}`} className="block shrink-0">
      {bars.map((b, i) => (
        <rect key={i} x={b.x + 5} y={2} width={b.w} height={barH} fill="#0f172a" />
      ))}
      <text x="50%" y={textY} textAnchor="middle" fontSize="8" fontWeight="600" fill="#0f172a" fontFamily="monospace">
        {label ?? src}
      </text>
    </svg>
  )
}

function normalizeMethodLabel(raw: unknown): string {
  const s = String(raw ?? '').trim().toLowerCase()
  if (s === 'upi') return 'UPI'
  if (s === 'bank') return 'Bank'
  if (s === 'card') return 'Card'
  if (s === 'cheque') return 'Cheque'
  if (s === 'cash' || !s) return 'Cash'
  return String(raw).trim()
}

function payMethods(r: ReceiptRow): PayMethod[] {
  if (!Array.isArray(r.paymentMethods)) return []
  return (r.paymentMethods as Record<string, unknown>[]).map((m) => ({
    Method: normalizeMethodLabel(m.method ?? m.Method ?? 'Cash'),
    Amount: (m.amount ?? m.Amount) as number | undefined,
  }))
}

const emptyForm = () => ({
  ReceiptId: '',
  ReceiptNo: '',
  ReffId: '',
  ReceiptDate: todayStr(),
  ReceiptTime: nowTime(),
  BillAmount: '',
  DescPct: '',
  DescAmt: '',
  Amount: '',
  Narration: '',
  UserId: '',
  paymentMethods: [{ Method: 'Cash', Amount: undefined as number | undefined }],
})

/** Case barcode for popup headers: legacy tec-it feed first, inline SVG
 *  fallback when offline. Hidden on small screens so headers never break. */
function HeaderBarcode({ reffId, label }: { reffId: string | null; label?: string }) {
  const [failed, setFailed] = useState(false)
  if (!reffId) return null
  if (failed) {
    return (
      <span className="hidden h-8 shrink-0 items-center rounded-md bg-white px-1.5 ring-1 ring-white/30 sm:flex">
        <CaseBarcode value={reffId} label={label} height={28} />
      </span>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://barcode.tec-it.com/barcode.ashx?data=${encodeURIComponent(reffId)}&code=Code128&dpi=96`}
      alt={`Barcode for case ${reffId}`}
      className="hidden h-8 shrink-0 rounded-md bg-white px-1.5 py-0.5 ring-1 ring-white/30 sm:block"
      onError={() => setFailed(true)}
    />
  )
}

function MoneyReceiptPageInner() {
  const searchParams = useSearchParams()
  const [rows, setRows] = useState<ReceiptRow[]>([])
  const [paging, setPaging] = useState<Paging>({ page: 1, limit: 20, total: 0, totalPages: 0 })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  // Deep-link from LaboratoryQuery: ?reffId=<CaseId> opens the register
  // pre-filtered to that case's receipts (legacy passed the case through).
  const [reffId, setReffId] = useState(searchParams.get('reffId') ?? '')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [isRefund, setIsRefund] = useState(false)
  const [error, setError] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  /** Legacy parity: only the LAST receipt of a Reff No is editable — older ones open locked. */
  const [editLocked, setEditLocked] = useState(false)
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  /** Row whose Version Control & Diff timeline is open. */
  const [historyFor, setHistoryFor] = useState<ReceiptRow | null>(null)
  /** "Unlock to Edit" on a locked receipt (older than the last for its case). */
  const [unlockOpen, setUnlockOpen] = useState(false)
  const [unlockReason, setUnlockReason] = useState('')
  const [unlocking, setUnlocking] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  /** Phone from the receipt row itself, used when the case lookup is unavailable. */
  const [fallbackPhone, setFallbackPhone] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [docBusy, setDocBusy] = useState<string | null>(null)
  const [viewing, setViewing] = useState<ReceiptRow | null>(null)
  const [printPopup, setPrintPopup] = useState<ReceiptRow | null>(null)
  const [printOrientation, setPrintOrientation] = useState<'portrait' | 'landscape'>('landscape')
  const [viewLoading, setViewLoading] = useState(false)
  const [viewCase, setViewCase] = useState<ReceiptCaseInfo | null>(null)
  const [viewReceipts, setViewReceipts] = useState<ViewHistRow[]>([])
  const [waSending, setWaSending] = useState<string | null>(null)
  const [waNote, setWaNote] = useState('')

  const [caseQuery, setCaseQuery] = useState('')
  const [caseLoading, setCaseLoading] = useState(false)
  const [caseInfo, setCaseInfo] = useState<CaseDetail | null>(null)
  const [caseError, setCaseError] = useState('')

  // patient/case search popup (legacy "Find by Name / By No" picker)
  const [caseSearchOpen, setCaseSearchOpen] = useState(false)
  const [findBy, setFindBy] = useState<'name' | 'no'>('name')
  const [caseSearchTerm, setCaseSearchTerm] = useState('')
  const [caseResults, setCaseResults] = useState<CaseDetail[]>([])
  const [caseSearching, setCaseSearching] = useState(false)

  const [editHist, setEditHist] = useState<ViewHistRow[]>([])
  const [recvUsers, setRecvUsers] = useState<{ UserId: number; UserName: string }[]>([])
  const [recvUsersLoaded, setRecvUsersLoaded] = useState(false)
  const [currentUserName, setCurrentUserName] = useState('')

  const load = useCallback(
    async (page = 1, opts?: { resetPage?: boolean }) => {
      setLoading(true)
      setError('')
      const qs = new URLSearchParams({
        page: String(opts?.resetPage ? 1 : page),
        limit: String(paging.limit),
      })
      if (search.trim()) qs.set('search', search.trim())
      if (reffId.trim()) qs.set('ReffId', reffId.trim())
      if (fromDate) qs.set('fromDate', fromDate)
      if (toDate) qs.set('toDate', toDate)
      if (isRefund) qs.set('isRefund', 'true')
      try {
        const res = await fetch(`/api/money-receipts?${qs.toString()}`).then((r) => r.json())
        if (!res.success) {
          setError(res.message || 'Failed to load receipts')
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
        setError('Network error while loading receipts')
      } finally {
        setLoading(false)
      }
    },
    [paging.limit, search, reffId, fromDate, toDate, isRefund]
  )

  useEffect(() => {
    const t = setTimeout(() => load(1), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pageReceived = useMemo(
    () => rows.reduce((s, r) => s + (Number(r.Amount) || 0), 0),
    [rows]
  )
  const from = (paging.page - 1) * paging.limit
  const showingFrom = paging.total === 0 ? 0 : from + 1
  const showingTo = Math.min(from + paging.limit, paging.total)
  const editMrIndex = editHist.findIndex((x) => x.ReceiptId === form.ReceiptId)
  const editMrNo = editMrIndex >= 0 ? editMrIndex + 1 : editHist.length > 0 ? editHist.length : 1

  const fetchLetterhead = async () => {
    try {
      const res = await fetch('/api/hospital-settings')
      const json = await res.json()
      if (res.ok && json?.success && json?.data) return { ...DEFAULT_SETTINGS, ...json.data }
    } catch {
      // Fall back to built-in defaults.
    }
    return { ...DEFAULT_SETTINGS }
  }

  const fetchReceiptCase = async (r: ReceiptRow) => {
    if (!r.ReffId) throw new Error('Receipt has no case reference')
    const res = await fetch(`/api/cases/${encodeURIComponent(r.ReffId)}`).then((x) => x.json())
    if (!res.success) throw new Error(res.message || 'Case not found')
    const d = res.data ?? {}
    return {
      caseInfo: {
        CaseId: d.CaseId ?? r.ReffId,
        CaseNo: d.CaseNo ?? null,
        CaseDate: d.CaseDate ? String(d.CaseDate).slice(0, 10) : null,
        PatientName: d.PatientName ?? r.PatientName ?? null,
        Age: d.Age ?? null,
        AgeType: d.AgeType ?? null,
        Sex: d.Sex ?? null,
        Add1: d.Add1 ?? null,
        Add2: d.Add2 ?? null,
        Add3: d.Add3 ?? null,
        Phone: d.Phone ?? d.MobileNo ?? r.Phone ?? null,
        MobileNo: d.MobileNo ?? null,
        DoctorName: d.DoctorName ?? null,
        GrossAmt: d.GrossAmt ?? null,
        DescAmt: d.DescAmt ?? null,
        Total: d.Total ?? null,
      } as ReceiptCaseInfo,
      tests: (Array.isArray(d.tests) ? d.tests : []) as ReceiptTestLine[],
      receipts: ((Array.isArray(d.receipts) ? d.receipts : []) as ReceiptPrevRow[]).filter(
        (x) => String(x.ReceiptId) !== String(r.ReceiptId)
      ),
    }
  }

  const printReceipt = async (r: ReceiptRow) => {
    setDocBusy(r.ReceiptId)
    setError('')
    try {
      const settings = await fetchLetterhead()
      const { caseInfo, tests, receipts } = await fetchReceiptCase(r).catch(() => ({
        caseInfo: {
          PatientName: r.PatientName ?? null,
          Phone: r.Phone ?? null,
          GrossAmt: r.GrossAmt ?? null,
        } as ReceiptCaseInfo,
        tests: [] as ReceiptTestLine[],
        receipts: [] as ReceiptPrevRow[],
      }))
      const methods = payMethods(r)
      const prev = receipts.map((x) => ({
        no: String(x.ReceiptNo ?? x.ReceiptId ?? '-'),
        paid: Number(x.Amount) || 0,
        disc: Number(x.DiscAmt) || 0,
      }))
      const priorPaid = prev.reduce((s, x) => s + x.paid, 0)
      const priorDisc = prev.reduce((s, x) => s + x.disc, 0)

      const hospitalName = settings.hospitalName || DEFAULT_SETTINGS.hospitalName
      const addressHtml = escapeHtml(settings.address).replace(/\\n/g, '<br/>').replace(/\n/g, '<br/>')
      const unitLine = hospitalName.toUpperCase().includes('LORDS')
        ? '<div style="font-size: 10px; font-weight: 700; letter-spacing: 1px; margin-top: 2px; color: #64748b;">(A UNIT OF MJJ ENTERPRISES PVT. LTD.)</div>'
        : ''
      const logoUrl = `${window.location.origin}/assets/lords.png?t=${settings.logoTimestamp}`

      const testRows =
        tests.length > 0
          ? tests
              .map((t, i) => {
                const cancelled = String(t.CancelTast ?? '').trim() === '1'
                return `
            <tr>
              <td style="text-align:center;">${i + 1}</td>
              <td>${escapeHtml(t.TestName ?? t.TestId ?? '-')}${cancelled ? ' (Cancel)' : ''}</td>
              <td style="text-align:center;">${t.DeliveryDate ? escapeHtml(String(t.DeliveryDate).slice(0, 10)) : '-'}</td>
              <td class="num">${cancelled ? '0.00' : escapeHtml(t.Rate ?? '-')}</td>
            </tr>`
              })
              .join('')
          : `<tr><td colspan="4" style="text-align:center; color:#94a3b8;">No test lines on this case</td></tr>`
      const testTotal = tests.reduce(
        (s, t) => s + (String(t.CancelTast ?? '').trim() === '1' ? 0 : Number(t.Rate) || 0),
        0
      )

      const win = window.open('', '', 'width=820,height=900')
      if (!win) {
        setError('Popup blocked - allow popups to print')
        return
      }
      win.document.write(`
      <html>
        <head>
          <title>Money Receipt ${escapeHtml(r.ReceiptNo ?? r.ReceiptId)}</title>
          <style>
            * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            @page { size: A5; margin: 10mm; }
            body { font-family: 'Segoe UI', Arial, sans-serif; padding: 0; margin: 0; color: #1e293b; font-size: 11px; }
            table.meta { width: 100%; border-collapse: collapse; border: 1px solid #064e3b; margin-top: 8px; }
            table.meta td { border: none; padding: 3px 6px; font-size: 10.5px; vertical-align: top; }
            table.meta td.k { font-weight: 800; width: 24%; color: #064e3b; }
            table.lines { width: 100%; border-collapse: separate; border-spacing: 0; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; margin-top: 10px; }
            table.lines thead th { background: #065f46; color: #fff; font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 6px 8px; text-align: left; }
            table.lines tbody td { padding: 5px 8px; font-size: 10.5px; border-top: 1px solid #e2e8f0; }
            table.lines td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
            tr.total td { background: #ecfdf5; font-weight: 800; color: #065f46; border-top: 2px solid #059669; }
            .sumbox { margin-top: 10px; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; }
            .sumbox .row { display: flex; justify-content: space-between; padding: 5px 10px; font-size: 11px; border-top: 1px solid #eef2f7; }
            .sumbox .row:first-child { border-top: none; }
            .sumbox .prev { display: flex; justify-content: space-between; gap: 8px; padding: 3px 10px 3px 22px; font-size: 10px; color: #475569; background: #f8fafc; border-top: 1px solid #eef2f7; }
            .sumbox .row.due { background: #065f46; color: #fff; font-weight: 800; font-size: 12px; }
            .footer { margin-top: 16px; padding-top: 8px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
          </style>
        </head>
        <body>
          <table style="width:100%; border-collapse:collapse; border:none; font-family:'Segoe UI',Arial,sans-serif;">
            <tr>
              <td style="width:70px; border:none; padding:0; vertical-align:middle;">
                <img src="${logoUrl}" style="width:64px; height:auto; display:block;" alt="Logo"/>
              </td>
              <td style="border:none; padding:0 8px; text-align:center; vertical-align:middle;">
                <div style="font-size:19px; font-weight:800; text-transform:uppercase; color:#065f46; line-height:1.15;">${escapeHtml(hospitalName)}</div>
                ${unitLine}
                <div style="font-size:9.5px; line-height:1.45; margin-top:4px; color:#475569;">
                  ${addressHtml}<br/>Email: ${escapeHtml(settings.email)} | Website: ${escapeHtml(settings.website)}<br/>Phone: ${escapeHtml(settings.phone)}
                </div>
              </td>
              <td style="width:170px; border:none; padding:0; text-align:right; vertical-align:middle;">
                <div style="display:inline-block; text-align:right; background:#ecfdf5; border:1px solid #6ee7b7; border-radius:8px; padding:7px 10px; font-size:10px; line-height:1.6; color:#065f46;">
                  <div style="font-size:13px; font-weight:800; letter-spacing:.5px;">MONEY RECEIPT</div>
                  <div>No: <b>${escapeHtml(r.ReceiptNo ?? r.ReceiptId)}</b></div>
                  <div>Date: <b>${escapeHtml(fmtDate(r.ReceiptDate))}${r.ReceiptTime ? ` ${escapeHtml(r.ReceiptTime)}` : ''}</b></div>
                </div>
              </td>
            </tr>
          </table>
          <div style="height:3px; border-radius:2px; background:#059669; margin:8px 0;"></div>

          <table class="meta">
            <tr><td class="k">Case No</td><td>: ${escapeHtml(r.ReffId ?? '-')}</td><td class="k">Case Date</td><td>: ${escapeHtml(caseInfo.CaseDate ?? '-')}</td></tr>
            <tr><td class="k">Patient</td><td>: ${escapeHtml(r.PatientName ?? caseInfo.PatientName ?? '-')}</td><td class="k">Age / Sex</td><td>: ${escapeHtml(caseInfo.Age ?? '-')} / ${escapeHtml(caseInfo.Sex ?? '-')}</td></tr>
            <tr><td class="k">Phone</td><td>: ${escapeHtml(r.Phone ?? caseInfo.Phone ?? '-')}</td><td class="k">Doctor</td><td>: ${escapeHtml(caseInfo.DoctorName ? `Dr. ${caseInfo.DoctorName}` : '-')}</td></tr>
          </table>

          <table class="lines">
            <thead><tr><th style="width:40px; text-align:center;">Sl</th><th>Test</th><th style="width:90px; text-align:center;">Delivery</th><th style="width:100px; text-align:right;">Amount</th></tr></thead>
            <tbody>
              ${testRows}
              <tr class="total"><td colspan="3">TEST TOTAL</td><td class="num">${testTotal.toFixed(2)}</td></tr>
            </tbody>
          </table>

          <div class="sumbox">
            <div class="row"><span>Bill Amount</span><span>${num(r.BillAmount)}</span></div>
            <div class="row"><span>Case Discount</span><span>${(Number(caseInfo.DescAmt) || 0).toFixed(2)}</span></div>
            <div class="row"><span>Previous Advance (${prev.length})</span><span>${priorPaid.toFixed(2)}</span></div>
            ${prev.map((p) => `<div class="prev"><span>${escapeHtml(p.no)}</span><span>Paid ${p.paid.toFixed(2)}${p.disc ? ` · Disc ${p.disc.toFixed(2)}` : ''}</span></div>`).join('')}
            <div class="row"><span>Previous Discount</span><span>${priorDisc.toFixed(2)}</span></div>
            <div class="row"><span>Current Discount</span><span>${num(r.DiscAmt)}</span></div>
            <div class="row"><span>Paid Now${methods.length ? ` (${methods.map((m) => escapeHtml(m.Method)).join(' + ')})` : ''}</span><span>${num(r.Amount)}</span></div>
            ${r.Narration ? `<div class="row"><span>Narration</span><span>${escapeHtml(r.Narration)}</span></div>` : ''}
            <div class="row due"><span>BALANCE DUE</span><span>${num(r.Balance)}</span></div>
          </div>

          <div class="footer">
            <span>Generated on: ${escapeHtml(new Date().toLocaleString('en-IN'))}</span>
            <span>${escapeHtml(hospitalName)}</span>
          </div>
        </body>
      </html>`)
      win.document.close()
      setTimeout(() => win.print(), 400)
    } catch (e) {
      console.error('Error printing receipt:', e)
      setError(e instanceof Error ? e.message : 'Could not print receipt')
    } finally {
      setDocBusy(null)
    }
  }

  const downloadReceipt = async (r: ReceiptRow, halfSize = false) => {
    setDocBusy(r.ReceiptId)
    setError('')
    try {
      const settings = await (async () => {
        try {
          const res = await fetch('/api/hospital-settings')
          const json = await res.json()
          if (res.ok && json?.success && json?.data) return { ...DEFAULT_SETTINGS, ...json.data }
        } catch {}
        return { ...DEFAULT_SETTINGS }
      })()
      const { caseInfo, tests, receipts } = await fetchReceiptCase(r).catch(() => ({
        caseInfo: {
          PatientName: r.PatientName ?? null,
          Phone: r.Phone ?? null,
          GrossAmt: r.GrossAmt ?? null,
        },
        tests: [],
        receipts: [],
      }))
      const doc = await generateMoneyReceiptPDF(
        {
          receipt: {
            ReceiptNo: r.ReceiptNo ?? null,
            ReceiptId: r.ReceiptId,
            ReffId: r.ReffId ?? null,
            ReceiptDate: r.ReceiptDate ? String(r.ReceiptDate).slice(0, 10) : null,
            ReceiptTime: r.ReceiptTime ?? null,
            PatientName: r.PatientName ?? null,
            Phone: r.Phone ?? null,
            BillAmount: r.BillAmount ?? null,
            DiscAmt: r.DiscAmt ?? null,
            Amount: r.Amount ?? null,
            Balance: r.Balance ?? null,
            Narration: r.Narration ?? null,
            paymentMethods: payMethods(r).map((m) => ({ Method: m.Method, Amount: m.Amount ?? null })),
          },
          caseInfo,
          tests,
          previous: receipts,
        },
        settings,
        halfSize ? 'half' : 'a4'
      )
      doc.save(`MoneyReceipt_${(r.ReceiptNo || r.ReceiptId).replace(/\//g, '-')}${halfSize ? '_6in' : ''}.pdf`)
    } catch (e) {
      console.error('Error generating PDF:', e)
      setError(e instanceof Error ? e.message : 'Could not generate the PDF')
    } finally {
      setDocBusy(null)
    }
  }

  const openView = async (rid: string) => {
    setError('')
    setWaNote('')
    setViewLoading(true)
    try {
      const res = await fetch(`/api/money-receipts/${rid}`).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Failed to load receipt')
        return
      }
      const d = res.data ?? {}
      const row: ReceiptRow = {
        ReceiptId: String(d.ReceiptId ?? rid),
        ReceiptNo: d.ReceiptNo ?? null,
        ReffId: d.ReffId ?? null,
        PatientName: d.PatientName ?? null,
        Phone: d.Phone ?? d.MobileNo ?? null,
        ReceiptDate: d.ReceiptDate ?? null,
        ReceiptTime: d.ReceiptTime ?? null,
        BillAmount: d.BillAmount ?? null,
        DiscAmt: d.DiscAmt ?? null,
        Amount: d.Amount ?? null,
        Balance: d.Balance ?? null,
        GrossAmt: d.GrossAmt ?? null,
        Narration: d.Narration ?? null,
        paymentMethods: Array.isArray(d.paymentMethods) ? d.paymentMethods : [],
      }
      setViewing(row)
      setViewCase(null)
      setViewReceipts([])
      if (row.ReffId) {
        const { caseInfo, receipts } = await fetchReceiptCase(row).catch(() => ({
          caseInfo: null,
          receipts: [],
        }))
        if (caseInfo) setViewCase(caseInfo as ReceiptCaseInfo)
        // Payment history: previous receipts plus the one being viewed,
        // oldest first (runtime rows are full moneyreceipt01 rows).
        const hist: ViewHistRow[] = [
          ...(receipts as (ReceiptPrevRow & { ReceiptDate?: string | null; ReceiptTime?: string | null })[]).map(
            (x) => ({
              ReceiptId: String(x.ReceiptId ?? ''),
              ReceiptNo: x.ReceiptNo ?? null,
              ReceiptDate: (x.ReceiptDate as string | null) ?? null,
              ReceiptTime: (x.ReceiptTime as string | null) ?? null,
              Amount: x.Amount != null ? Number(x.Amount) : null,
              DiscAmt: x.DiscAmt != null ? Number(x.DiscAmt) : null,
            })
          ),
          {
            ReceiptId: row.ReceiptId,
            ReceiptNo: row.ReceiptNo ?? null,
            ReceiptDate: row.ReceiptDate ? String(row.ReceiptDate).slice(0, 10) : null,
            ReceiptTime: row.ReceiptTime ?? null,
            Amount: row.Amount ?? null,
            DiscAmt: row.DiscAmt ?? null,
          },
        ]
          .filter((x) => x.ReceiptId)
          .sort((a, b) =>
            `${a.ReceiptDate ?? ''}${a.ReceiptId}`.localeCompare(`${b.ReceiptDate ?? ''}${b.ReceiptId}`)
          )
        setViewReceipts(hist)
      }
    } catch {
      setError('Network error loading receipt')
    } finally {
      setViewLoading(false)
    }
  }

  const sendWhatsApp = async (r: ReceiptRow) => {
    if (!r.ReffId) {
      setError('Receipt has no case reference — cannot send WhatsApp')
      return
    }
    setWaSending(r.ReceiptId)
    setWaNote('')
    setError('')
    try {
      const res = await fetch(`/api/cases/${encodeURIComponent(r.ReffId)}/whatsapp`, {
        method: 'POST',
      }).then((x) => x.json())
      if (!res.success) {
        setError(res.message || 'WhatsApp send failed')
        return
      }
      setWaNote(res.message || `WhatsApp sent to ${r.PatientName || 'patient'}!`)
    } catch {
      setError('Network error sending WhatsApp')
    } finally {
      setWaSending(null)
    }
  }

  /** Second print layout: compact A5 with gold ribbon + amount-in-words box. */
  const printReceiptA5 = async (r: ReceiptRow) => {
    setDocBusy(r.ReceiptId)
    setError('')
    try {
      const settings = await fetchLetterhead()
      const { caseInfo, tests, receipts } = await fetchReceiptCase(r).catch(() => ({
        caseInfo: {
          PatientName: r.PatientName ?? null,
          Phone: r.Phone ?? null,
          GrossAmt: r.GrossAmt ?? null,
        } as ReceiptCaseInfo,
        tests: [] as ReceiptTestLine[],
        receipts: [] as ReceiptPrevRow[],
      }))
      const methods = payMethods(r)
      const prev = receipts.map((x) => ({
        no: String(x.ReceiptNo ?? x.ReceiptId ?? '-'),
        paid: Number(x.Amount) || 0,
        disc: Number(x.DiscAmt) || 0,
      }))
      const priorPaid = prev.reduce((s, x) => s + x.paid, 0)
      const priorDisc = prev.reduce((s, x) => s + x.disc, 0)
      const hospitalName = settings.hospitalName || DEFAULT_SETTINGS.hospitalName
      const addressLine = escapeHtml(settings.address).replace(/\\n/g, ' | ').replace(/\n/g, ' | ')
      const unitLine = hospitalName.toUpperCase().includes('LORDS')
        ? '<div class="hunit">(A UNIT OF MJJ ENTERPRISES PVT. LTD.)</div>'
        : ''
      const logoUrl = `${window.location.origin}/assets/lords.png?t=${settings.logoTimestamp}`
      const received = Number(r.Amount) || 0
      const testTotalA5 = tests.reduce(
        (s, t) => s + (String(t.CancelTast ?? '').trim() === '1' ? 0 : Number(t.Rate) || 0),
        0
      )
      const testRows =
        tests.length > 0
          ? tests
              .map((t, i) => {
                const cancelled = String(t.CancelTast ?? '').trim() === '1'
                return `<tr><td class="c">${i + 1}</td><td>${escapeHtml(t.TestName ?? t.TestId ?? '-')}${cancelled ? ' (Cancel)' : ''}</td><td class="r">${cancelled ? '0.00' : escapeHtml(t.Rate ?? '-')}</td></tr>`
              })
              .join('')
          : '<tr><td colspan="3" class="c empty">No test lines on this case</td></tr>'

      const win = window.open('', '', 'width=820,height=900')
      if (!win) {
        setError('Popup blocked - allow popups to print')
        return
      }
      win.document.write(`
      <html>
        <head>
          <title>A5 Receipt ${escapeHtml(r.ReceiptNo ?? r.ReceiptId)}</title>
          <style>
            * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            @page { size: A5; margin: 8mm; }
            body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 0; color: #1e293b; font-size: 11px; }
            .page { page-break-after: always; }
            .page:last-child { page-break-after: auto; }
            .header-band { display: flex; align-items: center; gap: 10px; }
            .header-band img.logo { width: 58px; height: auto; }
            .hcenter { flex: 1; text-align: center; }
            .hname { font-size: 17px; font-weight: 800; text-transform: uppercase; color: #92400e; line-height: 1.15; }
            .hunit { font-size: 9px; font-weight: 700; letter-spacing: 1px; color: #b45309; margin-top: 1px; }
            .haddr { font-size: 9px; line-height: 1.45; color: #57534e; margin-top: 3px; }
            .rbox { text-align: right; background: #fffbeb; border: 1px solid #fcd34d; border-radius: 8px; padding: 6px 9px; font-size: 10px; line-height: 1.6; color: #92400e; white-space: nowrap; }
            .gold-bar { height: 3px; border-radius: 2px; background: linear-gradient(90deg, #b45309, #f59e0b, #b45309); margin: 7px 0; }
            .title-ribbon { text-align: center; background: #92400e; color: #fff; font-size: 13px; font-weight: 800; letter-spacing: 3px; border-radius: 6px; padding: 5px 0; }
            .meta-row { display: flex; justify-content: space-between; gap: 8px; font-size: 10px; margin-top: 7px; flex-wrap: wrap; }
            .meta-row .gold { color: #b45309; font-weight: 800; }
            .patient-band { margin-top: 7px; border: 1px solid #e7e5e4; border-radius: 8px; padding: 6px 9px; font-size: 10.5px; }
            .prow { display: flex; gap: 4px; padding: 1px 0; }
            .plbl { font-weight: 800; color: #92400e; min-width: 92px; }
            table.test-tbl { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10.5px; }
            table.test-tbl th { background: #92400e; color: #fff; font-size: 9.5px; text-transform: uppercase; padding: 5px 7px; text-align: left; }
            table.test-tbl td { padding: 4px 7px; border-bottom: 1px solid #f5f5f4; }
            table.test-tbl td.c { text-align: center; }
            table.test-tbl td.r { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
            table.test-tbl td.empty { text-align: center; color: #a8a29e; }
            table.test-tbl tr.total td { background: #fffbeb; font-weight: 800; color: #92400e; border-top: 2px solid #f59e0b; }
            .amount-box { margin-top: 9px; border: 2px solid #f59e0b; border-radius: 10px; padding: 9px 12px; background: #fffbeb; text-align: center; }
            .amt-label { font-size: 9.5px; font-weight: 800; letter-spacing: 2px; color: #b45309; text-transform: uppercase; }
            .amt-value { font-size: 22px; font-weight: 900; color: #78350f; margin: 2px 0; }
            .amt-words { font-size: 10px; font-style: italic; color: #57534e; }
            .sumline { display: flex; justify-content: space-between; font-size: 10.5px; padding: 3px 2px; border-bottom: 1px dashed #e7e5e4; }
            .sumline.sub { padding-left: 14px; font-size: 9.5px; color: #78716c; }
            .sumline.due { font-weight: 800; color: #92400e; border-bottom: none; font-size: 11.5px; }
            .footer { margin-top: 12px; padding-top: 7px; border-top: 1px solid #e7e5e4; display: flex; justify-content: space-between; font-size: 9.5px; color: #a8a29e; }
          </style>
        </head>
        <body>
          <div class="page">
            <div class="header-band">
              <img src="${logoUrl}" class="logo" alt="Logo"/>
              <div class="hcenter">
                <div class="hname">${escapeHtml(hospitalName)}</div>
                ${unitLine}
                <div class="haddr">${addressLine}<br/>Email: ${escapeHtml(settings.email)} | Website: ${escapeHtml(settings.website)}<br/>Phone: ${escapeHtml(settings.phone)}</div>
              </div>
              <div class="rbox">
                <div style="font-size:12px; font-weight:800;">MONEY RECEIPT</div>
                <div>No: <b>${escapeHtml(r.ReceiptNo ?? r.ReceiptId)}</b></div>
                <div>Date: <b>${escapeHtml(fmtDate(r.ReceiptDate))}${r.ReceiptTime ? ` ${escapeHtml(r.ReceiptTime)}` : ''}</b></div>
              </div>
            </div>
            <div class="gold-bar"></div>
            <div class="title-ribbon">MONEY RECEIPT</div>
            <div class="meta-row">
              <span><b>Receipt No:</b> <span class="gold">${escapeHtml(r.ReceiptNo ?? r.ReceiptId)}</span></span>
              <span><b>Case No:</b> <span class="gold">${escapeHtml(r.ReffId ?? '-')}</span></span>
              <span><b>Case Date:</b> <span class="gold">${escapeHtml(caseInfo.CaseDate ?? '-')}</span></span>
            </div>
            <div class="patient-band">
              <div class="prow"><span class="plbl">Patient Name</span><span>:</span><span>${escapeHtml(r.PatientName ?? caseInfo.PatientName ?? '-')}</span></div>
              <div class="prow"><span class="plbl">Age / Sex</span><span>:</span><span>${escapeHtml(caseInfo.Age ?? '-')} / ${escapeHtml(caseInfo.Sex ?? '-')}</span><span class="plbl" style="margin-left:14px;">Phone</span><span>:</span><span>${escapeHtml(r.Phone ?? caseInfo.Phone ?? '-')}</span></div>
              <div class="prow"><span class="plbl">Doctor</span><span>:</span><span>${escapeHtml(caseInfo.DoctorName ? `Dr. ${caseInfo.DoctorName}` : '-')}</span></div>
            </div>
            <table class="test-tbl">
              <thead><tr><th style="width:36px; text-align:center;">Sl</th><th>Test Name</th><th style="width:96px; text-align:right;">Amount</th></tr></thead>
              <tbody>${testRows}<tr class="total"><td colspan="2">TEST TOTAL</td><td class="r">${testTotalA5.toFixed(2)}</td></tr></tbody>
            </table>
            <div class="amount-box">
              <div class="amt-label">Amount Received${methods.length ? ` (${methods.map((m) => escapeHtml(m.Method)).join(' + ')})` : ''}</div>
              <div class="amt-value">Rs. ${received.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
              <div class="amt-words">${escapeHtml(amountInWords(received))}</div>
            </div>
            <div style="margin-top:7px;">
              <div class="sumline"><span>Bill Amount</span><span>${num(r.BillAmount)}</span></div>
              <div class="sumline"><span>Case Discount</span><span>${(Number(caseInfo.DescAmt) || 0).toFixed(2)}</span></div>
              <div class="sumline"><span>Previous Advance (${prev.length})</span><span>${priorPaid.toFixed(2)}</span></div>
              ${prev.map((p) => `<div class="sumline sub"><span>${escapeHtml(p.no)}</span><span>Paid ${p.paid.toFixed(2)}${p.disc ? ` · Disc ${p.disc.toFixed(2)}` : ''}</span></div>`).join('')}
              <div class="sumline"><span>Previous Discount</span><span>${priorDisc.toFixed(2)}</span></div>
              <div class="sumline"><span>Current Discount</span><span>${num(r.DiscAmt)}</span></div>
              ${r.Narration ? `<div class="sumline"><span>Narration</span><span>${escapeHtml(r.Narration)}</span></div>` : ''}
              <div class="sumline due"><span>BALANCE DUE</span><span>${num(r.Balance)}</span></div>
            </div>
            <div class="footer">
              <span>Generated: ${escapeHtml(new Date().toLocaleString('en-IN'))}</span>
              <span>${escapeHtml(hospitalName)}</span>
            </div>
          </div>
        </body>
      </html>`)
      win.document.close()
      setTimeout(() => win.print(), 400)
    } catch (e) {
      console.error('Error printing A5 receipt:', e)
      setError(e instanceof Error ? e.message : 'Could not print receipt')
    } finally {
      setDocBusy(null)
    }
  }

  /**
   * Fixed 6-inch print: exactly half of an A4 sheet (A4 width 210mm x 6in /
   * 152.4mm height). The @page size is fixed so the receipt always prints on
   * a 6" slip — two slips fill one A4 page on continuous / cut 6" stationery.
   *
   * Orientation comes from the print popup toggle (Chrome hides its own
   * Orientation control whenever a page declares a custom @page size, so the
   * choice must live here): landscape prints the wide 210 x 152.4mm slip,
   * portrait prints the tall 152.4 x 210mm slip.
   */
  const printReceiptHalf = async (r: ReceiptRow, orientation: 'portrait' | 'landscape' = 'landscape') => {
    setDocBusy(r.ReceiptId)
    setError('')
    try {
      const settings = await fetchLetterhead()
      const { caseInfo, tests, receipts } = await fetchReceiptCase(r).catch(() => ({
        caseInfo: {
          PatientName: r.PatientName ?? null,
          Phone: r.Phone ?? null,
          GrossAmt: r.GrossAmt ?? null,
        } as ReceiptCaseInfo,
        tests: [] as ReceiptTestLine[],
        receipts: [] as ReceiptPrevRow[],
      }))
      const methods = payMethods(r)
      const prev = receipts.map((x) => ({
        no: String(x.ReceiptNo ?? x.ReceiptId ?? '-'),
        paid: Number(x.Amount) || 0,
        disc: Number(x.DiscAmt) || 0,
      }))
      const priorPaid = prev.reduce((s, x) => s + x.paid, 0)
      const priorDisc = prev.reduce((s, x) => s + x.disc, 0)
      const received = Number(r.Amount) || 0

      const hospitalName = settings.hospitalName || DEFAULT_SETTINGS.hospitalName
      const addressHtml = escapeHtml(settings.address).replace(/\\n/g, '<br/>').replace(/\n/g, '<br/>')
      const unitLine = hospitalName.toUpperCase().includes('LORDS')
        ? '<div style="font-size: 8px; font-weight: 700; letter-spacing: 1px; color: #64748b;">(A UNIT OF MJJ ENTERPRISES PVT. LTD.)</div>'
        : ''
      const logoUrl = `${window.location.origin}/assets/lords.png?t=${settings.logoTimestamp}`

      const testRows =
        tests.length > 0
          ? tests
              .map((t, i) => {
                const cancelled = String(t.CancelTast ?? '').trim() === '1'
                return `
            <tr>
              <td style="text-align:center; width:28px;">${i + 1}</td>
              <td>${escapeHtml(t.TestName ?? t.TestId ?? '-')}${cancelled ? ' (Cancel)' : ''}</td>
              <td style="text-align:center; width:70px;">${t.DeliveryDate ? escapeHtml(String(t.DeliveryDate).slice(0, 10)) : '-'}</td>
              <td class="num">${cancelled ? '0.00' : escapeHtml(t.Rate ?? '-')}</td>
            </tr>`
              })
              .join('')
          : `<tr><td colspan="4" style="text-align:center; color:#94a3b8;">No test lines on this case</td></tr>`
      const testTotal = tests.reduce(
        (s, t) => s + (String(t.CancelTast ?? '').trim() === '1' ? 0 : Number(t.Rate) || 0),
        0
      )

      const win = window.open('', '', 'width=820,height=700')
      if (!win) {
        setError('Popup blocked - allow popups to print')
        return
      }
      // Wide slip in landscape, tall slip in portrait. `.sheet` is the page
      // width minus the 6mm margins on each side.
      const pageSize = orientation === 'portrait' ? '152.4mm 210mm' : '210mm 152.4mm'
      const sheetWidth = orientation === 'portrait' ? '140.4mm' : '198mm'
      win.document.write(`
      <html>
        <head>
          <title>Receipt ${escapeHtml(r.ReceiptNo ?? r.ReceiptId)} (6in ${orientation})</title>
          <style>
            * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            @page { size: ${pageSize}; margin: 6mm; }
            html, body { margin: 0; padding: 0; }
            body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; font-size: 10px; }
            .sheet { width: ${sheetWidth}; }
            .hband { display: flex; align-items: center; gap: 8px; }
            .hband img.logo { width: 46px; height: auto; }
            .hcenter { flex: 1; text-align: center; }
            .hname { font-size: 15px; font-weight: 800; text-transform: uppercase; color: #065f46; line-height: 1.15; }
            .haddr { font-size: 8px; line-height: 1.4; margin-top: 2px; color: #475569; }
            .rbox { text-align: right; background: #ecfdf5; border: 1px solid #6ee7b7; border-radius: 6px; padding: 4px 8px; font-size: 9px; line-height: 1.55; color: #065f46; white-space: nowrap; }
            .rule { height: 2px; border-radius: 2px; background: #059669; margin: 5px 0; }
            table.meta { width: 100%; border-collapse: collapse; border: 1px solid #064e3b; }
            table.meta td { border: none; padding: 2px 5px; font-size: 9.5px; vertical-align: top; }
            table.meta td.k { font-weight: 800; width: 18%; color: #064e3b; }
            table.lines { width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; margin-top: 6px; }
            table.lines thead th { background: #065f46; color: #fff; font-size: 9px; font-weight: 800; text-transform: uppercase; padding: 4px 6px; text-align: left; }
            table.lines tbody td { padding: 3px 6px; font-size: 9.5px; border-top: 1px solid #e2e8f0; }
            table.lines td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; width: 80px; }
            tr.total td { background: #ecfdf5; font-weight: 800; color: #065f46; border-top: 2px solid #059669; }
            .sumbox { margin-top: 6px; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; }
            .sumbox .row { display: flex; justify-content: space-between; padding: 3px 8px; font-size: 10px; border-top: 1px solid #eef2f7; }
            .sumbox .row:first-child { border-top: none; }
            .sumbox .prev { display: flex; justify-content: space-between; gap: 8px; padding: 2px 8px 2px 18px; font-size: 9px; color: #475569; background: #f8fafc; border-top: 1px solid #eef2f7; }
            .sumbox .row.due { background: #065f46; color: #fff; font-weight: 800; font-size: 11px; }
            .words { margin-top: 4px; font-size: 9px; font-style: italic; color: #57534e; text-align: center; }
            .footer { margin-top: 6px; padding-top: 4px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 8.5px; color: #64748b; }
          </style>
        </head>
        <body>
          <div class="sheet">
            <div class="hband">
              <img src="${logoUrl}" class="logo" alt="Logo"/>
              <div class="hcenter">
                <div class="hname">${escapeHtml(hospitalName)}</div>
                ${unitLine}
                <div class="haddr">${addressHtml}<br/>Email: ${escapeHtml(settings.email)} | Website: ${escapeHtml(settings.website)} | Phone: ${escapeHtml(settings.phone)}</div>
              </div>
              <div class="rbox">
                <div style="font-size:11px; font-weight:800; letter-spacing:.5px;">MONEY RECEIPT</div>
                <div>No: <b>${escapeHtml(r.ReceiptNo ?? r.ReceiptId)}</b></div>
                <div>Date: <b>${escapeHtml(fmtDate(r.ReceiptDate))}${r.ReceiptTime ? ` ${escapeHtml(r.ReceiptTime)}` : ''}</b></div>
              </div>
            </div>
            <div class="rule"></div>

            <table class="meta">
              <tr><td class="k">Case No</td><td>: ${escapeHtml(r.ReffId ?? '-')}</td><td class="k">Case Date</td><td>: ${escapeHtml(caseInfo.CaseDate ?? '-')}</td></tr>
              <tr><td class="k">Patient</td><td>: ${escapeHtml(r.PatientName ?? caseInfo.PatientName ?? '-')}</td><td class="k">Age / Sex</td><td>: ${escapeHtml(caseInfo.Age ?? '-')} / ${escapeHtml(caseInfo.Sex ?? '-')}</td></tr>
              <tr><td class="k">Phone</td><td>: ${escapeHtml(r.Phone ?? caseInfo.Phone ?? '-')}</td><td class="k">Doctor</td><td>: ${escapeHtml(caseInfo.DoctorName ? `Dr. ${caseInfo.DoctorName}` : '-')}</td></tr>
            </table>

            <table class="lines">
              <thead><tr><th style="text-align:center;">Sl</th><th>Test</th><th style="text-align:center;">Delivery</th><th style="text-align:right;">Amount</th></tr></thead>
              <tbody>
                ${testRows}
                <tr class="total"><td colspan="3">TEST TOTAL</td><td class="num">${testTotal.toFixed(2)}</td></tr>
              </tbody>
            </table>

            <div class="sumbox">
              <div class="row"><span>Bill Amount</span><span>${num(r.BillAmount)}</span></div>
              <div class="row"><span>Case Discount</span><span>${(Number(caseInfo.DescAmt) || 0).toFixed(2)}</span></div>
              <div class="row"><span>Previous Advance (${prev.length})</span><span>${priorPaid.toFixed(2)}</span></div>
              ${prev.map((p) => `<div class="prev"><span>${escapeHtml(p.no)}</span><span>Paid ${p.paid.toFixed(2)}${p.disc ? ` · Disc ${p.disc.toFixed(2)}` : ''}</span></div>`).join('')}
              <div class="row"><span>Previous Discount</span><span>${priorDisc.toFixed(2)}</span></div>
              <div class="row"><span>Current Discount</span><span>${num(r.DiscAmt)}</span></div>
              <div class="row"><span>Paid Now${methods.length ? ` (${methods.map((m) => escapeHtml(m.Method)).join(' + ')})` : ''}</span><span>${num(r.Amount)}</span></div>
              ${r.Narration ? `<div class="row"><span>Narration</span><span>${escapeHtml(r.Narration)}</span></div>` : ''}
              <div class="row due"><span>BALANCE DUE</span><span>${num(r.Balance)}</span></div>
            </div>
            <div class="words">Rupees ${escapeHtml(amountInWords(received))} Only</div>

            <div class="footer">
              <span>Generated: ${escapeHtml(new Date().toLocaleString('en-IN'))}</span>
              <span>${escapeHtml(hospitalName)}</span>
            </div>
          </div>
        </body>
      </html>`)
      win.document.close()
      setTimeout(() => win.print(), 400)
    } catch (e) {
      console.error('Error printing 6in receipt:', e)
      setError(e instanceof Error ? e.message : 'Could not print receipt')
    } finally {
      setDocBusy(null)
    }
  }

  const loadRecvUsers = async () => {
    if (recvUsersLoaded) return
    try {
      const j = await fetch('/api/auth/users').then((r) => r.json())
      if (j.success && Array.isArray(j.data)) {
        setRecvUsers(
          j.data.map((u: { UserId: number; UserName: string | null }) => ({
            UserId: Number(u.UserId),
            UserName: String(u.UserName ?? ''),
          }))
        )
        if (j.currentUserName) setCurrentUserName(String(j.currentUserName))
      }
    } catch {
      // Dropdown simply stays empty; saving still works (defaults to session user).
    } finally {
      setRecvUsersLoaded(true)
    }
  }

  const openCreate = () => {
    setEditing(false)
    setEditLocked(false)
    setUnlocked(false)
    setUnlockReason('')
    setFallbackPhone('')
    setForm(emptyForm())
    setCaseQuery('')
    setCaseInfo(null)
    setCaseError('')
    setEditHist([])
    setError('')
    setModalOpen(true)
    loadRecvUsers()
  }

  const openEdit = async (rid: string) => {
    setError('')
    setModalOpen(true)
    setEditHist([])
    setUnlocked(false)
    setUnlockReason('')
    setEditLocked(false)
    setCaseInfo(null)
    loadRecvUsers()
    try {
      const res = await fetch(`/api/money-receipts/${rid}`).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Failed to load receipt')
        setModalOpen(false)
        return
      }
      const r = res.data ?? {}
      const pm = Array.isArray(r.paymentMethods) && r.paymentMethods.length ? r.paymentMethods : undefined
      setEditing(true)
      setCaseQuery('')
      setCaseError('')
      // Receipt join already carries the case mobile, so the privileges bar can
      // still appear if the follow-up case lookup fails.
      setFallbackPhone(String(r.Phone ?? r.MobileNo ?? ''))
      const reffId = String(r.ReffId ?? '')
      setForm({
        ReceiptId: String(r.ReceiptId ?? ''),
        ReceiptNo: r.ReceiptNo === null || r.ReceiptNo === undefined ? '' : String(r.ReceiptNo),
        ReffId: reffId,
        ReceiptDate: r.ReceiptDate ? String(r.ReceiptDate).slice(0, 10) : todayStr(),
        ReceiptTime: String(r.ReceiptTime ?? nowTime()).slice(0, 5),
        BillAmount: String(r.BillAmount ?? ''),
        DescPct: r.Desc === null || r.Desc === undefined || r.Desc === '' ? '' : String(r.Desc),
        DescAmt: String(r.DiscAmt ?? '0'),
        Amount: String(r.Amount ?? ''),
        Narration: String(r.Narration ?? ''),
        UserId: r.UserId === null || r.UserId === undefined || r.UserId === '' ? '' : String(r.UserId),
        paymentMethods: (pm ?? [{ method: 'Cash', amount: Number(r.Amount ?? 0) }]).map(
          (m: Record<string, unknown>) => ({
            Method: normalizeMethodLabel(m.method ?? m.Method ?? 'Cash'),
            Amount: (m.amount ?? m.Amount) as number | undefined,
          })
        ),
      })
      // Case context for the live math strip + payment history (legacy parity).
      if (reffId) {
        try {
          const cres = await fetch(`/api/cases/${encodeURIComponent(reffId)}`).then((x) => x.json())
          if (cres.success) {
            const d = cres.data
            setCaseInfo(d)
            const all: ViewHistRow[] = (Array.isArray(d.receipts) ? d.receipts : []).map(
              (x: Record<string, unknown>) => ({
                ReceiptId: String(x.ReceiptId ?? ''),
                ReceiptNo: (x.ReceiptNo as string | null) ?? null,
                ReceiptDate: x.ReceiptDate ? String(x.ReceiptDate).slice(0, 10) : null,
                ReceiptTime: (x.ReceiptTime as string | null) ?? null,
                Amount: (x.Amount as number | null) ?? null,
                DiscAmt: (x.DiscAmt as number | null) ?? null,
              })
            )
            all.sort((a, b) =>
              `${a.ReceiptDate ?? ''}${a.ReceiptId}`.localeCompare(`${b.ReceiptDate ?? ''}${b.ReceiptId}`)
            )
            // Legacy parity: only the LAST (latest) receipt of this Reff No is
            // editable — older ones open locked (see the LOCKED banner).
            if (!all.some((x) => x.ReceiptId === rid)) {
              all.push({
                ReceiptId: rid,
                ReceiptNo: r.ReceiptNo ?? null,
                ReceiptDate: r.ReceiptDate ? String(r.ReceiptDate).slice(0, 10) : null,
                ReceiptTime: (r.ReceiptTime as string | null) ?? null,
                Amount: (r.Amount as number | null) ?? null,
                DiscAmt: (r.DiscAmt as number | null) ?? null,
              })
              all.sort((a, b) =>
                `${a.ReceiptDate ?? ''}${a.ReceiptId}`.localeCompare(`${b.ReceiptDate ?? ''}${b.ReceiptId}`)
              )
            }
            setEditHist(all)
            setEditLocked(all.length > 0 && all[all.length - 1].ReceiptId !== rid)
          }
        } catch {
          // History/math fall back to the receipt's own values.
        }
      }
    } catch {
      setError('Network error loading receipt')
      setModalOpen(false)
    }
  }

  // Deep-link from sampleReceipts: ?receipt=<id>&mode=view|edit auto-opens the modal.
  useEffect(() => {
    const rid = searchParams.get('receipt')
    if (!rid) return
    const t = setTimeout(() => {
      if (searchParams.get('mode') === 'edit') openEdit(rid)
      else openView(rid)
    }, 150)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Deep-link from LaboratoryQuery: ?reffId=<CaseId>&open=new|view opens the
  // same popups as this screen's Edit / View buttons.
  useEffect(() => {
    const caseId = searchParams.get('reffId')
    const open = searchParams.get('open')
    if (!caseId || !open) return
    const t = setTimeout(() => {
      if (open === 'new') {
        openCreate()
        setCaseQuery(caseId)
        setTimeout(() => void fetchCaseForForm(), 120)
      } else {
        void fetch(`/api/money-receipts?${new URLSearchParams({ ReffId: caseId, page: '1', limit: '1' })}`)
          .then((r) => r.json())
          .then((j) => {
            const row = j?.data?.[0]
            if (row?.ReceiptId) void openView(String(row.ReceiptId))
            else {
              openCreate()
              setCaseQuery(caseId)
              setTimeout(() => void fetchCaseForForm(), 120)
            }
          })
          .catch(() => {
            openCreate()
            setCaseQuery(caseId)
            setTimeout(() => void fetchCaseForForm(), 120)
          })
      }
    }, 150)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** ReceiptRow built from the live edit form (for print / WhatsApp). */
  const formToRow = (): ReceiptRow => {
    const bill = numv(form.BillAmount)
    const disc = numv(form.DescAmt)
    const amt = numv(form.Amount)
    return {
      ReceiptId: form.ReceiptId,
      ReceiptNo: null,
      ReffId: form.ReffId || null,
      PatientName: caseInfo?.PatientName ?? null,
      Phone: caseInfo?.Phone ?? null,
      ReceiptDate: form.ReceiptDate,
      ReceiptTime: form.ReceiptTime,
      BillAmount: bill,
      DiscAmt: disc,
      Amount: amt,
      Balance: Math.max(0, bill - disc - amt),
      GrossAmt: null,
      Narration: form.Narration || null,
      paymentMethods: form.paymentMethods.filter((m) => m.Amount && m.Amount !== 0),
    }
  }

  const fetchCaseForForm = async () => {
    const id = caseQuery.trim() || form.ReffId.trim()
    if (!id) {
      setCaseError('Enter a CaseId first')
      return
    }
    setCaseLoading(true)
    setCaseError('')
    try {
      const res = await fetch(`/api/cases/${encodeURIComponent(id)}`).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Case not found')
      const d = res.data
      setCaseInfo(d)
      const isClearedFB = d.clearedViaFB === 1 || d.clearedViaFB === '1' || d.clearedViaFB === true
      const paid = Number(d.ReceiptPaid ?? 0) || 0
      const disc = Number(d.ReceiptDiscount ?? 0) || 0
      const gross = Number(d.GrossAmt ?? 0) || 0
      const due = isClearedFB ? 0 : Math.max(0, gross - paid - disc)
      setForm((f) => ({
        ...f,
        ReffId: String(d.CaseId ?? id),
        BillAmount: String(gross || ''),
        Amount: String(due || ''),
      }))
    } catch (e) {
      setCaseInfo(null)
      setCaseError(e instanceof Error ? e.message : 'Case not found')
    } finally {
      setCaseLoading(false)
    }
  }

  const updateForm = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  /** Patient/case search (legacy Find-by-Name / Find-by-No) for the add form. */
  const runCaseSearch = async () => {
    const q = caseSearchTerm.trim()
    if (q.length < 2) {
      setCaseResults([])
      return
    }
    setCaseSearching(true)
    try {
      const qs = new URLSearchParams({ page: '1', limit: '25' })
      qs.set(findBy === 'name' ? 'patientName' : 'caseNo', q)
      const j = await fetch(`/api/cases?${qs.toString()}`).then((r) => r.json())
      const list: CaseDetail[] = j.success ? j.data ?? [] : []
      setCaseResults(list)
    } catch {
      setCaseResults([])
    } finally {
      setCaseSearching(false)
    }
  }

  const pickCaseResult = async (d: CaseDetail) => {
    setCaseResults([])
    setCaseSearchOpen(false)
    setCaseQuery(String(d.CaseId ?? ''))
    setCaseInfo(d)
    setCaseError('')
    const isClearedFB = d.clearedViaFB === 1 || d.clearedViaFB === '1' || d.clearedViaFB === true
    const paid = Number(d.ReceiptPaid ?? 0) || 0
    const disc = Number(d.ReceiptDiscount ?? 0) || 0
    const gross = Number(d.GrossAmt ?? 0) || 0
    const due = isClearedFB ? 0 : Math.max(0, gross - paid - disc)
    setForm((f) => ({
      ...f,
      ReffId: String(d.CaseId ?? f.ReffId),
      BillAmount: String(gross || ''),
      Amount: String(due || ''),
    }))
  }

  /** Typing Disc % auto-fills Disc Amount = Bill × % (legacy parity). */
  const onDescPct = (value: string) => {
    setForm((p) => {
      const next = { ...p, DescPct: value }
      const pct = Number(value)
      if (value !== '' && !Number.isNaN(pct)) {
        next.DescAmt = String(Math.round(numv(p.BillAmount) * pct) / 100)
      }
      return next
    })
  }

  /** Typing Disc Amount auto-fills Disc % = (DiscAmt × 100) / BillAmount (legacy parity). */
  const onDescAmt = (value: string) => {
    setForm((p) => {
      const next = { ...p, DescAmt: value }
      const bill = numv(p.BillAmount)
      const amt = Number(value)
      if (value !== '' && !Number.isNaN(amt) && bill > 0) {
        next.DescPct = String(Math.round(((amt * 100) / bill) * 100) / 100)
      } else if (value === '' || amt === 0) {
        next.DescPct = ''
      }
      return next
    })
  }

  const save = async () => {
    if (!form.ReffId.trim()) {
      setError('ReffId (CaseId) is required')
      return
    }
    const amount = numv(form.Amount)
    const discAmt = numv(form.DescAmt)
    const billAmt = numv(form.BillAmount)
    const isFirstReceipt = editing && editMrIndex === 0
    const priorPaid = editing
      ? editHist.filter((x) => x.ReceiptId !== form.ReceiptId).reduce((s, x) => s + (Number(x.Amount) || 0), 0)
      : Number(caseInfo?.ReceiptPaid ?? 0)
    const priorSubDisc = editing
      ? editHist.reduce((s, x, idx) => (idx >= 1 && x.ReceiptId !== form.ReceiptId ? s + (Number(x.DiscAmt) || 0) : s), 0)
      : Number(caseInfo?.ReceiptDiscount ?? 0)
    const cBalAmt = Math.max(0, billAmt - priorPaid - priorSubDisc)
    const balAmt = Math.max(0, cBalAmt - amount - (isFirstReceipt ? 0 : discAmt))
    setSaving(true)
    setError('')
    const payload = {
      ReffId: form.ReffId.trim(),
      ReceiptDate: form.ReceiptDate,
      ReceiptTime: form.ReceiptTime,
      BillAmount: billAmt,
      Desc: form.DescPct === '' ? null : numv(form.DescPct),
      DiscAmt: discAmt,
      Amount: amount,
      CBalAmt: cBalAmt,
      BalanceAmt: balAmt,
      Narration: form.Narration.trim() || null,
      Remarks: form.Narration.trim() || (amount < 0 ? 'Refund Money Receipt' : editing ? null : '2nd Money Receipt'),
      ...(form.UserId !== '' ? { UserId: Number(form.UserId) } : {}),
      paymentMethods: form.paymentMethods
        .filter((m) => m.Amount !== 0 && !Number.isNaN(Number(m.Amount)))
        .map((m) => ({ method: normalizeMethodLabel(m.Method), amount: m.Amount })),
    }
    try {
      const url = editing ? `/api/money-receipts/${form.ReceiptId}` : '/api/money-receipts'
      const res = await fetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Failed to save receipt')
        return
      }

      // Loyalty points for the collection — same step the indoor receipt modal
      // performs. Only on create: editing an existing receipt must not earn the
      // same money twice. Non-blocking, so a disabled programme can never fail
      // the receipt itself.
      const earnPhone = String(caseInfo?.Phone ?? caseInfo?.MobileNo ?? '')
        .replace(/\D/g, '')
        .slice(-10)
      const earned = Number(payload.Amount) || 0
      if (!editing && earnPhone.length === 10 && earned > 0) {
        void fetch('/api/v1/loyalty/ledger/earn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone_no: earnPhone,
            bill_amount: earned,
            bill_source: 'OPD',
            bill_no: res.data?.ReceiptNo ?? null,
            created_by: 'Money Receipt',
            remarks: `OPD money receipt ${res.data?.ReceiptNo ?? ''}`.trim(),
          }),
        }).catch(() => undefined)
      }

      setModalOpen(false)
      await load(paging.page)
    } catch {
      setError('Network error while saving receipt')
    } finally {
      setSaving(false)
    }
  }

  /** Audited "Unlock to Edit" for a receipt that is not the case's latest. */
  const unlockReceipt = async () => {
    if (unlockReason.trim().length < 5) {
      setError('Enter a reason (at least 5 characters) to unlock.')
      return
    }
    setUnlocking(true)
    setError('')
    try {
      const res = await fetch(
        `/api/money-receipts/${encodeURIComponent(form.ReceiptId)}/unlock`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: unlockReason.trim() }),
        }
      ).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Could not unlock this receipt')
        return
      }
      setUnlocked(true)
      setUnlockOpen(false)
    } catch {
      setError('Network error while unlocking the receipt')
    } finally {
      setUnlocking(false)
    }
  }

  const handleDelete = async (rid: string) => {    setDeleting(true)
    setError('')
    try {
      const res = await fetch(`/api/money-receipts/${rid}`, { method: 'DELETE' }).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Delete failed')
        setConfirmDel(null)
        return
      }
      setConfirmDel(null)
      await load(paging.page > 1 && rows.length === 1 ? paging.page - 1 : paging.page)
    } catch {
      setError('Network error during delete')
    } finally {
      setDeleting(false)
    }
  }

  const updatePay = (idx: number, patch: Partial<PayMethod>) =>
    setForm((f) => ({
      ...f,
      paymentMethods: f.paymentMethods.map((m, i) => (i === idx ? { ...m, ...patch } : m)),
    }))

  return (
    <div className="flex min-h-0 flex-col gap-3 min-h-[calc(100dvh-32px)] lg:min-h-0" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}>
      {/* ---------------------------------------------------------- hero */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-emerald-950/30 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-emerald-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-teal-500/30" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-cyan-400/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 shadow-lg shadow-emerald-500/40">
                <ReceiptText className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 ring-4 ring-[#070a16]">
                <Banknote className="h-2.5 w-2.5 text-emerald-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" /> Diagnostic collections
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Money{' '}
                <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">
                  Receipt
                </span>
              </h1>
              <p className="mt-1 text-[13px] text-slate-300">
                Collect payments, print receipts and track dues
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-[11px] font-black tabular-nums backdrop-blur">
                  {loading ? 'Syncing…' : `${paging.total.toLocaleString('en-IN')} receipts`}
                </span>
                {!loading && rows.length > 0 && (
                  <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-[11px] font-black tabular-nums text-emerald-200 backdrop-blur">
                    ₹{pageReceived.toLocaleString('en-IN', { maximumFractionDigits: 2 })} this page
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => load(1, { resetPage: true })}
              title="Refresh"
              className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.07] text-slate-200 backdrop-blur transition-all hover:bg-white/15 hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 text-[13px] font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" strokeWidth={3} /> New Receipt
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rise-in flex shrink-0 items-center gap-3 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 text-[12px] font-bold text-red-700 shadow-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white shadow-md shadow-red-500/30">
            <X className="h-4 w-4" />
          </span>
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError('')} className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-black text-red-500 hover:bg-red-100">
            Dismiss
          </button>
        </div>
      )}

      {waNote && !error && (
        <div className="rise-in flex shrink-0 items-center gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 px-4 py-3 text-[12px] font-bold text-emerald-800 shadow-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-md shadow-emerald-500/30">
            <MessageCircle className="h-4 w-4" />
          </span>
          <span className="flex-1">{waNote}</span>
          <button type="button" onClick={() => setWaNote('')} className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-black text-emerald-600 hover:bg-emerald-100">
            Dismiss
          </button>
        </div>
      )}

      {/* ---------------------------------------------------------- filters */}
      <section className="shrink-0 rounded-3xl border border-white bg-white p-4 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)] sm:p-5">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 shadow-sm transition-all focus-within:border-emerald-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-100 sm:max-w-[240px]">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              placeholder="Search receipt no, case, party…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1, { resetPage: true })}
              className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none placeholder:text-slate-400"
            />
          </label>
          <input
            className="h-[42px] shrink-0 rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 text-[12px] font-semibold text-slate-700 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100 sm:w-44"
            placeholder="ReffId / CaseId"
            value={reffId}
            onChange={(e) => setReffId(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load(1, { resetPage: true })}
          />
          <label className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 shadow-sm transition-all focus-within:border-emerald-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-100">
            <CalendarDays className="h-4 w-4 shrink-0 text-emerald-500" />
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="bg-transparent text-[12px] font-bold text-slate-700 outline-none" />
          </label>
          <span className="pb-2.5 text-xs font-black text-slate-300">→</span>
          <label className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 shadow-sm transition-all focus-within:border-emerald-400 focus-within:bg-white focus-within:ring-4 focus:ring-emerald-100">
            <CalendarDays className="h-4 w-4 shrink-0 text-emerald-500" />
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="bg-transparent text-[12px] font-bold text-slate-700 outline-none" />
          </label>
          <button
            type="button"
            role="switch"
            aria-checked={isRefund}
            onClick={() => setIsRefund(!isRefund)}
            title="Show refunds only"
            className={`inline-flex h-[42px] shrink-0 items-center gap-2 rounded-2xl border px-3.5 text-[12px] font-black shadow-sm transition-all ${
              isRefund
                ? 'border-transparent bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30'
                : 'border-slate-200 bg-slate-50/60 text-slate-500 hover:border-amber-300 hover:text-amber-600'
            }`}
          >
            <span className={`flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${isRefund ? 'justify-end bg-white/30' : 'justify-start bg-slate-300'}`}>
              <span className="h-3 w-3 rounded-full bg-white shadow" />
            </span>
            Refunds only
          </button>
          <button
            type="button"
            onClick={() => {
              setSearch('')
              setReffId('')
              setFromDate('')
              setToDate('')
              setIsRefund(false)
            }}
            title="Clear filters"
            className="inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 text-xs font-black text-slate-500 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.97]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Clear
          </button>
          <button
            type="button"
            onClick={() => load(1, { resetPage: true })}
            className="inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 text-xs font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Search className="h-3.5 w-3.5" /> Search
          </button>
        </div>
      </section>

      {/* ---------------------------------------------------------- table */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="scroll-green overflow-x-auto">
          <table className="w-full min-w-[1240px] border-collapse text-[12px]">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gradient-to-r from-emerald-950 via-teal-900 to-emerald-950 text-left text-[10px] font-black uppercase tracking-[0.12em] text-white shadow-[0_2px_0_0_rgba(52,211,153,0.55)]">
                <th className="px-4 py-3.5 text-center">Actions</th>
                <th className="px-4 py-3.5">Sl No</th>
                <th className="px-4 py-3.5">Receipt</th>
                <th className="px-4 py-3.5">MR#</th>
                <th className="px-4 py-3.5">Case / Patient</th>
                <th className="px-4 py-3.5">Reff No</th>
                <th className="px-4 py-3.5">Date</th>
                <th className="px-4 py-3.5 text-right">Bill</th>
                <th className="px-4 py-3.5 text-right">Disc</th>
                <th className="px-4 py-3.5 text-right">Received</th>
                <th className="px-4 py-3.5 text-right">Due</th>
                <th className="px-4 py-3.5">Narration</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={12} className="px-4 py-6">
                    <div className="space-y-2">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <div key={i} className="flex animate-pulse items-center gap-3 rounded-2xl bg-slate-50 p-3">
                          <div className="h-10 w-10 rounded-2xl bg-slate-200" />
                          <div className="h-3 flex-1 rounded bg-slate-100" />
                          <div className="h-7 w-24 rounded-xl bg-slate-200" />
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-14 text-center">
                    <div className="flex flex-col items-center gap-1">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-500">
                        <Inbox className="h-6 w-6" />
                      </span>
                      <p className="mt-2 text-[13px] font-bold text-slate-600">No receipts found.</p>
                      <p className="text-[11px] font-medium text-slate-400">Widen the date range or clear the search.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  const negative = Number(r.Amount ?? 0) < 0
                  const due = Number(r.Balance ?? 0)
                  return (
                    <tr key={r.ReceiptId} className={`group border-b border-slate-50 transition-colors last:border-0 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-emerald-50/60`}>
                      <td className="px-4 py-2">
                        <div className="inline-flex items-center gap-0.5 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                          <button
                            type="button"
                            onClick={() => openEdit(r.ReceiptId)}
                            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-blue-500 hover:text-white hover:shadow-md hover:shadow-blue-500/30"
                            title="Edit"
                          >
                            <PencilLine className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openView(r.ReceiptId)}
                            disabled={viewLoading}
                            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-slate-600 hover:text-white hover:shadow-md disabled:opacity-50"
                            title="View Only"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {r.ReffId ? (
                            <Link
                              href={`/CaseFlowExplorer?caseId=${encodeURIComponent(r.ReffId)}`}
                              title="Trace Flow"
                              className="rounded-lg p-1.5 text-cyan-500 transition-all hover:bg-cyan-500 hover:text-white hover:shadow-md hover:shadow-cyan-500/30"
                            >
                              <Network className="h-4 w-4" />
                            </Link>
                          ) : (
                            <span
                              title="No case linked"
                              className="cursor-not-allowed rounded-lg p-1.5 text-slate-200"
                            >
                              <Network className="h-4 w-4" />
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setHistoryFor(r)}
                            className="rounded-lg p-1.5 text-amber-500 transition-all hover:bg-amber-500 hover:text-white hover:shadow-md hover:shadow-amber-500/30"
                            title="Version Control & Diff"
                          >
                            <History className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => sendWhatsApp(r)}
                            disabled={waSending === r.ReceiptId}
                            className="rounded-lg p-1.5 text-emerald-500 transition-all hover:bg-emerald-500 hover:text-white hover:shadow-md hover:shadow-emerald-500/30 disabled:opacity-50"
                            title="Send WhatsApp"
                          >
                            {waSending === r.ReceiptId ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <MessageCircle className="h-4 w-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintPopup(r)}
                            disabled={docBusy === r.ReceiptId}
                            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-emerald-600 hover:text-white hover:shadow-md hover:shadow-emerald-500/30 disabled:opacity-50"
                            title="Print / PDF (6in half-A4)"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => printReceiptA5(r)}
                            disabled={docBusy === r.ReceiptId}
                            className="rounded-lg p-1.5 text-amber-500 transition-all hover:bg-amber-500 hover:text-white hover:shadow-md hover:shadow-amber-500/30 disabled:opacity-50"
                            title="Print A5 compact receipt"
                          >
                            <Receipt className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadReceipt(r)}
                            disabled={docBusy === r.ReceiptId}
                            className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-cyan-500 hover:text-white hover:shadow-md hover:shadow-cyan-500/30 disabled:opacity-50"
                            title="Download PDF"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          {confirmDel === r.ReceiptId ? (
                            <span className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => handleDelete(r.ReceiptId)}
                                className="rounded-lg bg-red-600 px-2 py-1 text-[10px] font-black text-white hover:bg-red-700"
                              >
                                {deleting ? '…' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDel(null)}
                                className="rounded-lg bg-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-300"
                              >
                                No
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDel(r.ReceiptId)}
                              className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-500/30"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-slate-500 tabular-nums">
                        {(paging.page - 1) * paging.limit + i + 1}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="block whitespace-nowrap font-mono text-[11px] font-black text-emerald-700">{r.ReceiptNo ?? r.ReceiptId}</span>
                        <span className="block font-mono text-[10px] text-slate-400">{r.ReceiptId}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span className="inline-block rounded-lg bg-indigo-600 px-2 py-0.5 font-mono text-[10px] font-black text-white shadow-sm">
                          #{r.MRSeqNo ?? '-'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-[10px] font-black text-white shadow-md shadow-emerald-500/25">
                            {initialsOf(r.PatientName ?? r.ReffId)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-slate-900">{r.PatientName ?? r.ReffId ?? '-'}</span>
                            <span className="block truncate text-[11px] font-semibold text-slate-400">{r.ReffId} {r.Phone ? `· ${r.Phone}` : ''}</span>
                          </span>
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] font-bold text-slate-600">{r.ReffId ?? '-'}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-slate-600 tabular-nums">
                        {fmtDate(r.ReceiptDate)}
                        {r.ReceiptTime ? <span className="block text-[11px] font-medium text-slate-400">{r.ReceiptTime}</span> : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold text-slate-600 tabular-nums">
                        {num(r.BillAmount)}
                        {(Number(r.DescAmtCase) || 0) > 0 && (
                          <span className="block text-[10px] font-bold text-violet-500" title="Case-level discount (already adjusted in the bill)">
                            −{num(r.DescAmtCase)} case disc
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                        {(Number(r.DiscAmt) || 0) > 0 ? (
                          <span>
                            <span className="rounded-lg bg-red-50 px-1.5 py-0.5 font-bold text-red-600">{num(r.DiscAmt)}</span>
                            {(Number(r.Desc) || 0) > 0 && (
                              <span className="block text-[10px] font-semibold text-slate-400">
                                {Number(r.Desc).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                        <span className={`inline-block rounded-xl px-2.5 py-1 text-[12px] font-black shadow-sm ${negative ? 'bg-gradient-to-r from-rose-500 to-red-500 text-white shadow-red-500/25' : 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-emerald-500/25'}`}>
                          {num(r.Amount)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                        <span className={`font-black ${due > 0 ? 'text-amber-600' : 'text-slate-400'}`}>{num(r.Balance)}</span>
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-2.5 text-[11px] font-medium text-slate-500" title={r.Narration ?? ''}>{r.Narration}</td>
                      
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
            Showing <strong className="font-black text-slate-800">{showingFrom}–{showingTo}</strong> of{' '}
            <strong className="font-black text-slate-800">{paging.total.toLocaleString('en-IN')}</strong> entries
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={paging.page <= 1}
              onClick={() => load(paging.page - 1)}
              className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-black text-slate-600 shadow-sm transition-all hover:border-emerald-300 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-black text-white shadow-md tabular-nums">
              {paging.page}/{Math.max(paging.totalPages, 1)}
            </span>
            <button
              type="button"
              disabled={paging.page >= paging.totalPages}
              onClick={() => load(paging.page + 1)}
              className="flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-black text-white shadow-md transition-all hover:bg-gradient-to-r hover:from-emerald-600 hover:to-teal-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- view-only modal */}
      {(viewing || viewLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          {/* View popup: legacy xl width + 100px, matching the edit/add popups. */}
          <div className="rise-in flex max-h-[92vh] w-full max-w-[676px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-indigo-900 via-indigo-800 to-violet-700 px-5 py-4 text-white">
              <div className="orb right-[-10%] top-[-80%] h-[10rem] w-[10rem] bg-white/20" aria-hidden />
              <div className="relative flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                  <Eye className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-[15px] font-black">
                    View Receipt {viewing ? (viewing.ReceiptNo ?? viewing.ReceiptId) : '…'}
                  </h2>
                  <p className="truncate text-[11px] font-semibold text-indigo-100">
                    {viewing?.PatientName ?? viewCase?.PatientName ?? 'Receipt detail'}
                    {viewing?.ReffId ? ` · Case ${viewing.ReffId}` : ''}
                  </p>
                </div>
                <HeaderBarcode
                  key={viewing?.ReffId ?? 'none'}
                  reffId={viewing?.ReffId ?? null}
                  label="CASE"
                />
                <button
                  type="button"
                  onClick={() => {
                    setViewing(null)
                    setViewCase(null)
                    setViewReceipts([])
                  }}
                  className="shrink-0 rounded-full bg-white/15 p-1.5 transition hover:bg-white/30"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {viewLoading || !viewing ? (
                <div className="space-y-2 py-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex animate-pulse items-center gap-3 rounded-xl bg-slate-50 p-3">
                      <div className="h-3 w-24 rounded bg-slate-200" />
                      <div className="h-3 flex-1 rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {/* locked banner — mirrors legacy view mode */}
                  <div className="flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-red-500 to-red-700 px-3 py-2 text-white shadow-md shadow-red-500/30 ring-1 ring-white/30">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/20">
                      <Lock className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <p className="text-[12px] font-black tracking-wider">THIS RECEIPT IS LOCKED</p>
                      <p className="text-[10px] font-medium text-white/85">
                        View mode only — editing is not allowed. To make changes, click the Edit button.
                      </p>
                    </div>
                  </div>

                  {/* Cards & Loyalty Privileges - visible in view mode too, but
                      locked: reception can see the patient's card/points while
                      the receipt is read-only. */}
                  {(viewing.Phone ?? viewCase?.Phone ?? viewCase?.MobileNo) ? (
                    <CardPrivilegesInline
                      phone={String(viewing.Phone ?? viewCase?.Phone ?? viewCase?.MobileNo ?? '')}
                      patientName={String(viewing.PatientName ?? viewCase?.PatientName ?? '')}
                      amount={Number(viewing.Amount) || 0}
                      disabled
                      context="OPD"
                    />
                  ) : null}

                  {/* receipt + case fields */}
                  <div className="grid grid-cols-3 gap-1.5">                    {[
                      { k: 'Receipt No', v: viewing.ReceiptNo ?? viewing.ReceiptId },
                      { k: 'Receipt Date', v: `${fmtDate(viewing.ReceiptDate)}${viewing.ReceiptTime ? ` ${viewing.ReceiptTime}` : ''}` },
                      { k: 'Case No', v: viewing.ReffId ?? '—' },
                      { k: 'Case Date', v: viewCase?.CaseDate ? fmtDate(viewCase.CaseDate) : '—' },
                      { k: 'Patient Name', v: viewing.PatientName ?? viewCase?.PatientName ?? '—' },
                      {
                        k: 'Age / Sex',
                        v: `${viewCase?.Age ?? '—'} / ${viewCase?.Sex ?? '—'}`,
                      },
                      { k: 'Phone', v: viewing.Phone ?? viewCase?.Phone ?? '—' },
                      {
                        k: 'Doctor',
                        v: viewCase?.DoctorName ? `Dr. ${viewCase.DoctorName}` : '—',
                      },
                      { k: 'Bill Amount', v: `Rs. ${num(viewing.BillAmount)}`, mono: true },
                      { k: 'Case Discount', v: `Rs. ${num(viewCase?.DescAmt)}`, mono: true },
                    ].map((f) => (
                      <div key={f.k} className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2">
                        <p className="text-[9px] font-black tracking-wider text-slate-400 uppercase">{f.k}</p>
                        <p
                          className={`mt-0.5 truncate text-[12px] font-bold text-slate-800 ${'mono' in f && f.mono ? 'tabular-nums' : ''}`}
                          title={String(f.v)}
                        >
                          {f.v}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* bill math panel — Total Bill − Discount − Total Paid = status */}
                  {(() => {
                    const bill = Number(viewing.BillAmount) || 0
                    const disc = Number(viewing.DiscAmt) || 0
                    const paid = viewReceipts.length
                      ? viewReceipts.reduce((s, x) => s + (Number(x.Amount) || 0), 0)
                      : Number(viewing.Amount) || 0
                    const due = Number(viewing.Balance ?? Math.max(0, bill - disc - paid))
                    const full = due <= 0
                    return (
                      <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 text-white shadow-lg">
                        <div className="flex items-center justify-center gap-2 border-b border-white/10 px-4 py-2.5 text-[11px] font-black tracking-[0.25em] text-emerald-100 uppercase">
                          <span className={`h-2 w-2 rounded-full ${full ? 'animate-pulse bg-emerald-300' : 'bg-amber-300'}`} />
                          {full ? 'Payment complete · Zero due' : 'Payment pending · Balance due'}
                          <span className={`h-2 w-2 rounded-full ${full ? 'animate-pulse bg-emerald-300' : 'bg-amber-300'}`} />
                        </div>
                        <div className="flex items-stretch justify-center gap-1.5 px-3 py-3 text-center">
                          {[
                            { l: 'Total Bill', v: bill },
                            { l: 'Discount', v: disc },
                            { l: 'Total Paid', v: paid },
                          ].map((c, i) => (
                            <div key={c.l} className="flex items-center gap-2 sm:gap-3">
                              {i > 0 && <span className="text-lg font-light text-white/30">−</span>}
                              <div className="min-w-[86px] rounded-2xl border border-white/10 bg-white/[0.07] px-3 py-2 backdrop-blur">
                                <p className="text-[9px] font-bold tracking-wider text-white/60 uppercase">{c.l}</p>
                                <p className="mt-0.5 text-lg font-black tabular-nums">₹{c.v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                              </div>
                            </div>
                          ))}
                          <div className="flex items-center gap-2 sm:gap-3">
                            <span className="text-lg font-light text-white/30">=</span>
                            <div
                              className={`min-w-[104px] rounded-2xl px-3 py-2 backdrop-blur ${
                                full
                                  ? 'border-2 border-emerald-300/60 bg-emerald-400/20 shadow-lg shadow-emerald-500/20'
                                  : 'border-2 border-amber-300/60 bg-amber-400/20 shadow-lg shadow-amber-500/20'
                              }`}
                            >
                              <p className={`text-[9px] font-black tracking-wider uppercase ${full ? 'text-emerald-200' : 'text-amber-200'}`}>
                                {full ? 'Paid in full' : 'Balance due'}
                              </p>
                              <p className="mt-0.5 text-xl font-black tabular-nums">₹{due.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })()}

                  {/* payment history across the case */}
                  <div className="overflow-hidden rounded-2xl border border-slate-200">
                    <div className="flex items-center justify-between bg-gradient-to-r from-indigo-900 to-indigo-700 px-4 py-2 text-[12px] font-bold text-white">
                      <span>Payment History ({viewReceipts.length || 1} Receipt{viewReceipts.length === 1 ? '' : 's'})</span>
                      {viewing.ReffId && <span className="text-[11px] font-semibold text-white/75">Case: {viewing.ReffId}</span>}
                    </div>
                    <div className="max-h-28 space-y-1 overflow-y-auto p-2">
                      {(viewReceipts.length
                        ? viewReceipts
                        : [
                            {
                              ReceiptId: viewing.ReceiptId,
                              ReceiptNo: viewing.ReceiptNo ?? null,
                              ReceiptDate: viewing.ReceiptDate ? String(viewing.ReceiptDate).slice(0, 10) : null,
                              ReceiptTime: viewing.ReceiptTime ?? null,
                              Amount: viewing.Amount ?? null,
                              DiscAmt: viewing.DiscAmt ?? null,
                            },
                          ]
                      ).map((h, i) => {
                        const current = h.ReceiptId === viewing.ReceiptId
                        return (
                          <div
                            key={`${h.ReceiptId}-${i}`}
                            className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[12px] ${
                              current
                                ? 'border-[1.5px] border-sky-500 bg-sky-50'
                                : 'border border-transparent bg-slate-50'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-white ${
                                  current ? 'bg-sky-500' : 'bg-slate-400'
                                }`}
                              >
                                {i + 1}
                              </span>
                              <span className="truncate font-bold text-slate-800">
                                {h.ReceiptNo ?? h.ReceiptId}
                              </span>
                              <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                                {h.ReceiptDate ? fmtDate(h.ReceiptDate) : ''}
                              </span>
                              {current && (
                                <span className="shrink-0 rounded bg-blue-600 px-1.5 py-px text-[9px] font-black text-white">
                                  Current
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 font-bold text-emerald-700 tabular-nums">
                              ₹{Number(h.Amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* payment methods */}
                  <div className="rounded-2xl border border-slate-200 p-3">
                    <p className="text-[11px] font-black tracking-wider text-indigo-900 uppercase">
                      Payment Breakdown
                      <span className="ml-2 rounded bg-indigo-800 px-1.5 py-0.5 text-[10px] text-white">
                        MR #{viewReceipts.findIndex((x) => x.ReceiptId === viewing.ReceiptId) + 1 || 1}
                      </span>
                    </p>
                    {payMethods(viewing).length === 0 ? (
                      <p className="mt-2 text-[12px] font-semibold text-slate-400">No split methods recorded.</p>
                    ) : (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {payMethods(viewing).map((m, i) => (
                          <div key={i} className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                            <p className="text-[9px] font-black tracking-wider text-slate-400 uppercase">
                              Payment #{i + 1} · {m.Method}
                            </p>
                            <p className="mt-0.5 text-[15px] font-black text-slate-900 tabular-nums">
                              ₹{Number(m.Amount ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {viewing.Narration && (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3">
                      <p className="text-[11px] font-bold text-slate-500">Narration</p>
                      <p className="mt-1 text-[12px] font-semibold text-slate-700">{viewing.Narration}</p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
                    <button
                      type="button"
                      onClick={() => {
                        setViewing(null)
                        setViewCase(null)
                        setViewReceipts([])
                      }}
                      className="flex-1 rounded-xl bg-slate-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-600"
                    >
                      Cancel
                    </button>
                    {viewing.ReffId && (
                      <Link
                        href={`/CaseFlowExplorer?caseId=${encodeURIComponent(viewing.ReffId)}`}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-black text-white transition hover:bg-cyan-700"
                      >
                        <Network className="h-4 w-4" /> Trace
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setViewing(null)
                        setPrintPopup(viewing)
                      }}
                      disabled={docBusy === viewing.ReceiptId}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-black text-white transition hover:bg-orange-600 disabled:opacity-50"
                    >
                      <Printer className="h-4 w-4" /> Print
                    </button>
                    <button
                      type="button"
                      onClick={() => printReceiptA5(viewing)}
                      disabled={docBusy === viewing.ReceiptId}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-900 via-purple-800 to-pink-700 px-4 py-2.5 text-[13px] font-black text-white shadow transition hover:brightness-110 disabled:opacity-50"
                    >
                      Print 2 <span className="rounded-lg bg-white/20 px-1.5 py-px text-[10px]">A5</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------- create/edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          {/* Width: legacy-equivalent xl/2xl, widened by 100px each as asked
              (576→676 new receipt, 672→772 edit receipt). */}
          <div className={`rise-in flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ${editing ? 'max-w-[772px]' : 'max-w-[676px]'}`}>
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-emerald-800 to-teal-700 px-5 py-4 text-white">
              <div className="orb right-[-10%] top-[-80%] h-[10rem] w-[10rem] bg-white/20" aria-hidden />
              <div className="relative flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                  <ReceiptText className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-[15px] font-black">{editing ? 'Edit Receipt' : 'New Money Receipt'}</h2>
                  <p className="truncate text-[11px] font-semibold text-emerald-100">
                    {editing
                      ? `${form.ReceiptId}${caseInfo?.PatientName ? ` · ${caseInfo.PatientName}` : ''}${form.ReffId ? ` · Case ${form.ReffId}` : ''}`
                      : 'Collect a payment against a case'}
                  </p>
                </div>
                <HeaderBarcode key={form.ReffId || 'none'} reffId={form.ReffId || null} />
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="shrink-0 rounded-full bg-white/15 p-1.5 transition hover:bg-white/30"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {error && (
                <div className="mb-3 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-[12px] font-bold text-red-700">{error}</div>
              )}

              {/* Locked banner — legacy parity: only the last receipt of a Reff No is editable */}
              {editing && editLocked && !unlocked && (
                <div
                  className="mb-3 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-white/30 px-4 py-3.5 text-white shadow-[0_8px_30px_rgba(213,0,0,0.4)]"
                  style={{ background: 'linear-gradient(135deg, #ff1744 0%, #d50000 100%)' }}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20">
                    <Lock className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-black tracking-wider">THIS RECEIPT IS LOCKED</p>
                    <p className="mt-0.5 text-[11.5px] font-medium text-white/90">
                      This is not the last receipt for case {form.ReffId || '—'}, so editing is not
                      allowed. Unlock it with a justification to make a correction.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUnlockReason('')
                      setError('')
                      setUnlockOpen(true)
                    }}
                    className="shrink-0 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 py-1.5 text-[11px] font-black text-white shadow transition hover:brightness-110"
                  >
                    <Unlock className="mr-1 inline h-3.5 w-3.5" /> Unlock to Edit
                  </button>
                </div>
              )}
              {editing && editLocked && unlocked && (
                <div className="mb-3 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11.5px] font-bold text-emerald-800">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                  Unlocked for editing. The reason you gave is recorded in the audit trail.
                </div>
              )}
              <fieldset
                disabled={(editing && editLocked && !unlocked) || false}
                className={editing && editLocked && !unlocked ? 'opacity-60' : undefined}
              >

              {!editing && (
                <div className="mb-4 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[10px] font-black tracking-wider text-emerald-700 uppercase">
                      <UserSearch className="h-3.5 w-3.5" /> Load case dues
                    </span>
                    {/* legacy Find: By Name / By No */}
                    <span className="flex items-center gap-3 text-[11px] font-bold text-emerald-800">
                      <span className="text-[10px] tracking-wider text-emerald-600 uppercase">Find by</span>
                      <label className="flex cursor-pointer items-center gap-1">
                        <input type="radio" name="findBy" checked={findBy === 'name'} onChange={() => setFindBy('name')} className="h-3.5 w-3.5 accent-emerald-700" />
                        Name
                      </label>
                      <label className="flex cursor-pointer items-center gap-1">
                        <input type="radio" name="findBy" checked={findBy === 'no'} onChange={() => setFindBy('no')} className="h-3.5 w-3.5 accent-emerald-700" />
                        No
                      </label>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <input
                      className={`${inputCls} min-w-0 flex-1`}
                      placeholder={findBy === 'name' ? 'Search patient name…' : 'Search case / receipt no…'}
                      value={caseQuery}
                      onChange={(e) => setCaseQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && fetchCaseForForm()}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCaseSearchTerm(findBy === 'name' ? caseQuery : caseQuery)
                        setCaseSearchOpen(true)
                        setTimeout(() => runCaseSearch(), 0)
                      }}
                      title="Open patient picker"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 text-[12px] font-black text-white transition hover:bg-indigo-800"
                    >
                      <Users className="h-3.5 w-3.5" /> Pick patient
                    </button>
                    <button
                      type="button"
                      onClick={fetchCaseForForm}
                      disabled={caseLoading}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-[12px] font-black text-white transition hover:bg-emerald-800 disabled:opacity-60"
                    >
                      {caseLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                      Fetch
                    </button>
                  </div>
                  {caseError && <p className="mt-1.5 text-[11px] font-bold text-red-600">{caseError}</p>}
                  {caseInfo && (
                    <div className="mt-2 rounded-xl bg-white p-2.5 text-[11px] font-semibold text-slate-600">
                      <div className="truncate text-[12px] font-black text-slate-800">
                        {caseInfo.PatientName} <span className="font-semibold text-slate-400">· {caseInfo.Phone}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
                        <span>Gross <strong className="text-slate-800">₹{num(caseInfo.GrossAmt)}</strong></span>
                        <span>Paid <strong className="text-emerald-700">₹{num(caseInfo.ReceiptPaid)}</strong></span>
                        {caseInfo.clearedViaFB ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-700">
                            CLEARED VIA FINAL BILL · ZERO DUE
                          </span>
                        ) : (
                          <span>Due <strong className="text-red-600">₹{num(Math.max(0, (Number(caseInfo.GrossAmt) || 0) - (Number(caseInfo.ReceiptPaid) || 0) - (Number(caseInfo.ReceiptDiscount) || 0)))}</strong></span>
                        )}
                        <span>{(caseInfo.receipts ?? []).length} prev receipts · {(caseInfo.tests ?? []).length} tests</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Cards & loyalty - the same panel the indoor receipt screen and
                  Case Entry embed. Informational: the OPD bill owns the actual
                  discount, while points for this collection are earned on save. */}
              {caseInfo?.Phone || caseInfo?.MobileNo || fallbackPhone ? (
                <div className="mb-3">
                  <CardPrivilegesInline
                    phone={String(caseInfo?.Phone || caseInfo?.MobileNo || fallbackPhone)}
                    patientName={String(caseInfo?.PatientName ?? '')}
                    amount={numv(form.Amount) || numv(form.BillAmount)}
                    disabled={Boolean(editing && editLocked && !unlocked)}
                    context="OPD"
                  />
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <div className={editing ? '' : 'col-span-2'}>
                  <label className={labelCls}>ReffId / CaseId *</label>
                  <input
                    className={inputCls}
                    value={form.ReffId}
                    onChange={(e) => updateForm({ ReffId: e.target.value })}
                    placeholder="e.g. 000013/26-27"
                    disabled={Boolean(editing)}
                  />
                </div>
                {editing && (
                  <div>
                    <label className={labelCls}>Receipt No</label>
                    <input
                      className={`${inputCls} tabular-nums`}
                      value={form.ReceiptNo || '—'}
                      disabled
                    />
                  </div>
                )}
                {editing && (
                  <div className="col-span-2 grid grid-cols-2 gap-3 rounded-2xl border border-sky-100 bg-sky-50/50 p-3 sm:grid-cols-3">
                    {[
                      { k: 'Case No', v: form.ReffId || '—' },
                      { k: 'Case Date', v: caseInfo?.CaseDate ? fmtDate(caseInfo.CaseDate) : '—' },
                      { k: 'Patient Name', v: caseInfo?.PatientName ?? '—' },
                      {
                        k: 'Age / Sex',
                        v: `${caseInfo?.Age ?? '—'} / ${caseInfo?.Sex ?? '—'}`,
                      },
                      { k: 'Phone', v: caseInfo?.Phone ?? '—' },
                      {
                        k: 'Doctor',
                        v: caseInfo?.DoctorName ? `Dr. ${caseInfo.DoctorName}` : '—',
                      },
                    ].map((f) => (
                      <div key={f.k}>
                        <p className="text-[9px] font-black tracking-wider text-slate-400 uppercase">{f.k}</p>
                        <p className="mt-0.5 truncate text-[12px] font-bold text-slate-800" title={String(f.v)}>
                          {f.v}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
                <div>
                  <label className={labelCls}>Receipt Date</label>
                  <input
                    type="date"
                    className={inputCls}
                    value={form.ReceiptDate}
                    onChange={(e) => updateForm({ ReceiptDate: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Time</label>
                  <input
                    type="time"
                    className={inputCls}
                    value={form.ReceiptTime}
                    onChange={(e) => updateForm({ ReceiptTime: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelCls}>Bill Amount</label>
                  <input
                    className={inputCls}
                    value={form.BillAmount}
                    onChange={(e) => updateForm({ BillAmount: e.target.value })}
                    inputMode="decimal"
                  />
                </div>
                <div>
                  <label className={labelCls}>Disc %</label>
                  <input
                    className={inputCls}
                    value={form.DescPct}
                    onChange={(e) => onDescPct(e.target.value)}
                    inputMode="decimal"
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className={labelCls}>Discount</label>
                  <input
                    className={inputCls}
                    value={form.DescAmt}
                    onChange={(e) => onDescAmt(e.target.value)}
                    inputMode="decimal"
                  />
                </div>
                <div>
                  <label className={labelCls}>Total Received Amt</label>
                  <input
                    className={`${inputCls} tabular-nums`}
                    value={(() => {
                      const current = numv(form.Amount)
                      const others =
                        editing
                          ? editHist
                              .filter((x) => x.ReceiptId !== form.ReceiptId)
                              .reduce((s, x) => s + (Number(x.Amount) || 0), 0)
                          : 0
                      return num(others + current)
                    })()}
                    disabled
                  />
                </div>
                <div className="col-span-2 rounded-2xl bg-slate-50 p-3">
                  <label className={`${labelCls} ${Number(form.Amount) < 0 ? '!text-red-600' : ''}`}>
                    Actual Receipt (negative = refund)
                  </label>
                  <input
                    className={`${inputCls} !bg-white !text-[15px] !font-black tabular-nums`}
                    value={form.Amount}
                    onChange={(e) => updateForm({ Amount: e.target.value })}
                    placeholder="e.g. 500 or -200"
                    inputMode="decimal"
                  />
                </div>
                <div className="col-span-2 grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Received By</label>
                    <select
                      className={inputCls}
                      value={form.UserId}
                      onChange={(e) => updateForm({ UserId: e.target.value })}
                    >
                      <option value="">Session user (default)</option>
                      {recvUsers.map((u) => (
                        <option key={u.UserId} value={u.UserId}>
                          {u.UserName || `User ${u.UserId}`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Current User</label>
                    <input
                      className={inputCls}
                      value={currentUserName || '—'}
                      disabled
                    />
                  </div>
                </div>
                <div className="col-span-2">
                  <label className={labelCls}>Payment Methods</label>
                  <div className="space-y-2">
                    {form.paymentMethods.map((m, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <select
                          className={`${inputCls} flex-1`}
                          value={m.Method}
                          onChange={(e) => updatePay(i, { Method: e.target.value })}
                        >
                          <option value="Cash">Cash</option>
                          <option value="UPI">UPI</option>
                          <option value="Bank">Bank</option>
                          <option value="Card">Card</option>
                          <option value="Cheque">Cheque</option>
                        </select>
                        <input
                          className={`${inputCls} flex-1 tabular-nums`}
                          placeholder="Amount"
                          value={m.Amount ?? ''}
                          onChange={(e) => updatePay(i, { Amount: numv(e.target.value) })}
                          inputMode="decimal"
                        />
                        <button
                          type="button"
                          onClick={() => updateForm({ paymentMethods: form.paymentMethods.filter((_, j) => j !== i) })}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateForm({ paymentMethods: [...form.paymentMethods, { Method: 'Cash', Amount: undefined }] })
                      }
                      className="text-[12px] font-black text-emerald-700 hover:text-emerald-800"
                    >
                      + Add method
                    </button>
                  </div>
                </div>
                <div className="col-span-2">
                  <label className={labelCls}>Narration / Remarks</label>
                  <textarea
                    className={inputCls}
                    rows={2}
                    value={form.Narration}
                    onChange={(e) => updateForm({ Narration: e.target.value })}
                  />
                </div>

                {editing && (
                  <div className="col-span-2">
                    <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 text-white shadow">
                      <div className="flex items-center justify-center gap-2 border-b border-white/10 px-3 py-1.5 text-[9px] font-black tracking-[0.25em] text-emerald-100 uppercase">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                        {(() => {
                          const bill = numv(form.BillAmount)
                          const otherSubDisc = editHist.reduce(
                            (s, x, idx) => (idx >= 1 && x.ReceiptId !== form.ReceiptId ? s + (Number(x.DiscAmt) || 0) : s),
                            0
                          )
                          const disc = otherSubDisc + (editMrIndex === 0 ? 0 : numv(form.DescAmt))
                          const others = editHist
                            .filter((x) => x.ReceiptId !== form.ReceiptId)
                            .reduce((s, x) => s + (Number(x.Amount) || 0), 0)
                          const isClearedFB =
                            caseInfo?.clearedViaFB === 1 || caseInfo?.clearedViaFB === '1' || caseInfo?.clearedViaFB === true
                          const due = isClearedFB ? 0 : Math.max(0, bill - disc - (others + numv(form.Amount)))
                          return isClearedFB
                            ? 'Cleared via Final Bill • Zero due'
                            : due <= 0
                              ? 'Payment complete • Zero due'
                              : 'Balance due'
                        })()}
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                      </div>
                      {(() => {
                        const isClearedFB =
                          caseInfo?.clearedViaFB === 1 || caseInfo?.clearedViaFB === '1' || caseInfo?.clearedViaFB === true
                        const bill = numv(form.BillAmount)
                        const otherSubDisc = editHist.reduce(
                          (s, x, idx) => (idx >= 1 && x.ReceiptId !== form.ReceiptId ? s + (Number(x.DiscAmt) || 0) : s),
                          0
                        )
                        const disc = otherSubDisc + (editMrIndex === 0 ? 0 : numv(form.DescAmt))
                        const current = numv(form.Amount)
                        const others = editHist
                          .filter((x) => x.ReceiptId !== form.ReceiptId)
                          .reduce((s, x) => s + (Number(x.Amount) || 0), 0)
                        const paid = others + current
                        const due = isClearedFB ? 0 : Math.max(0, bill - disc - paid)
                        return (
                          <div className="flex items-stretch justify-center gap-1.5 px-3 py-2.5 text-center">
                            {[
                              { l: 'Bill', v: bill },
                              { l: 'Disc', v: disc },
                              { l: 'Paid', v: paid },
                            ].map((c, i) => (
                              <div key={c.l} className="flex items-center gap-1.5">
                                {i > 0 && <span className="text-sm font-light text-white/30">−</span>}
                                <div className="min-w-[70px] rounded-xl border border-white/10 bg-white/[0.07] px-2 py-1.5">
                                  <p className="text-[8px] font-bold tracking-wider text-white/60 uppercase">{c.l}</p>
                                  <p className="text-[13px] font-black tabular-nums">₹{c.v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                                </div>
                              </div>
                            ))}
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-light text-white/30">=</span>
                              <div className={`min-w-[76px] rounded-xl border px-2 py-1.5 ${due <= 0 ? 'border-emerald-300/60 bg-emerald-400/20' : 'border-amber-300/60 bg-amber-400/20'}`}>
                                <p className="text-[8px] font-black tracking-wider uppercase text-white/70">Due</p>
                                <p className="text-[13px] font-black tabular-nums">₹{due.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p>
                              </div>
                            </div>
                          </div>
                        )
                      })()}
                    </div>
                  </div>
                )}

                {editing && editHist.length > 0 && (
                  <div className="col-span-2 overflow-hidden rounded-2xl border border-slate-200">
                    <div className="flex items-center justify-between bg-gradient-to-r from-indigo-900 to-indigo-700 px-3 py-1.5 text-[11px] font-bold text-white">
                      <span>
                        Payment History ({editHist.length} Receipt{editHist.length === 1 ? '' : 's'})
                        <span className="ml-2 rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-black">
                          MR #{editMrNo}
                        </span>
                      </span>
                      {form.ReffId && <span className="text-[10px] font-semibold text-white/75">Case: {form.ReffId}</span>}
                    </div>
                    <div className="max-h-32 space-y-1 overflow-y-auto p-1.5">
                      {editHist.map((h, i) => {
                        const current = h.ReceiptId === form.ReceiptId
                        return (
                          <div
                            key={`${h.ReceiptId}-${i}`}
                            className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] ${
                              current ? 'border-[1.5px] border-sky-500 bg-sky-50' : 'border border-transparent bg-slate-50'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full text-[9px] font-black text-white ${current ? 'bg-sky-500' : 'bg-slate-400'}`}>
                                {i + 1}
                              </span>
                              <span className="truncate font-bold text-slate-800">{h.ReceiptNo ?? h.ReceiptId}</span>
                              <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                                {h.ReceiptDate ? fmtDate(h.ReceiptDate) : ''}
                              </span>
                              {current && (
                                <span className="shrink-0 rounded bg-blue-600 px-1 py-px text-[8px] font-black text-white">
                                  Current
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 font-bold text-emerald-700 tabular-nums">
                              ₹{Number(h.Amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
              </fieldset>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-slate-500 tabular-nums">
                Balance due after save: ₹{num(Math.max(0, numv(form.BillAmount) - numv(form.DescAmt) - numv(form.Amount)))}
              </span>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[12px] font-black text-slate-600 transition hover:bg-slate-100"
                >
                  Cancel
                </button>
                {editing && form.ReceiptId && (
                  <>
                    <button
                      type="button"
                      onClick={() => sendWhatsApp(formToRow())}
                      disabled={waSending === form.ReceiptId}
                      title="Send WhatsApp"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-[12px] font-black text-white shadow transition hover:brightness-110 disabled:opacity-50"
                    >
                      {waSending === form.ReceiptId ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <MessageCircle className="h-4 w-4" />
                      )}
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrintPopup(formToRow())}
                      disabled={docBusy === form.ReceiptId}
                      title="Print / PDF (6in half-A4)"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2.5 text-[12px] font-black text-white transition hover:bg-orange-600 disabled:opacity-50"
                    >
                      <Printer className="h-4 w-4" /> Print
                    </button>
                    <button
                      type="button"
                      onClick={() => printReceiptA5(formToRow())}
                      disabled={docBusy === form.ReceiptId}
                      title="Print A5 compact receipt"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-900 via-purple-800 to-pink-700 px-4 py-2.5 text-[12px] font-black text-white shadow transition hover:brightness-110 disabled:opacity-50"
                    >
                      Print 2 <span className="rounded-lg bg-white/20 px-1.5 py-px text-[10px]">A5</span>
                    </button>
                  </>
                )}
                {editing && editLocked && !unlocked ? (
                  <span className="inline-flex items-center gap-2 rounded-xl bg-slate-200 px-5 py-2.5 text-[12px] font-black text-slate-500">
                    <Lock className="h-4 w-4" /> Locked
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={save}
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-[12px] font-black text-white shadow transition hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
                    {saving ? 'Saving…' : 'Save Receipt'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* patient/case picker — legacy Find-by-Name / By-No popup */}
      {caseSearchOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="rise-in flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex shrink-0 items-center gap-3 bg-gradient-to-r from-indigo-900 to-violet-700 px-5 py-3.5 text-white">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Users className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[15px] font-black">Select Patient / Case</h3>
                <p className="truncate text-[11px] text-indigo-100">
                  Pick a case with dues to load it into the receipt
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCaseSearchOpen(false)}
                aria-label="Close"
                className="shrink-0 rounded-full bg-white/15 p-1.5 hover:bg-white/30"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-slate-100 px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-3 text-[11px] font-bold text-slate-600">
                  <span className="text-[10px] tracking-wider text-slate-400 uppercase">Find by</span>
                  <label className="flex cursor-pointer items-center gap-1">
                    <input type="radio" name="findByPopup" checked={findBy === 'name'} onChange={() => { setFindBy('name'); setCaseResults([]) }} className="h-3.5 w-3.5 accent-indigo-600" />
                    By Name
                  </label>
                  <label className="flex cursor-pointer items-center gap-1">
                    <input type="radio" name="findByPopup" checked={findBy === 'no'} onChange={() => { setFindBy('no'); setCaseResults([]) }} className="h-3.5 w-3.5 accent-indigo-600" />
                    By No
                  </label>
                </span>
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    className={`${inputCls} pl-8`}
                    placeholder={findBy === 'name' ? 'Type patient name…' : 'Type case / receipt no…'}
                    value={caseSearchTerm}
                    onChange={(e) => setCaseSearchTerm(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && runCaseSearch()}
                  />
                </div>
                <button
                  type="button"
                  onClick={runCaseSearch}
                  disabled={caseSearching}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-[12px] font-black text-white transition hover:bg-indigo-800 disabled:opacity-60"
                >
                  {caseSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                  Search
                </button>
              </div>
            </div>

            <div className="theme-scroll min-h-0 flex-1 overflow-y-auto p-3">
              {caseResults.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-400">
                    <Users className="h-6 w-6" />
                  </span>
                  <p className="mt-3 text-sm font-black text-slate-600">
                    {caseSearching ? 'Searching…' : 'No patients found'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {caseSearching ? '' : 'Try a name or a case number, then press Search.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {caseResults.map((c, i) => {
                    const gross = Number(c.GrossAmt ?? 0) || 0
                    const paid = Number(c.ReceiptPaid ?? 0) || 0
                    const disc = Number(c.ReceiptDiscount ?? 0) || 0
                    const due = Math.max(0, gross - paid - disc)
                    return (
                      <button
                        key={`${c.CaseId}-${i}`}
                        type="button"
                        onClick={() => pickCaseResult(c)}
                        className="group flex w-full flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/50"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-[13px] font-black text-indigo-700">
                          {String(c.PatientName ?? '?').charAt(0).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-black text-slate-800">
                            {c.PatientName || '—'}
                          </span>
                          <span className="block font-mono text-[11px] font-semibold text-slate-500">
                            {String(c.CaseId ?? '')} · {fmtDate(c.CaseDate)}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-0.5 text-[11px] tabular-nums">
                          <span className="text-slate-500">Gross ₹{gross.toLocaleString('en-IN')}</span>
                          <span className={due > 0 ? 'font-black text-red-600' : 'font-black text-emerald-600'}>
                            {due > 0 ? `Due ₹${due.toLocaleString('en-IN')}` : 'Paid in full'}
                          </span>
                        </span>
                        <span className="hidden shrink-0 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-black text-white opacity-0 transition group-hover:opacity-100 sm:block">
                          Select
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6in print popup: PDF Report + Print, fixed half-A4 (210 x 152.4mm) */}
      {printPopup ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => (docBusy === printPopup.ReceiptId ? null : setPrintPopup(null))}
          />
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center gap-3 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white">
                <Printer className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-black tracking-wide text-white uppercase">Print Receipt</h2>
                <p className="text-[11px] font-semibold text-emerald-200/80">
                  {printOrientation === 'portrait'
                    ? 'Portrait · tall slip (152.4 × 210 mm)'
                    : 'Landscape · wide slip (210 × 152.4 mm)'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrintPopup(null)}
                disabled={docBusy === printPopup.ReceiptId}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-40"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-[13px]">
                <div className="flex justify-between gap-2 py-0.5">
                  <span className="font-semibold text-slate-400">Receipt No</span>
                  <span className="font-black text-slate-800">{printPopup.ReceiptNo ?? printPopup.ReceiptId}</span>
                </div>
                <div className="flex justify-between gap-2 py-0.5">
                  <span className="font-semibold text-slate-400">Date</span>
                  <span className="font-bold text-slate-700 tabular-nums">
                    {fmtDate(printPopup.ReceiptDate)}{printPopup.ReceiptTime ? ` ${printPopup.ReceiptTime}` : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-2 py-0.5">
                  <span className="font-semibold text-slate-400">Patient</span>
                  <span className="truncate font-bold text-slate-700">{printPopup.PatientName ?? '—'}</span>
                </div>
                <div className="flex justify-between gap-2 py-0.5">
                  <span className="font-semibold text-slate-400">Paid Now</span>
                  <span className="font-black tabular-nums text-emerald-700">₹{num(printPopup.Amount)}</span>
                </div>
                <div className="flex justify-between gap-2 py-0.5">
                  <span className="font-semibold text-slate-400">Balance Due</span>
                  <span className="font-black tabular-nums text-slate-800">₹{num(printPopup.Balance)}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Page orientation">
                {(['portrait', 'landscape'] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setPrintOrientation(o)}
                    aria-pressed={printOrientation === o}
                    className={`rounded-2xl border-2 px-4 py-2.5 text-sm font-black capitalize transition-all active:scale-[0.98] ${
                      printOrientation === o
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800 shadow-sm'
                        : 'border-slate-200 bg-white text-slate-400 hover:border-slate-300 hover:text-slate-600'
                    }`}
                  >
                    {o === 'portrait' ? '▯ Portrait' : '▭ Landscape'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={docBusy === printPopup.ReceiptId}
                  onClick={() => void downloadReceipt(printPopup, true)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 px-4 py-3 text-sm font-black text-white shadow-lg shadow-rose-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                >
                  {docBusy === printPopup.ReceiptId ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  PDF Report
                </button>
                <button
                  type="button"
                  disabled={docBusy === printPopup.ReceiptId}
                  onClick={() => {
                    const row = printPopup
                    const orientation = printOrientation
                    setPrintPopup(null)
                    void printReceiptHalf(row, orientation)
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 px-4 py-3 text-sm font-black text-white shadow-lg shadow-emerald-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                >
                  {docBusy === printPopup.ReceiptId ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Printer className="h-4 w-4" />
                  )}
                  Print
                </button>
              </div>
              <p className="text-center text-[11px] font-semibold text-slate-400">
                Print uses the orientation above · PDF Report stays landscape 6&Prime; (210 &times; 152.4 mm).
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Unlock reason — mirrors the legacy "🔓 Unlock to Edit" step */}
      {unlockOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onClick={() => !unlocking && setUnlockOpen(false)}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2.5 bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-3 text-white">
              <ShieldCheck className="h-4 w-4" />
              <h3 className="text-[13px] font-black">Unlock receipt {form.ReceiptNo || form.ReceiptId}</h3>
            </div>
            <div className="space-y-3 p-4">
              <p className="text-[11.5px] leading-relaxed text-slate-500">
                A money receipt is a financial document. State why it is being changed; the reason is
                recorded in the audit trail with your name, time and IP.
              </p>
              <textarea
                rows={3}
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="Reason for editing (required, at least 5 characters)"
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-[12px] font-semibold text-slate-700 outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-100"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUnlockOpen(false)}
                  disabled={unlocking}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void unlockReceipt()}
                  disabled={unlocking}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-3.5 py-2 text-[11px] font-black text-white shadow-sm transition hover:brightness-110 disabled:opacity-50"
                >
                  {unlocking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlock className="h-3.5 w-3.5" />}
                  {unlocking ? 'Unlocking…' : 'Unlock & edit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {historyFor ? (
        <VersionHistoryModal
          refs={[
            historyFor.ReceiptId,
            historyFor.ReceiptNo ?? '',
            historyFor.ReffId ?? '',
          ].filter(Boolean) as string[]}
          title="Money Receipt — Version Control & Diff"
          subject={`Receipt ${historyFor.ReceiptNo ?? historyFor.ReceiptId}`}
          emptyHint="Unlocks and edits for this receipt appear here as they happen."
          keep={(row) => {
            const action = (row.action ?? '').toLowerCase()
            // Only receipt events belong here. Case edits for the same ReffId
            // share the patientId, so they are dropped.
            if (!action.includes('receipt') && !action.includes('delete')) return false
            const keys = [historyFor.ReceiptId, historyFor.ReceiptNo].filter(
              (k): k is string => Boolean(k)
            )
            const haystack = `${row.details ?? ''} ${row.patientId ?? ''}`
            return keys.some((k) => haystack.includes(k))
          }}
          onClose={() => setHistoryFor(null)}
        />
      ) : null}
    </div>
  )
}

export default function MoneyReceiptPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-400">
          Loading receipts…
        </div>
      }
    >
      <MoneyReceiptPageInner />
    </Suspense>
  )
}
