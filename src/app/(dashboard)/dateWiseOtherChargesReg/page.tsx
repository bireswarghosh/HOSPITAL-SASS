'use client'

/**
 * Date-wise IPD other charges register - `/dateWiseOtherChargesReg`
 * (Indoor Report).
 *
 * Port of the legacy `templates/IPD_REPORT/DateWiseOtherChargesReg.jsx`:
 * every IPD other-charge line in the range, grouped by charge head with a
 * subtotal per head and a grand total. Two legacy bugs are fixed rather than
 * ported: the printed grand total was hardcoded to 14,457.00, and uncategorised
 * lines rendered an empty category header.
 */

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  CalendarDays,
  Download,
  ExternalLink,
  FileDown,
  HandCoins,
  Loader2,
  Printer,
  X,
} from 'lucide-react'
import { todayLocal } from '@/lib/package-window'

type ChargeRow = {
  Id?: number
  AdmitionId?: string | null
  OtherChargesId?: number | null
  Qty?: number | null
  Rate?: number | null
  Amount?: number | null
  EDate?: string | null
  ChargeName?: string | null
  PatientName?: string | null
  AdmitionNo?: string | null
}

type Group = { category: string; items: Txn[]; subtotal: number }
type Txn = {
  sl: number
  date: string
  admNo: string
  admitionId: string
  name: string
  qty: number
  rate: number
  amount: number
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const FILTER_KEY = 'ocr:list-filter'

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

export default function DateWiseOtherChargesRegPage() {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>(() => defaultFilter())
  const [ready, setReady] = useState(false)
  const [groups, setGroups] = useState<Group[]>([])
  const [totalCount, setTotalCount] = useState(0)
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
      const j = await fetch(`/api/admission-charges/report?${qs.toString()}`, {
        cache: 'no-store',
      }).then((r) => r.json())
      if (!j.success || !Array.isArray(j.data)) {
        setGroups([])
        setTotalCount(0)
        flash('bad', j.message ?? 'Could not load the register')
        return
      }
      const data = j.data as ChargeRow[]
      // Group by charge head, item-sorted by entry, like legacy.
      const byHead = new Map<string, ChargeRow[]>()
      for (const r of data) {
        const key = String(r.ChargeName ?? '').trim() || 'Other Charges'
        const arr = byHead.get(key) ?? []
        arr.push(r)
        byHead.set(key, arr)
      }
      const next: Group[] = [...byHead.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([category, arr]) => {
          const items = arr.map((r, i) => ({
            sl: i + 1,
            date: fmtDay(r.EDate),
            admNo: String(r.AdmitionNo ?? r.AdmitionId ?? ''),
            admitionId: String(r.AdmitionId ?? ''),
            name: String(r.PatientName ?? ''),
            qty: num(r.Qty),
            rate: num(r.Rate),
            amount: num(r.Amount),
          }))
          return { category, items, subtotal: items.reduce((s, t) => s + t.amount, 0) }
        })
      setGroups(next)
      setTotalCount(data.length)
    } catch {
      setGroups([])
      setTotalCount(0)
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

  const grandTotal = groups.reduce((s, g) => s + g.subtotal, 0)

  const buildCsv = () => {
    if (groups.length === 0) return
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = [['SL No', 'Entry Date', 'Admission No', 'Patient Name', 'Qty', 'Rate', 'Amount'].join(',')]
    for (const g of groups) {
      lines.push([q(`Item : ${g.category}`), '', '', '', '', '', ''].join(','))
      for (const t of g.items) {
        lines.push([t.sl, q(t.date), q(t.admNo), q(t.name), t.qty.toFixed(1), t.rate.toFixed(2), t.amount.toFixed(2)].join(','))
      }
      lines.push(['', '', '', '', '', 'Sub Total :', g.subtotal.toFixed(2)].join(','))
    }
    lines.push(['', '', '', '', '', 'Grand Total :', grandTotal.toFixed(2)].join(','))
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Datewise_Other_Charges_${filter.fromDate}_to_${filter.toDate}.csv`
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
      <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Other Charges Register</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
      <style>
        body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
        table { border-collapse: collapse; width: 100%; }
        .header-main { font-size: 16pt; font-weight: bold; text-align: center; color: #1e3a8a; }
        .header-sub { font-size: 12pt; font-weight: bold; text-align: center; color: #334155; }
        .header-info { font-size: 10pt; color: #64748b; text-align: center; }
        th { background-color: #0f172a; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #334155; padding: 6px 8px; vertical-align: middle; }
        td { border: 1px solid #cbd5e1; padding: 5px 6px; font-size: 10pt; vertical-align: middle; }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .text-bold { font-weight: bold; }
        .num-cell { mso-number-format:"\\#\\,\\#\\#0\\.00"; text-align: right; }
        .cat-row { background-color: #ede9fe; font-weight: bold; color: #5b21b6; }
        .total-row { background-color: #f1f5f9; font-weight: bold; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; }
      </style></head><body>
        <table>
          <tr><td colspan="7" class="header-main">LORDS HEALTH CARE (NURSING HOME)</td></tr>
          <tr><td colspan="7" class="header-sub">OTHER CHARGES REGISTER (DETAIL)</td></tr>
          <tr><td colspan="7" class="header-info">Period: ${esc(fmtDay(filter.fromDate))} to ${esc(fmtDay(filter.toDate))} | Total lines: ${totalCount} | Generated: ${esc(new Date().toLocaleString('en-IN'))}</td></tr>
          <tr><td colspan="7"></td></tr>
          <thead><tr>
            <th>SlNo</th><th>Entry Date</th><th>Admission No</th><th>Patient Name</th>
            <th>Qty</th><th>Rate</th><th>Amount</th>
          </tr></thead><tbody>
          ${groups
            .map(
              (g) => `
            <tr><td colspan="7" class="cat-row">Item : ${esc(g.category)}</td></tr>
            ${g.items
              .map(
                (t) => `
            <tr>
              <td class="text-center">${t.sl}</td>
              <td class="text-center">${esc(t.date)}</td>
              <td>${esc(t.admNo)}</td>
              <td class="text-bold">${esc(t.name)}</td>
              <td class="num-cell">${t.qty.toFixed(1)}</td>
              <td class="num-cell">${t.rate.toFixed(2)}</td>
              <td class="num-cell">${t.amount.toFixed(2)}</td>
            </tr>`
              )
              .join('')}
            <tr class="total-row"><td colspan="6" class="text-right">Sub Total :</td><td class="num-cell">${g.subtotal.toFixed(2)}</td></tr>`
            )
            .join('')}
            <tr class="total-row">
              <td colspan="6" class="text-right" style="font-size: 11pt;">GRAND TOTAL</td>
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
    a.download = `Datewise_Other_Charges_${filter.fromDate}_to_${filter.toDate}.xls`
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
    let hospital = {
      name: 'LORDS HEALTH CARE (NURSING HOME)',
      address: '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.',
      phone: '8272904444 | Helpline: 7003378414 | Toll Free No:-1800-309-0895',
      email: 'patientdesk@lordshealthcare.org',
      website: 'www.lordshealthcare.org',
    }
    try {
      const j = await fetch('/api/hospital-settings', { cache: 'no-store' }).then((r) => r.json())
      if (j?.success && j.data) {
        hospital = {
          name: j.data.hospitalName || hospital.name,
          address: String(j.data.address ?? hospital.address),
          phone: [j.data.phone, j.data.email, j.data.website].filter(Boolean).join('  |  ') || hospital.phone,
          email: j.data.email || hospital.email,
          website: j.data.website || hospital.website,
        }
      }
    } catch {
      // keep defaults
    }
    const unitLine = hospital.name.toUpperCase().includes('LORDS')
      ? '<div style="font-size: 11px; font-weight: bold; margin: 3px 0 0 0; color: #555;">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>'
      : ''

    const tableContent = groups
      .map(
        (g) => `
      <tr class="category-header"><td colspan="7">Item : ${esc(g.category)}</td></tr>
      ${g.items
        .map(
          (t) => `
        <tr class="data-row">
          <td>${t.sl}</td>
          <td>${esc(t.date)}</td>
          <td>${esc(t.admNo)}</td>
          <td>${esc(t.name)}</td>
          <td>${t.qty.toFixed(1)}</td>
          <td>${t.rate.toFixed(2)}</td>
          <td>${t.amount.toFixed(2)}</td>
        </tr>`
        )
        .join('')}
      <tr class="subtotal-row">
        <td colspan="6">Sub Total :</td>
        <td>${money(g.subtotal)}</td>
      </tr>`
      )
      .join('')

    const win = window.open('', '_blank', 'width=1000,height=800')
    if (!win) {
      flash('bad', 'Allow pop-ups to print the report')
      return
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Other Charges Register</title>
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 20px; font-size: 12px; color: #000; }
        .header { text-align: center; margin-bottom: 20px; }
        .header h2 { margin: 0; font-size: 18px; }
        .header p { margin: 2px; color: #555; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th { background: #f2f2f2; border-bottom: 2px solid #000; padding: 8px; text-align: left; }
        td { padding: 6px; border-bottom: 1px dashed #ccc; }
        .category-header td { font-weight: bold; color: #6a1b9a; padding-top: 15px; }
        .subtotal-row td { border-top: 1px solid red; border-bottom: 1px solid red; font-weight: bold; text-align: right; color: #000; }
        .grand-total { margin-top: 20px; border: 2px solid red; padding: 10px; text-align: right; font-weight: bold; font-size: 14px; }
        @media print { body { padding: 0; } }
      </style></head><body>
      <table style="width: 100%; border-collapse: collapse; border: none; margin-bottom: 10px;">
        <tr>
          <td style="width: 80px; text-align: left; vertical-align: middle; border: none; padding: 0;"><img src="/assets/lords.png" style="width: 80px; height: auto; display: block;" alt="Logo"/></td>
          <td style="text-align: center; padding: 0 10px; vertical-align: middle; border: none;">
            <div style="font-size: 20px; font-weight: 800; margin: 0; text-transform: uppercase; color: #000;">${esc(hospital.name)}</div>
            ${unitLine}
            <div style="font-size: 11px; line-height: 1.4; margin-top: 5px; color: #333;">${esc(hospital.address).split('\n').join('<br/>')}<br/>Email: ${esc(hospital.email)} | Website: ${esc(hospital.website)}<br/>Phone: ${esc(hospital.phone)}</div>
            <div style="font-size: 13px; color: red; text-transform: uppercase; margin-top: 6px; font-weight: 800;">Other Charges Register (Detail)</div>
            <div style="font-size: 10px; margin-top: 4px;">From: ${esc(fmtDay(filter.fromDate))}<br/>To: ${esc(fmtDay(filter.toDate))}</div>
          </td>
          <td style="width: 80px; border: none;"></td>
        </tr>
      </table>
      <hr style="margin: 8px 0; border: none; border-top: 2px solid #000;"/>
      <table><thead><tr>
        <th>SlNo</th><th>Entry Date</th><th>Admission No</th><th>Patient Name</th>
        <th>Qty</th><th>Rate</th><th>Amount</th>
      </tr></thead><tbody>${tableContent}</tbody></table>
      <div class="grand-total">Grand Total : ${money(grandTotal)}</div>
      </body></html>`)
    win.document.close()
    win.focus()
  }

  const flatCount = groups.reduce((n, g) => n + g.items.length, 0)

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-3 pb-8" style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="absolute right-[6%] top-[-110%] h-[14rem] w-[14rem] rounded-full bg-amber-600/30 blur-3xl" />
          <div className="absolute bottom-[-130%] left-[38%] h-[12rem] w-[12rem] rounded-full bg-orange-500/25 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 shadow-md shadow-orange-500/40">
              <HandCoins className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Date Wise <span className="bg-gradient-to-r from-amber-300 via-orange-300 to-rose-300 bg-clip-text text-transparent">Other Charges Register</span>
              </h1>
              <p className="truncate text-[10.5px] font-semibold text-orange-100/70">
                {flatCount} lines · {groups.length} charge heads · total {money(grandTotal)}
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
        <a href="/othercharges" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-amber-500 hover:text-white">Other Charges</a>
        <a href="/OtherChargesMaster" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-amber-500 hover:text-white">Charge Master</a>
        <a href="/dateWiseFinalBillOtherChargesReg" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-amber-500 hover:text-white">Other Charges Detail</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-amber-500 hover:text-white">Patient Due Details</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">
          {filter.fromDate} → {filter.toDate}
        </span>
      </div>

      {/* ── Register ── */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <h2 className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
            <CalendarDays className="h-4 w-4 text-amber-600" /> Charge-wise register
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black text-slate-500">
              {flatCount} lines · {money(grandTotal)}
            </span>
          </h2>
          <p className="text-[10px] font-semibold text-slate-400">
            Grouped by charge head — exactly what the print carries.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
            <p className="text-[12px] font-bold">Loading other charges…</p>
          </div>
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-center text-slate-400">
            <span className="text-3xl">🧾</span>
            <p className="text-[13px] font-black text-slate-600">No other charges in this range</p>
            <p className="max-w-md text-[11px] font-semibold">Pick a wider date range.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                  <th className="w-12 px-2 py-2">SlNo</th>
                  <th className="px-2 py-2">Entry Date</th>
                  <th className="px-2 py-2">Admission No</th>
                  <th className="px-2 py-2">Patient Name</th>
                  <th className="px-2 py-2 text-right">Qty</th>
                  <th className="px-2 py-2 text-right">Rate</th>
                  <th className="px-2 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.category}>
                    <tr className="bg-violet-50/70">
                      <td colSpan={7} className="px-2 py-1.5 text-[11px] font-black text-violet-800">
                        Item : {g.category}
                      </td>
                    </tr>
                    {g.items.map((t) => (
                      <tr key={`${g.category}-${t.sl}`} className="border-b border-slate-100 hover:bg-amber-50/40">
                        <td className="px-2 py-1.5">{t.sl}</td>
                        <td className="px-2 py-1.5">{t.date}</td>
                        <td className="px-2 py-1.5">
                          <button
                            type="button"
                            onClick={() => setDetail({ item: t, category: g.category })}
                            title={`View charge line for ${t.admNo}`}
                            className="font-mono font-bold text-amber-700 underline-offset-2 transition hover:text-amber-500 hover:underline"
                          >
                            {t.admNo}
                          </button>
                        </td>
                        <td className="px-2 py-1.5 font-bold text-slate-800">{t.name}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{t.qty.toFixed(1)}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{money(t.rate)}</td>
                        <td className="px-2 py-1.5 text-right font-bold tabular-nums">{money(t.amount)}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 text-[11px] font-black">
                      <td colSpan={6} className="px-2 py-1.5 text-right text-slate-700">Sub Total :</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{money(g.subtotal)}</td>
                    </tr>
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-2 border-rose-500 bg-slate-50 text-[13px] font-black">
                  <td colSpan={6} className="px-2 py-2 text-right">Grand Total :</td>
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
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-900 via-amber-950 to-orange-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <h3 className="truncate text-[14px] font-black">{detail.category}</h3>
                <p className="mt-0.5 font-mono text-[10.5px] font-bold text-amber-100/80">
                  {detail.item.admNo} · {detail.item.date} · ₹{Number(detail.item.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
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
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ['Qty', Number(detail.item.qty).toFixed(1), 'bg-slate-900 text-white'],
                  ['Rate', money(detail.item.rate), 'bg-slate-900 text-white'],
                  ['Amount', money(detail.item.amount), 'bg-amber-600 text-white'],
                ].map(([l, v, cls]) => (
                  <div key={l as string} className={`rounded-xl px-3 py-2 shadow-sm ${cls}`}>
                    <p className="text-[9px] font-black uppercase tracking-wider opacity-80">{l}</p>
                    <p className="text-[14px] font-black tabular-nums">{v}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200">
                <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Charge line
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-2.5 text-[11px]">
                  {[
                    ['Charge head', detail.category, false],
                    ['Entry date', detail.item.date, false],
                    ['Admission No', detail.item.admNo, true],
                    ['Patient', detail.item.name || '—', false],
                  ].map(([k, v, mono]) => (
                    <div key={k as string} className="min-w-0">
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{k}</p>
                      <p className={`truncate font-bold text-slate-700 ${mono ? 'font-mono' : ''}`} title={String(v)}>{String(v)}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">Linked records</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {detail.item.admitionId ? (
                    <>
                      <a href={`/othercharges?admissionId=${encodeURIComponent(detail.item.admitionId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-amber-300 hover:text-amber-700">
                        Other charges <ExternalLink className="h-3 w-3" />
                      </a>
                      <a href={`/PatientWiseDueDetails`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-amber-300 hover:text-amber-700">
                        Patient due details <ExternalLink className="h-3 w-3" />
                      </a>
                    </>
                  ) : null}
                  <a href="/dateWiseFinalBillOtherChargesReg" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-amber-300 hover:text-amber-700">
                    Billed other charges <ExternalLink className="h-3 w-3" />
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
