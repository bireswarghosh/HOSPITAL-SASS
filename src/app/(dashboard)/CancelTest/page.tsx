'use client'

/**
 * Ported from legacy `templates/DiagnosisMaster/report/CancelTest.jsx`
 * (route `/CancelTest`, permission `diagReport_cancelTest`).
 *
 * Legacy shape kept: a date-range filter defaulting to the first of the current
 * month through today, two summary cards (count, amount) driven off the same
 * rows as the table, a records table, and a Print action that is disabled while
 * there is nothing to print.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy fetched on *every* `startDate`/`endDate` keystroke (the `useAxiosFetch`
 *    dependency array held both), so each `change` on a `type="date"` input fired
 *    a fresh request and the user saw results for a half-chosen range. Here the
 *    range is typed but only applied when Apply is pressed, which is what the
 *    Apply button was already for - it was dead UI in legacy.
 * 2. Legacy's print wrote a Bootstrap CDN stylesheet link into the print window,
 *    so the printed table lost every border and header shading whenever the
 *    machine was offline, and the ₹ in the header was mangled for the same
 *    jsPDF font reason documented in the PDF component. The PDF is generated
 *    locally now.
 * 3. `getHtmlReportHeader` is replaced by the shared `drawJsPDFHeader`, so the
 *    hospital letterhead is the one every other report uses.
 * 4. The date inputs are `dd/mm/yyyy` text with a native picker, matching the
 *    other report pages in this app rather than legacy's `type="date"`.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CalendarDays,
  FileText,
  Inbox,
  Printer,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-react'
import {
  cancelledTotals,
  formatCaseDate,
  formatInr,
  generateCancelledTestPDF,
  money,
  type CancelledTestRow,
} from '@/components/cancel-test-report/cancel-test-report-pdf'
import { swalError } from '@/lib/swal'

type ApiResponse = {
  success: boolean
  message?: string
  data?: CancelledTestRow[]
  meta?: { totalCancelledCount?: number; totalCancelledAmount?: number }
  dateRange?: { startDate?: string; endDate?: string }
}

function maskDate(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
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

/** Legacy's default window: first day of the current month through today. */
function firstDayOfMonthDisplay(today: Date): string {
  const d = new Date(today.getFullYear(), today.getMonth(), 1)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

export default function CancelTestPage() {
  const router = useRouter()
  const today = useMemo(() => new Date(), [])
  const todayDisplay = useMemo(
    () =>
      `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(
        2,
        '0'
      )}/${today.getFullYear()}`,
    [today]
  )

  const [fromDisplay, setFromDisplay] = useState(() => firstDayOfMonthDisplay(today))
  const [toDisplay, setToDisplay] = useState(todayDisplay)
  const [rows, setRows] = useState<CancelledTestRow[]>([])
  // The page opens on the default window already loading, which is also the
  // state the mount fetch below is in, so the mount fetch never has to set it.
  const [loading, setLoading] = useState(true)
  const [printing, setPrinting] = useState(false)
  const [hasRun, setHasRun] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activePreset, setActivePreset] = useState<string | null>(null)

  const fetchRows = useCallback(async (from: string, to: string): Promise<ApiResponse> => {
    const res = await fetch(`/api/case01/cancelled-tests?startDate=${from}&endDate=${to}`)
    const json = (await res.json()) as ApiResponse
    if (!res.ok || !json.success) throw new Error(json.message || 'Request failed')
    return json
  }, [])

  const load = useCallback(async (fromOv?: string, toOv?: string) => {
    const fromD = fromOv ?? fromDisplay
    const toD = toOv ?? toDisplay
    if (!isCompleteDate(fromD) || !isCompleteDate(toD)) {
      setError('Enter both dates as dd/mm/yyyy')
      return
    }
    const from = toApiDate(fromD)
    const to = toApiDate(toD)
    if (from > to) {
      setError('Date From cannot be after Date To')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const json = await fetchRows(from, to)
      setRows(json.data ?? [])
      setHasRun(true)
    } catch (e) {
      console.error('Error fetching cancelled tests:', e)
      setRows([])
      setError('Error fetching data from server')
    } finally {
      setLoading(false)
    }
  }, [fromDisplay, toDisplay, fetchRows])

  const applyPreset = (id: 'today' | '7d' | 'month') => {
    const fmt = (d: Date) =>
      `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
    setActivePreset(id)
    if (id === 'today') {
      setFromDisplay(todayDisplay)
      setToDisplay(todayDisplay)
      load(todayDisplay, todayDisplay)
    } else if (id === '7d') {
      const s = new Date(today)
      s.setDate(s.getDate() - 6)
      const f = fmt(s)
      setFromDisplay(f)
      setToDisplay(todayDisplay)
      load(f, todayDisplay)
    } else {
      const f = firstDayOfMonthDisplay(today)
      setFromDisplay(f)
      setToDisplay(todayDisplay)
      load(f, todayDisplay)
    }
  }

  // Legacy fetched on mount as well as on every date change; here the initial
  // load only populates the default window, and Apply drives every later change.
  // The state updates all sit after an `await`, so this effect does not render
  // synchronously.
  useEffect(() => {
    const from = toApiDate(firstDayOfMonthDisplay(today))
    const to = toApiDate(todayDisplay)
    let active = true
    fetchRows(from, to)
      .then((json) => {
        if (!active) return
        setRows(json.data ?? [])
        setHasRun(true)
      })
      .catch((e: unknown) => {
        if (!active) return
        console.error('Error fetching cancelled tests:', e)
        setError('Error fetching data from server')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [fetchRows, today, todayDisplay])

  const totals = useMemo(() => cancelledTotals(rows), [rows])

  const handlePrint = useCallback(async () => {
    setPrinting(true)
    try {
      const doc = await generateCancelledTestPDF(rows, fromDisplay, toDisplay)
      window.open(doc.output('bloburl') as unknown as string, '_blank')
    } catch (error) {
      console.error('Error generating PDF:', error)
      swalError('Error generating PDF')
    } finally {
      setPrinting(false)
    }
  }, [rows, fromDisplay, toDisplay])

  return (
    <div className="flex min-h-0 flex-col gap-3 min-h-[calc(100dvh-32px)] lg:min-h-0" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}>
      {/* ---------------------------------------------------------- hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-rose-950 via-red-900 to-orange-800 px-5 py-5 text-white shadow-lg">
        <div className="orb left-[8%] top-[-60%] h-[22rem] w-[22rem] bg-orange-400/25" aria-hidden />
        <div className="orb right-[-4%] bottom-[-80%] h-[24rem] w-[24rem] bg-rose-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur">
                <Ban className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-black tracking-wide uppercase">
                  Cancel Test Register
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-bold">
                  <p className="truncate text-[11px] font-semibold text-rose-100">
                    Cancelled diagnostic tests · review and print the register
                  </p>
                  <span className="rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap tabular-nums backdrop-blur">
                    {fromDisplay} → {toDisplay}
                  </span>
                  <span className="rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap tabular-nums backdrop-blur">
                    {loading ? 'Syncing…' : `${totals.totalCancelledCount} cancelled`}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">
                {loading ? '…' : totals.totalCancelledCount}
              </div>
              <div className="text-[9px] font-bold tracking-widest text-rose-200 uppercase">Count</div>
            </div>
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="truncate text-xl font-black tabular-nums">
                {loading ? '…' : formatInr(totals.totalCancelledAmount)}
              </div>
              <div className="text-[9px] font-bold tracking-widest text-rose-200 uppercase">Amount</div>
            </div>
            <button
              type="button"
              onClick={handlePrint}
              disabled={rows.length === 0 || printing}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-5 text-[13px] font-black text-rose-950 shadow-lg transition hover:bg-rose-50 disabled:opacity-50"
            >
              {printing ? (
                <RefreshCw size={15} className="animate-spin" aria-hidden />
              ) : (
                <Printer size={15} aria-hidden />
              )}
              {printing ? 'Preparing…' : `Print${rows.length ? ` (${rows.length})` : ''}`}
            </button>
            <button
              type="button"
              onClick={() => router.back()}
              title="Back"
              className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-white transition hover:bg-white hover:text-rose-950"
            >
              <ArrowLeft size={15} aria-hidden />
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex shrink-0 items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-[11px] font-bold text-red-700"
        >
          <AlertTriangle size={15} aria-hidden />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* ---------------------------------------------------------- filter + summary */}
      <div className="grid shrink-0 gap-3 xl:grid-cols-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-3">
          <h2 className="mb-2 text-[11px] font-black tracking-wider text-rose-700 uppercase">
            Filter Report Date
          </h2>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[9.5rem] flex-1">
              <label htmlFor="ct-from" className="mb-1.5 block text-[10px] font-black tracking-wider text-slate-400 uppercase">
                From Date
              </label>
              <div className="relative">
                <input
                  id="ct-from"
                  type="text"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 pr-9 text-[13px] font-bold tracking-wider text-slate-800 tabular-nums outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:ring-2 focus:ring-rose-100"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={fromDisplay}
                  onChange={(e) => {
                    setFromDisplay(maskDate(e.target.value))
                    setActivePreset(null)
                  }}
                />
                <button
                  type="button"
                  className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg bg-rose-100 p-1.5 text-rose-700 transition hover:bg-rose-200"
                  title="Pick from date"
                  aria-label="Pick from date"
                  onClick={(e) =>
                    openNativePicker(
                      e.currentTarget.parentElement?.querySelector<HTMLInputElement>(
                        'input[type="date"]'
                      ) ?? null
                    )
                  }
                >
                  <CalendarDays size={14} aria-hidden />
                </button>
                <input
                  type="date"
                  className="pointer-events-none absolute inset-y-0 right-0 w-7 opacity-0"
                  tabIndex={-1}
                  aria-hidden
                  value={isCompleteDate(fromDisplay) ? toApiDate(fromDisplay) : ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      const [year, month, day] = e.target.value.split('-')
                      setFromDisplay(`${day}/${month}/${year}`)
                      setActivePreset(null)
                    }
                  }}
                />
              </div>
            </div>

            <div className="min-w-[9.5rem] flex-1">
              <label htmlFor="ct-to" className="mb-1.5 block text-[10px] font-black tracking-wider text-slate-400 uppercase">
                To Date
              </label>
              <div className="relative">
                <input
                  id="ct-to"
                  type="text"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 pr-9 text-[13px] font-bold tracking-wider text-slate-800 tabular-nums outline-none transition placeholder:font-semibold placeholder:text-slate-400 focus:border-rose-500 focus:bg-white focus:ring-2 focus:ring-rose-100"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={toDisplay}
                  onChange={(e) => {
                    setToDisplay(maskDate(e.target.value))
                    setActivePreset(null)
                  }}
                />
                <button
                  type="button"
                  className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg bg-rose-100 p-1.5 text-rose-700 transition hover:bg-rose-200"
                  title="Pick to date"
                  aria-label="Pick to date"
                  onClick={(e) =>
                    openNativePicker(
                      e.currentTarget.parentElement?.querySelector<HTMLInputElement>(
                        'input[type="date"]'
                      ) ?? null
                    )
                  }
                >
                  <CalendarDays size={14} aria-hidden />
                </button>
                <input
                  type="date"
                  className="pointer-events-none absolute inset-y-0 right-0 w-7 opacity-0"
                  tabIndex={-1}
                  aria-hidden
                  value={isCompleteDate(toDisplay) ? toApiDate(toDisplay) : ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      const [year, month, day] = e.target.value.split('-')
                      setToDisplay(`${day}/${month}/${year}`)
                      setActivePreset(null)
                    }
                  }}
                />
              </div>
            </div>

            <div className="flex rounded-xl bg-slate-100 p-0.5">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7D' },
                  { id: 'month', label: 'Month' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`rounded-lg px-2.5 py-2 text-[11px] font-black whitespace-nowrap transition ${
                    activePreset === p.id
                      ? 'bg-rose-700 text-white shadow'
                      : 'text-slate-500 hover:text-rose-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => load()}
              disabled={loading}
              className="inline-flex h-[42px] items-center gap-1.5 rounded-xl bg-rose-700 px-4 text-xs font-black text-white shadow transition hover:bg-rose-800 disabled:opacity-60"
            >
              {loading ? (
                <RefreshCw size={14} className="animate-spin" aria-hidden />
              ) : (
                <FileText size={14} aria-hidden />
              )}
              Apply
            </button>
          </div>
        </section>

        {/* Summary cards */}
        <div className="grid gap-3 sm:grid-cols-2 xl:col-span-2 xl:grid-cols-2">
          <div className="relative overflow-hidden rounded-2xl border border-red-100 bg-white p-4 shadow-sm">
            <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-red-500 to-rose-700" aria-hidden />
            <div className="flex items-center gap-1.5 text-[10px] font-black tracking-wider text-slate-400 uppercase">
              <Ban size={13} className="text-red-500" aria-hidden />
              Cancelled Tests
            </div>
            <div className="mt-1 truncate text-[26px] leading-8 font-black text-red-600 tabular-nums">
              {loading ? '…' : totals.totalCancelledCount.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] font-semibold text-slate-400">In selected date range</div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-amber-100 bg-white p-4 shadow-sm">
            <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-amber-400 to-orange-600" aria-hidden />
            <div className="flex items-center gap-1.5 text-[10px] font-black tracking-wider text-slate-400 uppercase">
              <Wallet size={13} className="text-amber-500" aria-hidden />
              Cancelled Amount
            </div>
            <div className="mt-1 truncate text-[26px] leading-8 font-black text-amber-600 tabular-nums">
              {loading ? '…' : formatInr(totals.totalCancelledAmount)}
            </div>
            <div className="text-[11px] font-semibold text-slate-400">Total value of cancelled tests</div>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------- records table */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-2.5">
          <h2 className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-500 uppercase">
            <Users size={14} className="text-rose-500" aria-hidden />
            Cancelled Test Records
            {!loading && (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 font-black text-rose-700 tabular-nums normal-case">
                {rows.length}
              </span>
            )}
          </h2>
          <span className="hidden text-[11px] font-bold text-slate-400 sm:block">
            {hasRun ? `Showing ${fromDisplay} → ${toDisplay}` : 'Default window: this month'}
          </span>
        </div>

        {loading ? (
          <div className="space-y-2 p-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex animate-pulse items-center gap-3 rounded-xl bg-slate-50 p-3">
                <div className="h-9 w-9 rounded-full bg-slate-200" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-2/5 rounded bg-slate-200" />
                  <div className="h-2.5 w-3/5 rounded bg-slate-100" />
                </div>
                <div className="h-6 w-20 rounded-full bg-slate-200" />
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-slate-400">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
              <Inbox size={26} className="text-slate-300" aria-hidden />
            </span>
            <p className="text-[12px] font-bold">
              {hasRun
                ? 'No cancelled tests found for the selected date range.'
                : 'No cancelled tests loaded yet.'}
            </p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto" style={{ maxHeight: 460 }}>
            <table className="w-full border-collapse text-[12px]">
              <thead className="sticky top-0">
                <tr className="bg-rose-900 text-left text-[10px] font-black tracking-wider text-white uppercase">
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">Case ID / Date</th>
                  <th className="px-3 py-2.5">Patient Name</th>
                  <th className="px-3 py-2.5">Cancelled Test</th>
                  <th className="px-3 py-2.5 text-right">Rate</th>
                  <th className="px-3 py-2.5">Narration / Reason</th>
                  <th className="px-3 py-2.5">Cancelled By</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t, index) => (
                  <tr
                    key={`${t.CaseId}-${t.TestId}-${index}`}
                    className="border-t border-slate-100 align-middle transition hover:bg-rose-50/50"
                  >
                    <td className="px-3 py-2 font-black text-slate-300 tabular-nums">{index + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-bold whitespace-nowrap text-slate-800">{t.CaseId}</div>
                      <div className="text-[11px] font-semibold whitespace-nowrap text-slate-400">{formatCaseDate(t.CaseDate)}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-bold text-slate-800">{t.PatientName || '-'}</div>
                      {t.Phone && <div className="text-[11px] font-semibold text-slate-400">Ph: {t.Phone}</div>}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-bold text-slate-800">{t.TestName || t.TestId}</div>
                      <div className="text-[11px] font-semibold text-slate-400">ID: {t.TestId}</div>
                    </td>
                    <td className="px-3 py-2 text-right font-black whitespace-nowrap text-red-600 tabular-nums">
                      {money(t.Amount)}
                    </td>
                    <td className="max-w-[18rem] px-3 py-2 text-slate-600">{t.Narration || ''}</td>
                    <td className="px-3 py-2">
                      {t.CancelledBy ? (
                        <span className="inline-block rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold whitespace-nowrap text-slate-600">
                          {t.CancelledBy}
                        </span>
                      ) : (
                        ''
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className="inline-block rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-black whitespace-nowrap text-red-700">
                        CANCELLED
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
