'use client'

import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { ClipboardList, Info, Loader2, Printer, Search, User, X } from 'lucide-react'
import {
  generatePatientHistoryPDF,
  type PatientHistoryData,
} from '@/components/patient-history/patient-history-pdf'
import { swalAlert, swalError } from '@/lib/swal'
import { ReportHero } from '@/components/reports/report-hero'

/**
 * Ported from the legacy `PatientHistory/PatientHistory.jsx`.
 *
 * The report itself is a client-generated PDF opened in a new tab, exactly as in
 * legacy, so the same flow is kept: pick a patient, press "Print Report", the PDF
 * opens.
 *
 * Deviations from the legacy page (all deliberate):
 *
 * 1. The legacy page rendered a full HTML preview of the report inside
 *    `<div style={{display: 'none'}}>`. It was never visible, was never printed
 *    (the PDF is built by jsPDF) and duplicated the report markup, so it is
 *    omitted here.
 * 2. **Search by patient name, phone number or registration number.** Legacy
 *    accepted only a registration number typed into a free-text box, so a user
 *    with only a name or a phone number had to look the number up elsewhere
 *    first. This page now has a typeahead that calls the existing tenant-scoped
 *    `GET /api/patientregistration?search=...`, whose `search` OR-clause already
 *    matches `PatientName`, `PhoneNo`, `RegistrationNo` and `RegistrationId`.
 *    No new endpoint was added. A patient is picked from the results, and the
 *    report is then generated from that patient's `RegistrationId` through the
 *    unchanged `/api/patient-complete-data/[...registrationId]` route.
 *    Typing an exact registration number and pressing Enter still works without
 *    touching the list.
 * 3. The legacy page held the input in a `useRef` and read `regNoRef.current.value`.
 *    This uses controlled state so the value can be validated and trimmed.
 * 4. The legacy `Close` button called `window.close()`, which browsers ignore for
 *    a tab that was not script-opened. The button is kept for visual parity but
 *    it cannot be relied on to do anything.
 *
 * Search needs at least 2 characters before it queries. `PatientName`, `PhoneNo`
 * and `RegistrationNo` have no index on `patientregistration` (only
 * `hospital_id` is indexed), so every match is a sequential scan and a
 * single-character search would scan the whole tenant on each keystroke.
 *
 * Endpoint note: the registration number is sent as a PATH with a plain slash and
 * is deliberately NOT passed through `encodeURIComponent`. The catch-all route
 * rejoins the segments with `/`; an encoded `%2F` is decoded by the router before
 * routing and would not match. `registrationPath()` below encodes each segment
 * individually so any other special character is still escaped safely.
 */

/** A row from `GET /api/patientregistration`, trimmed to what the picker shows. */
type PatientHit = {
  RegistrationId: string
  RegistrationNo: string | null
  PatientName: string | null
  PhoneNo: string | null
  Age: number | null
  AgeType: string | null
  Sex: string | null
  RegistrationDate: string | null
}

const MIN_SEARCH_CHARS = 2
const SEARCH_DEBOUNCE_MS = 300
const SEARCH_LIMIT = 20

/**
 * Escapes each path segment while keeping the `/` separators, because
 * `RegistrationId` is a varchar that contains a slash (e.g. `002188/25-26`)
 * and the catch-all route rejoins the segments with `/`.
 */
function registrationPath(registrationId: string): string {
  return registrationId
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
}

/** `45 Y / M` style age label, or an empty string when the age is unknown. */
function formatAge(patient: PatientHit): string {
  if (patient.Age === null || patient.Age === undefined) return ''
  const unit = patient.AgeType ? patient.AgeType.trim().toUpperCase() : ''
  return unit === 'M' ? `${patient.Age} M` : unit === 'D' ? `${patient.Age} D` : `${patient.Age} Y`
}

/** The label a hit is recognised by: registration number first, then the name. */
function hitLabel(patient: PatientHit): string {
  return patient.RegistrationNo?.trim() || patient.RegistrationId
}


