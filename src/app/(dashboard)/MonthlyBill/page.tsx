'use client'

import { useCallback, useState } from 'react'
import {
  Banknote,
  CalendarDays,
  CreditCard,
  Landmark,
  Loader2,
  Printer,
  ReceiptText,
  Wallet,
} from 'lucide-react'

import {
  generateMonthlyBillPDF,
  type MonthlyBillReport,
} from '@/components/monthly-bill/monthly-bill-pdf'
import { swalAlert, swalError } from '@/lib/swal'

/**
 * Ported from the legacy `DiagnosisMaster/report/MonthlyBill.jsx`.
 *
 * As in legacy this screen is a parameter form only - there is no on-screen table.
 * Every receipt, the per-mode totals and the summary box are drawn by the PDF,
 * which opens in a new tab through the browser's own print dialog.
 *
 * Deviations from the legacy page (all deliberate):
 *
 * 1. Data source. Legacy read `GET /money-receipt01/payment-mode-report` off the
 *    legacy Express backend, which had no tenant filter. The request now goes to
 *    this app's `/api/money-receipts/payment-mode-report`, which is authenticated
 *    and filtered by `hospital_id`. It also folds legacy's two-step query
 *    (receipts, then `Case01` by `ReffId`) into one join, and leaves the mode
 *    grouping to the PDF module, where the CASH/CARD/BANK rules live.
 * 2. Date range bounds. Legacy filtered `ReceiptDate >= startDate AND ReceiptDate
 *    <= endDate` against a bare `yyyy-mm-dd` string, which dropped every receipt
 *    later in the day on the end date. The route here uses a half-open
 *    `>= start` / `< end + 1 day` range instead.
 * 3. Controlled dd/mm/yyyy inputs instead of two raw `type="date"` inputs, so the
 *    masked text field and the calendar picker stay in sync through state.
 * 4. Print medium. Legacy wrote a raw HTML string into a hidden iframe and called
 *    `window.print()`; this uses jsPDF, like every other report in this app.
 *    Layout, labels and the CASH/CARD/BANK regrouping are unchanged.
 * 5. Expenses. Legacy's summary block hard-coded `LESS TOTAL EXPENSES: 0.00`,
 *    because no expense feed exists on this screen. Still 0.00.
 *
 * Legacy bugs fixed rather than reproduced: a receipt number of `null` blanked
 * the report (the sort read `ReceiptNo.match` unguarded), and the date/meta block
 * was printed twice - once inside the report header and again below it.
 */

/** Masks raw keystrokes into dd/mm/yyyy. */
function maskDate(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '').slice(0, 8)
  if (digits.length >= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`
  }
  if (digits.length >= 2) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`
  }
  return digits
}

function isCompleteDate(displayValue: string): boolean {
  return /^\d{2}\/\d{2}\/\d{4}$/.test(displayValue)
}

/** dd/mm/yyyy -> yyyy-mm-dd for the API. */
function toApiDate(displayValue: string): string {
  const [day, month, year] = displayValue.split('/')
  if (!day || !month || !year) return ''
  return `${year}-${month}-${day}`
}

