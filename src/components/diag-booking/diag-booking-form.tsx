'use client'

/**
 * Diagnostic booking screen (Add / View / Edit).
 *
 * Ported from legacy `components/DiagnosisBooking/DiagBookingAdd.jsx` and
 * `DiagBooking.jsx`, which were the same form with a `view` branch. The legacy
 * screens were never ported to this app, so the list's Add/View/Edit buttons
 * pointed at 404s; this restores the flow.
 *
 * Kept from legacy: booking number/season generated on save, booking date/time
 * and "booking for", OPD patient lookup by name or phone, patient demographics,
 * referring doctor, test lines with editable rates, and the billing block
 * (total, service charge, discount % and amount, grand total, advance,
 * payment mode with bank/cheque). View mode is read-only and can print.
 *
 * Fixes over legacy, same spirit as the rest of the port:
 * 1. `BookingId`/`BookingNo` are allocated server-side in one transaction, so a
 *    failed save cannot leave a header with no test lines.
 * 2. The patient lookup is debounced instead of firing per keystroke.
 * 3. Discount % and amount stay in sync (typing either updates the other).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  CalendarDays,
  Loader2,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { swalConfirm, swalError, swalSuccess } from '@/lib/swal'

type Mode = 'add' | 'view' | 'edit'

type DetailLine = {
  TestId: number
  TestName?: string | null
  Rate: number | string
  Profile?: string | null
}

type BookingHeader = {
  BookingId: string
  BookingNo?: string | null
  BookingDate?: string | null
  BookingTime?: string | null
  BookingFor?: string | null
  BTime?: string | null
  CardNo?: string | null
  PatientName?: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  Phone?: string | null
  Age?: number | string | null
  AgeType?: string | null
  Sex?: string | null
  DoctorId?: number | string | null
  Total?: number | null
  Receipt?: number | null
  ServiceCh?: number | null
  DiscP?: number | null
  DiscAmt?: number | null
  GTotal?: number | null
  CashBank?: string | null
  BankName?: string | null
  ChequeNo?: string | null
  Remarks?: string | null
  OPDRegNo?: string | null
}

type TestOption = { TestId: number; Test?: string | null; Rate?: number | null }
type DoctorOption = { DoctorId: number; Doctor?: string | null }
type CaseOption = {
  CaseId: string
  CaseNo?: string | null
  PatientName?: string | null
  Phone?: string | null
  MobileNo?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  Add1?: string | null
}

const PAYMENT_MODES: { v: string; label: string }[] = [
  { v: 'C', label: 'Cash' },
  { v: 'B', label: 'Bank' },
  { v: 'D', label: 'Card' },
  { v: 'W', label: 'UPI' },
]

const money = (n: number) =>
  `₹${(Number.isFinite(n) ? n : 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const todayInput = () => {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

const nowTime = () =>
  new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  })

const dayOf = (v: unknown) => (v ? String(v).slice(0, 10) : '')

const box =
  'w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50 disabled:text-slate-500'
const label = 'mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-400'

export default function DiagBookingForm({
  bookingId: bookingIdProp,
  mode,
}: {
  bookingId?: string | null
  mode: Mode
}) {
  const router = useRouter()
  const readOnly = mode === 'view'
  const bookingId = bookingIdProp ?? null

  const [loading, setLoading] = useState(mode !== 'add')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [bookingNo, setBookingNo] = useState('')
  const [bookingS, setBookingS] = useState('')

  const [bookingDate, setBookingDate] = useState(todayInput())
  const [bookingTime, setBookingTime] = useState(nowTime())
  const [bookingFor, setBookingFor] = useState(todayInput())
  const [cardNo, setCardNo] = useState('')
  const [patientName, setPatientName] = useState('')
  const [age, setAge] = useState('')
  const [ageType, setAgeType] = useState('Y')
  const [sex, setSex] = useState('M')
  const [phone, setPhone] = useState('')
  const [add1, setAdd1] = useState('')
  const [doctorId, setDoctorId] = useState('')
  const [opdRegNo, setOpdRegNo] = useState('')
  const [remarks, setRemarks] = useState('')

  const [serviceCh, setServiceCh] = useState('0')
  const [discP, setDiscP] = useState('0')
  const [discAmt, setDiscAmt] = useState('0')
  const [receipt, setReceipt] = useState('')
  const [cashBank, setCashBank] = useState('C')
  const [bankName, setBankName] = useState('')
  const [chequeNo, setChequeNo] = useState('')

  const [details, setDetails] = useState<DetailLine[]>([])
  const [doctors, setDoctors] = useState<DoctorOption[]>([])

  // patient lookup
  const [patientQuery, setPatientQuery] = useState('')
  const [patientResults, setPatientResults] = useState<CaseOption[]>([])
  const [patientSearching, setPatientSearching] = useState(false)

  // test lookup
  const [testQuery, setTestQuery] = useState('')
  const [testResults, setTestResults] = useState<TestOption[]>([])
  const [testSearching, setTestSearching] = useState(false)
  const searchTimer = useRef<number | null>(null)

  const num = (v: unknown) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : 0
  }

  const total = useMemo(
    () => details.reduce((s, d) => s + num(d.Rate), 0),
    [details]
  )
  const gTotal = useMemo(
    () => Math.max(0, total + num(serviceCh) - num(discAmt)),
    [total, serviceCh, discAmt]
  )
  const balance = Math.max(0, gTotal - num(receipt))

  // ---- load booking (view / edit) ----
  useEffect(() => {
    if (!bookingId || mode === 'add') return
    let active = true
    setLoading(true)
    fetch(`/api/bookings/${encodeURIComponent(bookingId)}`)
      .then(async (r) => ({ ok: r.ok, json: await r.json().catch(() => null) }))
      .then(({ ok, json }) => {
        if (!active) return
        if (!ok || !json?.success) {
          setError(json?.message || 'Could not load the booking')
          return
        }
        const b = json.data as BookingHeader & { details?: DetailLine[] }
        setBookingNo(String(b.BookingNo ?? b.BookingId ?? ''))
        setBookingS(String((b as { BookingS?: string }).BookingS ?? ''))
        setBookingDate(dayOf(b.BookingDate) || todayInput())
        setBookingTime(String(b.BookingTime ?? nowTime()))
        setBookingFor(dayOf(b.BookingFor) || dayOf(b.BookingDate) || todayInput())
        setCardNo(String(b.CardNo ?? ''))
        setPatientName(String(b.PatientName ?? ''))
        setAge(b.Age == null || b.Age === '' ? '' : String(b.Age))
        setAgeType(String(b.AgeType ?? 'Y'))
        setSex(String(b.Sex ?? 'M'))
        setPhone(String(b.Phone ?? ''))
        setAdd1(String(b.Add1 ?? ''))
        setDoctorId(b.DoctorId ? String(b.DoctorId) : '')
        setOpdRegNo(String(b.OPDRegNo ?? ''))
        setRemarks(String(b.Remarks ?? ''))
        setServiceCh(String(b.ServiceCh ?? 0))
        setDiscP(String(b.DiscP ?? 0))
        setDiscAmt(String(b.DiscAmt ?? 0))
        setReceipt(b.Receipt == null ? '' : String(b.Receipt))
        setCashBank(String(b.CashBank ?? 'C') || 'C')
        setBankName(String(b.BankName ?? ''))
        setChequeNo(String(b.ChequeNo ?? ''))
        setDetails(
          (b.details ?? []).map((d) => ({
            TestId: Number(d.TestId),
            TestName: d.TestName ?? null,
            Rate: Number(d.Rate ?? 0),
            Profile: d.Profile ?? 'N',
          }))
        )
      })
      .catch(() => active && setError('Network error loading the booking'))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [bookingId, mode])

  useEffect(() => {
    fetch('/api/doctors?status=on')
      .then((r) => r.json())
      .then((j) => j.success && setDoctors(j.data ?? []))
      .catch(() => {})
  }, [])

  // ---- lookups ----
  const searchPatients = useCallback(async (q: string) => {
    const term = q.trim()
    if (term.length < 2) {
      setPatientResults([])
      return
    }
    setPatientSearching(true)
    try {
      const j = await fetch(
        `/api/cases?${new URLSearchParams({ search: term, limit: '12' })}`
      ).then((r) => r.json())
      setPatientResults(j.success ? j.data ?? [] : [])
    } catch {
      setPatientResults([])
    } finally {
      setPatientSearching(false)
    }
  }, [])

  const searchTests = useCallback(async (q: string) => {
    const term = q.trim()
    if (term.length < 2) {
      setTestResults([])
      return
    }
    setTestSearching(true)
    try {
      const j = await fetch(
        `/api/tests?${new URLSearchParams({ test: term, limit: '12', status: 'active' })}`
      ).then((r) => r.json())
      setTestResults(j.success ? j.data ?? [] : [])
    } catch {
      setTestResults([])
    } finally {
      setTestSearching(false)
    }
  }, [])

  const queueSearch = (kind: 'patient' | 'test', value: string) => {
    if (kind === 'patient') setPatientQuery(value)
    else setTestQuery(value)
    if (searchTimer.current) window.clearTimeout(searchTimer.current)
    searchTimer.current = window.setTimeout(() => {
      if (kind === 'patient') void searchPatients(value)
      else void searchTests(value)
    }, 250)
  }

  const pickPatient = (c: CaseOption) => {
    setPatientName(String(c.PatientName ?? ''))
    setPhone(String(c.Phone ?? c.MobileNo ?? ''))
    setAge(c.Age == null ? '' : String(c.Age))
    setAgeType(String(c.AgeType ?? 'Y'))
    setSex(String(c.Sex ?? 'M'))
    setAdd1(String(c.Add1 ?? ''))
    setOpdRegNo(String(c.CaseNo ?? c.CaseId ?? ''))
    setPatientResults([])
    setPatientQuery('')
  }

  const addTest = (t: TestOption) => {
    if (details.some((d) => Number(d.TestId) === Number(t.TestId))) {
      setTestResults([])
      setTestQuery('')
      return
    }
    setDetails((prev) => [
      ...prev,
      { TestId: Number(t.TestId), TestName: t.Test ?? null, Rate: Number(t.Rate ?? 0), Profile: 'N' },
    ])
    setTestResults([])
    setTestQuery('')
  }

  const setLineRate = (testId: number, value: string) =>
    setDetails((prev) =>
      prev.map((d) => (Number(d.TestId) === Number(testId) ? { ...d, Rate: value } : d))
    )

  const removeLine = (testId: number) =>
    setDetails((prev) => prev.filter((d) => Number(d.TestId) !== Number(testId)))

  /** Discount % and amount mirror each other, like the legacy pair. */
  const onDiscP = (value: string) => {
    setDiscP(value)
    const pct = Number(value)
    if (value !== '' && Number.isFinite(pct)) {
      setDiscAmt(String(Math.round((total + num(serviceCh)) * pct) / 100))
    }
  }
  const onDiscAmt = (value: string) => {
    setDiscAmt(value)
    const base = total + num(serviceCh)
    const amt = Number(value)
    if (base > 0 && value !== '' && Number.isFinite(amt)) {
      setDiscP(String(Math.round((amt / base) * 10000) / 100))
    }
  }

  const save = async () => {
    if (!patientName.trim()) {
      setError('Patient name is required')
      return
    }
    if (details.length === 0) {
      setError('Add at least one test')
      return
    }
    setSaving(true)
    setError('')
    const payload = {
      BookingDate: bookingDate,
      BookingTime: bookingTime,
      BookingFor: bookingFor,
      BookingTime2: undefined,
      BTime: bookingTime,
      CardNo: cardNo,
      PatientName: patientName.trim(),
      Add1: add1,
      Phone: phone,
      Age: age === '' ? null : Number(age),
      AgeType: ageType,
      Sex: sex,
      DoctorId: doctorId ? Number(doctorId) : null,
      OPDRegNo: opdRegNo,
      Remarks: remarks,
      Total: total,
      ServiceCh: num(serviceCh),
      DiscP: num(discP),
      DiscAmt: num(discAmt),
      GTotal: gTotal,
      Receipt: num(receipt),
      CashBank: cashBank,
      BankName: bankName,
      ChequeNo: chequeNo,
      details: details.map((d) => ({
        TestId: Number(d.TestId),
        Rate: num(d.Rate),
        Profile: d.Profile ?? 'N',
      })),
    }
    try {
      const res = await fetch(
        mode === 'edit' && bookingId ? `/api/bookings/${encodeURIComponent(bookingId)}` : '/api/bookings',
        {
          method: mode === 'edit' && bookingId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      ).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Could not save the booking')
        return
      }
      swalSuccess(
        mode === 'edit'
          ? `Booking ${bookingNo || bookingId} updated`
          : `Booking ${res.data?.BookingNo ?? ''} created`
      )
      router.push('/DiagBookingList')
    } catch {
      setError('Network error while saving the booking')
    } finally {
      setSaving(false)
    }
  }

  const removeBooking = async () => {
    if (!bookingId) return
    if (!(await swalConfirm(`Delete booking ${bookingNo || bookingId} and its tests?`))) return
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}`, {
        method: 'DELETE',
      }).then((r) => r.json())
      if (!res.success) {
        swalError(res.message || 'Could not delete the booking')
        return
      }
      swalSuccess('Booking deleted')
      router.push('/DiagBookingList')
    } catch {
      swalError('Network error while deleting the booking')
    }
  }

  const printBooking = () => {
    const rows = details
      .map(
        (d, i) =>
          `<tr><td>${i + 1}</td><td>${esc(d.TestName ?? `#${d.TestId}`)}</td><td class="r">${Number(d.Rate).toFixed(2)}</td></tr>`
      )
      .join('')
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Booking ${esc(bookingNo)}</title>
      <style>body{font-family:Tahoma,Arial,sans-serif;font-size:12px;margin:18px}
      h2{margin:0 0 2px;font-size:16px}small{color:#555}
      table{width:100%;border-collapse:collapse;margin-top:10px}
      th,td{border:1px solid #999;padding:4px 6px;text-align:left}.r{text-align:right}
      .meta{display:grid;grid-template-columns:1fr 1fr;gap:2px 16px;margin-top:8px}
      .tot{margin-top:10px;margin-left:auto;width:240px}
      .tot div{display:flex;justify-content:space-between;padding:2px 0}
      .tot .g{font-weight:bold;border-top:1px solid #333}</style></head><body>
      <h2>Diagnostic Booking Receipt</h2>
      <small>Booking No: ${esc(bookingNo || bookingId || '')} &nbsp; Date: ${esc(bookingDate)} ${esc(bookingTime)}</small>
      <div class="meta">
        <span><b>Patient:</b> ${esc(patientName)}</span><span><b>Phone:</b> ${esc(phone)}</span>
        <span><b>Age/Sex:</b> ${esc(age)} / ${esc(sex)}</span><span><b>OPD No:</b> ${esc(opdRegNo)}</span>
        <span><b>Booking For:</b> ${esc(bookingFor)}</span><span><b>Payment:</b> ${esc(PAYMENT_MODES.find((m) => m.v === cashBank)?.label ?? cashBank)}</span>
      </div>
      <table><thead><tr><th style="width:38px">#</th><th>Test</th><th class="r" style="width:90px">Rate</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <div class="tot">
        <div><span>Total</span><span>${total.toFixed(2)}</span></div>
        <div><span>Service charge</span><span>${num(serviceCh).toFixed(2)}</span></div>
        <div><span>Discount</span><span>${num(discAmt).toFixed(2)}</span></div>
        <div class="g"><span>Grand total</span><span>${gTotal.toFixed(2)}</span></div>
        <div><span>Advance</span><span>${num(receipt).toFixed(2)}</span></div>
        <div><span>Balance</span><span>${balance.toFixed(2)}</span></div>
      </div>
      <script>window.onload=()=>{window.print()}</script></body></html>`
    const win = window.open('', '_blank', 'width=780,height=900')
    if (!win) {
      swalError('Allow pop-ups to print the booking')
      return
    }
    win.document.open()
    win.document.write(html)
    win.document.close()
  }

  const esc = (v: unknown) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')

  const title = mode === 'add' ? 'New Diagnostic Booking' : mode === 'edit' ? 'Edit Booking' : 'Booking'

  return (
    <div className="flex flex-col gap-3" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}>
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-teal-900 to-cyan-800 px-5 py-4 text-white shadow-lg">
        <div className="orb right-[-3%] bottom-[-90%] h-[18rem] w-[18rem] bg-cyan-400/25" aria-hidden />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.25em] text-emerald-200">
              Diagnostic Booking
            </p>
            <h1 className="truncate text-lg font-black">{title}</h1>
            <p className="mt-0.5 font-mono text-[11px] font-bold text-emerald-100/80">
              {bookingNo || bookingId || 'Number assigned on save'}
              {bookingS ? ` · ${bookingS}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => router.push('/DiagBookingList')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-[11px] font-black text-white transition hover:bg-white/25"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to list
            </button>
            {mode !== 'add' && (
              <>
                <button
                  type="button"
                  onClick={printBooking}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-[11px] font-black text-white transition hover:bg-white/25"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                {mode === 'edit' && (
                  <button
                    type="button"
                    onClick={() => void removeBooking()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-500/85 px-3 py-2 text-[11px] font-black text-white transition hover:bg-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-[12px] font-bold text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading booking…
        </div>
      ) : (
        <fieldset disabled={readOnly} className="contents">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            {/* patient */}
            <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm lg:col-span-2">
              <h2 className="mb-2 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500">
                <UserRound className="h-3.5 w-3.5 text-emerald-600" /> Patient
              </h2>
              {!readOnly && (
                <div className="mb-2">
                  <label className={label}>Find OPD patient (name or phone)</label>
                  <div className="relative">
                    <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5">
                      {patientSearching ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                      ) : (
                        <Search className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      <input
                        value={patientQuery}
                        onChange={(e) => queueSearch('patient', e.target.value)}
                        placeholder="Type a name or phone…"
                        className="h-9 w-full bg-transparent text-[12px] font-semibold text-slate-800 outline-none"
                      />
                    </div>
                    {patientResults.length > 0 && (
                      <div className="absolute inset-x-0 z-30 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                        {patientResults.map((c) => (
                          <button
                            key={c.CaseId}
                            type="button"
                            onClick={() => pickPatient(c)}
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-emerald-50"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-[12px] font-bold text-slate-800">
                                {c.PatientName}
                              </span>
                              <span className="block font-mono text-[10px] text-slate-500">
                                {c.CaseNo ?? c.CaseId} · {c.Phone ?? c.MobileNo ?? '—'}
                              </span>
                            </span>
                            <span className="shrink-0 text-[10px] font-bold text-slate-400">
                              {c.Age ?? '—'} / {c.Sex ?? '—'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="col-span-2">
                  <label className={label}>Patient name *</label>
                  <input value={patientName} onChange={(e) => setPatientName(e.target.value)} className={box} />
                </div>
                <div>
                  <label className={label}>Phone</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className={box} inputMode="tel" />
                </div>
                <div>
                  <label className={label}>OPD / Case no</label>
                  <input value={opdRegNo} onChange={(e) => setOpdRegNo(e.target.value)} className={box} />
                </div>
                <div>
                  <label className={label}>Age</label>
                  <input value={age} onChange={(e) => setAge(e.target.value)} className={box} inputMode="numeric" />
                </div>
                <div>
                  <label className={label}>Age type</label>
                  <select value={ageType} onChange={(e) => setAgeType(e.target.value)} className={box}>
                    <option value="Y">Years</option>
                    <option value="M">Months</option>
                    <option value="D">Days</option>
                  </select>
                </div>
                <div>
                  <label className={label}>Sex</label>
                  <select value={sex} onChange={(e) => setSex(e.target.value)} className={box}>
                    <option value="M">Male</option>
                    <option value="F">Female</option>
                    <option value="O">Other</option>
                  </select>
                </div>
                <div>
                  <label className={label}>Card no</label>
                  <input value={cardNo} onChange={(e) => setCardNo(e.target.value)} className={box} />
                </div>
                <div className="col-span-2">
                  <label className={label}>Address</label>
                  <input value={add1} onChange={(e) => setAdd1(e.target.value)} className={box} />
                </div>
                <div className="col-span-2">
                  <label className={label}>Referring doctor</label>
                  <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className={box}>
                    <option value="">—</option>
                    {doctors.map((d) => (
                      <option key={d.DoctorId} value={d.DoctorId}>
                        {d.Doctor ?? `Doctor ${d.DoctorId}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* booking details */}
            <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <h2 className="mb-2 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500">
                <CalendarDays className="h-3.5 w-3.5 text-emerald-600" /> Booking
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={label}>Booking no</label>
                  <input value={bookingNo} readOnly className={box} placeholder="Auto" />
                </div>
                <div>
                  <label className={label}>Date</label>
                  <input type="date" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} className={box} />
                </div>
                <div>
                  <label className={label}>Time</label>
                  <input value={bookingTime} onChange={(e) => setBookingTime(e.target.value)} className={box} />
                </div>
                <div>
                  <label className={label}>Booking for</label>
                  <input type="date" value={bookingFor} onChange={(e) => setBookingFor(e.target.value)} className={box} />
                </div>
                <div className="col-span-2">
                  <label className={label}>Remarks</label>
                  <textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} className={box} />
                </div>
              </div>
            </section>
          </div>

          {/* tests */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                Tests ({details.length})
              </h2>
              {!readOnly && (
                <div className="relative w-full max-w-sm">
                  <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5">
                    {testSearching ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                    ) : (
                      <Search className="h-3.5 w-3.5 text-slate-400" />
                    )}
                    <input
                      value={testQuery}
                      onChange={(e) => queueSearch('test', e.target.value)}
                      placeholder="Search a test to add…"
                      className="h-9 w-full bg-transparent text-[12px] font-semibold text-slate-800 outline-none"
                    />
                  </div>
                  {testResults.length > 0 && (
                    <div className="absolute inset-x-0 z-30 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                      {testResults.map((t) => (
                        <button
                          key={t.TestId}
                          type="button"
                          onClick={() => addTest(t)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-emerald-50"
                        >
                          <span className="min-w-0 truncate text-[12px] font-bold text-slate-800">
                            {t.Test ?? `Test #${t.TestId}`}
                          </span>
                          <span className="shrink-0 text-[11px] font-black text-emerald-700">
                            {money(Number(t.Rate ?? 0))}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            {details.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-3 py-6 text-center text-[11.5px] font-bold text-slate-400">
                No tests added yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                      <th className="px-2 py-1.5">#</th>
                      <th className="px-2 py-1.5">Test</th>
                      <th className="px-2 py-1.5 text-right">Rate</th>
                      {!readOnly && <th className="px-2 py-1.5" />}
                    </tr>
                  </thead>
                  <tbody>
                    {details.map((d, i) => (
                      <tr key={d.TestId} className="border-t border-slate-100">
                        <td className="px-2 py-1.5 text-slate-400 tabular-nums">{i + 1}</td>
                        <td className="px-2 py-1.5 font-bold text-slate-800">
                          {d.TestName ?? `Test #${d.TestId}`}
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <input
                            value={String(d.Rate)}
                            onChange={(e) => setLineRate(d.TestId, e.target.value)}
                            inputMode="decimal"
                            className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-right text-[12px] font-bold tabular-nums text-slate-800 outline-none focus:border-emerald-500"
                          />
                        </td>
                        {!readOnly && (
                          <td className="px-2 py-1.5 text-right">
                            <button
                              type="button"
                              onClick={() => removeLine(d.TestId)}
                              className="rounded-lg p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                              title="Remove"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* billing */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="mb-2 text-[11px] font-black uppercase tracking-wider text-slate-500">Billing</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <label className={label}>Total</label>
                <input value={total.toFixed(2)} readOnly className={box} />
              </div>
              <div>
                <label className={label}>Service charge</label>
                <input value={serviceCh} onChange={(e) => setServiceCh(e.target.value)} className={box} inputMode="decimal" />
              </div>
              <div>
                <label className={label}>Discount %</label>
                <input value={discP} onChange={(e) => onDiscP(e.target.value)} className={box} inputMode="decimal" />
              </div>
              <div>
                <label className={label}>Discount amt</label>
                <input value={discAmt} onChange={(e) => onDiscAmt(e.target.value)} className={box} inputMode="decimal" />
              </div>
              <div>
                <label className={label}>Grand total</label>
                <input value={gTotal.toFixed(2)} readOnly className={box} />
              </div>
              <div>
                <label className={label}>Advance / receipt</label>
                <input value={receipt} onChange={(e) => setReceipt(e.target.value)} className={box} inputMode="decimal" />
              </div>
              <div>
                <label className={label}>Payment mode</label>
                <select value={cashBank} onChange={(e) => setCashBank(e.target.value)} className={box}>
                  {PAYMENT_MODES.map((m) => (
                    <option key={m.v} value={m.v}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className={label}>Bank name</label>
                <input value={bankName} onChange={(e) => setBankName(e.target.value)} className={box} />
              </div>
              <div className="col-span-2">
                <label className={label}>Cheque / transaction no</label>
                <input value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} className={box} />
              </div>
              <div className="rounded-xl bg-slate-900 px-3 py-2 text-white">
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-300">Balance</p>
                <p className="text-[15px] font-black tabular-nums">{money(balance)}</p>
              </div>
            </div>
          </section>

          {!readOnly && (
            <div className="sticky bottom-2 flex justify-end gap-2 rounded-2xl border border-emerald-100 bg-white/90 px-4 py-2.5 shadow-lg backdrop-blur">
              <button
                type="button"
                onClick={() => router.push('/DiagBookingList')}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[12px] font-black text-slate-600 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void save()}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-[12px] font-black text-white shadow transition hover:bg-emerald-800 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saving ? 'Saving…' : mode === 'edit' ? 'Update booking' : 'Save booking'}
              </button>
            </div>
          )}
        </fieldset>
      )}
    </div>
  )
}
