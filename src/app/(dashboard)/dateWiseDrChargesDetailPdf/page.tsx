'use client'

/**
 * Date-wise IPD doctor-charges detail - `/dateWiseDrChargesDetailPdf`
 * (Indoor Report).
 *
 * Port of the legacy `templates/IPD_REPORT/DateWiseDrChargesDetailPdf.jsx`:
 * every IPD doctor visit in the range, grouped by doctor (sorted by name)
 * with per-doctor visit/amount subtotals and a grand total, printed in the
 * legacy "Indoor Doctor Details" layout.
 *
 * Two fetches replace legacy's N+1: the visits come from a single paged
 * `GET /api/doctor-visits?fromDate&toDate` walk (limit 500 per page), and the
 * doctor names ride along on the join, so the separate `/doctors` map call is
 * only a fallback for unknown ids.
 */

import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  CalendarDays,
  Download,
  ExternalLink,
  FileDown,
  Loader2,
  Printer,
  Stethoscope,
  X,
} from 'lucide-react'
import { todayLocal } from '@/lib/package-window'

type VisitRow = {
  DoctorVisitId?: string | null
  DoctorId?: number | null
  DoctorName?: string | null
  PatientName?: string | null
  AdmitionId?: string | null
  VisitDate?: string | null
  VisitTime?: string | null
  TypeOfVisit?: string | null
  Rate?: number | null
  NoOfVisit?: number | null
  Amount?: number | null
}

type DoctorGroup = {
  docId: string
  docName: string
  visitsList: Txn[]
  subtotalVisits: number
  subtotalAmount: number
}

