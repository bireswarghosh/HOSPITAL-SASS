'use client'

import { useCallback, useState } from 'react'
import { CalendarDays, FileBarChart, Loader2, Printer } from 'lucide-react'

import {
  generateOtherBillPDF,
  groupOtherChargesByMode,
  type OtherBillRow,
} from '@/components/daterange-bill-other/daterange-bill-other-pdf'
import { swalAlert, swalError } from '@/lib/swal'
import { ReportHero } from '@/components/reports/report-hero'

/**
 * Ported from the legacy `DiagnosisMaster/report/DateRangeBillOther.jsx`.
 *
 * As in legacy this screen is a parameter form only - there is no on-screen
 * table. Every receipt, the per-mode totals and the summary box are drawn by the
 * PDF, which opens in a new tab through the browser's own print dialog.
 *
 * Deviations from the legacy page (all deliberate):
 *
 * 1. `limit`. Legacy asked for `limit=10000` on
 *    `/opd-other-charges/search/advanced`, and that endpoint is not tenant
 *    scoped. The request now goes to this app's own
 *    `/api/opd-other-charges-with-items/search/date-range`, which is
 *    authenticated and filtered by `hospital_id`. The route's `pagination.total`
 *    is surfaced in the note below the button, so a truncation would be visible
 *    rather than silent.
 * 2. `BANK` and `Cheque`. The legacy endpoint selected `o.*`, which carried both
 *    columns, so the `Trans No` column was populated. This app's route listed the
 *    columns explicitly and omitted both, which would have printed `-` for every
 *    UPI row; they are now selected.
 * 3. Date range bounds. Legacy filtered `OutBillDate BETWEEN startDate AND
 *    endDate`, so a bill with a time component later on the end date was dropped.
 *    The route here uses a half-open `>= start` / `< end + 1 day` range instead.
 * 4. Controlled dd/mm/yyyy inputs instead of two raw `type="date"` inputs, so the
 *    masked text field and the calendar picker stay in sync through state, and
 *    the header meta line reads the same dates the user typed.
 * 5. `undefined` `PaymentType`. Legacy keyed the group with
 *    `item.PaymentType.toString()`, which throws when the column comes back
 *    undefined and blanks the whole report. It is treated as null here, which is
 *    the only case legacy handled anyway.
 * 6. Mode section order is pinned (Cash, Card, Cheque, UPI, Others) instead of
 *    depending on JavaScript object key ordering. It reproduces the order legacy
 *    actually printed, and keeps the sections in the same order as the summary
 *    box.
 *
 * Two legacy quirks are reproduced rather than corrected, because parity is the
 * point of the port: the receipt `Date` column prints the raw ISO day
 * (`2026-09-23`, not `23/09/2026`), and the summary box labels the grand total
 * "Total Receipt" while showing the amount rather than a receipt count.
 */

const STYLES = `
.drbo-root {
  width: 100%;
  font-family: var(--font-sans), system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.drbo-root .drbo-card {
  width: 100%;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  box-shadow: 0 18px 40px -32px rgba(15, 23, 42, 0.5);
  overflow: hidden;
}
.drbo-root .drbo-header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 22px;
  background: linear-gradient(90deg, #eef2ff 0%, #ecfdf5 100%);
  border-bottom: 1px solid #e2e8f0;
}
.drbo-root .drbo-header-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid #c7d2fe;
  color: #4f46e5;
  flex-shrink: 0;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
}
.drbo-root .drbo-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: #0f172a;
}
.drbo-root .drbo-subtitle {
  margin: 3px 0 0;
  font-size: 0.78rem;
  color: #64748b;
}
.drbo-root .drbo-body { padding: 22px; }

.drbo-root .drbo-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 18px 22px;
  width: 100%;
}
.drbo-root .drbo-field { flex: 1 1 210px; min-width: 0; max-width: 320px; }
.drbo-root .drbo-field-label {
  display: block;
  margin-bottom: 6px;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #475569;
}
.drbo-root .drbo-input-group { position: relative; display: flex; }
.drbo-root .drbo-input {
  width: 100%;
  padding: 10px 40px 10px 13px;
  border-radius: 10px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #0f172a;
  font-size: 0.9rem;
  letter-spacing: 0.04em;
  outline: none;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  transition: border-color 0.15s, box-shadow 0.15s;
}
.drbo-root .drbo-input::placeholder { color: #94a3b8; letter-spacing: 0.06em; }
.drbo-root .drbo-input:focus {
  border-color: #6366f1;
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15);
}
.drbo-root .drbo-picker {
  position: absolute;
  right: 3px;
  top: 50%;
  transform: translateY(-50%);
  height: 30px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  border: none;
  border-radius: 6px;
  background: #eef2ff;
  color: #4f46e5;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.drbo-root .drbo-picker:hover { background: #e0e7ff; color: #4338ca; }
.drbo-root .drbo-native {
  position: absolute;
  left: 0;
  top: 0;
  width: calc(100% - 40px);
  height: 100%;
  opacity: 0;
  cursor: pointer;
  border: none;
  background: transparent;
}
.drbo-root .drbo-hint { margin-top: 5px; font-size: 0.7rem; color: #94a3b8; }
.drbo-root .drbo-divider {
  display: flex;
  align-items: center;
  justify-content: center;
  padding-bottom: 10px;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: #94a3b8;
}

.drbo-root .drbo-print {
  flex: 0 0 auto;
  margin-left: auto;
  padding: 10px 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  border: none;
  border-radius: 8px;
  background: linear-gradient(135deg, #4f46e5, #7c3aed);
  color: #ffffff;
  font-size: 0.9rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(79, 70, 229, 0.28);
  transition: transform 0.15s, box-shadow 0.15s, opacity 0.15s;
}
.drbo-root .drbo-print:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(79, 70, 229, 0.34);
}
.drbo-root .drbo-print:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

.drbo-root .drbo-note {
  margin-top: 22px;
  padding: 13px 16px;
  display: flex;
  gap: 12px;
  border-radius: 10px;
  border: 1px solid #a7f3d0;
  background: #ecfdf5;
  color: #065f46;
  font-size: 0.78rem;
  line-height: 1.65;
}
.drbo-root .drbo-note strong { color: #064e3b; }
.drbo-root .drbo-note-icon { flex-shrink: 0; margin-top: 2px; color: #059669; }
`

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

