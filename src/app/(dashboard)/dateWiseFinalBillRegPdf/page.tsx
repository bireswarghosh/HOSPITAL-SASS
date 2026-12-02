'use client'

/**
 * Date-wise final bill register - `/dateWiseFinalBillRegPdf` (Indoor Report).
 *
 * Port of the legacy `templates/IPD_REPORT/DateWiseFinalBillRegPdf.jsx`,
 * which read the single `GET /fb-register-report` endpoint: every final bill
 * in the range with patient / doctor / admission, the agent / marketing
 * executive (DIRECT when none), and the running-charge heads pivoted out of
 * `finalbilldtl` (SlNo 1 Bed, 2 Others, 3 OT, 4 Doctor, 5 Diagnostic,
 * 7 Service, 9 Less Advance) plus the bill's own Discount.
 *
 * Print and Excel keep the legacy layouts (summary bar, 13-column table,
 * grand-total row, footer note / Office-XML workbook). The executive dropdown
 * is populated from the loaded rows, ALL first, exactly as legacy did.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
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
  UserRound,
  X,
} from 'lucide-react'
import { todayLocal } from '@/lib/package-window'

type BillRow = {
  FinalBillId?: string | null
  BillNo?: string | null
  BillDate?: string | null
  PatientName?: string | null
  DoctorName?: string | null
  AdmitionNo?: string | null
  AdmitionId?: string | null
  AdmitionDate?: string | null
  MExecutiveName?: string | null
  BedCharge?: number | null
  RmoCharge?: number | null
  OtherCharge?: number | null
  OtCharge?: number | null
  DoctorCharge?: number | null
  DiagCharge?: number | null
  ServiceCharge?: number | null
  Discount?: number | null
  AdvanceReceipt?: number | null
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const FILTER_KEY = 'fbr:list-filter'

type Filter = { fromDate: string; toDate: string; executive: string }

const defaultFilter = (): Filter => ({ fromDate: todayLocal(), toDate: todayLocal(), executive: 'ALL' })

function readStoredFilter(): Filter | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(FILTER_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<Filter>
    let fromDate = typeof p.fromDate === 'string' && ISO_DAY.test(p.fromDate) ? p.fromDate : defaultFilter().fromDate
    let toDate = typeof p.toDate === 'string' && ISO_DAY.test(p.toDate) ? p.toDate : defaultFilter().toDate
    if (fromDate > toDate) [fromDate, toDate] = [toDate, fromDate]
    return {
      fromDate,
      toDate,
      executive: typeof p.executive === 'string' && p.executive ? p.executive : 'ALL',
    }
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

/** yyyy-mm-dd -> dd/mm/yyyy. */
const fmtDay = (v: unknown): string => {
  const s = String(v ?? '').slice(0, 10)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s || '-'
}

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

