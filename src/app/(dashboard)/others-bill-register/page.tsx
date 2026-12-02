'use client'

import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Info, Loader2, Printer, Receipt, X } from 'lucide-react'
import {
  generateOthersBillPDF,
  type OthersBillRow,
} from '@/components/others-bill-register/others-bill-pdf'
import { swalAlert, swalError } from '@/lib/swal'
import { ReportHero } from '@/components/reports/report-hero'

/**
 * Ported from the legacy `OthersBillRegister/OthersBillRegister.jsx`.
 *
 * As in legacy this screen is a parameter form only - there is no on-screen
 * table. All rows, grouping and totals are drawn by the PDF.
 *
 * Deviations from the legacy page (all deliberate):
 *
 * 1. `limit`. Legacy asked for `limit=100`, so a wide date range silently
 *    truncated the register (the last 90 days alone hold 153 bills for this
 *    tenant). The report now requests the route's maximum, 10000, which is
 *    still bounded. The route's `pagination.total` is surfaced in the note
 *    below the button so a truncation would be visible rather than silent.
 * 2. Charge names. Legacy read `charge.ChargeName || charge.Charge` from
 *    `/outdoor-other-charges`, but that endpoint's rows expose the column as
 *    `OtherCharge`, so every checkbox was labelled `undefined`. The `OtherCharge`
 *    field is read here (with the legacy names kept as fallbacks). The selective
 *    filter still matches `item.ChargeName`, which the date-range route aliases
 *    to the same charge text, so the checkbox values line up with the items.
 * 3. The `reportType` and `selectedCharges` arguments are still passed by legacy
 *    into `generateOthersBillPDF`, where neither is read. They are not forwarded
 *    here, so the PDF signature no longer advertises parameters it ignores.
 *    `Ot` remains a dead radio in legacy (it filters nothing and the PDF ignores
 *    it); it is kept for visual parity and the note explains it.
 * 4. Controlled date inputs instead of `useRef` + `document.getElementById`, so
 *    the calendar picker and the masked text field stay in sync through state.
 * 5. The header meta line prints the signed-in user rather than a hard-coded
 *    "USER: Admin", read from `/api/auth/me`.
 * 6. The `Close` button is kept for visual parity; `window.close()` is a browser
 *    no-op for a tab that was not script-opened.
 */

const REPORT_TYPES = ['All', 'Other Charge', 'Ot'] as const
type ReportType = (typeof REPORT_TYPES)[number]

type Charge = { OtherChId: number; OtherCharge: string | null; Rate: number | null; UNIT: string | null }
type SessionUser = { userName: string | null } | null

/** The charge label, keeping the legacy field names as fallbacks. */
function chargeLabel(charge: Charge): string {
  const raw = charge as Charge & { ChargeName?: string | null; Charge?: string | null }
  return String(raw.OtherCharge ?? raw.ChargeName ?? raw.Charge ?? '')
}

/** dd/mm/yyyy (visible) -> yyyy-mm-dd (API + native input). */
function toApiDate(displayValue: string): string {
  const [day, month, year] = displayValue.split('/')
  if (!day || !month || !year) return ''
  return `${year}-${month}-${day}`
}