const STYLES = `
.ph-root {
  width: 100%;
  font-family: var(--font-sans), system-ui, -apple-system, 'Segoe UI', sans-serif;
}
.ph-root .ph-card {
  width: 100%;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  box-shadow: 0 18px 40px -32px rgba(15, 23, 42, 0.5);
  overflow: hidden;
}
.ph-root .ph-header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 22px;
  background: linear-gradient(90deg, #eef2ff 0%, #ecfdf5 100%);
  border-bottom: 1px solid #e2e8f0;
}
.ph-root .ph-header-icon {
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
.ph-root .ph-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: #0f172a;
}
.ph-root .ph-subtitle {
  margin: 3px 0 0;
  font-size: 0.78rem;
  color: #64748b;
}
.ph-root .ph-body { padding: 22px; }

.ph-root .ph-form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 18px 22px;
  width: 100%;
}
.ph-root .ph-field { flex: 1 1 260px; min-width: 0; max-width: 380px; }
.ph-root .ph-field-label {
  display: block;
  margin-bottom: 6px;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: #475569;
}
.ph-root .ph-input {
  width: 100%;
  padding: 10px 13px;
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
.ph-root .ph-input::placeholder { color: #94a3b8; letter-spacing: 0.06em; }
.ph-root .ph-input:focus {
  border-color: #6366f1;
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15);
}
.ph-root .ph-hint { margin: 5px 0 0; font-size: 0.7rem; color: #94a3b8; }

.ph-root .ph-search { position: relative; }
.ph-root .ph-search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: #94a3b8;
  pointer-events: none;
}
.ph-root .ph-search .ph-input { padding-left: 36px; padding-right: 36px; }
.ph-root .ph-search-spin {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: #6366f1;
  pointer-events: none;
}
.ph-root .ph-clear {
  position: absolute;
  right: 10px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 999px;
  background: #e2e8f0;
  color: #475569;
  cursor: pointer;
}
.ph-root .ph-clear:hover { background: #cbd5e1; }

.ph-root .ph-results {
  position: absolute;
  z-index: 20;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  max-height: 320px;
  overflow-y: auto;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.14);
}
.ph-root .ph-result {
  display: block;
  width: 100%;
  text-align: left;
  padding: 9px 12px;
  border: none;
  border-bottom: 1px solid #f1f5f9;
  background: #ffffff;
  cursor: pointer;
}
.ph-root .ph-result:last-child { border-bottom: none; }
.ph-root .ph-result:hover,
.ph-root .ph-result:focus-visible { background: #eef2ff; outline: none; }
.ph-root .ph-result-name {
  font-size: 0.88rem;
  font-weight: 600;
  color: #0f172a;
  display: flex;
  align-items: center;
  gap: 8px;
}
.ph-root .ph-result-meta {
  margin-top: 2px;
  font-size: 0.74rem;
  color: #64748b;
  letter-spacing: 0.03em;
}
.ph-root .ph-empty { padding: 12px; font-size: 0.8rem; color: #94a3b8; }

.ph-root .ph-selected {
  margin-top: 16px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 18px;
  padding: 13px 16px;
  border: 1px solid #a7f3d0;
  border-radius: 10px;
  background: #ecfdf5;
}
.ph-root .ph-selected-name { font-size: 0.92rem; font-weight: 700; color: #065f46; }
.ph-root .ph-selected-meta { font-size: 0.78rem; color: #047857; letter-spacing: 0.03em; }
.ph-root .ph-selected-btn {
  margin-left: auto;
  padding: 6px 14px;
  border: 1px solid #6ee7b7;
  border-radius: 999px;
  background: #ffffff;
  color: #047857;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}
.ph-root .ph-selected-btn:hover { background: #d1fae5; }

.ph-root .ph-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 14px;
  margin-top: 26px;
}
.ph-root .ph-btn {
  padding: 11px 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  border-radius: 12px;
  font-size: 0.9rem;
  font-weight: 700;
  letter-spacing: 0.01em;
  cursor: pointer;
  transition: transform 0.15s, box-shadow 0.15s, opacity 0.15s;
}
.ph-root .ph-btn--print {
  border: none;
  background: linear-gradient(135deg, #4f46e5, #7c3aed);
  color: #ffffff;
  box-shadow: 0 2px 6px rgba(79, 70, 229, 0.28);
}
.ph-root .ph-btn--print:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(79, 70, 229, 0.34);
}
.ph-root .ph-btn--print:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }
.ph-root .ph-btn--close {
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #334155;
}
.ph-root .ph-btn--close:hover { background: #f1f5f9; }

.ph-root .ph-note {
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
.ph-root .ph-note strong { color: #064e3b; }
.ph-root .ph-note-icon { flex-shrink: 0; margin-top: 2px; color: #059669; }
`

