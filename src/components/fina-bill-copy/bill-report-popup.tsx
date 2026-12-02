'use client'

/**
 * "Report Selection & Export" popup for the final bill screen, ported from
 * the legacy `FinalBillPrintPopUp.jsx` (RetroModal).
 *
 * Same 14 document options in the same two-column order, the same
 * Show Service Chg / Package Details toggles, and the same five actions
 * (Cancel, Print/PDF, Excel, Word, CSV) — restyled in the app's dark theme.
 * The parent owns the build/export work via `onAction`.
 */

import { useState } from 'react'
import { FileDown, FileSpreadsheet, FileText, Printer, X } from 'lucide-react'

export type BillReportType =
  | 'estimate'
  | 'billSummary'
  | 'patientCopy'
  | 'diagnosticDetail'
  | 'otBillDetail'
  | 'medicineDetail'
  | 'doctorVisit'
  | 'dateWise'
  | 'indoorCopy'
  | 'approvalCopy'
  | 'othersCopy'
  | 'extraCharges'
  | 'packagePpn'
  | 'nonPayable'

export type BillReportAction = 'print' | 'excel' | 'word' | 'csv'

const LEFT_OPTIONS: Array<{ id: BillReportType; label: string }> = [
  { id: 'estimate', label: 'Estimate' },
  { id: 'billSummary', label: 'Bill Summary' },
  { id: 'patientCopy', label: 'Patient Copy' },
  { id: 'diagnosticDetail', label: 'Diagnostic Detail' },
  { id: 'otBillDetail', label: 'OT Bill Detail' },
  { id: 'medicineDetail', label: 'Medicine Detail' },
  { id: 'doctorVisit', label: 'Doctor Visit' },
]

const RIGHT_OPTIONS: Array<{ id: BillReportType; label: string }> = [
  { id: 'dateWise', label: 'Date Wise' },
  { id: 'indoorCopy', label: 'TPA Copy (Indoor)' },
  { id: 'approvalCopy', label: 'Approval Copy' },
  { id: 'othersCopy', label: 'Others Copy' },
  { id: 'extraCharges', label: 'Extra Charges' },
  { id: 'packagePpn', label: 'Package PPN' },
  { id: 'nonPayable', label: 'Non Payable Item' },
]

function OptionRadio({
  id,
  label,
  checked,
  onPick,
}: {
  id: BillReportType
  label: string
  checked: boolean
  onPick: (id: BillReportType) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onPick(id)}
      className={`group flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[13px] font-semibold transition-all active:scale-[0.98] ${
        checked
          ? 'border-emerald-400 bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-900 shadow-sm ring-1 ring-emerald-200'
          : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/40'
      }`}
    >
      <span
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-200 ${
          checked ? 'bg-gradient-to-r from-emerald-500 to-teal-500 shadow-sm shadow-emerald-500/40' : 'bg-slate-300 group-hover:bg-slate-400/70'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all duration-200 ${
            checked ? 'left-[18px]' : 'left-0.5'
          }`}
        />
      </span>
      {label}
    </button>
  )
}

export default function BillReportPopup({
  open,
  billNo,
  onClose,
  onAction,
}: {
  open: boolean
  billNo: string
  onClose: () => void
  onAction: (report: BillReportType | '', action: BillReportAction, opts: { showServiceChg: boolean; showPackageDetail: boolean }) => void
}) {
  const [report, setReport] = useState<BillReportType | ''>('')
  const [showServiceChg, setShowServiceChg] = useState(true)
  const [showPackageDetail, setShowPackageDetail] = useState(true)

  // Single-select toggle: picking an option selects only it; picking it
  // again clears the selection.
  const toggleReport = (id: BillReportType) =>
    setReport((prev) => (prev === id ? '' : id))

  if (!open) return null

  const go = (action: BillReportAction) => onAction(report, action, { showServiceChg, showPackageDetail })

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Report Selection and Export"
    >
      <div
        className="filter-pop-in relative flex max-h-[calc(100vh-2rem)] w-full max-w-[620px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100vh-3rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative shrink-0 overflow-hidden bg-[#0b1020] px-5 py-4 text-white">
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="orb right-[-4rem] top-[-5rem] h-48 w-48 bg-emerald-500/25" />
            <div className="orb bottom-[-5rem] left-[35%] h-48 w-48 bg-teal-500/25" />
          </div>
          <div className="relative flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 shadow-lg shadow-emerald-950/50 ring-1 ring-white/20">
              <FileText size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-black tracking-wide">
                Report Selection &amp; Export{' '}
                <span className="font-mono text-xs font-bold text-emerald-300">{billNo}</span>
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Choose the document type and your preferred format (PDF / Excel / Word / CSV).
              </p>
            </div>
            <button
              onClick={onClose}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white transition hover:bg-white/15"
              aria-label="Close report selection"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Options */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="space-y-2">
              {LEFT_OPTIONS.map((o) => (
                <OptionRadio key={o.id} id={o.id} label={o.label} checked={report === o.id} onPick={toggleReport} />
              ))}
            </div>
            <div className="space-y-2">
              {RIGHT_OPTIONS.map((o) => (
                <OptionRadio key={o.id} id={o.id} label={o.label} checked={report === o.id} onPick={toggleReport} />
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={showServiceChg}
                onChange={(e) => setShowServiceChg(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-emerald-600"
              />
              Show Service Chg
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={showPackageDetail}
                onChange={(e) => setShowPackageDetail(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-emerald-600"
              />
              Package Details
            </label>
          </div>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button
              onClick={onClose}
              className="inline-flex h-9 items-center rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              onClick={() => go('print')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-3.5 text-xs font-black text-white shadow-md shadow-sky-600/25 transition-all hover:brightness-110 active:scale-[0.97]"
            >
              <Printer size={14} /> Print / PDF
            </button>
            <button
              onClick={() => go('excel')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-green-600 to-emerald-600 px-3.5 text-xs font-black text-white shadow-md shadow-green-600/25 transition-all hover:brightness-110 active:scale-[0.97]"
            >
              <FileSpreadsheet size={14} /> Excel
            </button>
            <button
              onClick={() => go('word')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-500 px-3.5 text-xs font-black text-white shadow-md shadow-cyan-600/25 transition-all hover:brightness-110 active:scale-[0.97]"
            >
              <FileText size={14} /> Word
            </button>
            <button
              onClick={() => go('csv')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-600 px-3.5 text-xs font-black text-white shadow-md transition-all hover:brightness-110 active:scale-[0.97]"
            >
              <FileDown size={14} /> CSV
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