export default function DateWiseFinalBillRegPage() {
  const router = useRouter()
  const [filter, setFilter] = useState<Filter>(() => defaultFilter())
  const [ready, setReady] = useState(false)
  const [rows, setRows] = useState<BillRow[]>([])
  const [executives, setExecutives] = useState<string[]>(['ALL'])
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [detail, setDetail] = useState<BillRow | null>(null)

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
      if (f.executive && f.executive !== 'ALL') qs.set('executive', f.executive)
      const j = await fetch(`/api/fb/register?${qs.toString()}`, {
        cache: 'no-store',
      }).then((r) => r.json())
      if (!j.success || !Array.isArray(j.data)) {
        setRows([])
        flash('bad', j.message ?? 'Could not load the bill register')
        return
      }
      const list = j.data as BillRow[]
      setRows(list)
      const execSet = new Set<string>()
      for (const r of list) execSet.add(r.MExecutiveName || 'DIRECT')
      setExecutives(['ALL', ...Array.from(execSet).sort()])
    } catch {
      setRows([])
      flash('bad', 'Network error while loading the bill register')
    } finally {
      setLoading(false)
    }
  }, [])

  // First visit: restore the stored filter, or fall back to today.
  const prevKey = useRef('')
  useEffect(() => {
    const next = readStoredFilter() ?? defaultFilter()
    const t = setTimeout(() => {
      setFilter(next)
      setReady(true)
      prevKey.current = JSON.stringify(next)
      void load(next)
    }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!ready) return
    writeStoredFilter(filter)
  }, [ready, filter])

  // Auto-reload on any filter change (mount is covered above).
  useEffect(() => {
    if (!ready) return
    const key = JSON.stringify(filter)
    if (prevKey.current === key) return
    prevKey.current = key
    const t = setTimeout(() => void load(filter), 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, filter])

  const resetFilter = () => {
    const d = defaultFilter()
    setFilter(d)
    prevKey.current = JSON.stringify(d)
    void load(d)
  }

  const totals = rows.reduce(
    (s, r) => ({
      bed: s.bed + num(r.BedCharge),
      others: s.others + num(r.OtherCharge),
      ot: s.ot + num(r.OtCharge),
      doc: s.doc + num(r.DoctorCharge),
      diag: s.diag + num(r.DiagCharge),
      serv: s.serv + num(r.ServiceCharge),
      disc: s.disc + num(r.Discount),
      adv: s.adv + num(r.AdvanceReceipt),
    }),
    { bed: 0, others: 0, ot: 0, doc: 0, diag: 0, serv: 0, disc: 0, adv: 0 }
  )

  const buildCsv = () => {
    if (rows.length === 0) return
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = [
      ['SL', 'Bill No', 'Bill Date', 'Patient Name', 'Doctor', 'Adm No', 'Adm Date', 'Agent / Exec', 'Bed Charges', 'Others Charges', 'OT Charges', 'Doctor Charges', 'Diagnostic Charges', 'Service Charges', 'Discount', 'Advance Receipt'].join(','),
    ]
    rows.forEach((r, i) => {
      lines.push(
        [
          i + 1,
          q(r.BillNo ?? ''),
          q(fmtDay(r.BillDate)),
          q(r.PatientName ?? ''),
          q(r.DoctorName ?? ''),
          q(r.AdmitionNo ?? ''),
          q(fmtDay(r.AdmitionDate)),
          q(r.MExecutiveName || 'DIRECT'),
          num(r.BedCharge).toFixed(2),
          num(r.OtherCharge).toFixed(2),
          num(r.OtCharge).toFixed(2),
          num(r.DoctorCharge).toFixed(2),
          num(r.DiagCharge).toFixed(2),
          num(r.ServiceCharge).toFixed(2),
          num(r.Discount).toFixed(2),
          num(r.AdvanceReceipt).toFixed(2),
        ].join(',')
      )
    })
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Final_Bill_Register_${filter.fromDate}_to_${filter.toDate}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const buildExcel = () => {
    if (rows.length === 0) {
      flash('bad', 'No data to export')
      return
    }
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
      <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Final Bill Register</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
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
        .total-row { background-color: #f1f5f9; font-weight: bold; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; }
      </style></head><body>
        <table>
          <tr><td colspan="15" class="header-main">LORDS HEALTH CARE (NURSING HOME)</td></tr>
          <tr><td colspan="15" class="header-sub">FINAL BILL REGISTER (RUNNING CHARGES BREAKDOWN)</td></tr>
          <tr><td colspan="15" class="header-info">Period: ${esc(fmtDay(filter.fromDate))} to ${esc(fmtDay(filter.toDate))} | Executive: ${esc(filter.executive)} | Total Bills: ${rows.length} | Generated: ${esc(new Date().toLocaleString('en-IN'))}</td></tr>
          <tr><td colspan="15"></td></tr>
          <thead><tr>
            <th>#</th><th>Bill No</th><th>Bill Date</th><th>Patient Name</th><th>Doctor</th>
            <th>Adm No</th><th>Adm Date</th><th>Agent / Exec</th>
            <th>Bed Charges</th><th>Others Charges</th><th>O.T. Charges</th><th>Doctor Charges</th>
            <th>Diagnostic Charges</th><th>Service Charges</th><th>Advance Receipt</th>
          </tr></thead><tbody>
          ${rows
            .map(
              (r, i) => `
            <tr>
              <td class="text-center">${i + 1}</td>
              <td class="text-bold">${esc(r.BillNo ?? '-')}</td>
              <td class="text-center">${esc(fmtDay(r.BillDate))}</td>
              <td class="text-bold">${esc(r.PatientName ?? '-')}</td>
              <td>${esc(r.DoctorName ?? '-')}</td>
              <td class="text-center">${esc(r.AdmitionNo ?? '-')}</td>
              <td class="text-center">${esc(fmtDay(r.AdmitionDate))}</td>
              <td>${esc(r.MExecutiveName || 'DIRECT')}</td>
              <td class="num-cell">${num(r.BedCharge).toFixed(2)}</td>
              <td class="num-cell">${num(r.OtherCharge).toFixed(2)}</td>
              <td class="num-cell">${num(r.OtCharge).toFixed(2)}</td>
              <td class="num-cell">${num(r.DoctorCharge).toFixed(2)}</td>
              <td class="num-cell text-bold" style="color: #0369a1;">${num(r.DiagCharge).toFixed(2)}</td>
              <td class="num-cell">${num(r.ServiceCharge).toFixed(2)}</td>
              <td class="num-cell text-bold" style="color: #b91c1c;">${num(r.AdvanceReceipt).toFixed(2)}</td>
            </tr>`
            )
            .join('')}
            <tr class="total-row">
              <td colspan="8" class="text-bold text-center" style="font-size: 11pt;">GRAND TOTAL</td>
              <td class="num-cell text-bold">${totals.bed.toFixed(2)}</td>
              <td class="num-cell text-bold">${totals.others.toFixed(2)}</td>
              <td class="num-cell text-bold">${totals.ot.toFixed(2)}</td>
              <td class="num-cell text-bold">${totals.doc.toFixed(2)}</td>
              <td class="num-cell text-bold" style="color: #0369a1;">${totals.diag.toFixed(2)}</td>
              <td class="num-cell text-bold">${totals.serv.toFixed(2)}</td>
              <td class="num-cell text-bold" style="color: #b91c1c;">${totals.adv.toFixed(2)}</td>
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
    a.download = `Final_Bill_Register_${filter.fromDate}_to_${filter.toDate}.xls`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    flash('ok', 'Excel file exported successfully!')
  }

  const printReport = async () => {
    if (rows.length === 0) {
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

    const tableRows = rows
      .map((item, idx) => {
        const bed = num(item.BedCharge)
        const other = num(item.OtherCharge)
        const ot = num(item.OtCharge)
        const docVisit = num(item.DoctorCharge)
        const diag = num(item.DiagCharge)
        const serv = num(item.ServiceCharge)
        const disc = num(item.Discount)
        const adv = num(item.AdvanceReceipt)
        const billDateStr = fmtDay(item.BillDate)
        const admDateStr = fmtDay(item.AdmitionDate)
        const execName = item.MExecutiveName || 'DIRECT'
        const isDirect = execName.toUpperCase() === 'DIRECT'
        return `
        <tr>
          <td class="text-center" style="font-weight:600; color:#64748b;">${idx + 1}</td>
          <td class="text-left"><span class="bill-badge">${esc(item.BillNo ?? '-')}</span><span class="date-sub">${esc(billDateStr)}</span></td>
          <td class="text-left patient-cell"><span class="patient-name">${esc(item.PatientName ?? '-')}</span><span class="doctor-name">Dr: ${esc(item.DoctorName ?? '-')}</span></td>
          <td class="text-left adm-cell"><span class="adm-no">${esc(item.AdmitionNo ?? '-')}</span><span class="date-sub">${esc(admDateStr)}</span></td>
          <td class="text-left"><span class="exec-tag ${isDirect ? 'direct' : ''}">${esc(execName)}</span></td>
          <td class="amount-cell ${bed === 0 ? 'amount-zero' : ''}">₹${money(bed)}</td>
          <td class="amount-cell ${other === 0 ? 'amount-zero' : ''}">₹${money(other)}</td>
          <td class="amount-cell ${ot === 0 ? 'amount-zero' : ''}">₹${money(ot)}</td>
          <td class="amount-cell ${docVisit === 0 ? 'amount-zero' : ''}">₹${money(docVisit)}</td>
          <td class="amount-cell ${diag === 0 ? 'amount-zero' : ''}">₹${money(diag)}</td>
          <td class="amount-cell ${serv === 0 ? 'amount-zero' : ''}">₹${money(serv)}</td>
          <td class="amount-cell ${disc === 0 ? 'amount-zero' : ''}" style="color: #d97706; font-weight:600;">₹${money(disc)}</td>
          <td class="amount-cell advance-highlight">₹${money(adv)}</td>
        </tr>`
      })
      .join('')

    const win = window.open('', '_blank', 'width=1200,height=800')
    if (!win) {
      flash('bad', 'Allow pop-ups to print the report')
      return
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>FINAL BILL REGISTER - LORDS HEALTHCARE</title>
      <style>
        @page { size: landscape; margin: 8mm 6mm; }
        * { box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; font-size: 8.5pt; margin: 0; color: #1e293b; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .summary-bar { display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 12px; margin-bottom: 10px; font-size: 8.5pt; }
        .summary-item { font-weight: 600; }
        .summary-badge { background: #0ea5e9; color: #fff; padding: 2px 8px; border-radius: 12px; font-weight: 700; }
        table { width: 100%; border-collapse: separate; border-spacing: 0; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; margin-bottom: 12px; }
        thead { background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%); color: #ffffff; }
        th { font-size: 7.5pt; font-weight: 600; letter-spacing: 0.3px; padding: 7pt 4pt; text-align: right; white-space: nowrap; border-right: 1px solid #334155; }
        th:last-child { border-right: none; }
        th.text-left { text-align: left; }
        th.text-center { text-align: center; }
        tbody tr:nth-child(even) { background-color: #f8fafc; }
        td { font-size: 8pt; padding: 5pt 4pt; text-align: right; vertical-align: middle; border-bottom: 1px solid #e2e8f0; border-right: 1px solid #f1f5f9; }
        td:last-child { border-right: none; }
        td.text-left { text-align: left; }
        td.text-center { text-align: center; }
        .patient-cell { line-height: 1.35; }
        .patient-name { font-weight: 700; color: #0f172a; font-size: 8.5pt; display: block; }
        .doctor-name { color: #64748b; font-size: 7.5pt; display: block; }
        .bill-badge { font-weight: 700; color: #0284c7; display: block; }
        .date-sub { font-size: 7.5pt; color: #64748b; display: block; }
        .adm-cell { line-height: 1.35; }
        .adm-no { font-weight: 600; color: #334155; display: block; }
        .exec-tag { display: inline-block; background: #e0f2fe; color: #0369a1; font-size: 7pt; font-weight: 700; padding: 1px 5px; border-radius: 4px; border: 1px solid #bae6fd; margin-top: 2px; }
        .exec-tag.direct { background: #f1f5f9; color: #475569; border-color: #cbd5e1; }
        .amount-cell { font-variant-numeric: tabular-nums; font-weight: 500; color: #1e293b; }
        .amount-zero { color: #94a3b8; }
        .advance-highlight { color: #b91c1c; font-weight: 700; }
        .total-row { background: #f1f5f9 !important; font-weight: 800 !important; color: #0f172a; }
        .total-row td { border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; padding: 7pt 4pt; font-size: 8.5pt; }
        .footer-note { display: flex; justify-content: space-between; font-size: 7.5pt; color: #64748b; margin-top: 6px; border-top: 1px solid #e2e8f0; padding-top: 4px; }
      </style></head><body>
      <table style="width: 100%; border-collapse: collapse; border: none; margin-bottom: 10px;">
        <tr>
          <td style="width: 80px; text-align: left; vertical-align: middle; border: none; padding: 0;"><img src="/assets/lords.png" style="width: 80px; height: auto; display: block;" alt="Logo"/></td>
          <td style="text-align: center; padding: 0 10px; vertical-align: middle; border: none;">
            <div style="font-size: 20px; font-weight: 800; margin: 0; text-transform: uppercase; color: #000;">${esc(hospital.name)}</div>
            ${unitLine}
            <div style="font-size: 11px; line-height: 1.4; margin-top: 5px; color: #333;">${esc(hospital.address).split('\n').join('<br/>')}<br/>Email: ${esc(hospital.email)} | Website: ${esc(hospital.website)}<br/>Phone: ${esc(hospital.phone)}</div>
            <div style="font-size: 13px; color: red; text-transform: uppercase; margin-top: 6px; font-weight: 800;">Final Bill Register</div>
            <div style="font-size: 10px; margin-top: 4px;">Date From: ${esc(fmtDay(filter.fromDate))}<br/>Date To: ${esc(fmtDay(filter.toDate))}<br/>Executive: ${esc(filter.executive)}</div>
          </td>
          <td style="width: 80px; border: none;"></td>
        </tr>
      </table>
      <hr style="margin: 8px 0; border: none; border-top: 2px solid #000;"/>
      <div class="summary-bar">
        <span class="summary-item">Category View: <span style="color:#0284c7;">Itemized Running Charges Breakdown</span></span>
        <span class="summary-item">Total Bills: <span class="summary-badge">${rows.length}</span></span>
      </div>
      <table><thead><tr>
        <th class="text-center" style="width: 3%;">#</th>
        <th class="text-left" style="width: 10%;">Bill Info</th>
        <th class="text-left" style="width: 16%;">Patient / Doctor</th>
        <th class="text-left" style="width: 10%;">Adm Details</th>
        <th class="text-left" style="width: 11%;">Agent / Exec</th>
        <th style="width: 7.5%;">Bed Ch.</th>
        <th style="width: 7.5%;">Others Ch.</th>
        <th style="width: 7%;">O.T. Ch.</th>
        <th style="width: 7.5%;">Doctor Ch.</th>
        <th style="width: 7%;">Diag Ch.</th>
        <th style="width: 7%;">Service Ch.</th>
        <th style="width: 7%; color:#f59e0b;">Discount</th>
        <th style="width: 8.5%; color:#fca5a5;">Adv. Receipt</th>
      </tr></thead><tbody>${tableRows}
      <tr class="total-row">
        <td class="text-center">#</td>
        <td class="text-left" colspan="2" style="font-weight:800; font-size:9pt; color:#0f172a;">GRAND TOTAL</td>
        <td class="text-left" colspan="2" style="font-size:7.5pt; color:#475569;">Total Invoices: <b>${rows.length}</b></td>
        <td>${money(totals.bed)}</td>
        <td>${money(totals.others)}</td>
        <td>${money(totals.ot)}</td>
        <td>${money(totals.doc)}</td>
        <td>${money(totals.diag)}</td>
        <td>${money(totals.serv)}</td>
        <td style="color: #b45309; font-weight:800;">${money(totals.disc)}</td>
        <td class="advance-highlight">${money(totals.adv)}</td>
      </tr></tbody></table>
      <div class="footer-note">
        <span>Generated on: ${esc(new Date().toLocaleString('en-IN'))}</span>
        <span>LORDS HEALTH CARE (NURSING HOME) — Confidential & Proprietary Report</span>
      </div>
      </body></html>`)
    win.document.close()
    win.focus()
  }

  const cards: { label: string; value: number; tone: string }[] = [
    { label: 'Bed Charges', value: totals.bed, tone: 'text-slate-800' },
    { label: 'Others Charges', value: totals.others, tone: 'text-slate-800' },
    { label: 'O.T. Charges', value: totals.ot, tone: 'text-slate-800' },
    { label: 'Doctor Charges', value: totals.doc, tone: 'text-slate-800' },
    { label: 'Diagnostic Charges', value: totals.diag, tone: 'text-sky-700' },
    { label: 'Service Charges', value: totals.serv, tone: 'text-slate-800' },
    { label: 'Discount', value: totals.disc, tone: 'text-amber-700' },
    { label: 'Advance Receipt', value: totals.adv, tone: 'text-rose-700' },
  ]

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-3 pb-8" style={{ fontFamily: 'Tahoma, Arial, sans-serif' }}>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg sm:px-5">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
          <div className="absolute right-[6%] top-[-110%] h-[14rem] w-[14rem] rounded-full bg-indigo-600/30 blur-3xl" />
          <div className="absolute bottom-[-130%] left-[38%] h-[12rem] w-[12rem] rounded-full bg-violet-500/25 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/70 to-transparent" />
        </div>
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 shadow-md shadow-indigo-500/40">
              <FileText className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black tracking-tight">
                Date Wise <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-fuchsia-300 bg-clip-text text-transparent">Final Bill Register</span>
              </h1>
              <p className="truncate text-[10.5px] font-semibold text-indigo-100/70">
                {rows.length} bills · running-charge breakdown · {fmtDay(filter.fromDate)} → {fmtDay(filter.toDate)}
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
            <select
              value={filter.executive}
              onChange={(e) => setFilter((f) => ({ ...f, executive: e.target.value }))}
              title="Agent / Marketing Executive"
              className="h-8 rounded-lg bg-white/10 px-2 text-[10.5px] font-black text-white ring-1 ring-white/15 outline-none transition hover:bg-white/20 [&>option]:text-slate-800"
            >
              {executives.map((ex) => (
                <option key={ex} value={ex}>{ex}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={resetFilter}
              className="h-8 rounded-lg bg-white/10 px-2.5 text-[10.5px] font-black text-white ring-1 ring-white/15 transition hover:bg-white/20"
            >
              Today
            </button>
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
              disabled={rows.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-2.5 text-[10.5px] font-black text-white shadow-sm transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={buildExcel}
              disabled={rows.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-teal-600 px-2.5 text-[10.5px] font-black text-white shadow-sm transition hover:bg-teal-500 disabled:opacity-50"
            >
              <FileDown className="h-3.5 w-3.5" /> Excel
            </button>
            <button
              type="button"
              onClick={() => void printReport()}
              disabled={rows.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-2.5 text-[10.5px] font-black text-slate-800 shadow-sm transition hover:bg-slate-100 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" /> Print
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
        <a href="/fina-bill-list2" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-indigo-500 hover:text-white">Final Bill Query</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-indigo-500 hover:text-white">Patient Due Details</a>
        <a href="/discharge-pateint-reg" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-indigo-500 hover:text-white">Discharge Register</a>
        <a href="/datawise-moneyreceipt" className="rounded-full bg-slate-100 px-2.5 py-1 transition hover:bg-indigo-500 hover:text-white">Datewise Money Receipt</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">
          {rows.length} bills · {filter.executive}
        </span>
      </div>

      {/* ── Charge overview cards ── */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
            <p className="text-[9px] font-black uppercase tracking-wider text-slate-400">{c.label}</p>
            <p className={`text-[15px] font-black tabular-nums ${c.tone}`}>{money(c.value)}</p>
          </div>
        ))}
      </section>

      {/* ── Register ── */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <h2 className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
            <CalendarDays className="h-4 w-4 text-indigo-600" /> Final bill register
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-black text-slate-500">
              {rows.length} bills
            </span>
          </h2>
          <p className="flex items-center gap-1 text-[10px] font-semibold text-slate-400">
            <UserRound className="mr-1 inline h-3 w-3" /> Agent / executive filter applies server-side
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
            <p className="text-[12px] font-bold">Loading final bills…</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-center text-slate-400">
            <span className="text-3xl">🧾</span>
            <p className="text-[13px] font-black text-slate-600">No final bills in this range</p>
            <p className="max-w-md text-[11px] font-semibold">Pick a wider date range or another executive.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1240px] border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-800 text-left text-[9px] font-black uppercase tracking-wider text-white">
                  <th className="w-10 px-2 py-2 text-center">#</th>
                  <th className="px-2 py-2">Bill Info</th>
                  <th className="px-2 py-2">Patient / Doctor</th>
                  <th className="px-2 py-2">Adm Details</th>
                  <th className="px-2 py-2">Agent / Exec</th>
                  <th className="px-2 py-2 text-right">Bed Ch.</th>
                  <th className="px-2 py-2 text-right">Others Ch.</th>
                  <th className="px-2 py-2 text-right">O.T. Ch.</th>
                  <th className="px-2 py-2 text-right">Doctor Ch.</th>
                  <th className="px-2 py-2 text-right">Diag Ch.</th>
                  <th className="px-2 py-2 text-right">Service Ch.</th>
                  <th className="px-2 py-2 text-right">Discount</th>
                  <th className="px-2 py-2 text-right">Adv. Receipt</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.BillNo ?? i} className="border-b border-slate-100 align-top hover:bg-indigo-50/40">
                    <td className="px-2 py-2 text-center font-bold text-slate-400">{i + 1}</td>
                    <td className="px-2 py-2">
                      <button
                        type="button"
                        onClick={() => setDetail(r)}
                        title={`View running charges for ${r.BillNo ?? ''}`}
                        className="text-left font-black text-sky-700 underline-offset-2 transition hover:text-sky-500 hover:underline"
                      >
                        {r.BillNo ?? '-'}
                      </button>
                      <p className="text-[9.5px] font-semibold text-slate-400">{fmtDay(r.BillDate)}</p>
                    </td>
                    <td className="px-2 py-2">
                      <p className="text-[12px] font-black text-slate-800">{r.PatientName ?? '-'}</p>
                      <p className="text-[9.5px] font-semibold text-slate-400">Dr: {r.DoctorName ?? '-'}</p>
                    </td>
                    <td className="px-2 py-2">
                      <p className="font-bold text-slate-700">{r.AdmitionNo ?? '-'}</p>
                      <p className="text-[9.5px] font-semibold text-slate-400">{fmtDay(r.AdmitionDate)}</p>
                    </td>
                    <td className="px-2 py-2">
                      <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-black text-sky-700 ring-1 ring-sky-100">
                        {r.MExecutiveName || 'DIRECT'}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{money(r.BedCharge)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{money(r.OtherCharge)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{money(r.OtCharge)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{money(r.DoctorCharge)}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-sky-700">{money(r.DiagCharge)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{money(r.ServiceCharge)}</td>
                    <td className="px-2 py-2 text-right font-bold tabular-nums text-amber-600">{money(r.Discount)}</td>
                    <td className="px-2 py-2 text-right font-black tabular-nums text-rose-600">{money(r.AdvanceReceipt)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-800 bg-slate-100 text-[11px] font-black">
                  <td className="px-2 py-2 text-center">#</td>
                  <td colSpan={2} className="px-2 py-2">GRAND TOTAL</td>
                  <td className="px-2 py-2 text-[10px] font-bold text-slate-500">Invoices: {rows.length}</td>
                  <td className="px-2 py-2" />
                  <td className="px-2 py-2 text-right tabular-nums">{money(totals.bed)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(totals.others)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(totals.ot)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(totals.doc)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(totals.diag)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{money(totals.serv)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-amber-700">{money(totals.disc)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-rose-700">{money(totals.adv)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* ── Bill detail popup: running-charge breakdown + links ── */}
      {detail ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setDetail(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-slate-900 via-indigo-950 to-violet-900 px-4 py-3 text-white">
              <div className="min-w-0">
                <h3 className="truncate text-[14px] font-black">Bill {detail.BillNo ?? '—'}</h3>
                <p className="truncate text-[10.5px] font-semibold text-indigo-100/80">
                  {detail.PatientName ?? '—'} · {detail.AdmitionNo ?? detail.AdmitionId ?? ''} · {fmtDay(detail.BillDate)}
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
                  ['Gross heads', money((detail.BedCharge ?? 0) + (detail.OtherCharge ?? 0) + (detail.OtCharge ?? 0) + (detail.DoctorCharge ?? 0) + (detail.DiagCharge ?? 0) + (detail.ServiceCharge ?? 0)), 'bg-slate-900 text-white'],
                  ['Discount', money(detail.Discount), 'bg-amber-600 text-white'],
                  ['Advance', money(detail.AdvanceReceipt), 'bg-emerald-600 text-white'],
                  ['Doctor', detail.DoctorName || '—', 'bg-sky-600 text-white'],
                ].map(([l, v, cls]) => (
                  <div key={l as string} className={`rounded-xl px-3 py-2 shadow-sm ${cls}`}>
                    <p className="text-[9px] font-black uppercase tracking-wider opacity-80">{l}</p>
                    <p className="truncate text-[13px] font-black tabular-nums" title={String(v)}>{v}</p>
                  </div>
                ))}
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200">
                <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Running-charge breakup
                </p>
                <table className="w-full border-collapse text-[11.5px]">
                  <tbody>
                    {[
                      ['Bed charges', detail.BedCharge],
                      ['Other charges', detail.OtherCharge],
                      ['O.T. charges', detail.OtCharge],
                      ['Doctor charges', detail.DoctorCharge],
                      ['Diagnostic charges', detail.DiagCharge],
                      ['Service charges', detail.ServiceCharge],
                      ['Discount', detail.Discount],
                      ['Advance receipt', detail.AdvanceReceipt],
                    ].map(([label, amount]) => (
                      <tr key={String(label)} className="border-b border-slate-50 last:border-0">
                        <td className="px-3 py-1.5 font-semibold text-slate-600">{label}</td>
                        <td className="px-3 py-1.5 text-right font-black tabular-nums text-slate-800">{money(amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-indigo-700">Open full record</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {detail.FinalBillId ? (
                    <>
                      <a href={`/fina-bill-copy/${encodeURIComponent(String(detail.FinalBillId))}/view`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700">
                        View bill <ExternalLink className="h-3 w-3" />
                      </a>
                      <a href={`/fina-bill-copy/${encodeURIComponent(String(detail.FinalBillId))}/edit`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700">
                        Edit bill <ExternalLink className="h-3 w-3" />
                      </a>
                    </>
                  ) : null}
                  <a href="/fina-bill-list2" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700">
                    Final bill query <ExternalLink className="h-3 w-3" />
                  </a>
                  <a href="/PatientWiseDueDetails" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-black text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700">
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
