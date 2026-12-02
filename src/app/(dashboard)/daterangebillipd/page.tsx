'use client'

/**
 * IPD money receipt register - `/daterangebillipd` (Indoor Report → Bill Report).
 *
 * Port of the legacy `DiagnosisMaster/report/DateRangeBillIpd.jsx`. As in the
 * legacy screen this page is a parameter form; the receipts, per-mode totals
 * and summary box are drawn by the print sheet, opened in a new window through
 * the browser's own print dialog.
 *
 * Two migrations were needed (see `daterange-bill-ipd-print.ts`): modes now
 * come from the receipt `paymentMethods` JSON instead of the legacy
 * `PaymentType` int, and the admission id / patient name are joined from the
 * case instead of printing `-`.
 */

import { Fragment, useCallback, useEffect, useState } from 'react'
import { CalendarDays, ExternalLink, FileBarChart, Loader2, Printer, X } from 'lucide-react'
import {
  buildIpdBillPrintHtml,
  groupReceiptsByMode,
  type IpdBillReport,
  type IpdHospital,
  type IpdReceiptLine,
  type IpdReceiptRow,
} from '@/components/daterange-bill-ipd/daterange-bill-ipd-print'
import { swalAlert, swalError } from '@/lib/swal'
import { ReportHero } from '@/components/reports/report-hero'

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

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3 pr-11 text-[13px] font-bold tracking-wide text-slate-800 shadow-sm outline-none transition placeholder:font-semibold placeholder:text-slate-400 hover:border-slate-300 focus:border-teal-400 focus:ring-4 focus:ring-teal-100'
const labelCls =
  'mb-1.5 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-500 uppercase'

