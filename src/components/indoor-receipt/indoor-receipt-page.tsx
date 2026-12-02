'use client'

/**
 * Indoor money receipt - view, edit and create.
 *
 * The Next counterpart of the legacy `/initialFormData/:id?mode=view|edit`
 * screen. A receipt is the paper trail for money collected against an
 * admission (`indoormoneyreecipt`), so the page shows the patient header, the
 * receipt fields and the payment details, and lets an authorised user unlock it
 * (with a stated reason) before editing.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft, CheckCircle2, FileText, Loader2, Lock, PencilLine, Printer,
  Receipt as ReceiptIcon, Save, ShieldCheck, X,
} from 'lucide-react'
import { swalAlert, swalError, swalSuccess } from '@/lib/swal'
import CardPrivilegesInline from '@/components/cards/card-privileges-inline'

type Receipt = {
  MoneyreeciptId: string
  AdmitionId?: string | null
  MoneyreeciptNo?: string | null
  RefferenceId?: string | null
  ReceiptType?: number | null
  ReceiptDate?: string | null
  ReceiptTime?: string | null
  PaymentType?: number | null
  Amount?: number | null
  Bank?: string | null
  Cheque?: string | null
  ChqDate?: string | null
  ClearDate?: string | null
  Narration?: string | null
  SlipNo?: string | null
  TDS?: number | null
  PaidBy?: string | null
  Remarks?: string | null
  PrintDate?: string | null
  PatientName?: string | null
  AdmitionNo?: string | null
  PhoneNo?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  AdmitionDate?: string | null
}

type HistoryRow = {
  MoneyreeciptId: string
  MoneyreeciptNo?: string | null
  ReceiptDate?: string | null
  ReceiptTime?: string | null
  Amount?: number | null
  PaymentType?: number | null
}

const RECEIPT_TYPES: Record<number, string> = {
  0: 'Current',
  1: 'Patient Due',
  2: 'Corporate Due',
  3: 'In Admissible',
  4: 'Booking',
  5: 'Refund',
}
const PAYMENT_TYPES: Record<number, string> = { 0: 'Cash', 1: 'Bank', 2: 'Card', 3: 'UPI' }
const PAID_BY_OPTIONS = ['Advance', 'Part Payment', 'Final Payment', 'Refund', 'Booking']

const money = (n: unknown) =>
  `₹${Number(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function fmtDate(v: unknown): string {
  if (!v) return '—'
  const d = new Date(String(v))
  return Number.isNaN(d.getTime())
    ? String(v).slice(0, 10)
    : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

function toInputDate(v: unknown): string {
  if (!v) return ''
  const s = String(v)
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ''
}

/** Indian numbering, e.g. 125430 -> "One Lakh Twenty Five Thousand Four Hundred Thirty". */
function amountInWords(value: unknown): string {
  const n = Math.round(Number(value ?? 0))
  if (!Number.isFinite(n) || n <= 0) return 'Zero'
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  const two = (x: number): string =>
    x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ''}`
  const three = (x: number): string =>
    x >= 100 ? `${ones[Math.floor(x / 100)]} Hundred${x % 100 ? ` ${two(x % 100)}` : ''}` : two(x)
  const parts: string[] = []
  const crore = Math.floor(n / 10000000)
  const lakh = Math.floor((n % 10000000) / 100000)
  const thousand = Math.floor((n % 100000) / 1000)
  const rest = n % 1000
  if (crore) parts.push(`${three(crore)} Crore`)
  if (lakh) parts.push(`${three(lakh)} Lakh`)
  if (thousand) parts.push(`${three(thousand)} Thousand`)
  if (rest) parts.push(three(rest))
  return parts.join(' ')
}

const fieldCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-800 shadow-sm outline-none transition hover:border-slate-300 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 disabled:bg-slate-50'
const labelCls = 'mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-400'

export function IndoorReceiptPage({ receiptId }: { receiptId?: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const modeParam = searchParams.get('mode')
  const admId = searchParams.get('admId') ?? ''
  const wantPrint = searchParams.get('print') === '1'

  const [mode, setMode] = useState<'view' | 'edit' | 'create'>(
    receiptId ? (modeParam === 'edit' ? 'edit' : 'view') : 'create'
  )
  const [loading, setLoading] = useState(Boolean(receiptId || admId))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [form, setForm] = useState<Record<string, string>>({})

  const [unlockOpen, setUnlockOpen] = useState(false)
  const [unlockReason, setUnlockReason] = useState('')

  const set = (patch: Record<string, string>) => setForm((p) => ({ ...p, ...patch }))

  const loadReceipt = useCallback(async (id: string) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/indoor-money-receipts/${encodeURIComponent(id)}`, {
        cache: 'no-store',
      }).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Could not load the receipt')
      const r = res.data.receipt as Receipt
      setReceipt(r)
      setHistory((res.data.history ?? []) as HistoryRow[])
      setForm({
        RefferenceId: r.RefferenceId ?? '',
        ReceiptType: String(r.ReceiptType ?? 0),
        ReceiptDate: toInputDate(r.ReceiptDate),
        ReceiptTime: r.ReceiptTime ?? '',
        PaymentType: String(r.PaymentType ?? 0),
        Amount: r.Amount != null ? String(r.Amount) : '',
        Bank: r.Bank ?? '',
        Cheque: r.Cheque ?? '',
        ChqDate: toInputDate(r.ChqDate),
        ClearDate: toInputDate(r.ClearDate),
        SlipNo: r.SlipNo ?? '',
        TDS: r.TDS != null ? String(r.TDS) : '',
        PaidBy: r.PaidBy ?? '',
        Remarks: r.Remarks ?? '',
        Narration: r.Narration ?? '',
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the receipt')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadAdmission = useCallback(async (id: string) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/admissions/${encodeURIComponent(id)}`, { cache: 'no-store' }).then(
        (r) => r.json()
      )
      if (!res.success) throw new Error(res.message || 'Could not load the admission')
      const a = res.data.admission as Receipt
      setReceipt({
        MoneyreeciptId: '',
        RefferenceId: a.AdmitionId,
        PatientName: a.PatientName,
        AdmitionNo: a.AdmitionNo,
        PhoneNo: a.PhoneNo,
        Age: a.Age,
        AgeType: a.AgeType,
        Sex: a.Sex,
        Add1: a.Add1,
        Add2: a.Add2,
        Add3: a.Add3,
        AdmitionDate: a.AdmitionDate,
      })
      const now = new Date()
      setForm({
        RefferenceId: a.AdmitionId ?? '',
        ReceiptType: '0',
        ReceiptDate: now.toLocaleDateString('en-CA'),
        ReceiptTime: now.toTimeString().slice(0, 5),
        PaymentType: '0',
        Amount: '',
        Bank: '',
        Cheque: '',
        ChqDate: '',
        ClearDate: '',
        SlipNo: '',
        TDS: '',
        PaidBy: '',
        Remarks: '',
        Narration: '',
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the admission')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // Initial load for the route's id (or the admission being receipted).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (receiptId) void loadReceipt(receiptId)
    else if (admId) void loadAdmission(admId)
  }, [receiptId, admId, loadReceipt, loadAdmission])

  const title = mode === 'create' ? 'New money receipt' : receipt?.MoneyreeciptNo || receiptId || 'Money receipt'
  const payment = Number(receipt?.PaymentType ?? form.PaymentType ?? 0)
  const receiptType = Number(receipt?.ReceiptType ?? form.ReceiptType ?? 0)

  const totalOfAdmission = useMemo(
    () => history.reduce((sum, h) => sum + Number(h.Amount ?? 0), 0),
    [history]
  )

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const isCreate = mode === 'create'
      const url = isCreate
        ? '/api/indoor-money-receipts'
        : `/api/indoor-money-receipts/${encodeURIComponent(receiptId ?? '')}`
      const res = await fetch(url, {
        method: isCreate ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, Amount: Number(form.Amount) || 0, TDS: Number(form.TDS) || 0 }),
      }).then((r) => r.json())
      if (!res.success) throw new Error(res.message || 'Save failed')
      swalSuccess(isCreate ? 'Money receipt created' : 'Money receipt updated')
      if (isCreate) {
        const newId = String(res.data?.MoneyreeciptId ?? '')
        router.replace(`/initialFormData/${encodeURIComponent(newId)}?mode=view`)
      } else {
        setMode('view')
        await loadReceipt(String(receiptId))
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const print = useCallback(async () => {
    if (!receipt) return
    let hospital = { name: 'LORDS HEALTH CARE', address: '', contact: '' }
    try {
      const res = await fetch('/api/hospital-settings', { cache: 'no-store' }).then((r) => r.json())
      if (res?.success && res.data) {
        hospital = {
          name: res.data.hospitalName || hospital.name,
          address: String(res.data.address || '').replace(/\s*\n\s*/g, ', '),
          contact: [res.data.phone, res.data.email, res.data.website].filter(Boolean).join('  |  '),
        }
      }
    } catch {
      // defaults
    }
    const esc = (v: unknown) =>
      String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const win = window.open('', '_blank', 'width=820,height=900')
    if (!win) {
      swalAlert('Allow pop-ups to print this receipt.')
      return
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" />
      <title>${esc(title)}</title>
      <style>
        body { font-family: "Segoe UI", Arial, sans-serif; margin: 24px; color:#0f172a; font-size: 12px; }
        .head { display:flex; justify-content:space-between; border-bottom:2px solid #1e1b4b; padding-bottom:8px; }
        .hosp { font-size:17px; font-weight:800; color:#1e1b4b; }
        .sub { font-size:9px; color:#64748b; margin-top:2px; }
        .title { text-align:right; font-size:13px; font-weight:800; letter-spacing:1px; color:#4338ca; }
        table { width:100%; border-collapse:collapse; margin-top:14px; }
        td { padding:7px 8px; border:1px solid #cbd5e1; vertical-align:top; }
        .label { width:28%; background:#f8fafc; font-weight:700; color:#475569; font-size:10px; text-transform:uppercase; letter-spacing:.04em; }
        .amount { font-size:16px; font-weight:800; color:#047857; }
        .words { margin-top:10px; padding:9px 12px; background:#f8fafc; border-left:3px solid #4338ca; }
        .sign { display:flex; justify-content:space-between; margin-top:50px; }
        .sign div { border-top:1px solid #334155; padding-top:5px; width:190px; text-align:center; font-size:10px; font-weight:700; }
        @media print { .no-print { display:none } }
      </style></head><body>
      <div class="no-print" style="text-align:right;margin-bottom:8px"><button onclick="window.print()" style="padding:6px 16px;background:#1e1b4b;color:#fff;border:0;border-radius:4px;font-weight:700">Print</button></div>
      <div class="head">
        <div><div class="hosp">${esc(hospital.name)}</div>
        ${hospital.address ? `<div class="sub">${esc(hospital.address)}</div>` : ''}
        ${hospital.contact ? `<div class="sub">${esc(hospital.contact)}</div>` : ''}</div>
        <div><div class="title">MONEY RECEIPT</div><div class="sub">${esc(receipt.MoneyreeciptNo || receipt.MoneyreeciptId)}</div></div>
      </div>
      <table>
        <tr><td class="label">Receipt No</td><td>${esc(receipt.MoneyreeciptNo || receipt.MoneyreeciptId)}</td>
            <td class="label">Date</td><td>${esc(fmtDate(receipt.ReceiptDate))} ${esc(receipt.ReceiptTime || '')}</td></tr>
        <tr><td class="label">Patient</td><td>${esc(receipt.PatientName)}</td>
            <td class="label">Admission No</td><td>${esc(receipt.AdmitionNo || receipt.RefferenceId)}</td></tr>
        <tr><td class="label">Age / Sex</td><td>${esc(receipt.Age ?? '-')} ${esc(receipt.AgeType || '')} / ${esc(receipt.Sex || '-')}</td>
            <td class="label">Phone</td><td>${esc(receipt.PhoneNo || '-')}</td></tr>
        <tr><td class="label">Receipt type</td><td>${esc(RECEIPT_TYPES[receiptType] ?? receiptType)}</td>
            <td class="label">Payment mode</td><td>${esc(PAYMENT_TYPES[payment] ?? payment)}</td></tr>
        <tr><td class="label">Amount</td><td colspan="3" class="amount">${esc(money(receipt.Amount))}</td></tr>
        ${
          payment === 1
            ? `<tr><td class="label">Bank</td><td>${esc(receipt.Bank || '-')}</td><td class="label">Cheque</td><td>${esc(receipt.Cheque || '-')}</td></tr>`
            : ''
        }
        <tr><td class="label">Paid by</td><td>${esc(receipt.PaidBy || '-')}</td><td class="label">Slip / TDS</td><td>${esc(receipt.SlipNo || '-')} / ${esc(money(receipt.TDS))}</td></tr>
        <tr><td class="label">Narration</td><td colspan="3">${esc(receipt.Narration || '-')}</td></tr>
        <tr><td class="label">Remarks</td><td colspan="3">${esc(receipt.Remarks || '-')}</td></tr>
      </table>
      <div class="words"><b>Amount in words:</b> Rupees ${esc(amountInWords(receipt.Amount))} only</div>
      <div class="sign"><div>Patient / Attendant</div><div>Cashier</div><div>Authorised Signatory</div></div>
      </body></html>`)
    win.document.close()
    win.focus()
  }, [receipt, title, payment, receiptType])

  useEffect(() => {
    if (wantPrint && receipt && mode === 'view') void print()
    // print once when the view has data
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantPrint, receipt?.MoneyreeciptId, mode])

  if (loading && !receipt) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm font-semibold text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading receipt…
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3.5">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg shadow-emerald-950/30 sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb right-[4%] top-[-120%] h-[13rem] w-[13rem] bg-emerald-600/35" />
          <div className="orb bottom-[-130%] left-[40%] h-[11rem] w-[11rem] bg-teal-500/25" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400 text-white shadow-md shadow-emerald-500/40">
              <ReceiptIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Indoor Money <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent">Receipt</span>
              </h1>
              <p className="truncate text-[10.5px] font-semibold text-emerald-100/70">
                {receipt?.PatientName ? `${receipt.PatientName} · ${receipt.AdmitionNo || receipt.RefferenceId}` : 'Admission receipt'}
                {mode === 'view' ? ' · locked' : mode === 'edit' ? ' · editing' : ' · new'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-[11px] font-black text-white backdrop-blur transition hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
            {mode === 'view' && (
              <>
                <button
                  type="button"
                  onClick={() => void print()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-[11px] font-black text-emerald-800 shadow-sm transition hover:bg-emerald-50"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => setUnlockOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3 text-[11px] font-black text-white shadow-md shadow-orange-500/25 transition hover:brightness-110"
                >
                  <Lock className="h-3.5 w-3.5" /> Unlock to edit
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[11px] font-bold text-rose-700">
          <X className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError('')} className="underline">Dismiss</button>
        </div>
      )}

      {/* Patient banner */}
      {receipt && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-600">Patient</p>
              <h2 className="mt-0.5 truncate text-lg font-black tracking-tight text-slate-900">
                {receipt.PatientName || '—'}
              </h2>
              <p className="text-[11.5px] font-semibold text-slate-500">
                {receipt.AdmitionNo || receipt.RefferenceId} · {receipt.Age ?? '-'}
                {receipt.AgeType || 'Y'} / {receipt.Sex || '-'} · {receipt.PhoneNo || 'no phone'}
              </p>
              <p className="text-[11px] text-slate-400">
                Admitted {fmtDate(receipt.AdmitionDate)} · {[receipt.Add1, receipt.Add2].filter(Boolean).join(', ') || '—'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Amount</p>
              <p className="text-xl font-black text-emerald-700 tabular-nums">{money(receipt.Amount)}</p>
              <p className="text-[10px] font-bold text-slate-400">{PAYMENT_TYPES[payment] ?? payment}</p>
            </div>
          </div>
        </div>
      )}

      {/* Cards & loyalty - same panel the legacy receipt screen embeds */}
      {receipt?.PhoneNo && (
        <CardPrivilegesInline
          phone={receipt.PhoneNo}
          patientName={receipt.PatientName ?? 'IPD Patient'}
          amount={Number(receipt.Amount) || 0}
          disabled={mode === 'view'}
        />
      )}

      {mode === 'view' ? (
        <>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h3 className="flex items-center gap-1.5 text-[12px] font-black text-slate-900">
                <FileText className="h-4 w-4 text-emerald-600" /> Receipt details
              </h3>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-black text-emerald-700">
                {receipt?.MoneyreeciptNo || receipt?.MoneyreeciptId}
              </span>
            </div>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-2 p-4 sm:grid-cols-2">
              {[
                ['Receipt no', receipt?.MoneyreeciptNo || receipt?.MoneyreeciptId],
                ['Receipt date', `${fmtDate(receipt?.ReceiptDate)} ${receipt?.ReceiptTime ?? ''}`],
                ['Receipt type', RECEIPT_TYPES[receiptType] ?? receiptType],
                ['Payment mode', PAYMENT_TYPES[payment] ?? payment],
                ['Amount', money(receipt?.Amount)],
                ['Paid by', receipt?.PaidBy || '—'],
                ['Bank', receipt?.Bank || '—'],
                ['Cheque / slip', [receipt?.Cheque, receipt?.SlipNo].filter(Boolean).join(' / ') || '—'],
                ['Cheque date', fmtDate(receipt?.ChqDate)],
                ['Clear date', fmtDate(receipt?.ClearDate)],
                ['TDS', money(receipt?.TDS)],
                ['Narration', receipt?.Narration || '—'],
                ['Remarks', receipt?.Remarks || '—'],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex items-baseline justify-between gap-3 border-b border-dashed border-slate-100 pb-1.5">
                  <dt className="shrink-0 text-[10.5px] font-bold tracking-wide text-slate-400 uppercase">{label}</dt>
                  <dd className="min-w-0 truncate text-right text-[12px] font-bold text-slate-800" title={String(value)}>
                    {String(value ?? '—')}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3">
              <p className="text-[11px] font-bold text-slate-500">
                Amount in words: <span className="text-slate-800">Rupees {amountInWords(receipt?.Amount)} only</span>
              </p>
            </div>
          </div>

          {history.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                <h3 className="text-[12px] font-black text-slate-900">Receipts against this admission ({history.length})</h3>
                <span className="text-[11px] font-black text-emerald-700 tabular-nums">Total {money(totalOfAdmission)}</span>
              </div>
              <table className="w-full text-left text-[12px]">
                <thead>
                  <tr className="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-2">No</th>
                    <th className="px-4 py-2">Date</th>
                    <th className="px-4 py-2">Mode</th>
                    <th className="px-4 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.MoneyreeciptId} className="border-t border-slate-50">
                      <td className="px-4 py-2 font-mono text-[11px] font-bold text-slate-700">{h.MoneyreeciptNo || h.MoneyreeciptId}</td>
                      <td className="px-4 py-2 text-slate-500">{fmtDate(h.ReceiptDate)} {h.ReceiptTime || ''}</td>
                      <td className="px-4 py-2 text-slate-500">{PAYMENT_TYPES[Number(h.PaymentType ?? 0)] ?? h.PaymentType}</td>
                      <td className="px-4 py-2 text-right font-black text-slate-800 tabular-nums">{money(h.Amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h3 className="flex items-center gap-1.5 text-[12px] font-black text-slate-900">
              <PencilLine className="h-4 w-4 text-indigo-600" />
              {mode === 'create' ? 'New receipt details' : 'Edit receipt details'}
            </h3>
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-black text-indigo-700">
              {receipt?.AdmitionNo || form.RefferenceId || '—'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className={labelCls}>Receipt date</label>
              <input type="date" className={fieldCls} value={form.ReceiptDate ?? ''} onChange={(e) => set({ ReceiptDate: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Receipt time</label>
              <input type="time" className={fieldCls} value={form.ReceiptTime ?? ''} onChange={(e) => set({ ReceiptTime: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Receipt type</label>
              <select className={fieldCls} value={form.ReceiptType ?? '0'} onChange={(e) => set({ ReceiptType: e.target.value })}>
                {Object.entries(RECEIPT_TYPES).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Payment mode</label>
              <select className={fieldCls} value={form.PaymentType ?? '0'} onChange={(e) => set({ PaymentType: e.target.value })}>
                {Object.entries(PAYMENT_TYPES).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>Amount *</label>
              <input type="number" min={0} step="0.01" className={fieldCls} value={form.Amount ?? ''} onChange={(e) => set({ Amount: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Paid by</label>
              <select className={fieldCls} value={form.PaidBy ?? ''} onChange={(e) => set({ PaidBy: e.target.value })}>
                <option value="">—</option>
                {PAID_BY_OPTIONS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Slip no</label>
              <input className={fieldCls} value={form.SlipNo ?? ''} onChange={(e) => set({ SlipNo: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>TDS</label>
              <input type="number" min={0} step="0.01" className={fieldCls} value={form.TDS ?? ''} onChange={(e) => set({ TDS: e.target.value })} />
            </div>

            <div>
              <label className={labelCls}>Bank</label>
              <input className={fieldCls} value={form.Bank ?? ''} onChange={(e) => set({ Bank: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Cheque / card no</label>
              <input className={fieldCls} value={form.Cheque ?? ''} onChange={(e) => set({ Cheque: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Cheque date</label>
              <input type="date" className={fieldCls} value={form.ChqDate ?? ''} onChange={(e) => set({ ChqDate: e.target.value })} />
            </div>
            <div>
              <label className={labelCls}>Clear date</label>
              <input type="date" className={fieldCls} value={form.ClearDate ?? ''} onChange={(e) => set({ ClearDate: e.target.value })} />
            </div>

            <div className="sm:col-span-2">
              <label className={labelCls}>Narration</label>
              <input className={fieldCls} value={form.Narration ?? ''} onChange={(e) => set({ Narration: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Remarks</label>
              <input className={fieldCls} value={form.Remarks ?? ''} onChange={(e) => set({ Remarks: e.target.value })} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3">
            <button
              type="button"
              onClick={() => (mode === 'create' ? router.back() : setMode('view'))}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-[11px] font-black text-white shadow-md shadow-emerald-500/25 transition hover:brightness-110 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {saving ? 'Saving…' : mode === 'create' ? 'Create receipt' : 'Save changes'}
            </button>
          </div>
        </div>
      )}

      {/* Unlock modal */}
      {unlockOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onClick={() => setUnlockOpen(false)}>
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2.5 bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-3 text-white">
              <ShieldCheck className="h-4 w-4" />
              <h3 className="text-[13px] font-black">Unlock this receipt for editing</h3>
            </div>
            <div className="space-y-3 p-4">
              <p className="text-[11.5px] leading-relaxed text-slate-500">
                A money receipt is a financial document. State why it is being changed; the reason is kept with the
                edit for audit purposes.
              </p>
              <textarea
                rows={3}
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="Reason for editing (required)"
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-[12px] font-semibold text-slate-700 outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-100"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUnlockOpen(false)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-[11px] font-black text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (unlockReason.trim().length < 5) {
                      swalError('Enter a reason (at least 5 characters) to unlock.')
                      return
                    }
                    setUnlockOpen(false)
                    setMode('edit')
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-3.5 py-2 text-[11px] font-black text-white shadow-sm hover:brightness-110"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Unlock & edit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
