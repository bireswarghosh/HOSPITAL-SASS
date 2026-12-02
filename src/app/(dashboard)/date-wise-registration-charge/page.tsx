'use client'

import { useCallback, useState } from 'react'
import { CalendarDays, FileBarChart, Loader2, Printer, Sparkles } from 'lucide-react'
import {
  generateRegistrationChargePDF,
  type RegistrationChargeRow,
} from '@/components/date-wise-registration-charge/registration-charge-pdf'
import { swalAlert, swalError } from '@/lib/swal'

/** Masks raw keystrokes into dd/mm/yyyy exactly as the legacy page did. */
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

/** yyyy-mm-dd (native input value) -> dd/mm/yyyy (visible input value). */
function toDisplayDate(nativeValue: string): string {
  const [year, month, day] = nativeValue.split('-')
  return `${day}/${month}/${year}`
}

/** dd/mm/yyyy -> yyyy-mm-dd for the API. */
function toApiDate(displayValue: string): string {
  const [day, month, year] = displayValue.split('/')
  return `${year}-${month}-${day}`
}

function dateToDisplay(d: Date): string {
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

type Preset = 'today' | 'yesterday' | 'week' | 'month'

export default function DateWiseRegistrationChargePage() {
  const [fromDisplay, setFromDisplay] = useState('')
  const [toDisplay, setToDisplay] = useState('')
  const [loading, setLoading] = useState(false)

  const applyPreset = useCallback((preset: Preset) => {
    const now = new Date()
    const from = new Date(now)
    const to = new Date(now)
    if (preset === 'yesterday') {
      from.setDate(now.getDate() - 1)
      to.setDate(now.getDate() - 1)
    } else if (preset === 'week') {
      from.setDate(now.getDate() - 6)
    } else if (preset === 'month') {
      from.setDate(1)
    }
    setFromDisplay(dateToDisplay(from))
    setToDisplay(dateToDisplay(to))
  }, [])

  const handlePrintReport = useCallback(async () => {
    if (!fromDisplay || !toDisplay) {
      swalAlert('Please select both From and To dates')
      return
    }

    const fromDate = toApiDate(fromDisplay)
    const toDate = toApiDate(toDisplay)

    setLoading(true)
    try {
      const res = await fetch(
        `/api/patient-visits-enhanced/date-range?fromDate=${fromDate}&toDate=${toDate}`
      )
      const json = (await res.json()) as { success?: boolean; data?: RegistrationChargeRow[]; message?: string }

      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Request failed')
      }

      let apiData = json.data || []
      if (apiData.length === 0) {
        swalAlert('No data found for the selected date range')
        return
      }

      // Report only covers visits that actually raised a registration charge
      apiData = apiData.filter((visit) => visit.RegCh && visit.RegCh !== 0)
      if (apiData.length === 0) {
        swalAlert('No registration charges found for the selected date range')
        return
      }

      const doc = await generateRegistrationChargePDF(apiData, fromDisplay, toDisplay)
      window.open(doc.output('bloburl') as unknown as string, '_blank')
    } catch (error) {
      console.error('Error fetching data:', error)
      swalError('Error fetching data from server')
    } finally {
      setLoading(false)
    }
  }, [fromDisplay, toDisplay])

  const inputCls =
    'w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3 pr-11 text-[13px] font-bold tracking-wide text-slate-800 shadow-sm outline-none transition placeholder:font-semibold placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100'
  const labelCls = 'mb-1.5 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-500 uppercase'

  const renderDateField = (
    id: string,
    label: string,
    value: string,
    onChange: (next: string) => void
  ) => (
    <div className="min-w-0 flex-1">
      <label className={labelCls} htmlFor={id}>
        <CalendarDays className="h-3.5 w-3.5" /> {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          className={inputCls}
          placeholder="dd/mm/yyyy"
          inputMode="numeric"
          maxLength={10}
          value={value}
          onChange={(e) => onChange(maskDate(e.target.value))}
        />
        <button
          type="button"
          className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition hover:bg-indigo-100 hover:text-indigo-700"
          title={`Pick ${label.toLowerCase()}`}
          aria-label={`Pick ${label.toLowerCase()}`}
          onClick={(e) =>
            openNativePicker(
              e.currentTarget.parentElement?.querySelector<HTMLInputElement>('input[type="date"]') ??
                null
            )
          }
        >
          <CalendarDays size={15} aria-hidden />
        </button>
        <input
          type="date"
          className="pointer-events-none absolute inset-0 h-full w-[calc(100%-40px)] border-0 bg-transparent p-0 opacity-0"
          tabIndex={-1}
          aria-hidden
          value={value ? toApiDate(value) : ''}
          onChange={(e) => {
            if (e.target.value) onChange(toDisplayDate(e.target.value))
          }}
        />
      </div>
    </div>
  )

  return (
    <div className="flex flex-col gap-3.5">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg shadow-indigo-950/30 sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="orb right-[4%] top-[-120%] h-[13rem] w-[13rem] bg-indigo-600/35" />
          <div className="orb bottom-[-130%] left-[40%] h-[11rem] w-[11rem] bg-violet-500/25" style={{ animationDelay: '-3s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/70 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-400 text-white shadow-md shadow-indigo-500/40">
              <FileBarChart className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Date Wise Registration{' '}
                <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-fuchsia-300 bg-clip-text text-transparent">
                  Charge
                </span>
              </h1>
              <p className="flex items-center gap-1.5 truncate text-[10.5px] font-semibold text-indigo-100/70">
                <Sparkles className="h-3 w-3 shrink-0" />
                Registration charges collected per visit type, grouped by date
              </p>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10.5px] font-black text-indigo-100 backdrop-blur">
            <FileBarChart className="h-3.5 w-3.5" /> PDF register
          </span>
        </div>
      </div>

      {/* ── Filters ── */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <h2 className="text-[13px] font-black tracking-tight text-slate-900">Report period</h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Pick a date range, or use a quick preset.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: 'today', label: 'Today' },
                { key: 'yesterday', label: 'Yesterday' },
                { key: 'week', label: 'Last 7 days' },
                { key: 'month', label: 'This month' },
              ] as { key: Preset; label: string }[]
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => applyPreset(p.key)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10.5px] font-black text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 p-4">
          {renderDateField('dwrc-from', 'From date', fromDisplay, setFromDisplay)}
          <span className="hidden pb-3 text-xs font-black text-slate-300 sm:block">→</span>
          {renderDateField('dwrc-to', 'To date', toDisplay, setToDisplay)}
          <button
            type="button"
            onClick={handlePrintReport}
            disabled={loading}
            className="inline-flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 px-5 text-xs font-black text-white shadow-md shadow-indigo-500/30 transition hover:-translate-y-0.5 hover:shadow-lg disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" aria-hidden /> Generating…
              </>
            ) : (
              <>
                <Printer size={16} aria-hidden /> Print report
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── What's inside ── */}
      <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/80 via-white to-violet-50/60 p-4">
        <div className="flex items-start gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-indigo-600 shadow-sm">
            <FileBarChart className="h-4 w-4" />
          </span>
          <div className="min-w-0 text-[11.5px] leading-relaxed text-slate-600">
            <p className="text-[12px] font-black text-slate-800">What the register contains</p>
            <p className="mt-1">
              One row per visit that raised a registration charge, grouped by{' '}
              <strong className="text-slate-800">visit type</strong> and then{' '}
              <strong className="text-slate-800">registration date</strong>, with a daywise
              subtotal, a visit-type subtotal and a grand total.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['Registration No', 'Patient Name', 'VisitId', 'Amount', 'Entry By'].map((c) => (
                <span
                  key={c}
                  className="rounded-full border border-indigo-100 bg-white px-2 py-0.5 text-[10px] font-bold text-indigo-700"
                >
                  {c}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