function toDisplayDate(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

function openNativePicker(input: HTMLInputElement | null) {
  if (!input) return
  const el = input as HTMLInputElement & { showPicker?: () => void }
  try {
    if (el.showPicker) el.showPicker()
    else input.focus()
  } catch {
    input.focus()
  }
}

const MODE_CARDS = [
  {
    label: 'Cash',
    hint: 'Counter cash receipts',
    Icon: Banknote,
    chip: 'bg-emerald-50 text-emerald-700',
    iconBg: 'linear-gradient(135deg,#10b981,#047857)',
  },
  {
    label: 'Card',
    hint: 'Cards + cheques',
    Icon: CreditCard,
    chip: 'bg-sky-50 text-sky-700',
    iconBg: 'linear-gradient(135deg,#0ea5e9,#0369a1)',
  },
  {
    label: 'Bank',
    hint: 'Bank transfers + UPI',
    Icon: Landmark,
    chip: 'bg-violet-50 text-violet-700',
    iconBg: 'linear-gradient(135deg,#8b5cf6,#5b21b6)',
  },
] as const

export default function MonthlyBillPage() {
  // Legacy seeded both inputs with today.
  const today = new Date()
  const defaultDisplay = toDisplayDate(today)

  const [fromDisplay, setFromDisplay] = useState(defaultDisplay)
  const [toDisplay, setToDisplay] = useState(defaultDisplay)
  const [loading, setLoading] = useState(false)
  const [activePreset, setActivePreset] = useState<string | null>(null)

  const applyPreset = (id: 'today' | 'month' | 'lastMonth') => {
    const now = new Date()
    setActivePreset(id)
    if (id === 'today') {
      const t = toDisplayDate(now)
      setFromDisplay(t)
      setToDisplay(t)
    } else if (id === 'month') {
      setFromDisplay(toDisplayDate(new Date(now.getFullYear(), now.getMonth(), 1)))
      setToDisplay(toDisplayDate(now))
    } else {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      const last = new Date(now.getFullYear(), now.getMonth(), 0)
      setFromDisplay(toDisplayDate(first))
      setToDisplay(toDisplayDate(last))
    }
  }

  const handlePrintReport = useCallback(async () => {
    if (!isCompleteDate(fromDisplay) || !isCompleteDate(toDisplay)) {
      swalAlert('Please select both Date From and Date To')
      return
    }

    const fromDate = toApiDate(fromDisplay)
    const toDate = toApiDate(toDisplay)

    if (fromDate > toDate) {
      swalError('Date From cannot be after Date To')
      return
    }

    setLoading(true)
    try {
      const res = await fetch(
        `/api/money-receipts/payment-mode-report?startDate=${fromDate}&endDate=${toDate}`
      )
      const json = (await res.json()) as {
        success?: boolean
        data?: MonthlyBillReport
        message?: string
      }

      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Request failed')
      }

      const report = json.data
      if (!report || report.modeWise.length === 0) {
        swalAlert('No payment records found for the selected date range')
        return
      }

      const doc = await generateMonthlyBillPDF(report, fromDisplay, toDisplay)
      window.open(doc.output('bloburl') as unknown as string, '_blank')
    } catch (error) {
      console.error('Error fetching data:', error)
      swalError('Error fetching data from server')
    } finally {
      setLoading(false)
    }
  }, [fromDisplay, toDisplay])

  const rangeLabel =
    isCompleteDate(fromDisplay) && isCompleteDate(toDisplay)
      ? `${fromDisplay} → ${toDisplay}`
      : 'Pick a range'

  return (
    <div className="flex min-h-0 flex-col gap-3 min-h-[calc(100dvh-32px)] lg:min-h-0" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}>
      {/* ---------------------------------------------------------- hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-amber-950 via-yellow-900 to-orange-800 px-5 py-5 text-white shadow-lg">
        <div className="orb left-[8%] top-[-60%] h-[22rem] w-[22rem] bg-amber-400/25" aria-hidden />
        <div className="orb right-[-4%] bottom-[-80%] h-[24rem] w-[24rem] bg-orange-500/25" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur">
                <Wallet className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-black tracking-wide uppercase">
                  Monthly Bill Register
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-bold">
                  <p className="truncate text-[11px] font-semibold text-amber-100">
                    Cash register · receipts regrouped into CASH, CARD and BANK
                  </p>
                  <span className="rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap tabular-nums backdrop-blur">
                    {rangeLabel}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrintReport}
            disabled={loading}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl bg-white px-5 text-[13px] font-black text-amber-950 shadow-lg transition hover:bg-amber-50 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Printer className="h-4 w-4" aria-hidden />
            )}
            {loading ? 'Generating…' : 'Print Report'}
          </button>
        </div>
      </div>

      {/* ---------------------------------------------------------- parameters */}
      <section className="shrink-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-[11px] font-black tracking-wider text-amber-700 uppercase">
          Report Period
        </h2>
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div className="flex min-w-0 flex-wrap items-end gap-2">
            <DateBox
              id="mbr-from"
              label="Date From"
              value={fromDisplay}
              onChange={(v) => {
                setFromDisplay(maskDate(v))
                setActivePreset(null)
              }}
              onPick={(iso) => {
                const [year, month, day] = iso.split('-')
                setFromDisplay(`${day}/${month}/${year}`)
                setActivePreset(null)
              }}
            />
            <span className="pb-7 text-xs font-black text-slate-300">→</span>
            <DateBox
              id="mbr-to"
              label="Date To"
              value={toDisplay}
              onChange={(v) => {
                setToDisplay(maskDate(v))
                setActivePreset(null)
              }}
              onPick={(iso) => {
                const [year, month, day] = iso.split('-')
                setToDisplay(`${day}/${month}/${year}`)
                setActivePreset(null)
              }}
            />
            <div className="flex shrink-0 rounded-xl bg-slate-100 p-0.5">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'month', label: 'This Month' },
                  { id: 'lastMonth', label: 'Last Month' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-black whitespace-nowrap transition ${
                    activePreset === p.id
                      ? 'bg-amber-600 text-white shadow'
                      : 'text-slate-500 hover:text-amber-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrintReport}
            disabled={loading}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-600 to-orange-600 px-6 text-[13px] font-black text-white shadow-lg shadow-amber-600/30 transition hover:brightness-110 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Printer className="h-4 w-4" aria-hidden />
            )}
            {loading ? 'Generating…' : 'Print Report'}
          </button>
        </div>
      </section>

      {/* ---------------------------------------------------------- mode legend */}
      <section className="grid shrink-0 grid-cols-1 gap-2.5 sm:grid-cols-3">
        {MODE_CARDS.map(({ label, hint, Icon, chip, iconBg }) => (
          <div
            key={label}
            className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow"
              style={{ background: iconBg }}
            >
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[13px] font-black text-slate-800">{label}</span>
                <span className={`rounded-full px-2 py-0.5 text-[9px] font-black tracking-wider uppercase ${chip}`}>
                  Group
                </span>
              </div>
              <p className="truncate text-[11px] font-semibold text-slate-400">{hint}</p>
            </div>
          </div>
        ))}
      </section>

      {/* ---------------------------------------------------------- note */}
      <section className="flex shrink-0 items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] leading-relaxed font-semibold text-amber-900 shadow-sm">
        <ReceiptText className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
        <p>
          Money receipts raised between the two dates are listed one section per payment group —
          {' '}<strong>Cash</strong>, <strong>Card</strong> (incl. cheque) and <strong>Bank</strong>{' '}
          (incl. UPI) — with a TOTAL row per section. The closing summary prints the grand total,
          less non-cash, giving <strong>Net Cash</strong>. A receipt split across two payment
          methods appears once per method.
        </p>
      </section>
    </div>
  )
}