function isCompleteDate(displayValue: string): boolean {
  return /^\d{2}\/\d{2}\/\d{4}$/.test(displayValue)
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

const STYLES = `
.obr-root {
  width: 100%;
  font-family: var(--font-sans), system-ui, -apple-system, 'Segoe UI', sans-serif;
}
.obr-root .obr-card {
  width: 100%;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  box-shadow: 0 18px 40px -32px rgba(15, 23, 42, 0.5);
  overflow: hidden;
}
.obr-root .obr-header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 22px;
  background: linear-gradient(90deg, #eef2ff 0%, #ecfdf5 100%);
  border-bottom: 1px solid #e2e8f0;
}
.obr-root .obr-header-icon {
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
.obr-root .obr-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: #0f172a;
}
.obr-root .obr-subtitle {
  margin: 3px 0 0;
  font-size: 0.78rem;
  color: #64748b;
}
.obr-root .obr-body { padding: 22px; }

.obr-root .obr-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 18px 22px;
  width: 100%;
}
.obr-root .obr-field { flex: 1 1 210px; min-width: 0; max-width: 320px; }
.obr-root .obr-field-label {
  display: block;
  margin-bottom: 6px;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #475569;
}
.obr-root .obr-input-group { position: relative; display: flex; }
.obr-root .obr-input {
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
.obr-root .obr-input::placeholder { color: #94a3b8; letter-spacing: 0.06em; }
.obr-root .obr-input:focus {
  border-color: #6366f1;
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15);
}
.obr-root .obr-picker {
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
}
.obr-root .obr-picker:hover { background: #e0e7ff; color: #4338ca; }
.obr-root .obr-native {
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
.obr-root .obr-hint { margin: 5px 0 0; font-size: 0.7rem; color: #94a3b8; }
.obr-root .obr-divider {
  display: flex;
  align-items: center;
  justify-content: center;
  padding-bottom: 10px;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: #94a3b8;
}

.obr-root .obr-section {
  margin-top: 22px;
  padding: 16px 18px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  background: #fbfdff;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}
.obr-root .obr-section-title {
  margin: 0 0 12px;
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #334155;
}
.obr-root .obr-radio-row { display: flex; flex-wrap: wrap; gap: 10px 26px; }
.obr-root .obr-radio {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
  color: #1e293b;
  cursor: pointer;
}
.obr-root .obr-radio input { accent-color: #4f46e5; width: 15px; height: 15px; cursor: pointer; }
.obr-root .obr-radio input:focus-visible { outline: 2px solid #6366f1; outline-offset: 2px; }

.obr-root .obr-check-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 6px 16px;
  padding: 12px;
  max-height: 300px;
  overflow: auto;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #ffffff;
}
.obr-root .obr-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.82rem;
  color: #1e293b;
  cursor: pointer;
}
.obr-root .obr-check input { accent-color: #4f46e5; width: 14px; height: 14px; cursor: pointer; }
.obr-root .obr-empty { padding: 14px; font-size: 0.8rem; color: #94a3b8; }

.obr-root .obr-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 14px;
  margin-top: 26px;
}
.obr-root .obr-btn {
  padding: 11px 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  border-radius: 12px;
  font-size: 0.9rem;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.15s, opacity 0.15s;
}
.obr-root .obr-btn--print {
  border: none;
  background: linear-gradient(135deg, #4f46e5, #7c3aed);
  color: #ffffff;
  box-shadow: 0 2px 6px rgba(79, 70, 229, 0.28);
}
.obr-root .obr-btn--print:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(79, 70, 229, 0.34);
}
.obr-root .obr-btn--print:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }
.obr-root .obr-btn--close {
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #334155;
}
.obr-root .obr-btn--close:hover { background: #f1f5f9; }

.obr-root .obr-note {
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
.obr-root .obr-note strong { color: #064e3b; }
.obr-root .obr-note-icon { flex-shrink: 0; margin-top: 2px; color: #059669; }
`

export default function OthersBillRegisterPage() {
  const [fromDisplay, setFromDisplay] = useState('')
  const [toDisplay, setToDisplay] = useState('')
  const [loading, setLoading] = useState(false)

  const [reportType, setReportType] = useState<ReportType>('All')
  const [chargeSelection, setChargeSelection] = useState<'All' | 'Selective'>('All')
  const [selectedCharges, setSelectedCharges] = useState<string[]>([])
  const [chargesList, setChargesList] = useState<Charge[]>([])

  const [sessionUser, setSessionUser] = useState<SessionUser>(null)
  const [lastTotal, setLastTotal] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const [chargesRes, meRes] = await Promise.all([
          fetch('/api/outdoor-other-charges'),
          fetch('/api/auth/me'),
        ])
        const chargesJson = (await chargesRes.json()) as { data?: Charge[] }
        const meJson = (await meRes.json()) as { user?: { userName: string | null } }

        if (cancelled) return
        setChargesList(chargesJson.data || [])
        setSessionUser(meJson.user ?? null)
      } catch (error) {
        console.error('Error fetching charges:', error)
        if (!cancelled) {
          setChargesList([])
          setSessionUser(null)
        }
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const handleChargeToggle = useCallback((chargeName: string) => {
    setSelectedCharges((prev) =>
      prev.includes(chargeName) ? prev.filter((c) => c !== chargeName) : [...prev, chargeName]
    )
  }, [])

  const handlePrintReport = useCallback(async () => {
    // Legacy read a native date input, so the value was always empty or
    // dd/mm/yyyy. The masked text field here can hold a partial entry, so the
    // same message is reused for an incomplete one.
    if (!isCompleteDate(fromDisplay) || !isCompleteDate(toDisplay)) {
      swalAlert('Please select both From and To dates')
      return
    }

    const fromDate = toApiDate(fromDisplay)
    const toDate = toApiDate(toDisplay)

    if (!fromDate || !toDate) {
      swalAlert('Please select both From and To dates')
      return
    }

    setLoading(true)
    try {
      // 10000 is this route's maximum; legacy hard-coded 100 and truncated.
      const res = await fetch(
        `/api/opd-other-charges-with-items/search/date-range?startDate=${fromDate}&endDate=${toDate}&limit=10000`
      )
      const json = (await res.json()) as {
        success?: boolean
        message?: string
        data?: OthersBillRow[] | null
        pagination?: { total?: number } | null
      }

      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Request failed')
      }

      let apiData = json.data || []
      setLastTotal(json.pagination?.total ?? apiData.length)

      if (apiData.length === 0) {
        swalAlert('No data found for the selected date range')
        return
      }

      // Filter by selected charges if Selective
      if (reportType === 'Other Charge' && chargeSelection === 'Selective' && selectedCharges.length > 0) {
        apiData = apiData.filter((bill) =>
          bill.items?.some((item) => selectedCharges.includes(item.ChargeName || ''))
        )
      }

      if (apiData.length === 0) {
        swalAlert('No data found for selected charges')
        return
      }

      const doc = await generateOthersBillPDF(apiData, {
        fromDate: fromDisplay,
        toDate: toDisplay,
        userName: sessionUser?.userName || 'Admin',
      })
      window.open(doc.output('bloburl') as unknown as string, '_blank')
    } catch (error) {
      console.error('Error fetching data:', error)
      swalError('Error fetching data from server')
    } finally {
      setLoading(false)
    }
  }, [chargeSelection, fromDisplay, reportType, selectedCharges, sessionUser, toDisplay])

  const handleClose = useCallback(() => {
    window.close()
  }, [])

  return (
    <div className="obr-root flex flex-col gap-3.5">
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />

      <ReportHero
        icon={<Receipt className="h-5 w-5" />}
        title="Others Bill"
        highlight="Register"
        subtitle="Outdoor bills grouped by patient, with per-bill and grand totals"
        accent="emerald"
        right={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10.5px] font-black text-emerald-100 backdrop-blur">
            <Printer className="h-3.5 w-3.5" /> PDF register
          </span>
        }
      />

      <div className="obr-card">
        <div className="obr-body">
          <div className="obr-filters">
            <div className="obr-field">
              <label className="obr-field-label" htmlFor="obr-from">
                Date Range — From
              </label>
              <div className="obr-input-group">
                <input
                  id="obr-from"
                  type="text"
                  className="obr-input"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={fromDisplay}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 8)
                    if (digits.length >= 4) {
                      setFromDisplay(`${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`)
                    } else if (digits.length >= 2) {
                      setFromDisplay(`${digits.slice(0, 2)}/${digits.slice(2)}`)
                    } else {
                      setFromDisplay(digits)
                    }
                  }}
                />
                <button
                  type="button"
                  className="obr-picker"
                  title="Pick from date"
                  aria-label="Pick from date"
                  onClick={(e) =>
                    openNativePicker(
                      e.currentTarget.parentElement?.querySelector<HTMLInputElement>('input[type="date"]') ??
                        null
                    )
                  }
                >
                  <CalendarDays size={16} aria-hidden />
                </button>
                <input
                  type="date"
                  className="obr-native"
                  tabIndex={-1}
                  aria-hidden
                  value={isCompleteDate(fromDisplay) ? toApiDate(fromDisplay) : ''}
                  onChange={(e) => {
                    if (!e.target.value) return
                    const [y, m, d] = e.target.value.split('-')
                    setFromDisplay(`${d}/${m}/${y}`)
                  }}
                />
              </div>
              <p className="obr-hint">From Date</p>
            </div>

            <div className="obr-divider">- To -</div>

            <div className="obr-field">
              <label className="obr-field-label" htmlFor="obr-to">
                To
              </label>
              <div className="obr-input-group">
                <input
                  id="obr-to"
                  type="text"
                  className="obr-input"
                  placeholder="dd/mm/yyyy"
                  inputMode="numeric"
                  maxLength={10}
                  value={toDisplay}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 8)
                    if (digits.length >= 4) {
                      setToDisplay(`${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`)
                    } else if (digits.length >= 2) {
                      setToDisplay(`${digits.slice(0, 2)}/${digits.slice(2)}`)
                    } else {
                      setToDisplay(digits)
                    }
                  }}
                />
                <button
                  type="button"
                  className="obr-picker"
                  title="Pick to date"
                  aria-label="Pick to date"
                  onClick={(e) =>
                    openNativePicker(
                      e.currentTarget.parentElement?.querySelector<HTMLInputElement>('input[type="date"]') ??
                        null
                    )
                  }
                >
                  <CalendarDays size={16} aria-hidden />
                </button>
                <input
                  type="date"
                  className="obr-native"
                  tabIndex={-1}
                  aria-hidden
                  value={isCompleteDate(toDisplay) ? toApiDate(toDisplay) : ''}
                  onChange={(e) => {
                    if (!e.target.value) return
                    const [y, m, d] = e.target.value.split('-')
                    setToDisplay(`${d}/${m}/${y}`)
                  }}
                />
              </div>
              <p className="obr-hint">To Date</p>
            </div>
          </div>

          {/* REPORT TYPE */}
          <div className="obr-section">
            <h2 className="obr-section-title">Report Type</h2>
            <div className="obr-radio-row">
              {REPORT_TYPES.map((type) => (
                <label className="obr-radio" key={type}>
                  <input
                    type="radio"
                    name="reportType"
                    checked={reportType === type}
                    onChange={() => setReportType(type)}
                  />
                  <span>{type}</span>
                </label>
              ))}
            </div>
          </div>

          {/* CHARGE SELECTION - Other Charge only */}
          {reportType === 'Other Charge' && (
            <div className="obr-section">
              <h2 className="obr-section-title">Charge Selection</h2>
              <div className="obr-radio-row" style={{ marginBottom: 12 }}>
                <label className="obr-radio">
                  <input
                    type="radio"
                    name="chargeSelection"
                    checked={chargeSelection === 'All'}
                    onChange={() => setChargeSelection('All')}
                  />
                  <span>All</span>
                </label>
                <label className="obr-radio">
                  <input
                    type="radio"
                    name="chargeSelection"
                    checked={chargeSelection === 'Selective'}
                    onChange={() => setChargeSelection('Selective')}
                  />
                  <span>Selective</span>
                </label>
              </div>

              {chargeSelection === 'Selective' &&
                (chargesList.length === 0 ? (
                  <p className="obr-empty">Loading charges...</p>
                ) : (
                  <div className="obr-check-grid">
                    {chargesList.map((charge) => {
                      const label = chargeLabel(charge)
                      return (
                        <label className="obr-check" key={charge.OtherChId}>
                          <input
                            type="checkbox"
                            checked={selectedCharges.includes(label)}
                            onChange={() => handleChargeToggle(label)}
                          />
                          <span>{label}</span>
                        </label>
                      )
                    })}
                  </div>
                ))}
            </div>
          )}

          <div className="obr-actions">
            <button
              type="button"
              className="obr-btn obr-btn--print"
              onClick={handlePrintReport}
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 size={17} className="animate-spin" aria-hidden /> Generating...
                </>
              ) : (
                <>
                  <Printer size={17} aria-hidden /> Windows Print
                </>
              )}
            </button>

            <button type="button" className="obr-btn obr-btn--close" onClick={handleClose}>
              <X size={17} aria-hidden /> Close
            </button>
          </div>

          <div className="obr-note">
            <Info size={16} className="obr-note-icon" aria-hidden />
            <div>
              Pick a date range and press <strong>Windows Print</strong>; the PDF opens in a new tab.
              Bills are grouped by registration, each bill totalled as the sum of{' '}
              <code>Rate x Qty</code> per line, with the register grand total at the end.
              {lastTotal !== null && (
                <>
                  {' '}The last run matched <strong>{lastTotal}</strong> bill
                  {lastTotal === 1 ? '' : 's'} in the range.
                </>
              )}
            </div>
          </div>

          <div className="obr-note" style={{ marginTop: 12 }}>
            <Receipt size={16} className="obr-note-icon" aria-hidden />
            <div>
              Legacy keeps <strong>Report Type</strong> = <strong>Ot</strong> as a radio that filters
              nothing and is ignored by the PDF, and its per-item <strong>paid</strong> /{' '}
              <strong>due</strong> columns are always <code>0.00</code> (the amounts are bill-level,
              not per item). Both behaviours are preserved here so the register matches the old
              printout; the totals are unaffected.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
