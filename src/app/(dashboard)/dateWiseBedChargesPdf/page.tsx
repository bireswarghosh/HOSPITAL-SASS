'use client'

/**
 * Date-wise final-bill bed charges register - `/dateWiseBedChargesPdf`
 * (Indoor Report).
 *
 * Port of the legacy `templates/IPD_REPORT/DateWiseBedChargesPdf.jsx`: every
 * final bill in the range with its bed-day rows (bed name, date, rate),
 * grouped per bill with a per-bill total and a grand total, printed in the
 * legacy nested-table layout.
 */

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  BedDouble,
  CalendarDays,
  Download,
  ExternalLink,
  FileDown,
  Loader2,
  Printer,
  X,
} from 'lucide-react'
import { todayLocal } from '@/lib/package-window'

type BedRow = {
  FinalBillId?: string | null
  BillNo?: string | null
  BillDate?: string | null
  AdmitionId?: string | null
  PatientName?: string | null
  AdmitionNo?: string | null
  AdmitionDate?: string | null
  MyDate?: string | null
  BedId?: number | null
  BedName?: string | null
  BedRate?: number | null
}

type Charge = { details: string; duration: string; period: string; amount: number }
type PatientGroup = {
  billId: string
  admitionId: string
  name: string
  admissionNo: string
  billNo: string
  admissionDate: string
  charges: Charge[]
  total: number
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const FILTER_KEY = 'fbrc:list-filter'

type Filter = { fromDate: string; toDate: string }

const defaultFilter = (): Filter => ({ fromDate: todayLocal(), toDate: todayLocal() })

function readStoredFilter(): Filter | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(FILTER_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<Filter>
    let fromDate = typeof p.fromDate === 'string' && ISO_DAY.test(p.fromDate) ? p.fromDate : defaultFilter().fromDate
    let toDate = typeof p.toDate === 'string' && ISO_DAY.test(p.toDate) ? p.toDate : defaultFilter().toDate
    if (fromDate > toDate) [fromDate, toDate] = [toDate, fromDate]
    return { fromDate, toDate }
  } catch {
    return null
  }
}

function writeStoredFilter(f: Filter) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(FILTER_KEY, JSON.stringify(f))
  } catch {
    // Storage blocked: the filter still works for this visit.
  }
}

const num = (v: unknown): number => {
  const n = Number(v)
  return v === undefined || v === null || v === '' || Number.isNaN(n) ? 0 : n
}

