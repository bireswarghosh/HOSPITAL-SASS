'use client'

/**
 * Final-bill other-charges detail register - `/dateWiseFinalBillOtherChargesReg`
 * (Indoor Report).
 *
 * Port of the legacy `templates/IPD_REPORT/DateWiseFinalBillOtherChargesReg.jsx`:
 * final bills in the range with their blank-`PrintHead` detail lines (the
 * other-charges lines), grouped by sub head with a per-category total and a
 * grand total, printed in the legacy monospace layout.
 */

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  CalendarDays,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  Loader2,
  Printer,
  X,
} from 'lucide-react'
import { todayLocal } from '@/lib/package-window'

type DetailRow = {
  FinalBillId?: string | null
  BillNo?: string | null
  BillDate?: string | null
  AdmitionId?: string | null
  PatientName?: string | null
  AdmitionNo?: string | null
  AdmitionDate?: string | null
  SubHead?: string | null
  Particular?: string | null
  Amount?: number | null
}

type Group = { name: string; items: Txn[]; totalQty: number; totalAmount: number }
type Txn = {
  billId: string
  patient: string
  admNo: string
  admitionId: string
  billNo: string
  date: string
  particular: string
  amount: number
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const FILTER_KEY = 'fbo:list-filter'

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

export default function FinalBillOtherChargesDetailPage() {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>(() => defaultFilter())
  const [ready, setReady] = useState(false)
  const [groups, setGroups] = useState<Group[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [detail, setDetail] = useState<{ item: Txn; category: string } | null>(null)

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
      const j = await fetch(`/api/fb/other-charges-detail?${qs.toString()}`, {
        cache: 'no-store',
      }).then((r) => r.json())
      if (!j.success || !Array.isArray(j.data)) {
        setGroups([])
        flash('bad', j.message ?? 'Could not load the register')
        return
      }
      const data = j.data as DetailRow[]
      // Group by sub head, keeping bill order inside each group.
      const byHead = new Map<string, DetailRow[]>()
      for (const r of data) {
        const key = String(r.SubHead ?? '').trim() || 'Other Charges'
        const arr = byHead.get(key) ?? []
        arr.push(r)
        byHead.set(key, arr)
      }
      const next: Group[] = [...byHead.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, arr]) => {
          const items = arr.map((r) => ({
            billId: String(r.FinalBillId ?? ''),
            patient: String(r.PatientName ?? ''),
            admNo: String(r.AdmitionNo ?? r.AdmitionId ?? ''),
            admitionId: String(r.AdmitionId ?? ''),
            billNo: String(r.BillNo ?? ''),
            date: fmtDay(r.AdmitionDate),
            particular: String(r.Particular ?? '').trim(),
            amount: num(r.Amount),
          }))
          return {
            name,
            items,
            totalQty: items.length,
            totalAmount: items.reduce((s, t) => s + t.amount, 0),
          }
        })
      setGroups(next)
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

  const grandTotal = groups.reduce((s, g) => s + g.totalAmount, 0)
  const flatCount = groups.reduce((n, g) => n + g.items.length, 0)

  const buildCsv = () => {
    if (groups.length === 0) return
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = [['Patient Name', 'Admission No', 'Bill No', 'Admission Date', 'Particular', 'Amount'].join(',')]
    for (const g of groups) {
      lines.push([q(g.name), '', '', '', '', ''].join(','))
      for (const t of g.items) {
        lines.push([q(t.patient), q(t.admNo), q(t.billNo), q(t.date), q(t.particular), t.amount.toFixed(2)].join(','))
      }
      lines.push([q(`Total (${g.totalQty})`), '', '', '', '', g.totalAmount.toFixed(2)].join(','))
    }
    lines.push([q('Grand Total'), '', '', '', '', grandTotal.toFixed(2)].join(','))
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Final_Bill_Other_Charges_${filter.fromDate}_to_${filter.toDate}.csv`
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
      <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>FB Other Charges</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
      <style>
        body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
        table { border-collapse: collapse; width: 100%; }
        .header-main { font-size: 16pt; font-weight: bold; text-align: center; color: #1e3a8a; }
        .header-sub { font-size: 12pt; font-weight: bold; text-align: center; color: #334155; }
        .header-info { font-size: 10pt; color: #64748b; text-align: center; }
        th { background-color: #0f172a; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #334155; padding: 6px 8px; vertical-align: middle; }
        td { border: 1px solid #cbd5e1; padding: 5px 6px; font-size: 10pt; vertical-align: top; }
        .text-right { text-align: right; }
        .cat-row { background-color: #ede9fe; font-weight: bold; color: #5b21b6; }
        .num-cell { mso-number-format:"\\#\\,\\#\\#0\\.00"; text-align: right; }
        .total-row { background-color: #f1f5f9; font-weight: bold; }
      </style></head><body>
        <table>
          <tr><td colspan="6" class="header-main">LORDS HEALTH CARE (NURSING HOME)</td></tr>
          <tr><td colspan="6" class="header-sub">FINAL BILL OTHER CHARGES REGISTER</td></tr>
          <tr><td colspan="6" class="header-info">Period: ${esc(fmtDay(filter.fromDate))} to ${esc(fmtDay(filter.toDate))} | Bills lines: ${flatCount} | Generated: ${esc(new Date().toLocaleString('en-IN'))}</td></tr>
          <tr><td colspan="6"></td></tr>
          <thead><tr>
            <th>Patient Name</th><th>Admission No</th><th>Bill No</th>
            <th>Admission Date</th><th>Particular</th><th>Amount</th>
          </tr></thead><tbody>
          ${groups
            .map(
              (g) => `
            <tr><td colspan="6" class="cat-row">${esc(g.name)} (${g.totalQty})</td></tr>
            ${g.items
              .map(
                (t) => `
            <tr>
              <td>${esc(t.patient)}</td>
              <td>${esc(t.admNo)}</td>
              <td>${esc(t.billNo)}</td>
              <td>${esc(t.date)}</td>
              <td>${esc(t.particular)}</td>
              <td class="num-cell">${t.amount.toFixed(2)}</td>
            </tr>`
              )
              .join('')}
            <tr class="total-row"><td colspan="5" class="text-right">Total (${g.totalQty})</td><td class="num-cell">${g.totalAmount.toFixed(2)}</td></tr>`
            )
            .join('')}
            <tr class="total-row">
              <td colspan="5" class="text-right" style="font-size: 11pt;">GRAND TOTAL</td>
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
    a.download = `Final_Bill_Other_Charges_${filter.fromDate}_to_${filter.toDate}.xls`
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
    const reportHtml = groups
      .map(
        (cat) => `
      <tr><td colspan="7" class="cat-title">${esc(cat.name)}</td></tr>
      ${cat.items
        .map(
          (item) => `
      <tr>
        <td>${esc(item.patient)}</td>
        <td style="font-size:8px;">${esc(item.admNo)}</td>
        <td style="font-size:8px;">${esc(item.billNo)}</td>
        <td>${esc(item.date)}</td>
        <td>${esc(item.particular)}</td>
        <td>${money(item.amount)}</td>
      </tr>`
        )
        .join('')}
      <tr class="total-row">
        <td colspan="3" class="total-label">Total (${cat.totalQty})</td>
        <td></td><td></td>
        <td>${money(cat.totalAmount)}</td>
      </tr>`
      )
      .join('')
    const win = window.open('', '_blank', 'width=1000,height=800')
    if (!win) {
      flash('bad', 'Allow pop-ups to print the report')
      return
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Final Bill Other Charges Register</title>
      <style>
        body { font-family: 'Courier New', monospace; font-size: 11px; padding: 20px; line-height: 1.4; color: #000; }
        .header { text-align: center; margin-bottom: 20px; }
        .header h2 { margin: 0; font-size: 18px; text-transform: uppercase; }
        .header p { margin: 2px 0; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th { border-top: 1px solid #000; border-bottom: 1px solid #000; text-align: left; padding: 8px 4px; }
        td { padding: 4px; vertical-align: top; }
        .cat-title { font-weight: bold; padding-top: 12px; text-decoration: underline; }
        .total-row { font-weight: bold; border-top: 1px solid #000; }
        .total-label { text-align: right; padding-right: 20px; }
        .grand-total { font-weight: bold; border-top: 2px solid #000; border-bottom: 2px solid #000; font-size: 13px; }
        .num { text-align: right; }
        @media print { @page { margin: 0.5cm; } button { display: none; } }
      </style></head><body>
      <table style="width: 100%; border-collapse: collapse; border: none; margin-bottom: 10px;">
        <tr><td style="width: 80px; border: none;"></td>
        <td style="text-align: center; border: none;">
          <div style="font-size: 20px; font-weight: 800; text-transform: uppercase;">${esc(hospitalName)}</div>
          <div style="font-size: 13px; color: red; text-transform: uppercase; margin-top: 6px; font-weight: 800;">Final Bill Other Charges Register</div>
          <div style="font-size: 10px; margin-top: 4px;">From: ${esc(fmtDay(filter.fromDate))} &nbsp; To: ${esc(fmtDay(filter.toDate))}</div>
        </td><td style="width: 80px; border: none;"></td></tr>
      </table>
      <hr style="border: none; border-top: 2px solid #000;"/>
      <table><thead><tr>
        <th>Patient Name</th><th>AdmissionNo</th><th>BillNo</th>
        <th>AdmissionDate</th><th>Particular</th><th>Amount</th>
      </tr></thead><tbody>
        ${reportHtml}
        <tr class="grand-total">
          <td colspan="3" class="total-label">Grand Total (${flatCount})</td>
          <td></td><td></td>
          <td>${money(grandTotal)}</td>
        </tr>
      </tbody></table>
      </body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => {
      win.print()
    }, 500)
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-3 pb-8" style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="absolute right-[6%] top-[-110%] h-[14rem] w-[14rem] rounded-full bg-violet-600/30 blur-3xl" />
          <div className="absolute bottom-[-130%] left-[38%] h-[12rem] w-[12rem] rounded-full bg-fuchsia-500/25 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 shadow-md shadow-violet-500/40">
              <FileText className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Final Bill <span className="bg-gradient-to-r from-violet-300 via-purple-300 to-fuchsia-300 bg-clip-text text-transparent">Other Charges Detail</span>
              </h1>
              <p className="truncate text-[10.5px] font-semibold text-violet-100/70">
                {flatCount} lines · {groups.length} heads · total {money(grandTotal)}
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
        <a href="/dateWiseOtherChargesReg" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-violet-500 hover:text-white">Other Charges Register</a>
        <a href="/fina-bill-list2" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-violet-500 hover:text-white">Final Bill Query</a>
        <a href="/dateWiseFinalBillRegPdf" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-violet-500 hover:text-white">Final Bill Register</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-violet-500 hover:text-white">Patient Due Details</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">
          {filter.fromDate} → {filter.toDate}
        </span>
      </div>

      {/* ── Register ── */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <h2 className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
            <CalendarDays className="h-4 w-4 text-violet-600" /> Head-wise detail
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black text-slate-500">
              {flatCount} lines · {money(grandTotal)}
            </span>
          </h2>
          <p className="text-[10px] font-semibold text-slate-400">
            Grouped by sub head — exactly what the print carries.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-violet-500" />
            <p className="text-[12px] font-bold">Loading other-charge lines…</p>
          </div>
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-center text-slate-400">
            <span className="text-3xl">🧾</span>
            <p className="text-[13px] font-black text-slate-600">No billed other charges in this range</p>
            <p className="max-w-md text-[11px] font-semibold">Only final bills raised in the range with blank-head detail lines appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                  <th className="px-2 py-2">Patient Name</th>
                  <th className="px-2 py-2">Adm No</th>
                  <th className="px-2 py-2">Bill No</th>
                  <th className="px-2 py-2">Adm Date</th>
                  <th className="px-2 py-2">Particular</th>
                  <th className="px-2 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.name}>
                    <tr className="bg-violet-50/70">
                      <td colSpan={6} className="px-2 py-1.5 text-[11px] font-black uppercase tracking-wide text-violet-800">
                        {g.name} <span className="ml-1 text-[9px] font-bold text-violet-400">({g.totalQty})</span>
                      </td>
                    </tr>
                    {g.items.map((t, i) => (
                      <tr key={`${g.name}-${i}`} className="border-b border-slate-100 align-top hover:bg-violet-50/40">
                        <td className="px-2 py-1.5 font-bold text-slate-800">{t.patient}</td>
                        <td className="px-2 py-1.5 font-mono text-[10px] font-bold text-slate-600">{t.admNo}</td>
                        <td className="px-2 py-1.5">
                          <button
                            type="button"
                            onClick={() => setDetail({ item: t, category: g.name })}
                            title={`View charge line on ${t.billNo}`}
                            className="font-mono text-[10px] font-black text-indigo-700 underline-offset-2 transition hover:text-indigo-500 hover:underline"
                          >
                            {t.billNo}
                          </button>
                        </td>
                        <td className="px-2 py-1.5">{t.date}</td>
                        <td className="px-2 py-1.5">{t.particular}</td>
                        <td className="px-2 py-1.5 text-right font-bold tabular-nums">{money(t.amount)}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 text-[11px] font-black">
                      <td colSpan={5} className="px-2 py-1.5 text-right text-slate-700">Total ({g.totalQty}) :</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{money(g.totalAmount)}</td>
                    </tr>
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-800 bg-slate-100 text-[12px] font-black">
                  <td colSpan={5} className="px-2 py-2 text-right">GRAND TOTAL ({flatCount}) :</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(grandTotal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* ── Charge-line detail popup ── */}
      {detail ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setDetail(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-900 via-violet-950 to-purple-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <h3 className="truncate text-[14px] font-black">{detail.category}</h3>
                <p className="mt-0.5 font-mono text-[10.5px] font-bold text-violet-100/80">
                  {detail.item.billNo} · {detail.item.date} · ₹{Number(detail.item.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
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
                  Billed charge line
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-2.5 text-[11px]">
                  {[
                    ['Bill No', detail.item.billNo, true],
                    ['Bill date', detail.item.date, false],
                    ['Patient', detail.item.patient || '—', false],
                    ['Admission No', detail.item.admNo, true],
                    ['Particular', detail.item.particular || '—', false],
                    ['Amount', money(detail.item.amount), true],
                  ].map(([k, v, mono]) => (
                    <div key={k as string} className="min-w-0">
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{k}</p>
                      <p className={`truncate font-bold text-slate-700 ${mono ? 'font-mono' : ''}`} title={String(v)}>{String(v)}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-violet-200 bg-violet-50/60 px-3 py-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-violet-700">Open full record</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {detail.item.billId ? (
                    <>
                      <a href={`/fina-bill-copy/${encodeURIComponent(detail.item.billId)}/view`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-violet-300 hover:text-violet-700">
                        View bill <ExternalLink className="h-3 w-3" />
                      </a>
                      <a href={`/fina-bill-copy/${encodeURIComponent(detail.item.billId)}/edit`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-violet-300 hover:text-violet-700">
                        Edit bill <ExternalLink className="h-3 w-3" />
                      </a>
                    </>
                  ) : null}
                  {detail.item.admitionId ? (
                    <a href={`/othercharges?admissionId=${encodeURIComponent(detail.item.admitionId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-violet-300 hover:text-violet-700">
                      Live other charges <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                  <a href="/dateWiseOtherChargesReg" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-violet-300 hover:text-violet-700">
                    Other charges register <ExternalLink className="h-3 w-3" />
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