export default function DateRangeBillIpdPage() {
  const today = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const defaultDisplay = `${pad(today.getDate())}/${pad(today.getMonth() + 1)}/${today.getFullYear()}`

  const [fromDisplay, setFromDisplay] = useState(defaultDisplay)
  const [toDisplay, setToDisplay] = useState(defaultDisplay)
  const [loading, setLoading] = useState(false)
  const [report, setReport] = useState<IpdBillReport | null>(null)
  const [detail, setDetail] = useState<{ mode: string; row: IpdReceiptLine } | null>(null)

  // Escape dismisses the detail popup; the page behind must not scroll.
  useEffect(() => {
    if (!detail) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetail(null)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [detail])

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
        `/api/money-receipts/report?fromDate=${fromDate}&toDate=${toDate}`
      )
      const json = (await res.json()) as { success?: boolean; data?: IpdReceiptRow[]; message?: string }

      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Request failed')
      }

      const rows = json.data ?? []
      if (rows.length === 0) {
        setReport(null)
        swalAlert('No money receipts found for the selected date range')
        return
      }

      const report = groupReceiptsByMode(rows)
      if (report.totalReceipts === 0) {
        swalAlert('No money receipts found for the selected date range')
        return
      }
      setReport(report)

      let hospital: IpdHospital = {
        name: 'LORDS HEALTH CARE (NURSING HOME)',
        address: '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.',
        email: 'patientdesk@lordshealthcare.org',
        website: 'www.lordshealthcare.org',
        phone: '8272904444 | Helpline: 7003378414 | Toll Free No:-1800-309-0895',
      }
      try {
        const hj = await fetch('/api/hospital-settings', { cache: 'no-store' }).then((r) => r.json())
        if (hj?.success && hj.data) {
          hospital = {
            name: hj.data.hospitalName || hospital.name,
            address: String(hj.data.address ?? hospital.address),
            email: hj.data.email || hospital.email,
            website: hj.data.website || hospital.website,
            phone: [hj.data.phone, hj.data.email, hj.data.website].filter(Boolean).join('  |  ') || hospital.phone,
          }
        }
      } catch {
        // keep defaults
      }

      const html = buildIpdBillPrintHtml(report, fromDisplay, toDisplay, hospital)
      const win = window.open('', '_blank', 'width=1000,height=800')
      if (!win) {
        swalError('Allow pop-ups to print the report')
        return
      }
      win.document.open()
      win.document.write(html)
      win.document.close()
      win.focus()
      setTimeout(() => {
        win.print()
      }, 500)
    } catch (error) {
      console.error('Error fetching data:', error)
      setReport(null)
      swalError('Error fetching data from server')
    } finally {
      setLoading(false)
    }
  }, [fromDisplay, toDisplay])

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
          className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg bg-teal-50 text-teal-600 transition hover:bg-teal-100 hover:text-teal-700"
          title={`Pick ${label.toLowerCase()}`}
          aria-label={`Pick ${label.toLowerCase()}`}
          onClick={(e) =>
            openNativePicker(
              e.currentTarget.parentElement?.querySelector<HTMLInputElement>(
                'input[type="date"]'
              ) ?? null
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
          value={value && isCompleteDate(value) ? toApiDate(value) : ''}
          onChange={(e) => {
            if (e.target.value) {
              const [year, month, day] = e.target.value.split('-')
              onChange(`${day}/${month}/${year}`)
            }
          }}
        />
      </div>
    </div>
  )

  return (
    <div className="flex flex-col gap-3.5">
      <ReportHero
        icon={<FileBarChart className="h-5 w-5" />}
        title="IPD Bill"
        highlight="Register"
        subtitle="Indoor money receipts grouped by payment mode, with mode totals and a summary"
        accent="emerald"
        right={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10.5px] font-black text-teal-100 backdrop-blur">
            <Printer className="h-3.5 w-3.5" /> Print register
          </span>
        }
      />

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-end gap-3">
            {renderDateField('ipdbr-from', 'Date From', fromDisplay, setFromDisplay)}
            <span className="hidden pb-3 text-xs font-black text-slate-300 sm:block">→</span>
            {renderDateField('ipdbr-to', 'Date To', toDisplay, setToDisplay)}
            <button
              type="button"
              onClick={handlePrintReport}
              disabled={loading}
              className="inline-flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 via-emerald-600 to-cyan-600 px-5 text-xs font-black text-white shadow-md shadow-teal-500/30 transition hover:-translate-y-0.5 hover:shadow-lg disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" aria-hidden /> Generating…
                </>
              ) : (
                <>
                  <Printer size={16} aria-hidden /> Print Report
                </>
              )}
            </button>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50/80 via-white to-cyan-50/60 p-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-teal-600 shadow-sm">
              <FileBarChart className="h-4 w-4" />
            </span>
            <div className="min-w-0 text-[11.5px] leading-relaxed text-slate-600">
              <p className="text-[12px] font-black text-slate-800">What the register contains</p>
              <p className="mt-1">
                Every indoor money receipt raised between the two dates, split into a section per{' '}
                <strong className="text-slate-800">payment mode</strong> (Cash, Card, Cheque, UPI,
                Bank, Others) with a TOTAL row per section, followed by a summary box carrying the
                grand total.
              </p>
            </div>
          </div>

          {report ? (
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-[11.5px]">
                  <thead>
                    <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                      <th className="px-2 py-2">Sl.</th>
                      <th className="px-2 py-2">Receipt No</th>
                      <th className="px-2 py-2">Admition Id</th>
                      <th className="px-2 py-2">Date</th>
                      <th className="px-2 py-2">Patient</th>
                      <th className="px-2 py-2 text-right">Amount</th>
                      <th className="px-2 py-2">Trans No</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.modeWise.map((m) => (
                      <Fragment key={m.paymentMode}>
                        <tr className="bg-teal-50/70">
                          <td colSpan={7} className="px-2 py-1.5 text-[11px] font-black uppercase tracking-wide text-teal-800">
                            {m.paymentMode}
                          </td>
                        </tr>
                        {m.receipts.map((r, i) => (
                          <tr key={`${m.paymentMode}-${i}`} className="border-b border-slate-100 hover:bg-teal-50/40">
                            <td className="px-2 py-1.5 text-right tabular-nums text-slate-500">{i + 1}</td>
                            <td className="px-2 py-1.5">
                              <button
                                type="button"
                                onClick={() => setDetail({ mode: m.paymentMode, row: r })}
                                title={`View receipt ${r.ReceiptNo}`}
                                className="font-mono text-[11px] font-black text-teal-700 underline-offset-2 transition hover:text-teal-500 hover:underline"
                              >
                                {r.ReceiptNo}
                              </button>
                            </td>
                            <td className="px-2 py-1.5 font-mono text-[10px] font-bold text-slate-600">{r.AdmitionId}</td>
                            <td className="px-2 py-1.5">{r.PVisitDate}</td>
                            <td className="px-2 py-1.5 font-bold text-slate-800">{r.Patient}</td>
                            <td className="px-2 py-1.5 text-right font-bold tabular-nums">{r.PaidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                            <td className="px-2 py-1.5">{r.TransNo}</td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50 text-[11px] font-black">
                          <td colSpan={5} className="px-2 py-1.5 text-right text-slate-700">TOTAL</td>
                          <td className="px-2 py-1.5 text-right tabular-nums">{m.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                          <td className="px-2 py-1.5" />
                        </tr>
                      </Fragment>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-800 bg-slate-100 text-[12px] font-black">
                      <td colSpan={5} className="px-2 py-2 text-right">Grand Total ({report.totalReceipts})</td>
                      <td className="px-2 py-2 text-right tabular-nums">{report.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      <td className="px-2 py-2" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* ── Receipt detail popup ── */}
      {detail ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setDetail(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-900 via-teal-950 to-cyan-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <h3 className="truncate font-mono text-[14px] font-black">{detail.row.ReceiptNo}</h3>
                <p className="mt-0.5 text-[10.5px] font-semibold text-teal-100/80">
                  {detail.mode} · {detail.row.PVisitDate} · ₹{detail.row.PaidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="shrink-0 rounded-lg bg-white/10 p-1.5 text-white transition hover:bg-white/20"
                title="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[70vh] flex-1 space-y-3 overflow-y-auto p-4">
              <div className="rounded-xl border border-slate-200">
                <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Receipt record
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-2.5 text-[11px]">
                  {[
                    ['Receipt No', detail.row.ReceiptNo, true],
                    ['Payment mode', detail.mode, false],
                    ['Date', detail.row.PVisitDate, false],
                    ['Patient', detail.row.Patient || '—', false],
                    ['Admission Id', detail.row.AdmitionId, true],
                    ['Amount', `₹${detail.row.PaidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, true],
                    ['Transaction No', detail.row.TransNo, true],
                  ].map(([k, v, mono]) => (
                    <div key={k as string} className="min-w-0">
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{k}</p>
                      <p className={`truncate font-bold text-slate-700 ${mono ? 'font-mono' : ''}`} title={String(v)}>{String(v)}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-3 py-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-teal-700">Open full record</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {detail.row.receiptId ? (
                    <a href={`/MoneyReceipt?receipt=${encodeURIComponent(detail.row.receiptId)}&mode=view`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-teal-300 hover:text-teal-700">
                      Open in Money Receipt <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                  <a href="/datawise-moneyreceipt" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-teal-300 hover:text-teal-700">
                    Datewise register <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5">
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[11px] font-black text-slate-600 transition hover:bg-slate-100"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