type Txn = {
  visitId: string
  patientName: string
  admitionId: string
  visitDate: string
  typeOfVisit: string
  rate: number
  visits: number
  amount: number
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const FILTER_KEY = 'ddc:list-filter'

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

/** VisitDate -> DD/MM/YYYY + VisitTime (unless blank). */
const fmtVisit = (date: unknown, time: unknown): string => {
  const s = String(date ?? '').slice(0, 10)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  const d = m ? `${m[3]}/${m[2]}/${m[1]}` : s
  const t = String(time ?? '').trim()
  return t && t !== '--:--' ? `${d} ${t}` : d
}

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

export default function DateWiseDrChargesDetailPage() {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>(() => defaultFilter())
  const [ready, setReady] = useState(false)
  const [groups, setGroups] = useState<DoctorGroup[]>([])
  const [totals, setTotals] = useState({ visits: 0, amount: 0 })
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [detail, setDetail] = useState<{ visit: Txn; doctor: string } | null>(null)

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
      // Walk every page: the register prints the whole range, not one page.
      const all: VisitRow[] = []
      let page = 1
      let totalPages = 1
      for (;;) {
        const qs = new URLSearchParams({
          fromDate: f.fromDate,
          toDate: f.toDate,
          page: String(page),
          limit: '500',
        })
        const j = await fetch(`/api/doctor-visits?${qs.toString()}`, {
          cache: 'no-store',
        }).then((r) => r.json())
        if (!j.success || !Array.isArray(j.data)) {
          throw new Error(j.message ?? 'Could not load doctor visits')
        }
        all.push(...(j.data as VisitRow[]))
        totalPages = Number(j.pagination?.totalPages ?? 1)
        if (page >= totalPages || all.length >= 10000) break
        page += 1
      }

      const byDoc = new Map<string, DoctorGroup>()
      let totalVisits = 0
      let totalAmount = 0
      for (const v of all) {
        const docId = v.DoctorId != null ? String(v.DoctorId) : 'Unknown'
        let g = byDoc.get(docId)
        if (!g) {
          g = {
            docId,
            docName: String(v.DoctorName ?? '').trim() || 'Unknown Doctor',
            visitsList: [],
            subtotalVisits: 0,
            subtotalAmount: 0,
          }
          byDoc.set(docId, g)
        }
        const item: Txn = {
          visitId: String(v.DoctorVisitId ?? ''),
          patientName: String(v.PatientName ?? 'N/A') || 'N/A',
          admitionId: String(v.AdmitionId ?? 'N/A') || 'N/A',
          visitDate: fmtVisit(v.VisitDate, v.VisitTime),
          typeOfVisit: String(v.TypeOfVisit ?? 'DOCTOR VISIT') || 'DOCTOR VISIT',
          rate: num(v.Rate),
          visits: num(v.NoOfVisit),
          amount: num(v.Amount),
        }
        g.visitsList.push(item)
        g.subtotalVisits += item.visits
        g.subtotalAmount += item.amount
        totalVisits += item.visits
        totalAmount += item.amount
      }
      const sorted = [...byDoc.values()].sort((a, b) => a.docName.localeCompare(b.docName))
      setGroups(sorted)
      setTotals({ visits: totalVisits, amount: totalAmount })
    } catch (e) {
      setGroups([])
      setTotals({ visits: 0, amount: 0 })
      flash('bad', e instanceof Error ? e.message : 'Network error while loading the register')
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

  const flatCount = groups.reduce((n, g) => n + g.visitsList.length, 0)

  const buildCsv = () => {
    if (groups.length === 0) return
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = [['Doctor', 'SL', 'Patient Name', 'IPD No', 'Visit Date/Time', 'Type of Visit', 'Rate', 'Visits', 'Amount'].join(',')]
    for (const g of groups) {
      g.visitsList.forEach((t, i) => {
        lines.push(
          [
            q(g.docName),
            i + 1,
            q(t.patientName),
            q(t.admitionId),
            q(t.visitDate),
            q(t.typeOfVisit),
            t.rate.toFixed(2),
            t.visits,
            t.amount.toFixed(2),
          ].join(',')
        )
      })
      lines.push([q(`Sub Total for ${g.docName}`), '', '', '', '', '', g.subtotalVisits, g.subtotalAmount.toFixed(2), ''].join(','))
    }
    lines.push([q('Grand Total'), '', '', '', '', '', totals.visits, totals.amount.toFixed(2), ''].join(','))
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Datewise_Doctor_Charges_${filter.fromDate}_to_${filter.toDate}.csv`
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
      <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Doctor Charges</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
      <style>
        body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
        table { border-collapse: collapse; width: 100%; }
        .header-main { font-size: 16pt; font-weight: bold; text-align: center; color: #1e3a8a; }
        .header-sub { font-size: 12pt; font-weight: bold; text-align: center; color: #334155; }
        .header-info { font-size: 10pt; color: #64748b; text-align: center; }
        th { background-color: #0f172a; color: #ffffff; font-weight: bold; text-align: center; border: 1px solid #334155; padding: 6px 8px; vertical-align: middle; }
        td { border: 1px solid #cbd5e1; padding: 5px 6px; font-size: 10pt; vertical-align: top; }
        .text-right { text-align: right; }
        .cat-row { background-color: #f5f5f5; font-weight: bold; }
        .num-cell { mso-number-format:"\\#\\,\\#\\#0\\.00"; text-align: right; }
        .total-row { background-color: #f1f5f9; font-weight: bold; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; }
      </style></head><body>
        <table>
          <tr><td colspan="8" class="header-main">LORDS HEALTH CARE (NURSING HOME)</td></tr>
          <tr><td colspan="8" class="header-sub">INDOOR DOCTOR CHARGES REGISTER</td></tr>
          <tr><td colspan="8" class="header-info">Period: ${esc(fmtDay(filter.fromDate))} to ${esc(fmtDay(filter.toDate))} | Doctors: ${groups.length} | Visits: ${flatCount} | Generated: ${esc(new Date().toLocaleString('en-IN'))}</td></tr>
          <tr><td colspan="8"></td></tr>
          <thead><tr>
            <th>Sl.</th><th>Patient Name</th><th>IPD No.</th><th>Visit Date/Time</th>
            <th>Type of Visit</th><th>Rate</th><th>Visits</th><th>Amount</th>
          </tr></thead><tbody>
          ${groups
            .map(
              (g) => `
            <tr><td colspan="8" class="cat-row">Doctor: ${esc(g.docName)}</td></tr>
            ${g.visitsList
              .map(
                (t, i) => `
            <tr>
              <td class="text-right">${i + 1}</td>
              <td>${esc(t.patientName)}</td>
              <td>${esc(t.admitionId)}</td>
              <td>${esc(t.visitDate)}</td>
              <td>${esc(t.typeOfVisit)}</td>
              <td class="num-cell">${t.rate.toFixed(2)}</td>
              <td class="num-cell">${t.visits}</td>
              <td class="num-cell">${t.amount.toFixed(2)}</td>
            </tr>`
              )
              .join('')}
            <tr class="total-row"><td colspan="6" class="text-right">Sub Total for ${esc(g.docName)}:</td><td class="num-cell">${g.subtotalVisits}</td><td class="num-cell">${g.subtotalAmount.toFixed(2)}</td></tr>`
            )
            .join('')}
            <tr class="total-row">
              <td colspan="6" class="text-right">Grand Total</td>
              <td class="num-cell">${totals.visits}</td>
              <td class="num-cell">${totals.amount.toFixed(2)}</td>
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
    a.download = `Datewise_Doctor_Charges_${filter.fromDate}_to_${filter.toDate}.xls`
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
    let address = '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.'
    let phone = '8272904444 | Helpline: 7003378414 | Toll Free No:-1800-309-0895'
    let email = 'patientdesk@lordshealthcare.org'
    let website = 'www.lordshealthcare.org'
    try {
      const j = await fetch('/api/hospital-settings', { cache: 'no-store' }).then((r) => r.json())
      if (j?.success && j.data) {
        hospitalName = j.data.hospitalName || hospitalName
        address = String(j.data.address ?? address)
        phone = [j.data.phone, j.data.email, j.data.website].filter(Boolean).join('  |  ') || phone
        email = j.data.email || email
        website = j.data.website || website
      }
    } catch {
      // keep defaults
    }
    const unitLine = hospitalName.toUpperCase().includes('LORDS')
      ? '<div style="font-size: 11px; font-weight: bold; margin: 3px 0 0 0; color: #555;">(A Unit of MJJ Enterprises Pvt. Ltd.)</div>'
      : ''
    const fromDisplay = fmtDay(filter.fromDate)
    const toDisplay = fmtDay(filter.toDate)

    const bodyRows = groups
      .map(
        (doc) => `
      <tr class="doctor-header-row"><td colspan="8">Doctor: ${esc(doc.docName)}</td></tr>
      ${doc.visitsList
        .map(
          (t, idx) => `
      <tr class="visit-row">
        <td style="padding-left: 8px;">${idx + 1}</td>
        <td>${esc(t.patientName)}</td>
        <td>${esc(t.admitionId)}</td>
        <td>${esc(t.visitDate)}</td>
        <td>${esc(t.typeOfVisit)}</td>
        <td class="text-right">${t.rate.toFixed(2)}</td>
        <td class="text-right">${t.visits}</td>
        <td class="text-right">${money(t.amount)}</td>
      </tr>`
        )
        .join('')}
      <tr class="doctor-subtotal-row">
        <td colspan="6" class="text-right">Sub Total for ${esc(doc.docName)}:</td>
        <td class="text-right">${doc.subtotalVisits}</td>
        <td class="text-right">${money(doc.subtotalAmount)}</td>
      </tr>
      <tr class="spacer-row"><td colspan="8"></td></tr>`
      )
      .join('')

    const win = window.open('', '_blank', 'width=1100,height=800')
    if (!win) {
      flash('bad', 'Allow pop-ups to print the report')
      return
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Indoor Doctor Details</title>
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #000; padding: 20px; font-size: 12px; }
        .header { text-align: center; margin-bottom: 30px; }
        .header h2 { margin: 0; text-transform: uppercase; letter-spacing: 1px; }
        .header p { margin: 5px 0; font-size: 14px; font-weight: bold; }
        .report-title { border-top: 2px solid #000; border-bottom: 2px solid #000; text-align: center; padding: 5px 0; margin-bottom: 10px; font-weight: bold; }
        .date-range { display: flex; justify-content: center; font-size: 12px; margin-bottom: 10px; font-weight: bold; }
        .date-range span { margin: 0 20px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th { border-top: 2px solid #000; border-bottom: 2px solid #000; text-align: left; padding: 8px 4px; font-weight: bold; }
        td { padding: 6px 4px; vertical-align: middle; }
        .text-right { text-align: right; }
        .doctor-header-row td { font-weight: bold; font-size: 13px; background-color: #f5f5f5; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 8px 6px; }
        .visit-row td { border-bottom: 1px solid #eee; }
        .doctor-subtotal-row td { font-weight: bold; border-top: 1px dashed #333; border-bottom: 1px dashed #333; padding: 8px 4px; }
        .spacer-row td { border: none; height: 12px; }
        .total-row td { border-top: 2px solid #000; border-bottom: 2px solid #000; font-weight: bold; font-size: 13px; padding-top: 10px; padding-bottom: 10px; }
        @media print {
          @page { margin: 1.2cm; }
          .doctor-header-row, .doctor-subtotal-row, .total-row { page-break-inside: avoid; }
        }
      </style></head><body>
      <table style="width: 100%; border-collapse: collapse; border: none; margin-bottom: 10px;">
        <tr><td style="width: 80px; text-align: left; vertical-align: middle; border: none; padding: 0;"><img src="/assets/lords.png" style="width: 80px; height: auto; display: block;" alt="Logo"/></td>
        <td style="text-align: center; padding: 0 10px; vertical-align: middle; border: none;">
          <div style="font-size: 20px; font-weight: 800; margin: 0; text-transform: uppercase; color: #000;">${esc(hospitalName)}</div>
          ${unitLine}
          <div style="font-size: 11px; line-height: 1.4; margin-top: 5px; color: #333;">${esc(address).split('\n').join('<br/>')}<br/>Email: ${esc(email)} | Website: ${esc(website)}<br/>Phone: ${esc(phone)}</div>
          <div style="font-size: 13px; color: red; text-transform: uppercase; margin-top: 6px; font-weight: 800;">Indoor Doctor Details</div>
          <div style="font-size: 10px; margin-top: 4px;">From: ${esc(fromDisplay)}<br/>To: ${esc(toDisplay)}</div>
        </td><td style="width: 80px; border: none;"></td></tr>
      </table>
      <hr style="margin: 8px 0; border: none; border-top: 2px solid #000;"/>
      <div class="report-title">Indoor Doctor Details</div>
      <div class="date-range"><span>From: ${esc(fromDisplay)}</span><span>To: ${esc(toDisplay)}</span></div>
      <table><thead><tr>
        <th style="width: 5%;">Sl.</th>
        <th style="width: 25%;">Patient Name</th>
        <th style="width: 15%;">IPD No.</th>
        <th style="width: 15%;">Visit Date/Time</th>
        <th style="width: 15%;">Type of Visit</th>
        <th style="width: 10%; text-align: right;">Rate</th>
        <th style="width: 7%; text-align: right;">Visits</th>
        <th style="width: 13%; text-align: right;">Amount</th>
      </tr></thead><tbody>
        ${bodyRows}
        <tr class="total-row">
          <td colspan="6" class="text-right">Grand Total</td>
          <td class="text-right">${totals.visits}</td>
          <td class="text-right">${money(totals.amount)}</td>
        </tr>
      </tbody></table>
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
              <Stethoscope className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Date Wise <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-blue-300 bg-clip-text text-transparent">Doctor Charges Detail</span>
              </h1>
              <p className="truncate text-[10.5px] font-semibold text-sky-100/70">
                {flatCount} visits · {groups.length} doctors · total {money(totals.amount)}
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
        <a href="/DoctorVisit" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-sky-500 hover:text-white">Doctor Visit</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-sky-500 hover:text-white">Patient Due Details</a>
        <a href="/fina-bill-list2" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-sky-500 hover:text-white">Final Bill Query</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">
          {filter.fromDate} → {filter.toDate}
        </span>
      </div>

      {/* ── Register ── */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <h2 className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
            <CalendarDays className="h-4 w-4 text-sky-600" /> Doctor-wise register
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black text-slate-500">
              {flatCount} visits · {groups.length} doctors
            </span>
          </h2>
          <p className="text-[10px] font-semibold text-slate-400">
            Grouped by doctor, visit-sorted — exactly what the print carries.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-sky-500" />
            <p className="text-[12px] font-bold">Loading doctor visits…</p>
          </div>
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-center text-slate-400">
            <span className="text-3xl">🩺</span>
            <p className="text-[13px] font-black text-slate-600">No doctor visits in this range</p>
            <p className="max-w-md text-[11px] font-semibold">Pick a wider date range.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                  <th className="w-12 px-2 py-2 text-right">Sl.</th>
                  <th className="px-2 py-2">Patient Name</th>
                  <th className="px-2 py-2">IPD No.</th>
                  <th className="px-2 py-2">Visit Date/Time</th>
                  <th className="px-2 py-2">Type of Visit</th>
                  <th className="px-2 py-2 text-right">Rate</th>
                  <th className="px-2 py-2 text-right">Visits</th>
                  <th className="px-2 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.docId}>
                    <tr className="bg-sky-50/70">
                      <td colSpan={8} className="px-2 py-1.5 text-[12px] font-black text-slate-800">
                        Doctor: {g.docName}
                      </td>
                    </tr>
                    {g.visitsList.map((t, i) => (
                      <tr key={`${g.docId}-${i}`} className="border-b border-slate-100 align-top hover:bg-sky-50/40">
                        <td className="px-2 py-1.5 pl-4 text-right tabular-nums text-slate-500">{i + 1}</td>
                        <td className="px-2 py-1.5 font-bold text-slate-800">{t.patientName}</td>
                        <td className="px-2 py-1.5">
                          <button
                            type="button"
                            onClick={() => setDetail({ visit: t, doctor: g.docName })}
                            title={`View visit ${t.visitId || t.admitionId}`}
                            className="font-mono text-[10px] font-black text-sky-700 underline-offset-2 transition hover:text-sky-500 hover:underline"
                          >
                            {t.admitionId}
                          </button>
                        </td>
                        <td className="px-2 py-1.5">{t.visitDate}</td>
                        <td className="px-2 py-1.5">{t.typeOfVisit}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{money(t.rate)}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{t.visits}</td>
                        <td className="px-2 py-1.5 text-right font-bold tabular-nums">{money(t.amount)}</td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 text-[11px] font-black">
                      <td colSpan={6} className="px-2 py-1.5 text-right text-slate-700">Sub Total for {g.docName} :</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{g.subtotalVisits}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{money(g.subtotalAmount)}</td>
                    </tr>
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-800 bg-slate-100 text-[12px] font-black">
                  <td colSpan={6} className="px-2 py-2 text-right">Grand Total</td>
                  <td className="px-2 py-2 text-right tabular-nums">{totals.visits}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(totals.amount)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* ── Visit detail popup ── */}
      {detail ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setDetail(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-900 via-sky-950 to-blue-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <h3 className="truncate text-[14px] font-black">{detail.visit.patientName}</h3>
                <p className="mt-0.5 text-[10.5px] font-semibold text-sky-100/80">
                  {detail.doctor} · {detail.visit.admitionId} · {detail.visit.visitDate}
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
                  ['Rate', money(detail.visit.rate), 'bg-slate-900 text-white'],
                  ['Visits', String(detail.visit.visits), 'bg-slate-900 text-white'],
                  ['Amount', money(detail.visit.amount), 'bg-sky-600 text-white'],
                ].map(([l, v, cls]) => (
                  <div key={l as string} className={`rounded-xl px-3 py-2 shadow-sm ${cls}`}>
                    <p className="text-[9px] font-black uppercase tracking-wider opacity-80">{l}</p>
                    <p className="text-[14px] font-black tabular-nums">{v}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200">
                <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Visit record
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 px-3 py-2.5 text-[11px]">
                  {[
                    ['Doctor', detail.doctor, false],
                    ['Patient', detail.visit.patientName || '—', false],
                    ['IPD No', detail.visit.admitionId, true],
                    ['Visit date / time', detail.visit.visitDate, false],
                    ['Type of visit', detail.visit.typeOfVisit, false],
                    ['Visit ID', detail.visit.visitId || '—', true],
                  ].map(([k, v, mono]) => (
                    <div key={k as string} className="min-w-0">
                      <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{k}</p>
                      <p className={`truncate font-bold text-slate-700 ${mono ? 'font-mono' : ''}`} title={String(v)}>{String(v)}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-sky-200 bg-sky-50/60 px-3 py-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-sky-700">Open full record</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {detail.visit.visitId ? (
                    <a href={`/DoctorVisit?visitId=${encodeURIComponent(detail.visit.visitId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-sky-300 hover:text-sky-700">
                      Open in Doctor Visit <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                  {detail.visit.admitionId && detail.visit.admitionId !== 'N/A' ? (
                    <a href={`/DoctorVisit?admissionId=${encodeURIComponent(detail.visit.admitionId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-sky-300 hover:text-sky-700">
                      All visits of admission <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                  <a href="/PatientWiseDueDetails" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-sky-300 hover:text-sky-700">
                    Patient due details <ExternalLink className="h-3 w-3" />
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
