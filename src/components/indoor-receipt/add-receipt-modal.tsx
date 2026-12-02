'use client'

/**
 * "Add money receipt" popup for the Money Receipt List.
 *
 * Same fields as the legacy `/initialFormData` receipt form, presented as a
 * modal: pick the admission it belongs to (search by name / phone / admission
 * no), then record the receipt. The receipt number is assigned by the server.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2, Loader2, PencilLine, Receipt as ReceiptIcon, Search, UserRound, X,
} from 'lucide-react'
import { swalError, swalSuccess } from '@/lib/swal'
import CardPrivilegesInline from '@/components/cards/card-privileges-inline'

type Admission = {
  AdmitionId: string
  AdmitionNo?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  Add1?: string | null
  GurdianName?: string | null
  RegistrationDate?: string | null
  DepartmentName?: string | null
  Bed?: string | null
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
const REMARKS_OPTIONS = ['Advance', 'Part Payment', 'Final Payment', 'Refund', 'Booking', 'OT Payment']

type HistoryRow = {
  MoneyreeciptId: string
  MoneyreeciptNo?: string | null
  ReceiptDate?: string | null
  ReceiptTime?: string | null
  Amount?: number | null
  PaymentType?: number | null
}

const fieldCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-800 shadow-sm outline-none transition hover:border-slate-300 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100'
const labelCls = 'mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-400'

const todayISO = () => new Date().toLocaleDateString('en-CA')
const nowTime = () => new Date().toTimeString().slice(0, 5)

function fmtDate(v: unknown): string {
  if (!v) return '—'
  const d = new Date(String(v))
  return Number.isNaN(d.getTime()) ? String(v).slice(0, 10) : d.toLocaleDateString('en-IN')
}

export function AddReceiptModal({
  open,
  admissionId,
  receiptId,
  initialMode = 'view',
  onClose,
  onCreated,
}: {
  open: boolean
  /** Skip the picker and start on this admission (used from the admission list). */
  admissionId?: string
  /** Open an existing receipt instead of creating one. */
  receiptId?: string
  /** Initial mode when `receiptId` is given. */
  initialMode?: 'view' | 'edit'
  onClose: () => void
  onCreated?: () => void
}) {
  const [step, setStep] = useState<'select' | 'form'>('select')
  const [mode, setMode] = useState<'view' | 'edit' | 'create'>('create')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Admission[]>([])
  const [searching, setSearching] = useState(false)
  const [selected, setSelected] = useState<Admission | null>(null)
  const [saving, setSaving] = useState(false)
  const [loadingAdmission, setLoadingAdmission] = useState(false)
  const [loadingReceipt, setLoadingReceipt] = useState(false)
  const [receiptNo, setReceiptNo] = useState('')
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [activeId, setActiveId] = useState<string | undefined>(receiptId)
  const receiptCacheRef = useRef<Record<string, { receipt: Record<string, unknown>; history: HistoryRow[] }>>({})

  const [form, setForm] = useState({
    ReceiptDate: todayISO(),
    ReceiptTime: nowTime(),
    ReceiptType: '0',
    Amount: '',
    SlipNo: '',
    PaymentType: '0',
    TDS: '',
    PaidBy: '',
    Remarks: '',
    Narration: '',
    Bank: '',
    Cheque: '',
    ChqDate: todayISO(),
    ClearDate: todayISO(),
  })
  const set = (patch: Partial<typeof form>) => setForm((p) => ({ ...p, ...patch }))

  const reset = useCallback(() => {
    setStep(receiptId || admissionId ? 'form' : 'select')
    setMode(receiptId ? initialMode : 'create')
    setReceiptNo('')
    setLoadingReceipt(Boolean(receiptId))
    setHistory([])
    setActiveId(receiptId)
    receiptCacheRef.current = {}
    setQuery('')
    setResults([])
    setSelected(null)
    setSaving(false)
    setForm({
      ReceiptDate: todayISO(),
      ReceiptTime: nowTime(),
      ReceiptType: '0',
      Amount: '',
      SlipNo: '',
      PaymentType: '0',
      TDS: '',
      PaidBy: '',
      Remarks: '',
      Narration: '',
      Bank: '',
      Cheque: '',
      ChqDate: todayISO(),
      ClearDate: todayISO(),
    })
  }, [admissionId, receiptId, initialMode])

  useEffect(() => {
    if (!open) return
    // Reset the wizard each time the popup opens; the state belongs to the
    // dialog, so resetting here is the intended sync point.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reset()
  }, [open, reset])

  const loadAdmission = useCallback(async (id: string) => {
    setLoadingAdmission(true)
    try {
      const j = await fetch(`/api/admissions/${encodeURIComponent(id)}`, { cache: 'no-store' }).then((r) =>
        r.json()
      )
      if (!j.success) throw new Error(j.message || 'Admission not found')
      const a = j.data.admission as Admission
      setSelected(a)
      setStep('form')
    } catch (e) {
      swalError(e instanceof Error ? e.message : 'Admission not found')
    } finally {
      setLoadingAdmission(false)
    }
  }, [])

  useEffect(() => {
    // Preset admission (opened from the admission list): load it once.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open && admissionId) void loadAdmission(admissionId)
  }, [open, admissionId, loadAdmission])

  const applyReceipt = useCallback((id: string, r: Record<string, unknown>, rows: HistoryRow[]) => {
    setSelected({
      AdmitionId: String(r.RefferenceId ?? ''),
      AdmitionNo: (r.AdmitionNo as string | null) ?? null,
      PatientName: (r.PatientName as string | null) ?? null,
      PhoneNo: (r.PhoneNo as string | null) ?? null,
      Age: (r.Age as number | null) ?? null,
      AgeType: (r.AgeType as string | null) ?? null,
      Sex: (r.Sex as string | null) ?? null,
      Add1: (r.Add1 as string | null) ?? null,
      GurdianName: null,
      RegistrationDate: (r.AdmitionDate as string | null) ?? null,
      DepartmentName: null,
      Bed: null,
    })
    setReceiptNo(String(r.MoneyreeciptNo || r.MoneyreeciptId || ''))
    setHistory(rows)
    setActiveId(id)
    const dateOf = (v: unknown) => {
      const s = String(v ?? '')
      return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ''
    }
    setForm({
      ReceiptDate: dateOf(r.ReceiptDate) || todayISO(),
      ReceiptTime: (r.ReceiptTime as string | null) ?? '',
      ReceiptType: String(r.ReceiptType ?? 0),
      Amount: r.Amount != null ? String(r.Amount) : '',
      SlipNo: (r.SlipNo as string | null) ?? '',
      PaymentType: String(r.PaymentType ?? 0),
      TDS: r.TDS != null ? String(r.TDS) : '',
      PaidBy: (r.PaidBy as string | null) ?? '',
      Remarks: (r.Remarks as string | null) ?? '',
      Narration: (r.Narration as string | null) ?? '',
      Bank: (r.Bank as string | null) ?? '',
      Cheque: (r.Cheque as string | null) ?? '',
      ChqDate: dateOf(r.ChqDate),
      ClearDate: dateOf(r.ClearDate),
    })
    setStep('form')
  }, [])

  const loadReceipt = useCallback(
    async (id: string) => {
      // Already fetched during this visit: swap instantly, no spinner and no
      // layout jump (the previous receipt stays on screen until the swap).
      const cached = receiptCacheRef.current[id]
      if (cached) {
        applyReceipt(id, cached.receipt, cached.history)
        return
      }
      setLoadingReceipt(true)
      try {
        const j = await fetch(`/api/indoor-money-receipts/${encodeURIComponent(id)}`, {
          cache: 'no-store',
        }).then((r) => r.json())
        if (!j.success) throw new Error(j.message || 'Receipt not found')
        const r = j.data.receipt as Record<string, unknown>
        const rows = (j.data.history ?? []) as HistoryRow[]
        receiptCacheRef.current[id] = { receipt: r, history: rows }
        applyReceipt(id, r, rows)
      } catch (e) {
        swalError(e instanceof Error ? e.message : 'Could not load the receipt')
      } finally {
        setLoadingReceipt(false)
      }
    },
    [applyReceipt]
  )


  useEffect(() => {
    // Existing receipt: open it read-only or straight in edit mode.
    if (open && receiptId) void loadReceipt(receiptId)
  }, [open, receiptId, loadReceipt])

  const search = useCallback(async () => {
    const q = query.trim()
    if (!q) {
      setResults([])
      return
    }
    setSearching(true)
    try {
      const qs = new URLSearchParams({ search: q, limit: '12' })
      const j = await fetch(`/api/admissions?${qs.toString()}`, { cache: 'no-store' }).then((r) => r.json())
      setResults(j.success ? ((j.data ?? []) as Admission[]) : [])
    } catch {
      setResults([])
    } finally {
      setSearching(false)
    }
  }, [query])

  useEffect(() => {
    if (!open || step !== 'select' || query.trim().length < 2) return
    const t = setTimeout(() => void search(), 350)
    return () => clearTimeout(t)
  }, [open, step, query, search])

  const subtitle = useMemo(
    () =>
      selected
        ? `${receiptNo ? `${receiptNo} · ` : ''}${selected.PatientName ?? 'Patient'} · ${
            selected.AdmitionNo || selected.AdmitionId
          }`
        : 'Pick the admission this receipt belongs to',
    [selected, receiptNo]
  )

  const title =
    mode === 'create'
      ? 'New Indoor Money Receipt'
      : mode === 'edit'
        ? 'Edit Indoor Money Receipt'
        : 'Indoor Money Receipt Details'

  const save = async () => {
    if (!selected) return
    if (!(Number(form.Amount) > 0)) {
      swalError('Enter a receipt amount greater than 0.')
      return
    }
    const isCreate = mode === 'create'
    setSaving(true)
    try {
      const j = await fetch(
        isCreate
          ? '/api/indoor-money-receipts'
          : `/api/indoor-money-receipts/${encodeURIComponent(activeId ?? receiptId ?? '')}`,
        {
          method: isCreate ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            RefferenceId: selected.AdmitionId,
            ReceiptDate: form.ReceiptDate,
            ReceiptTime: form.ReceiptTime,
            ReceiptType: Number(form.ReceiptType),
            Amount: Number(form.Amount),
            SlipNo: form.SlipNo,
            PaymentType: Number(form.PaymentType),
            TDS: Number(form.TDS) || 0,
            PaidBy: form.PaidBy,
            Remarks: form.Remarks,
            Narration: form.Narration,
            Bank: form.Bank,
            Cheque: form.Cheque,
            ChqDate: form.ChqDate,
            ClearDate: form.ClearDate,
          }),
        }
      ).then((r) => r.json())
      if (!j.success) throw new Error(j.message || 'Could not save the receipt')

      // Loyalty points for the payment (the legacy `recordBillingCardTransaction`
      // step). Only on create - an edit must not earn the same money twice.
      // Non-blocking: a missing/disabled programme must not fail the receipt.
      const phone = String(selected.PhoneNo ?? '').replace(/\D/g, '').slice(-10)
      const paid = Number(form.Amount) || 0
      if (isCreate && phone.length === 10 && paid > 0) {
        void fetch('/api/v1/loyalty/ledger/earn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone_no: phone,
            bill_amount: paid,
            bill_source: 'IPD',
            bill_no: j.data?.MoneyreeciptNo ?? null,
            created_by: 'Money Receipt',
            remarks: `IPD money receipt ${j.data?.MoneyreeciptNo ?? ''}`.trim(),
          }),
        }).catch(() => undefined)
      }

      swalSuccess(
        isCreate
          ? `Receipt ${j.data?.MoneyreeciptNo ?? ''} created`
          : `Receipt ${receiptNo || receiptId} updated`
      )
      onCreated?.()
      onClose()
    } catch (e) {
      swalError(e instanceof Error ? e.message : 'Could not save the receipt')
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Add money receipt"
      >
        {/* Header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-emerald-950 via-teal-900 to-emerald-900 px-4 py-3.5 text-white">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute -right-8 -top-14 h-40 w-40 rounded-full bg-emerald-400/20 blur-3xl" />
            <div className="absolute -left-6 bottom-[-3rem] h-32 w-32 rounded-full bg-cyan-400/15 blur-3xl" />
          </div>
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
                <ReceiptIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[14px] font-black tracking-tight">{title}</h2>
                <p className="truncate text-[10.5px] font-semibold text-emerald-100/80">
                  {loadingReceipt ? 'Loading receipt…' : subtitle}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {step === 'form' && mode === 'create' && !admissionId && !receiptId && (
                <button
                  type="button"
                  onClick={() => {
                    setStep('select')
                    setSelected(null)
                  }}
                  className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[10.5px] font-black text-white/90 transition hover:bg-white/20"
                >
                  Change admission
                </button>
              )}
              {step === 'form' && mode === 'view' && (
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-1.5 text-[10.5px] font-black text-white shadow-sm transition hover:brightness-110"
                >
                  <PencilLine className="h-3 w-3" /> Edit
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="relative min-h-0 flex-1 overflow-y-auto p-4">
          {loadingReceipt && receiptNo && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden">
              <div className="h-full w-full animate-pulse bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500" />
            </div>
          )}
          {loadingReceipt && !receiptNo ? (
            <div className="flex items-center justify-center gap-2 py-20 text-[12px] font-semibold text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading receipt…
            </div>
          ) : step === 'select' ? (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void search()}
                  placeholder="Search admission by patient name, phone or admission no…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-[13px] font-semibold text-slate-800 shadow-sm outline-none transition focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                />
                {searching && (
                  <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-emerald-500" />
                )}
              </div>

              {(loadingAdmission || query.trim().length >= 2) && (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  {loadingAdmission ? (
                    <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">
                      Loading admission…
                    </p>
                  ) : results.length === 0 ? (
                    <p className="px-4 py-8 text-center text-[12px] font-semibold text-slate-400">
                      {searching ? 'Searching…' : 'No admissions found — try another name or number.'}
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {results.map((a) => (
                        <li key={a.AdmitionId}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelected(a)
                              setStep('form')
                            }}
                            className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition hover:bg-emerald-50"
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-[10px] font-black text-white">
                              <UserRound className="h-3.5 w-3.5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[12.5px] font-bold text-slate-800">
                                {a.PatientName ?? '—'}
                                <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-px font-mono text-[10px] font-bold text-slate-600">
                                  {a.AdmitionNo || a.AdmitionId}
                                </span>
                              </span>
                              <span className="block truncate text-[10.5px] font-semibold text-slate-400">
                                {a.Age ?? '-'} / {a.Sex ?? '-'} · {a.PhoneNo || 'no phone'}
                                {a.DepartmentName ? ` · ${a.DepartmentName}` : ''}
                                {a.Bed ? ` · Bed ${a.Bed}` : ''} · {fmtDate(a.RegistrationDate)}
                              </span>
                            </span>
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-slate-300" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <p className="text-[10.5px] font-medium text-slate-400">
                At least two characters are needed to search. The receipt is linked to the admission you pick.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Patient strip */}
              {selected && (
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 px-3.5 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-black text-slate-800">
                        {selected.PatientName ?? '—'}
                        <span className="ml-2 rounded-md bg-white px-1.5 py-px font-mono text-[10px] font-bold text-slate-600 ring-1 ring-slate-200">
                          {selected.AdmitionNo || selected.AdmitionId}
                        </span>
                      </p>
                      <p className="text-[10.5px] font-semibold text-slate-500">
                        {selected.Age ?? '-'} {selected.AgeType || 'Y'} / {selected.Sex || '-'} ·{' '}
                        {selected.PhoneNo || 'no phone'}
                        {selected.DepartmentName ? ` · ${selected.DepartmentName}` : ''}
                        {selected.Bed ? ` · Bed ${selected.Bed}` : ''}
                      </p>
                    </div>
                    <p className="text-[10px] font-bold text-slate-400">
                      Admitted {fmtDate(selected.RegistrationDate)}
                    </p>
                  </div>
                </div>
              )}

              <CardPrivilegesInline
                phone={selected?.PhoneNo ?? ''}
                patientName={selected?.PatientName ?? 'IPD Patient'}
                amount={Number(form.Amount) || 0}
                disabled={mode === 'view'}
              />

              {mode === 'view' ? (
                <>
                <section className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
                      <ReceiptIcon className="h-3.5 w-3.5 text-emerald-600" /> Receipt details
                    </h3>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-black text-emerald-700">
                      {receiptNo}
                    </span>
                  </div>
                  <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
                    {[
                      ['Receipt no', receiptNo],
                      ['Receipt date', `${form.ReceiptDate || '—'} ${form.ReceiptTime || ''}`.trim()],
                      ['Receipt type', RECEIPT_TYPES[Number(form.ReceiptType)] ?? form.ReceiptType],
                      ['Payment mode', PAYMENT_TYPES[Number(form.PaymentType)] ?? form.PaymentType],
                      ['Amount', `₹${Number(form.Amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`],
                      ['TDS', `₹${Number(form.TDS || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`],
                      ['Paid by', form.PaidBy || '—'],
                      ['Slip no', form.SlipNo || '—'],
                      ['Bank', form.Bank || '—'],
                      ['Cheque / card', form.Cheque || '—'],
                      ['Chq rct date', form.ChqDate || '—'],
                      ['Cheque date', form.ClearDate || '—'],
                      ['Remarks', form.Remarks || '—'],
                      ['Narration', form.Narration || '—'],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="flex items-baseline justify-between gap-3 border-b border-dashed border-slate-100 pb-1"
                      >
                        <dt className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          {label}
                        </dt>
                        <dd className="min-w-0 truncate text-right text-[12px] font-bold text-slate-800" title={value}>
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>

                {history.length > 0 && (
                  <section className="overflow-hidden rounded-xl border border-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
                      <h3 className="text-[10px] font-black uppercase tracking-[0.1em] text-slate-500">
                        Receipts against this admission ({history.length})
                      </h3>
                      <span className="text-[10.5px] font-black text-emerald-700 tabular-nums">
                        Total ₹
                        {history
                          .reduce((sum, h) => sum + Number(h.Amount ?? 0), 0)
                          .toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="max-h-56 overflow-y-auto">
                      <table className="w-full text-left text-[11.5px]">
                        <thead>
                          <tr className="bg-white text-[9px] font-black uppercase tracking-wider text-slate-400">
                            <th className="px-3 py-1.5">Receipt no</th>
                            <th className="px-3 py-1.5">Date</th>
                            <th className="px-3 py-1.5">Mode</th>
                            <th className="px-3 py-1.5 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {history.map((h) => {
                            const isCurrent = h.MoneyreeciptId === (activeId ?? receiptId)
                            return (
                              <tr
                                key={h.MoneyreeciptId}
                                onClick={() => {
                                  if (isCurrent) return
                                  setMode('view')
                                  void loadReceipt(h.MoneyreeciptId)
                                }}
                                title={isCurrent ? 'Currently showing' : `Open ${h.MoneyreeciptNo ?? h.MoneyreeciptId}`}
                                className={`cursor-pointer border-t border-slate-100 transition ${
                                  isCurrent
                                    ? 'bg-emerald-50/80'
                                    : 'hover:bg-emerald-50/50'
                                }`}
                              >
                                <td className="px-3 py-1.5 font-mono text-[10.5px] font-bold text-slate-700">
                                  {isCurrent && <span className="mr-1 text-emerald-600">▸</span>}
                                  {h.MoneyreeciptNo || h.MoneyreeciptId}
                                </td>
                                <td className="px-3 py-1.5 text-slate-500">
                                  {fmtDate(h.ReceiptDate)} {h.ReceiptTime || ''}
                                </td>
                                <td className="px-3 py-1.5 text-slate-500">
                                  {PAYMENT_TYPES[Number(h.PaymentType ?? 0)] ?? h.PaymentType}
                                </td>
                                <td className="px-3 py-1.5 text-right font-black text-slate-800 tabular-nums">
                                  ₹{Number(h.Amount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
                </>
              ) : (
                <>
              {/* Receipt */}
              <section className="rounded-xl border border-slate-200 p-3">
                <h3 className="mb-2 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">
                  <ReceiptIcon className="h-3.5 w-3.5 text-emerald-600" /> Receipt
                </h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className={labelCls}>Receipt no</label>
                    <input disabled value={receiptNo || 'Auto-generated'} className={`${fieldCls} bg-slate-50 ${receiptNo ? 'font-mono text-slate-600' : 'text-slate-400'}`} />
                  </div>
                  <div>
                    <label className={labelCls}>Date</label>
                    <input type="date" className={fieldCls} value={form.ReceiptDate} onChange={(e) => set({ ReceiptDate: e.target.value })} />
                  </div>
                  <div>
                    <label className={labelCls}>Time</label>
                    <input type="time" className={fieldCls} value={form.ReceiptTime} onChange={(e) => set({ ReceiptTime: e.target.value })} />
                  </div>
                  <div>
                    <label className={labelCls}>Slip no</label>
                    <input className={fieldCls} value={form.SlipNo} onChange={(e) => set({ SlipNo: e.target.value })} />
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>Receipt type</label>
                    <select className={fieldCls} value={form.ReceiptType} onChange={(e) => set({ ReceiptType: e.target.value })}>
                      {Object.entries(RECEIPT_TYPES).map(([v, l]) => (
                        <option key={v} value={v}>{l}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>Admission (reference)</label>
                    <input
                      disabled
                      value={selected?.AdmitionNo || selected?.AdmitionId || ''}
                      className={`${fieldCls} bg-slate-50 font-mono text-slate-500`}
                    />
                  </div>
                </div>
              </section>

              {/* Payment */}
              <section className="rounded-xl border border-slate-200 p-3">
                <h3 className="mb-2 text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">Payment</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className={labelCls}>Amount *</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      autoFocus
                      className={fieldCls}
                      value={form.Amount}
                      onChange={(e) => set({ Amount: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>TDS</label>
                    <input type="number" min={0} step="0.01" className={fieldCls} value={form.TDS} onChange={(e) => set({ TDS: e.target.value })} />
                  </div>
                  <div>
                    <label className={labelCls}>Payment type</label>
                    <select className={fieldCls} value={form.PaymentType} onChange={(e) => set({ PaymentType: e.target.value })}>
                      {Object.entries(PAYMENT_TYPES).map(([v, l]) => (
                        <option key={v} value={v}>{l}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Paid by</label>
                    <input className={fieldCls} value={form.PaidBy} onChange={(e) => set({ PaidBy: e.target.value })} />
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>Remarks</label>
                    <select className={fieldCls} value={form.Remarks} onChange={(e) => set({ Remarks: e.target.value })}>
                      <option value="">—</option>
                      {REMARKS_OPTIONS.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>Narration</label>
                    <input className={fieldCls} value={form.Narration} onChange={(e) => set({ Narration: e.target.value })} />
                  </div>
                </div>
              </section>

              {/* Cheque / card */}
              <section className="rounded-xl border border-slate-200 p-3">
                <h3 className="mb-2 text-[10px] font-black uppercase tracking-[0.12em] text-slate-400">Cheque / card details</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label className={labelCls}>Bank name</label>
                    <input className={fieldCls} value={form.Bank} onChange={(e) => set({ Bank: e.target.value })} />
                  </div>
                  <div>
                    <label className={labelCls}>Cheque / card no</label>
                    <input className={fieldCls} value={form.Cheque} onChange={(e) => set({ Cheque: e.target.value })} />
                  </div>
                  <div>
                    <label className={labelCls}>Chq rct date</label>
                    <input type="date" className={fieldCls} value={form.ChqDate} onChange={(e) => set({ ChqDate: e.target.value })} />
                  </div>
                  <div>
                    <label className={labelCls}>Cheque date</label>
                    <input type="date" className={fieldCls} value={form.ClearDate} onChange={(e) => set({ ClearDate: e.target.value })} />
                  </div>
                </div>
              </section>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3">
          <p className="text-[10.5px] font-medium text-slate-400">
            {mode === 'view'
              ? 'Read-only view. Press Edit to change this receipt.'
              : mode === 'create'
                ? 'Receipt numbering is automatic; the amount is required.'
                : `Editing ${receiptNo || 'receipt'} — changes are saved to the receipt.`}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-50"
            >
              {mode === 'view' ? 'Close' : 'Exit'}
            </button>
            {mode === 'view' ? (
              <button
                type="button"
                onClick={() => setMode('edit')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2 text-[11px] font-black text-white shadow-md shadow-orange-500/25 transition hover:brightness-110"
              >
                <PencilLine className="h-3.5 w-3.5" /> Edit receipt
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void save()}
                disabled={saving || step !== 'form' || !selected}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-[11px] font-black text-white shadow-md shadow-emerald-500/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                {saving ? 'Saving…' : mode === 'create' ? 'Save receipt' : 'Save changes'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