export default function DateRangeBillOtherPage() {
  // Legacy seeded both inputs with today.
  const today = new Date()
  const defaultDisplay = `${String(today.getDate()).padStart(2, '0')}/${String(
    today.getMonth() + 1
  ).padStart(2, '0')}/${today.getFullYear()}`

  const [fromDisplay, setFromDisplay] = useState(defaultDisplay)
  const [toDisplay, setToDisplay] = useState(defaultDisplay)
  const [loading, setLoading] = useState(false)

  const handlePrintReport = useCallback(async () => {
    if (!isCompleteDate(fromDisplay) || !isCompleteDate(toDisplay)) {
      swalAlert('Please select both From and To dates')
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
        `/api/opd-other-charges-with-items/search/date-range?startDate=${fromDate}&endDate=${toDate}&limit=10000`
      )
      const json = (await res.json()) as {
        success?: boolean
        data?: OtherBillRow[]
        message?: string
        pagination?: { total?: number }
      }

      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Request failed')
      }

      const rows = json.data ?? []
      if (rows.length === 0) {
        swalAlert('No other charges found for the selected date range')
        return
      }

      const total = Number(json.pagination?.total ?? rows.length)
      if (total > rows.length) {
        swalAlert(
          `The range holds ${total} bills but only the first ${rows.length} can be listed. Please narrow the date range.`
        )
        return
      }

      const report = groupOtherChargesByMode(rows)
      const doc = await generateOtherBillPDF(report, fromDisplay, toDisplay)
      window.open(doc.output('bloburl') as unknown as string, '_blank')
    } catch (error) {
      console.error('Error fetching data:', error)
      swalError('Error fetching data from server')
    } finally {
      setLoading(false)
    }
  }, [fromDisplay, toDisplay])

  return (
    <div className="drbo-root flex flex-col gap-3.5">
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />

      <ReportHero
        icon={<FileBarChart className="h-5 w-5" />}
        title="Other Charges Bill"
        highlight="Outdoor"
        subtitle="Outdoor other-charge receipts grouped by payment mode, with mode totals and a summary"
        accent="amber"
        right={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10.5px] font-black text-amber-100 backdrop-blur">
            <Printer className="h-3.5 w-3.5" /> PDF register
          </span>
        }
      />

      <div className="drbo-card">
        <div className="drbo-body">
          <div className="drbo-filters">
            {/* FROM DATE */}
            <div className="drbo-field">
              <label className="drbo-field-label" htmlFor="drbo-from">
                Date From
              </label>
              <div className="drbo-input-group">
                <input
                  id="drbo-from"
                  type="text"
                  className="drbo-input"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={fromDisplay}
                  onChange={(e) => setFromDisplay(maskDate(e.target.value))}
                />
                <button
                  type="button"
                  className="drbo-picker"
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
                  <CalendarDays size={16} aria-hidden />
                </button>
                <input
                  type="date"
                  className="drbo-native"
                  tabIndex={-1}
                  aria-hidden
                  value={fromDisplay && isCompleteDate(fromDisplay) ? toApiDate(fromDisplay) : ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      const [year, month, day] = e.target.value.split('-')
                      setFromDisplay(`${day}/${month}/${year}`)
                    }
                  }}
                />
              </div>
              <p className="drbo-hint">From Date (dd/mm/yyyy)</p>
            </div>

            <div className="drbo-divider">- To -</div>

            {/* TO DATE */}
            <div className="drbo-field">
              <label className="drbo-field-label" htmlFor="drbo-to">
                Date To
              </label>
              <div className="drbo-input-group">
                <input
                  id="drbo-to"
                  type="text"
                  className="drbo-input"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={toDisplay}
                  onChange={(e) => setToDisplay(maskDate(e.target.value))}
                />
                <button
                  type="button"
                  className="drbo-picker"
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
                  <CalendarDays size={16} aria-hidden />
                </button>
                <input
                  type="date"
                  className="drbo-native"
                  tabIndex={-1}
                  aria-hidden
                  value={toDisplay && isCompleteDate(toDisplay) ? toApiDate(toDisplay) : ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      const [year, month, day] = e.target.value.split('-')
                      setToDisplay(`${day}/${month}/${year}`)
                    }
                  }}
                />
              </div>
              <p className="drbo-hint">To Date (dd/mm/yyyy)</p>
            </div>

            <button type="button" className="drbo-print" onClick={handlePrintReport} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 size={17} className="animate-spin" aria-hidden /> Generating...
                </>
              ) : (
                <>
                  <Printer size={17} aria-hidden /> Print Report
                </>
              )}
            </button>
          </div>

          <div className="drbo-note">
            <FileBarChart size={16} className="drbo-note-icon" aria-hidden />
            <div>
              The report lists every outdoor other-charge receipt raised between the two dates,
              split into a section per <strong>payment mode</strong> (Cash, Card, Cheque, UPI,
              Others) with a TOTAL row per section, followed by a summary box carrying the grand
              total. Columns: <strong>Bill No</strong>, <strong>RegistrationId</strong>,{' '}
              <strong>Date</strong>, <strong>Patient</strong>, <strong>Amount</strong> and{' '}
              <strong>Trans No</strong>.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