function DateBox({
  id,
  label,
  value,
  onChange,
  onPick,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  onPick: (iso: string) => void
}) {
  return (
    <div className="w-44 shrink-0">
      <label htmlFor={id} className="mb-1.5 block text-[10px] font-black tracking-wider text-slate-400 uppercase">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          placeholder="dd/mm/yyyy"
          inputMode="numeric"
          maxLength={10}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-3 text-[13px] font-bold tracking-wider text-slate-800 tabular-nums outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:ring-2 focus:ring-amber-100"
        />
        <button
          type="button"
          title={`Pick ${label.toLowerCase()}`}
          aria-label={`Pick ${label.toLowerCase()}`}
          onClick={(e) =>
            openNativePicker(
              e.currentTarget.parentElement?.querySelector<HTMLInputElement>('input[type="date"]') ?? null
            )
          }
          className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg bg-amber-100 p-1.5 text-amber-700 transition hover:bg-amber-200"
        >
          <CalendarDays className="h-4 w-4" aria-hidden />
        </button>
        <input
          type="date"
          className="pointer-events-none absolute top-0 left-0 h-full w-[calc(100%-40px)] opacity-0"
          tabIndex={-1}
          aria-hidden
          value={value && isCompleteDate(value) ? toApiDate(value) : ''}
          onChange={(e) => {
            if (e.target.value) onPick(e.target.value)
          }}
        />
      </div>
    </div>
  )
}