const money = (v: unknown) =>
  Number(v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** ISO -> DD/MM/YYYY. */
const fmtDay = (v: unknown): string => {
  const s = String(v ?? '').slice(0, 10)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s || ''
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

export default function DateWiseBedChargesPage() {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>(() => defaultFilter())
  const [ready, setReady] = useState(false)
  const [groups, setGroups] = useState<PatientGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [detail, setDetail] = useState<PatientGroup | null>(null)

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

  const flash = (tone: 'ok' | 'bad', text: string) => {
    setNotice({ tone, text })
    window.setTimeout(() => setNotice(null), 4500)
  }

  const load = useCallback(async (f: Filter) => {
    if (!f.fromDate || !f.toDate) return
    setLoading(true)
    try {
      const qs = new URLSearchParams({ startDate: f.fromDate, endDate: f.toDate })
      const j = await fetch(`/api/fb/bed-register?${qs.toString()}`, {
        cache: 'no-store',
      }).then((r) => r.json())
      if (!j.success || !Array.isArray(j.data)) {
        setGroups([])
        flash('bad', j.message ?? 'Could not load the register')
        return
      }
      // Group day rows per bill, preserving bill order.
      const byBill = new Map<string, PatientGroup & { order: number }>()
      let order = 0
      for (const r of j.data as BedRow[]) {
        const key = String(r.BillNo ?? '')
        let g = byBill.get(key)
        if (!g) {
          g = {
            billId: String(r.FinalBillId ?? ''),
            admitionId: String(r.AdmitionId ?? ''),
            name: String(r.PatientName ?? ''),
            admissionNo: String(r.AdmitionNo ?? ''),
            billNo: String(r.BillNo ?? ''),
            admissionDate: fmtDay(r.AdmitionDate),
            charges: [],
            total: 0,
            order: order++,
          }
          byBill.set(key, g)
        }
        const amount = num(r.BedRate)
        g.charges.push({
          details: String(r.BedName ?? (r.BedId != null ? `#${r.BedId}` : '')),
          duration: ' ',
          period: fmtDay(r.MyDate),
          amount,
        })
        g.total += amount
      }
      setGroups([...byBill.values()].sort((a, b) => a.order - b.order))
    } catch {
      setGroups([])
      flash('bad', 'Network error while loading the register')
    } finally {
      setLoading(false)
    }
  }, [])

  // First visit: restore the stored range, or fall back to today.
  const prevDates = useRef({ from: '', to: '' })
  useEffect(() => {
    const next = readStoredFilter() ?? defaultFilter()
    const t = setTimeout(() => {
      setFilter(next)
      setReady(true)
      prevDates.current = { from: next.fromDate, to: next.toDate }
      void load(next)
    }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!ready) return
    writeStoredFilter(filter)
  }, [ready, filter])

  // Auto-reload the moment a date is picked (mount is covered above).
  useEffect(() => {
    if (!ready) return
    if (prevDates.current.from === filter.fromDate && prevDates.current.to === filter.toDate) return
    prevDates.current = { from: filter.fromDate, to: filter.toDate }
    const t = setTimeout(() => void load(filter), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, filter.fromDate, filter.toDate])

  const resetFilter = () => {
    const d = defaultFilter()
    setFilter(d)
    prevDates.current = { from: d.fromDate, to: d.toDate }
    void load(d)
  }

  const grandTotal = groups.reduce((s, g) => s + g.total, 0)
  const flatCount = groups.reduce((n, g) => n + g.charges.length, 0)

  const buildCsv = () => {
    if (groups.length === 0) return
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = [['Patient Name', 'Admission No', 'Bill No', 'Admission Date', 'Bed Details', 'Duration', 'Period', 'Amount'].join(',')]
    for (const g of groups) {
      g.charges.forEach((c) => {
        lines.push([q(g.name), q(g.admissionNo), q(g.billNo), q(g.admissionDate), q(c.details), q(c.duration), q(c.period), c.amount.toFixed(2)].join(','))
      })
      lines.push([q(g.name), q(g.admissionNo), q(g.billNo), q(g.admissionDate), '', '', 'Sub Total :', g.total.toFixed(2)].join(','))
    }
    lines.push(['Grand Total', '', '', '', '', '', '', grandTotal.toFixed(2)].join(','))
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Datewise_Bed_Charges_${filter.fromDate}_to_${filter.toDate}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const buildExcel = () => {
    if (groups.length === 0) {
      flash('bad', 'No data to export')
      return
    }
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
      <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Bed Charges</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
      <style>
        body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
        table { border-collapse: collapse; width: 100%; }
        .header-main { font-size: 16pt; font-weight: bold; text-align: center; color: #1e3a8a; }
        .header-sub { font-size: 12pt; font-weight: bold; text-align: center; color: #334155; }
        .header-info { font-size: 10pt; color: #64748b; text-align: center; }
        th { background-color: #0f172a; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #334155; padding: 6px 8px; vertical-align: middle; }
        td { border: 1px solid #cbd5e1; padding: 5px 6px; font-size: 10pt; vertical-align: top; }
        .text-right { text-align: right; }
        .cat-row { background-color: #e0f2fe; font-weight: bold; }
        .num-cell { mso-number-format:"\\#\\,\\#\\#0\\.00"; text-align: right; }
        .total-row { background-color: #f1f5f9; font-weight: bold; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; }
      </style></head><body>
        <table>
          <tr><td colspan="8" class="header-main">LORDS HEALTH CARE (NURSING HOME)</td></tr>
          <tr><td colspan="8" class="header-sub">FINAL BILL BED CHARGES REGISTER</td></tr>
          <tr><td colspan="8" class="header-info">Period: ${esc(fmtDay(filter.fromDate))} to ${esc(fmtDay(filter.toDate))} | Bills: ${groups.length} | Bed-days: ${flatCount} | Generated: ${esc(new Date().toLocaleString('en-IN'))}</td></tr>
          <tr><td colspan="8"></td></tr>
          <thead><tr>
            <th>Patient Name</th><th>Admission No</th><th>Bill No</th><th>Admission Date</th>
            <th>Bed Details</th><th>Duration</th><th>Period</th><th>Amount</th>
          </tr></thead><tbody>
          ${groups
            .map(
              (g) => `
            <tr class="cat-row"><td colspan="8">${esc(g.name)} · ${esc(g.billNo)} (${g.charges.length} days)</td></tr>
            ${g.charges
              .map(
                (c) => `
            <tr>
              <td></td><td></td><td></td><td></td>
              <td>${esc(c.details)}</td>
              <td>${esc(c.duration)}</td>
              <td>${esc(c.period)}</td>
              <td class="num-cell">${c.amount.toFixed(2)}</td>
            </tr>`
              )
              .join('')}
            <tr class="total-row"><td colspan="7" class="text-right">Sub Total :</td><td class="num-cell">${g.total.toFixed(2)}</td></tr>`
            )
            .join('')}
            <tr class="total-row">
              <td colspan="7" class="text-right" style="font-size: 11pt;">GRAND TOTAL</td>
              <td class="num-cell" style="font-size: 11pt;">${grandTotal.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
      </body></html>`
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), html], {
      type: 'application/vnd.ms-excel;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Datewise_Bed_Charges_${filter.fromDate}_to_${filter.toDate}.xls`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    flash('ok', 'Excel file exported successfully!')
  }

  const printReport = async () => {
    if (groups.length === 0) {
      flash('bad', 'No data to print')
      return
    }
    let hospitalName = 'LORDS HEALTH CARE (NURSING HOME)'
    try {
      const j = await fetch('/api/hospital-settings', { cache: 'no-store' }).then((r) => r.json())
      if (j?.success && j.data?.hospitalName) hospitalName = j.data.hospitalName
    } catch {
      // keep default
    }
    const fromDisplay = fmtDay(filter.fromDate)
    const toDisplay = fmtDay(filter.toDate)

    const win = window.open('', '_blank', 'width=1000,height=800')
    if (!win) {
      flash('bad', 'Allow pop-ups to print the report')
      return
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Final Bill Bed Charges Register</title>
      <style>
        body { font-family: Arial, sans-serif; font-size: 11px; margin: 20px; color: #000; }
        .header { text-align: center; margin-bottom: 20px; }
        .header h2 { margin: 2px; font-size: 14px; text-transform: uppercase; }
        .header p { margin: 2px; font-size: 10px; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th { border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 8px 4px; text-align: left; }
        td { padding: 4px; vertical-align: top; }
        .patient-row { border-bottom: 0.5px solid #ccc; font-size: 9px; }
        .charge-details { font-family: 'Courier New', monospace; font-size: 10px; }
        .text-right { text-align: right; font-size: 9px; }
        .grand-total { border-top: 2px solid #000; border-bottom: 2px solid #000; font-weight: bold; margin-top: 10px; padding: 5px 0; }
        @media print {
          button { display: none; }
          @page { margin: 0.5cm; }
        }
      </style></head><body>
      <div class="header">
        <h2>${esc(hospitalName)}</h2>
        <p>Final Bill Bed Charges Register</p>
        <p>From: ${esc(fromDisplay)} &nbsp;&nbsp; To: ${esc(toDisplay)}</p>
      </div>
      <table><thead><tr>
        <th style="width:25%">Patient Name</th>
        <th style="width:12%">AdmissionNo</th>
        <th style="width:12%">BillNo</th>
        <th style="width:12%">AdmissionDate</th>
        <th style="width:25%">Bed Details</th>
        <th style="width:14%" class="text-right">Amount</th>
      </tr></thead><tbody>
      ${groups
        .map(
          (g) => `
      <tr class="patient-row">
        <td><strong>${esc(g.name)}</strong></td>
        <td>${esc(g.admissionNo)}</td>
        <td>${esc(g.billNo)}</td>
        <td>${esc(g.admissionDate)}</td>
        <td colspan="2">
          <table style="width: 100%">
            ${g.charges
              .map(
                (c) => `
            <tr class="charge-details">
              <td style="width:40%">${esc(c.details)}</td>
              <td style="width:20%">${esc(c.duration)}</td>
              <td style="width:15%">${esc(c.period)}</td>
              <td class="text-right" style="width:25%">${money(c.amount)}</td>
            </tr>`
              )
              .join('')}
            <tr>
              <td colspan="3"></td>
              <td class="text-right" style="border-top: 1px solid #eee; font-weight: bold; font-family: Arial;">${money(g.total)}</td>
            </tr>
          </table>
        </td>
      </tr>`
        )
        .join('')}
      </tbody></table>
      <div class="grand-total">
        <span style="margin-left: 40%;">Grand Total</span>
        <span style="float: right;">${money(grandTotal)}</span>
      </div>
      </body></html>`)
    win.document.close()
    win.focus()
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-3 pb-8" style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="absolute right-[6%] top-[-110%] h-[14rem] w-[14rem] rounded-full bg-cyan-600/30 blur-3xl" />
          <div className="absolute bottom-[-130%] left-[38%] h-[12rem] w-[12rem] rounded-full bg-sky-500/25 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 via-sky-500 to-blue-500 shadow-md shadow-sky-500/40">
              <BedDouble className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Date Wise <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-blue-300 bg-clip-text text-transparent">Bed Charges Register</span>
              </h1>
              <p className="truncate text-[10.5px] font-semibold text-sky-100/70">
                {groups.length} bills · {flatCount} bed-days · total {money(grandTotal)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1 ring-1 ring-white/15">
              <input
                type="date"
                value={filter.fromDate}
                max={filter.toDate || undefined}
                onChange={(e) => setFilter((f) => ({ ...f, fromDate: e.target.value }))}
                className="h-7 rounded-lg bg-transparent px-2 text-[11px] font-bold text-white outline-none [color-scheme:dark]"
              />
              <span className="text-white/40">→</span>
              <input
                type="date"
                value={filter.toDate}
                min={filter.fromDate || undefined}
                onChange={(e) => setFilter((f) => ({ ...f, toDate: e.target.value }))}
                className="h-7 rounded-lg bg-transparent px-2 text-[11px] font-bold text-white outline-none [color-scheme:dark]"
              />
            </div>
            <button
              type="button"
              onClick={resetFilter}
              className="h-8 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
            >
              Today
            </button>
            <button
              type="button"
              onClick={buildCsv}
              disabled={groups.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-2.5 text-[10.5px] font-black text-white shadow-sm transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={buildExcel}
              disabled={groups.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-teal-600 px-2.5 text-[10.5px] font-black text-white shadow-sm transition hover:bg-teal-500 disabled:opacity-50"
            >
              <FileDown className="h-3.5 w-3.5" /> Excel
            </button>
            <button
              type="button"
              onClick={() => void printReport()}
              disabled={groups.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-[10.5px] font-black text-slate-800 shadow-sm transition hover:bg-slate-100 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" /> Print Report
            </button>
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
          </div>
        </div>
      </section>

      {notice ? (
        <div
          className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-[11.5px] font-bold ${
            notice.tone === 'ok' ? 'border border-emerald-200 bg-emerald-50 text-emerald-700' : 'border border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <span className="flex-1">{notice.text}</span>
          <button type="button" className="underline" onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      ) : null}

      {/* ── Related links ── */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-bold text-slate-600 shadow-sm">
        <span className="font-black uppercase tracking-[0.12em] text-slate-400">Related:</span>
        <a href="/dateWiseFinalBillRegPdf" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-cyan-500 hover:text-white">Final Bill Register</a>
        <a href="/dateWiseDrChargesDetailPdf" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-cyan-500 hover:text-white">Doctor Charges Detail</a>
        <a href="/BedTransfer" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-cyan-500 hover:text-white">Bed Transfer</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-cyan-500 hover:text-white">Patient Due Details</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">
          {filter.fromDate} → {filter.toDate}
        </span>
      </div>

      {/* ── Register ── */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <h2 className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
            <CalendarDays className="h-4 w-4 text-cyan-600" /> Bill-wise bed days
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black text-slate-500">
              {groups.length} bills · {flatCount} bed-days
            </span>
          </h2>
          <p className="text-[10px] font-semibold text-slate-400">
            Grouped per bill — exactly what the print carries.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-cyan-500" />
            <p className="text-[12px] font-bold">Loading bed charges…</p>
          </div>
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-center text-slate-400">
            <span className="text-3xl">🛏️</span>
            <p className="text-[13px] font-black text-slate-600">No bed charges in this range</p>
            <p className="max-w-md text-[11px] font-semibold">Only final bills raised in the range with bed-day lines appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                  <th className="px-2 py-2">Patient Name</th>
                  <th className="px-2 py-2">AdmissionNo</th>
                  <th className="px-2 py-2">BillNo</th>
                  <th className="px-2 py-2">AdmissionDate</th>
                  <th className="px-2 py-2">Bed Details</th>
                  <th className="px-2 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.billNo}>
                    <tr className="border-b border-slate-100 align-top hover:bg-cyan-50/40">
                      <td className="px-2 py-2">
                        <p className="text-[12px] font-black text-slate-800">{g.name || '—'}</p>
                        <p className="text-[9.5px] font-semibold text-slate-400">{g.charges.length} bed-day{g.charges.length === 1 ? '' : 's'}</p>
                      </td>
                      <td className="px-2 py-2 font-mono text-[11px] font-bold text-slate-600">{g.admissionNo}</td>
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          onClick={() => setDetail(g)}
                          title={`View bed charges of ${g.billNo}`}
                          className="font-mono text-[11px] font-black text-indigo-700 underline-offset-2 transition hover:text-indigo-500 hover:underline"
                        >
                          {g.billNo}
                        </button>
                      </td>
                      <td className="px-2 py-2 font-semibold text-slate-600">{g.admissionDate}</td>
                      <td className="px-2 py-2" colSpan={2}>
                        <table className="w-full border-collapse text-[10.5px]">
                          <tbody>
                            {g.charges.map((c, i) => (
                              <tr key={i} className="border-b border-dashed border-slate-100 font-mono last:border-0">
                                <td className="py-0.5 pr-2">{c.details || '—'}</td>
                                <td className="py-0.5 pr-2 text-slate-400">{c.duration}</td>
                                <td className="py-0.5 pr-2">{c.period}</td>
                                <td className="py-0.5 text-right font-bold tabular-nums">{money(c.amount)}</td>
                              </tr>
                            ))}
                            <tr>
                              <td colSpan={3} />
                              <td className="border-t border-slate-200 py-0.5 text-right font-black tabular-nums">{money(g.total)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-800 bg-slate-100 text-[13px] font-black">
                  <td colSpan={4} className="px-2 py-2 text-right">Grand Total :</td>
                  <td colSpan={2} className="px-2 py-2 text-right tabular-nums">{money(grandTotal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* ── Bed-charge detail popup ── */}
      {detail ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setDetail(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-900 via-cyan-950 to-sky-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <h3 className="truncate text-[14px] font-black">{detail.name || 'Bed charges'}</h3>
                <p className="mt-0.5 font-mono text-[10.5px] font-bold text-cyan-100/80">
                  {detail.billNo} · {detail.admissionNo} · {detail.admissionDate}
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
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-slate-900 px-3 py-2 text-white shadow-sm">
                  <p className="text-[9px] font-black uppercase tracking-wider opacity-80">Bed-days</p>
                  <p className="text-[16px] font-black tabular-nums">{detail.charges.length}</p>
                </div>
                <div className="rounded-xl bg-cyan-600 px-3 py-2 text-white shadow-sm">
                  <p className="text-[9px] font-black uppercase tracking-wider opacity-80">Total</p>
                  <p className="text-[16px] font-black tabular-nums">{money(detail.total)}</p>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200">
                <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Day-wise breakup
                </p>
                <table className="w-full border-collapse text-[11.5px]">
                  <tbody>
                    {detail.charges.map((c, i) => (
                      <tr key={i} className="border-b border-slate-50 font-mono last:border-0">
                        <td className="px-3 py-1.5 font-bold text-slate-700">{c.details || '—'}</td>
                        <td className="px-3 py-1.5 text-slate-500">{c.period}</td>
                        <td className="px-3 py-1.5 text-right font-black tabular-nums text-slate-800">{money(c.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-cyan-200 bg-cyan-50/60 px-3 py-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-cyan-700">Open full record</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {detail.billId ? (
                    <>
                      <a href={`/fina-bill-copy/${encodeURIComponent(detail.billId)}/view`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-cyan-300 hover:text-cyan-700">
                        View bill <ExternalLink className="h-3 w-3" />
                      </a>
                      <a href={`/fina-bill-copy/${encodeURIComponent(detail.billId)}/edit`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-cyan-300 hover:text-cyan-700">
                        Edit bill <ExternalLink className="h-3 w-3" />
                      </a>
                    </>
                  ) : null}
                  {detail.admitionId ? (
                    <a href={`/BedTransfer?admissionId=${encodeURIComponent(detail.admitionId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-cyan-300 hover:text-cyan-700">
                      Bed transfers <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                  <a href="/fina-bill-list2" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-cyan-300 hover:text-cyan-700">
                    Final bill query <ExternalLink className="h-3 w-3" />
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