export default function PatientHistoryPage() {
  const [query, setQuery] = useState('')
  // `result.term` is the query the stored `result.hits` belong to, which lets
  // both "is a search in flight" and "should the list be shown" be derived
  // instead of held in state - that keeps the effect free of synchronous
  // setState, and stops a stale list from being shown for a new query.
  const [result, setResult] = useState<{ term: string; hits: PatientHit[] } | null>(null)
  const [selected, setSelected] = useState<PatientHit | null>(null)
  const [loading, setLoading] = useState(false)

  const term = query.trim()
  const searching = !selected && term.length >= MIN_SEARCH_CHARS && result?.term !== term
  // Safe to read only while `searching` is false, which guarantees a match.
  // Memoised so the `useCallback` deps below stay stable across renders.
  const hits = useMemo(
    () => (!searching && result?.term === term ? result.hits : []),
    [result, searching, term]
  )

  // Typeahead. Debounced, abortable, and skipped entirely below the minimum
  // length so a single keystroke cannot trigger a full table scan.
  useEffect(() => {
    if (selected) return
    if (term.length < MIN_SEARCH_CHARS) return

    const controller = new AbortController()
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/patientregistration?search=${encodeURIComponent(term)}&limit=${SEARCH_LIMIT}`,
          { signal: controller.signal }
        )
        const json = (await res.json()) as { success?: boolean; data?: PatientHit[] | null }
        if (cancelled) return
        setResult({
          term,
          hits: res.ok && json.success && Array.isArray(json.data) ? json.data : [],
        })
      } catch (error) {
        if (!cancelled && (error as Error).name !== 'AbortError') setResult({ term, hits: [] })
      }
    }, SEARCH_DEBOUNCE_MS)

    return () => {
      cancelled = true
      clearTimeout(timer)
      controller.abort()
    }
  }, [term, selected])

  const selectPatient = useCallback((patient: PatientHit) => {
    setSelected(patient)
  }, [])

  const clearSelection = useCallback(() => {
    setSelected(null)
  }, [])

  const handlePrintReport = useCallback(async () => {
    // Nothing picked yet: an exact registration number or RegistrationId typed
    // into the box is still accepted, so a single unambiguous hit is used.
    let patient = selected
    if (!patient) {
      if (!term) {
        swalAlert('Please search and select a patient')
        return
      }
      const exact = hits.filter(
        (hit) =>
          hit.RegistrationNo?.trim().toLowerCase() === term.toLowerCase() ||
          hit.RegistrationId?.trim().toLowerCase() === term.toLowerCase()
      )
      if (exact.length !== 1) {
        swalAlert(
          hits.length === 0
            ? 'No patient found for this search'
            : 'Please select a patient from the search results'
        )
        return
      }
      patient = exact[0]
    }

    setLoading(true)
    try {
      // Per-segment encoding, slash separators preserved - see the note above.
      const res = await fetch(`/api/patient-complete-data/${registrationPath(patient.RegistrationId)}`)
      const result = (await res.json()) as {
        success?: boolean
        data?: PatientHistoryData | null
      }

      if (!result.success || !result.data) {
        swalAlert('No patient history found for the selected patient')
        return
      }

      const doc = await generatePatientHistoryPDF(result.data)
      window.open(doc.output('bloburl') as unknown as string, '_blank')
    } catch (error) {
      console.error('Error fetching patient history:', error)
      swalError('Error fetching patient history from server')
    } finally {
      setLoading(false)
    }
  }, [hits, selected, term])

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== 'Enter') return
      event.preventDefault()
      if (searching) return
      // A lone result needs no second click; anything else opens the report when
      // the box already holds an exact registration number.
      if (!selected && hits.length === 1) {
        selectPatient(hits[0])
        return
      }
      void handlePrintReport()
    },
    [handlePrintReport, hits, searching, selectPatient, selected]
  )

  const handleClose = useCallback(() => {
    window.close()
  }, [])

  return (
    <div className="ph-root flex flex-col gap-3.5">
      <style dangerouslySetInnerHTML={{ __html: STYLES }} />

      <ReportHero
        icon={<ClipboardList className="h-5 w-5" />}
        title="Patient"
        highlight="History"
        subtitle="Visit history, vitals and EMR summary for a registered patient"
        accent="cyan"
        right={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10.5px] font-black text-cyan-100 backdrop-blur">
            <Printer className="h-3.5 w-3.5" /> PDF history
          </span>
        }
      />

      <div className="ph-card">
        <div className="ph-body">
          <div className="ph-form">
            <div className="ph-field">
              <label className="ph-field-label" htmlFor="ph-search">
                Search Patient
              </label>
              <div className="ph-search">
                <Search size={16} className="ph-search-icon" aria-hidden />
                <input
                  id="ph-search"
                  type="text"
                  className="ph-input"
                  autoComplete="off"
                  placeholder="Search by patient name, phone number or registration no."
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    if (selected) clearSelection()
                  }}
                  onKeyDown={handleKeyDown}
                  disabled={loading}
                />
                {searching ? (
                  <Loader2 size={15} className="ph-search-spin animate-spin" aria-hidden />
                ) : query ? (
                  <button
                    type="button"
                    className="ph-clear"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery('')
                      clearSelection()
                    }}
                  >
                    <X size={12} aria-hidden />
                  </button>
                ) : null}

                {!selected && term.length >= MIN_SEARCH_CHARS && !searching && (
                  <div className="ph-results" role="listbox" aria-label="Patient search results">
                    {hits.length === 0 ? (
                      <p className="ph-empty">No patient matches “{term}”.</p>
                    ) : (
                      hits.map((hit) => (
                        <button
                          type="button"
                          key={hit.RegistrationId}
                          className="ph-result"
                          role="option"
                          aria-selected={false}
                          onClick={() => selectPatient(hit)}
                        >
                          <span className="ph-result-name">
                            <User size={13} aria-hidden />
                            {hit.PatientName?.trim() || '(no name)'}
                          </span>
                          <span className="ph-result-meta">
                            {[hitLabel(hit), hit.PhoneNo, formatAge(hit), hit.Sex]
                              .filter(Boolean)
                              .join('  ·  ')}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
              <p className="ph-hint">
                At least {MIN_SEARCH_CHARS} characters. Press Enter on a single match to select it.
              </p>
            </div>
          </div>

          {selected && (
            <div className="ph-selected">
              <span className="ph-selected-name">
                <User size={15} aria-hidden /> {selected.PatientName?.trim() || '(no name)'}
              </span>
              <span className="ph-selected-meta">
                {[
                  selected.RegistrationNo,
                  `Reg ID: ${selected.RegistrationId}`,
                  selected.PhoneNo,
                  formatAge(selected),
                  selected.Sex,
                ]
                  .filter(Boolean)
                  .join('  ·  ')}
              </span>
              <button type="button" className="ph-selected-btn" onClick={clearSelection}>
                Change
              </button>
            </div>
          )}

          <div className="ph-actions">
            <button
              type="button"
              className="ph-btn ph-btn--print"
              onClick={handlePrintReport}
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 size={17} className="animate-spin" aria-hidden /> Loading...
                </>
              ) : (
                <>
                  <Printer size={17} aria-hidden /> Print Report
                </>
              )}
            </button>

            <button type="button" className="ph-btn ph-btn--close" onClick={handleClose}>
              <X size={17} aria-hidden /> Close
            </button>
          </div>

          <div className="ph-note">
            <Info size={16} className="ph-note-icon" aria-hidden />
            <div>
              Search by <strong>patient name</strong>, <strong>phone number</strong> or{' '}
              <strong>registration number</strong>, pick the patient from the list, then press{' '}
              <strong>Print Report</strong>. The PDF opens in a new tab. Searching on a partial
              registration number works too (for example <code>0210</code>), and an exact{' '}
              <strong>Registration No</strong> (for example <code>S-002107/23-24</code>) or the
              internal <strong>Registration ID</strong> (for example <code>002107/23-24</code>) can
              be typed and pressed without picking from the list. Only patients registered at your
              own hospital are searched. If the number does not belong to your hospital, you get a
              &quot;no patient history found&quot; message rather than an empty PDF.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
