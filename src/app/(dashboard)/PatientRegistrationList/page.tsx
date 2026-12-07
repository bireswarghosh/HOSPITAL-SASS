'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Download, Eye, FileSpreadsheet, FileText, MessageCircle, PencilLine, Plus,
  Printer, Receipt, RefreshCw, Search, Tag, Trash2, Users, Wallet, X, Sparkles, Stethoscope,
  CalendarDays, Building2,
} from 'lucide-react'
import { swalAlert } from '@/lib/swal'

type PatientRow = {
  AdmitionId: string
  AdmitionNo?: string | null
  AdmitionDate?: string | Date | null
  AdmitionTime?: string | null
  PatientName?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  PhoneNo?: string | null
  Add1?: string | null
  Add2?: string | null
  Add3?: string | null
  GurdianName?: string | null
  DepartmentName?: string | null
  Bed?: string | null
  BedRate?: number | null
  DoctorName?: string | null
  MarketingExec?: string | null
  Status?: string | null
  CashLess?: string | null
  CashLessName?: string | null
  BloodGroup?: string | null
}

type Paging = { page: number; limit: number; total: number; totalPages: number }

const SEARCH_TYPES = [
  'name',
  'phone',
  'reg',
  'bed',
  'doctor',
  'marketing',
  'dept',
] as const
const TYPE_LABEL: Record<string, string> = {
  name: 'Name',
  phone: 'Phone',
  reg: 'Reg No',
  bed: 'Bed',
  doctor: 'Doctor',
  marketing: 'Marketing Exec',
  dept: 'Department',
}

function fmtDate(v: unknown): string {
  if (!v) return ''
  try {
    const d = new Date(String(v))
    if (Number.isNaN(d.getTime())) return String(v).slice(0, 10)
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  } catch {
    return String(v).slice(0, 10)
  }
}
function fmtDateRange(v: unknown): string {
  if (!v) return ''
  try {
    const d = new Date(String(v))
    if (Number.isNaN(d.getTime())) return String(v).slice(0, 10)
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  } catch {
    return String(v).slice(0, 10)
  }
}
const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

type FilterParams = { stype: string; q: string; fromDate: string; toDate: string }

const STORAGE_KEY = 'prl:filters:v1'

/** Last-applied filters, remembered across reload / back until replaced. */
function readSavedFilters(): FilterParams | null {
  try {
    if (typeof window === 'undefined') return null
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const p = JSON.parse(raw) as Partial<FilterParams>
    const dateRe = /^\d{4}-\d{2}-\d{2}$/
    return {
      stype: typeof p.stype === 'string' && (SEARCH_TYPES as readonly string[]).includes(p.stype) ? p.stype : 'name',
      q: typeof p.q === 'string' ? p.q : '',
      fromDate: typeof p.fromDate === 'string' && dateRe.test(p.fromDate) ? p.fromDate : todayStr(),
      toDate: typeof p.toDate === 'string' && dateRe.test(p.toDate) ? p.toDate : todayStr(),
    }
  } catch {
    return null
  }
}

function saveFilters(f: FilterParams) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(f))
  } catch {
    // Private mode etc. — filtering still works, just not remembered.
  }
}
function ageLabel(r: PatientRow): string {
  if (r.Age == null) return ''
  return `${r.Age}${r.AgeType === 'M' ? 'M' : r.AgeType === 'D' ? 'D' : 'Y'}`
}
const money = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 0 })

function initialsOf(name: string | null | undefined) {
  const clean = String(name || '').trim()
  if (!clean) return '–'
  const parts = clean.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function PatientRegistrationListPage() {
  const router = useRouter()
  const [rows, setRows] = useState<PatientRow[]>([])
  const [paging, setPaging] = useState<Paging>({ page: 1, limit: 20, total: 0, totalPages: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [stype, setStype] = useState<(typeof SEARCH_TYPES)[number]>('name')
  const [q, setQ] = useState('')
  const [fromDate, setFromDate] = useState(todayStr())
  const [toDate, setToDate] = useState(todayStr())
  const printRef = useRef<HTMLDivElement | null>(null)

  const [barRow, setBarRow] = useState<PatientRow | null>(null)
  const [barLabel, setBarLabel] = useState('')
  const [barCopies, setBarCopies] = useState(3)

  const fetchPage = useCallback(async (page: number, f: FilterParams) => {
    setLoading(true)
    setError('')
    saveFilters(f)
    const qs = new URLSearchParams({ page: String(page), limit: '20' })
    if (f.stype) qs.set('searchType', f.stype)
    if (f.q.trim()) qs.set('search', f.q.trim())
    if (f.fromDate) qs.set('fromDate', f.fromDate)
    if (f.toDate) qs.set('toDate', f.toDate)
    try {
      const res = await fetch(`/api/admissions?${qs.toString()}`).then((r) => r.json())
      if (!res.success) {
        setError(res.message || 'Failed to load admissions')
        return
      }
      setRows(res.data ?? [])
      setPaging({
        page,
        limit: 20,
        total: res.pagination?.total ?? 0,
        totalPages: res.pagination?.totalPages ?? 0,
      })
    } catch {
      setError('Network error while loading admissions')
    } finally {
      setLoading(false)
    }
  }, [])

  const load = useCallback(
    async (page = 1, reset = false) => {
      await fetchPage(reset ? 1 : page, { stype, q, fromDate, toDate })
    },
    [fetchPage, stype, q, fromDate, toDate]
  )

  const prevDates = useRef({ from: fromDate, to: toDate })

  // First paint: restore the remembered filters (if any) instead of blanks.
  useEffect(() => {
    const saved = readSavedFilters()
    if (saved) {
      prevDates.current = { from: saved.fromDate, to: saved.toDate }
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStype(saved.stype as (typeof SEARCH_TYPES)[number])
      setQ(saved.q)
      setFromDate(saved.fromDate)
      setToDate(saved.toDate)
      const t = setTimeout(() => fetchPage(1, saved), 0)
      return () => clearTimeout(t)
    }
    const t = setTimeout(
      () => fetchPage(1, { stype: 'name', q: '', fromDate: todayStr(), toDate: todayStr() }),
      0
    )
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Auto-show results the moment a date is picked (mount is covered above).
  useEffect(() => {
    if (prevDates.current.from === fromDate && prevDates.current.to === toDate) return
    prevDates.current = { from: fromDate, to: toDate }
    const t = setTimeout(() => load(1, true), 0)
    return () => clearTimeout(t)
  }, [fromDate, toDate, load])

  const clearAll = () => {
    setQ('')
    setStype('name')
    setFromDate(todayStr())
    setToDate(todayStr())
    setTimeout(() => load(1, true), 0)
  }

  /* ---- exports (PDF/Word/Excel/CSV) ---- */
  const csvExport = () => {
    const head = ['Admission No', 'Date', 'Patient Name', 'Age/Sex', 'Phone', 'Address', 'Department', 'Bed', 'Doctor', 'Marketing Exec', 'Status', 'Bed Rate']
    const lines = rows.map((r) =>
      [
        r.AdmitionNo ?? r.AdmitionId, fmtDate(r.AdmitionDate), r.PatientName ?? '',
        `${ageLabel(r)} / ${r.Sex ?? ''}`, r.PhoneNo ?? '', [r.Add1, r.Add2, r.Add3].filter(Boolean).join(' '),
        r.DepartmentName ?? '', r.Bed ?? '', r.DoctorName ?? '', r.MarketingExec ?? '',
        r.Status === 'O' ? 'Open' : r.Status === 'C' ? 'Closed' : '', r.BedRate != null ? String(r.BedRate) : '',
      ]
        .map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`)
        .join(',')
    )
    const blob = new Blob([`${head.join(',')}\n${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `PatientRegistrationList_${fromDate || 'all'}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const excelExport = () => {
    const head = ['Admission No', 'Date', 'Patient Name', 'Age/Sex', 'Phone', 'Address', 'Department', 'Bed', 'Doctor', 'Marketing Exec', 'Status', 'Bed Rate']
    const rowsHtml = rows
      .map(
        (r) =>
          `<tr><td>${r.AdmitionNo ?? r.AdmitionId}</td><td>${fmtDate(r.AdmitionDate)}</td><td>${r.PatientName ?? ''}</td>` +
          `<td>${ageLabel(r)} / ${r.Sex ?? ''}</td><td>${r.PhoneNo ?? ''}</td><td>${[r.Add1, r.Add2, r.Add3].filter(Boolean).join(' ')}</td>` +
          `<td>${r.DepartmentName ?? ''}</td><td>${r.Bed ?? ''}</td><td>${r.DoctorName ?? ''}</td><td>${r.MarketingExec ?? ''}</td>` +
          `<td>${r.Status === 'O' ? 'Open' : r.Status === 'C' ? 'Closed' : ''}</td><td>${r.BedRate != null ? r.BedRate : ''}</td></tr>`
      )
      .join('')
    const html = `<html><head><meta charset="utf-8"><title>Indoor Admission List</title></head><body>` +
      `<h3>Indoor Admission List</h3><table border="1"><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rowsHtml}</table></body></html>`
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `PatientRegistrationList_${fromDate || 'all'}.xls`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const wordExport = () => {
    const html = `<html xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Indoor Admission List</title></head><body>` +
      `<h3>Indoor Admission List</h3><table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;font-family:Arial;font-size:12px">` +
      `<tr>${['Admission No', 'Date', 'Patient Name', 'Age/Sex', 'Phone', 'Address', 'Department', 'Bed', 'Doctor', 'Marketing Exec', 'Status', 'Bed Rate'].map((h) => `<th style="background:#f1f5ff;border:1px solid #999">${h}</th>`).join('')}</tr>` +
      rows
        .map(
          (r) =>
            `<tr><td>${r.AdmitionNo ?? r.AdmitionId}</td><td>${fmtDate(r.AdmitionDate)}</td><td>${r.PatientName ?? ''}</td>` +
            `<td>${ageLabel(r)} / ${r.Sex ?? ''}</td><td>${r.PhoneNo ?? ''}</td><td>${[r.Add1, r.Add2, r.Add3].filter(Boolean).join(' ')}</td>` +
            `<td>${r.DepartmentName ?? ''}</td><td>${r.Bed ?? ''}</td><td>${r.DoctorName ?? ''}</td><td>${r.MarketingExec ?? ''}</td>` +
            `<td>${r.Status === 'O' ? 'Open' : r.Status === 'C' ? 'Closed' : ''}</td><td>${r.BedRate != null ? r.BedRate : ''}</td></tr>`
        )
        .join('') +
      `</table></body></html>`
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8;' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `PatientRegistrationList_${fromDate || 'all'}.doc`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const pdfExport = () => {
    const dateRange = fromDate && toDate ? `${fmtDateRange(fromDate)} to ${fmtDateRange(toDate)}` : 'All Records'
    const win = window.open('', '', 'width=1600,height=1000')
    if (!win) {
      swalAlert('Please allow popups to print the document.')
      return
    }
    const maleCount = rows.filter((a) => a.Sex === 'M').length
    const femaleCount = rows.filter((a) => a.Sex === 'F').length
    const activeCount = rows.filter((a) => a.Status === 'O').length
    const insuredCount = rows.filter((a) => a.CashLess === 'Y').length
    win.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Indoor Admission Report - Lords Health Care</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Arial', sans-serif; font-size: 11px; color: #333; background: #fff; }
          .header { text-align: center; border-bottom: 3px solid #1a73e8; padding: 20px 0; margin-bottom: 15px; }
          .header h1 { color: #1a73e8; font-size: 24px; font-weight: bold; margin-bottom: 5px; }
          .header h2 { color: #666; font-size: 16px; margin-bottom: 3px; }
          .header p { color: #888; font-size: 12px; }
          .report-info { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; padding: 10px; background: #f8f9ff; border-radius: 5px; }
          .report-info .left { font-weight: bold; color: #1a73e8; }
          .report-info .right { font-size: 10px; color: #666; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          th { background: linear-gradient(135deg, #1a73e8, #0d47a1); color: #fff; padding: 10px 6px; text-align: left; font-weight: bold; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid #0d47a1; }
          td { padding: 8px 6px; border: 1px solid #ddd; font-size: 10px; vertical-align: top; }
          tr:nth-child(even) { background: #f9f9ff; }
          tr:hover { background: #e3f2fd; }
          .reg-no { font-weight: bold; color: #1a73e8; }
          .patient-name { font-weight: bold; color: #1a237e; }
          .status-active { background: #e8f5e9; color: #2e7d32; padding: 2px 6px; border-radius: 8px; font-weight: bold; }
          .status-closed { background: #fce4ec; color: #c62828; padding: 2px 6px; border-radius: 8px; font-weight: bold; }
          .insurance-yes { background: #fff3e0; color: #e65100; padding: 2px 6px; border-radius: 6px; font-weight: bold; }
          .footer { margin-top: 20px; text-align: center; font-size: 10px; color: #666; border-top: 1px solid #ddd; padding-top: 10px; }
          .summary { background: #f0f4ff; padding: 10px; border-radius: 5px; margin-bottom: 15px; }
          .summary-item { display: inline-block; margin-right: 20px; font-weight: bold; }
          @page { size: landscape; margin: 15mm; }
          @media print { body { margin: 0; } }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>🏥 LORDS HEALTH CARE</h1>
          <h2>Indoor Admission Report</h2>
          <p>A Unit of MJJ Enterprises Pvt. Ltd.</p>
        </div>

        <div class="report-info">
          <div class="left">📊 Report Period: ${dateRange}</div>
          <div class="right">
            Generated: ${new Date().toLocaleString('en-IN')} | Total Records: ${rows.length}
          </div>
        </div>

        <div class="summary">
          <div class="summary-item">📋 Total Patients: ${rows.length}</div>
          <div class="summary-item">👨 Male: ${maleCount}</div>
          <div class="summary-item">👩 Female: ${femaleCount}</div>
          <div class="summary-item">🏥 Active: ${activeCount}</div>
          <div class="summary-item">💳 Insured: ${insuredCount}</div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:8%">Admission No</th>
              <th style="width:7%">Date</th>
              <th style="width:12%">Patient Name</th>
              <th style="width:6%">Age/Sex</th>
              <th style="width:8%">Phone</th>
              <th style="width:12%">Address</th>
              <th style="width:10%">Department</th>
              <th style="width:6%">Bed</th>
              <th style="width:10%">Doctor</th>
              <th style="width:8%">Marketing Exec</th>
              <th style="width:7%">Insurance</th>
              <th style="width:6%">Status</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (a) => `
              <tr>
                <td><span class="reg-no">${a.AdmitionNo ?? a.AdmitionId ?? '-'}</span></td>
                <td>${fmtDateRange(a.AdmitionDate)}<br><small style="color:#888">${a.AdmitionTime || ''}</small></td>
                <td><span class="patient-name">${a.PatientName || '-'}</span></td>
                <td>${ageLabel(a)}/${a.Sex === 'M' ? '♂' : a.Sex === 'F' ? '♀' : (a.Sex || '')}</td>
                <td>${a.PhoneNo || '-'}</td>
                <td>${[a.Add1, a.Add2, a.Add3].filter(Boolean).join(', ') || '-'}</td>
                <td>${a.DepartmentName ?? '-'}</td>
                <td>${a.Bed || '-'}</td>
                <td>${a.DoctorName || '-'}</td>
                <td>${a.MarketingExec || '-'}</td>
                <td>${a.CashLess === 'Y' ? `<span class="insurance-yes">${a.CashLessName || 'Yes'}</span>` : '—'}</td>
                <td>${a.Status === 'O' ? `<span class="status-active">Open</span>` : a.Status === 'C' ? `<span class="status-closed">Closed</span>` : '—'}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>

        <div class="footer">
          <p><strong>Lords Health Care</strong> | Indoor Admission Report | Page 1 of 1</p>
          <p>This is a computer-generated report. For any queries, contact the administration.</p>
        </div>
      </body>
      </html>
    `)
    win.document.close()
    win.focus()
    setTimeout(() => {
      win.print()
      win.close()
    }, 800)
  }

  const openLabel = (r: PatientRow) => {
    setBarRow(r)
    setBarLabel(r.AdmitionNo ?? r.AdmitionId)
    setBarCopies(3)
  }

  /** Prints the 60mm × 30.6mm barcode sticker, `barCopies` copies per sheet. */
  const printSticker = async () => {
    if (!barRow) return
    const settings = await fetch('/api/hospital-settings')
      .then((r) => r.json().catch(() => null))
      .then((j) => (j?.success ? (j.data ?? {}) : {}))
      .catch(() => ({}))
    const hospitalName = String(settings.hospitalName || 'LORDS HEALTH CARE')
    const patientId = barRow.AdmitionNo ?? barRow.AdmitionId
    const patientName = barRow.PatientName ?? ''
    const doctorName = barRow.DoctorName ? `Dr. ${barRow.DoctorName}` : ''
    const admDate = fmtDate(barRow.AdmitionDate)
    const gen = barRow.Sex === 'M' ? 'Male' : barRow.Sex === 'F' ? 'Female' : (barRow.Sex ?? '')
    const bg = barRow.BloodGroup ?? ''
    const bar = barcodeSvgMarkup(barLabel || patientId)
    const one = `
      <div class="sticker">
        <div class="hospital">${escapeHtml(hospitalName)}</div>
        ${bar}
        <div class="row"><span class="k">Patient ID</span><span class="v bold">${escapeHtml(patientId)}</span></div>
        <div class="row"><span class="k">Patient</span><span class="v">${escapeHtml(patientName)}</span></div>
        <div class="row"><span class="k">Doctor</span><span class="v">${escapeHtml(doctorName)}</span></div>
        <div class="row"><span class="k">Date of Adm.</span><span class="v">${escapeHtml(admDate)}</span></div>
        <div class="row"><span class="k">Gen</span><span class="v">${escapeHtml(gen)}</span><span class="k"> / BG</span><span class="v">${escapeHtml(bg)}</span></div>
      </div>`
    const copies = Math.max(1, Math.min(50, Math.floor(barCopies) || 1))
    const win = window.open('', '', 'width=900,height=700')
    if (!win) {
      swalAlert('Please allow popups to print the sticker.')
      return
    }
    win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Barcode Label</title>
      <style>
        @page { size: 60mm 30.6mm; margin: 0; }
        * { box-sizing: border-box; }
        body { margin: 0; font-family: Arial, sans-serif; }
        .sticker { width: 60mm; height: 30.6mm; padding: 1mm 1.5mm; overflow: hidden; page-break-after: always; display: flex; flex-direction: column; justify-content: flex-start; }
        .sticker:last-child { page-break-after: auto; }
        .hospital { font-size: 8pt; font-weight: 800; text-align: center; line-height: 1; margin-bottom: .4mm; white-space: nowrap; overflow: hidden; }
        .barcode { text-align: center; line-height: 0; margin-bottom: .3mm; }
        .barcode svg { width: 100%; height: 8mm; }
        .row { font-size: 6.2pt; line-height: 1.12; display: flex; gap: 1mm; white-space: nowrap; overflow: hidden; }
        .k { color: #333; }
        .v { color: #000; overflow: hidden; text-overflow: ellipsis; }
        .bold { font-weight: 800; }
      </style></head><body>${Array.from({ length: copies }, () => one).join('')}
      <script>setTimeout(function(){ window.print(); setTimeout(function(){ window.close(); }, 200); }, 250);</script>
      </body></html>`)
    win.document.close()
    win.focus()
  }

  const whatsApp = async (r: PatientRow) => {
    let phone = String(r.PhoneNo ?? '').replace(/\D/g, '')
    if (!phone) {
      swalAlert('No phone number for this patient.')
      return
    }
    if (phone.length === 10) phone = '91' + phone

    const patientName = r.PatientName || 'Patient'
    try {
      const j = await fetch('/api/whatsapp-settings/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactNo: phone,
          messageType: 'template',
          templateName: 'emergency_contact_notification',
          templateComponents: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: patientName },
                { type: 'text', text: patientName },
                { type: 'text', text: '8272904444' },
              ],
            },
          ],
          recipientRole: 'patient',
          recipientName: patientName,
        }),
      }).then((res) => res.json())
      if (!j.success) throw new Error(j.message || 'Failed to send WhatsApp')
      swalAlert(`WhatsApp sent to ${patientName}.`)
    } catch (e) {
      swalAlert(`WhatsApp send failed: ${e instanceof Error ? e.message : 'unknown error'}`)
    }
  }

  /** Mirrors the legacy delete: admission + its bed and charge rows. */
  const deleteRow = async (r: PatientRow) => {
    const ok = window.confirm(
      `Delete the admission for ${r.PatientName ?? r.AdmitionId}? This removes its bed and charge records.`
    )
    if (!ok) return
    try {
      const j = await fetch(`/api/admissions/${encodeURIComponent(r.AdmitionId)}`, {
        method: 'DELETE',
      }).then((res) => res.json())
      if (!j.success) throw new Error(j.message || 'Delete failed')
      await load(paging.page, true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the admission')
    }
  }

  return (
    <div className="space-y-5">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-sky-500/40" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-blue-600/50" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-cyan-400/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-500 to-cyan-400 shadow-lg shadow-sky-500/40">
                <Stethoscope className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-sky-300 ring-4 ring-[#070a16]">
                <Sparkles className="h-2.5 w-2.5 text-sky-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-sky-300">
                Indoor registry
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Indoor Admission{' '}
                <span className="bg-gradient-to-r from-sky-300 via-blue-300 to-cyan-300 bg-clip-text text-transparent">
                  List
                </span>
              </h1>
              <p className="mt-1 text-[13px] text-slate-300 tabular-nums">
                {loading ? 'Syncing…' : `${paging.total.toLocaleString('en-IN')} admitted patients`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => router.push('/PatientRegistrationDetail')}
              title="New indoor admission"
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-xs font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={3} /> New Patient
            </button>
            {[
              { label: 'Print PDF', icon: Printer, fn: pdfExport, cls: 'border-white/15 bg-white/[0.07] text-slate-200 hover:bg-white/15 hover:text-white', title: 'Print PDF' },
              { label: 'Word', icon: FileText, fn: wordExport, cls: 'border-white/15 bg-white/[0.07] text-slate-200 hover:bg-white/15 hover:text-white', title: 'Export Word' },
              { label: 'Excel', icon: FileSpreadsheet, fn: excelExport, cls: 'border-emerald-400/30 bg-emerald-400/15 text-emerald-200 hover:bg-emerald-400/25', title: 'Export Excel' },
              { label: 'CSV', icon: Download, fn: csvExport, cls: 'border-teal-400/30 bg-teal-400/15 text-teal-200 hover:bg-teal-400/25', title: 'Export CSV' },
            ].map((b) => {
              const Icon = b.icon
              return (
                <button
                  key={b.label}
                  type="button"
                  onClick={b.fn}
                  title={b.title}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-2xl border px-3.5 text-xs font-black backdrop-blur transition-all active:scale-[0.98] ${b.cls}`}
                >
                  <Icon className="h-3.5 w-3.5" /> {b.label}
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => load(paging.page, true)}
              title="Refresh"
              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.07] text-slate-200 backdrop-blur transition-all hover:bg-white/15 hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => router.push('/AgentWiseSaleReport')}
              title="Agent / Executive Report"
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 text-xs font-black text-white shadow-lg shadow-indigo-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Users className="h-3.5 w-3.5" /> Agent Report
            </button>
            <button
              type="button"
              onClick={() => router.push('/PatientWiseDueDetails')}
              title="Due Details (NH & Pharmacy)"
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-700 px-4 text-xs font-black text-white shadow-lg shadow-rose-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Wallet className="h-3.5 w-3.5" /> Due Details
            </button>
            <button
              type="button"
              onClick={() => router.push('/NurseStation')}
              title="Nurse Station"
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-500 px-4 text-xs font-black text-white shadow-lg shadow-sky-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Building2 className="h-3.5 w-3.5" /> Nurse Station
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rise-in flex items-center gap-3 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm">
          <span className="flex-1">{error}</span>
          <button onClick={() => setError('')} className="shrink-0 rounded-lg px-2 py-1 text-xs font-black text-red-500 hover:bg-red-100">
            Dismiss
          </button>
        </div>
      )}

      {/* ── Filters ── */}
      <div className="rounded-3xl border border-white bg-white p-4 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)] sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200 bg-slate-50/60 p-1">
            {SEARCH_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setStype(t)}
                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-black transition-all ${
                  stype === t
                    ? 'bg-slate-900 text-white shadow-md'
                    : 'text-slate-500 hover:bg-white hover:text-slate-800 hover:shadow-sm'
                }`}
              >
                {TYPE_LABEL[t]}
              </button>
            ))}
          </div>
          <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              placeholder={`Search by ${TYPE_LABEL[stype].toLowerCase()}…`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load(1, true)}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-8 text-[13px] font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
            />
            {q && (
              <button
                onClick={() => setQ('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-0.5 text-slate-400 hover:text-red-500"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => load(1, true)}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-black text-white shadow-md transition-all hover:bg-gradient-to-r hover:from-sky-600 hover:to-cyan-500 active:scale-[0.97]"
          >
            <Search className="h-3.5 w-3.5" /> Search
          </button>
          <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 shadow-sm">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-700 outline-none"
            />
            <span className="text-slate-300">→</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-700 outline-none"
            />
          </div>
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-rose-500 to-red-500 px-4 py-2.5 text-xs font-black text-white shadow-md shadow-red-500/25 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        </div>
      </div>

      {/* ── Table ── */}
      <div ref={printRef} className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="scroll-sky max-h-[560px] overflow-auto">
          <table className="w-full min-w-[1500px] border-collapse text-[12px]">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gradient-to-r from-sky-950 via-blue-900 to-sky-950 text-left text-[10px] font-black uppercase tracking-[0.12em] text-white shadow-[0_2px_0_0_rgba(56,189,248,0.55)]">
                <th className="px-3 py-3.5">Actions</th>
                <th className="px-3 py-3.5">Admission No</th>
                <th className="px-3 py-3.5">Date</th>
                <th className="px-3 py-3.5">Patient Name</th>
                <th className="px-3 py-3.5">Age/Sex</th>
                <th className="px-3 py-3.5">Phone</th>
                <th className="px-3 py-3.5">Address</th>
                <th className="px-3 py-3.5">Department</th>
                <th className="px-3 py-3.5">Bed</th>
                <th className="px-3 py-3.5">Doctor</th>
                <th className="px-3 py-3.5">Marketing Exec</th>
                <th className="px-3 py-3.5">Insurance</th>
                <th className="px-3 py-3.5">Status</th>
                <th className="px-3 py-3.5">Bed Rate</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [0, 1, 2, 3].map((i) => (
                  <tr key={i} className="border-b border-slate-50 last:border-0">
                    <td className="px-3 py-3"><div className="flex animate-pulse gap-1">{[0, 1, 2, 3].map((j) => <div key={j} className="h-7 w-9 rounded-lg bg-slate-100" />)}</div></td>
                    <td className="px-3 py-3"><div className="h-5 w-20 animate-pulse rounded-md bg-slate-100" /></td>
                    <td className="px-3 py-3"><div className="h-3.5 w-16 animate-pulse rounded bg-slate-100" /></td>
                    <td className="px-3 py-3">
                      <div className="flex animate-pulse items-center gap-2">
                        <div className="h-8 w-8 rounded-xl bg-slate-200" />
                        <div className="h-3.5 w-28 rounded bg-slate-200" />
                      </div>
                    </td>
                    <td className="px-3 py-3" colSpan={10}><div className="h-3.5 w-full animate-pulse rounded bg-slate-50" /></td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="px-4 py-16 text-center">
                    <Users className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-bold text-slate-600">No patients found for the current filter.</p>
                    <p className="mt-0.5 text-xs text-slate-400">Widen the date range or clear the search.</p>
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr
                    key={r.AdmitionId}
                    className={`group border-b border-slate-50 transition-colors last:border-0 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-sky-50/60`}
                  >
                    <td className="whitespace-nowrap px-2 py-2">
                      <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                        <button type="button" onClick={() => router.push(`/PatientRegistrationDetail?admissionId=${encodeURIComponent(r.AdmitionId)}&mode=view`)} title="View" className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-cyan-500 hover:text-white hover:shadow-md hover:shadow-cyan-500/30">
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => router.push(`/PatientRegistrationDetail?admissionId=${encodeURIComponent(r.AdmitionId)}&mode=edit`)} title="Edit" className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-orange-500 hover:text-white hover:shadow-md hover:shadow-orange-500/30">
                          <PencilLine className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => router.push('/sampleReceipts')} title="MR (Medical Records)" className="rounded-lg px-1.5 py-1.5 text-[10px] font-black text-slate-400 transition-all hover:bg-emerald-500 hover:text-white hover:shadow-md hover:shadow-emerald-500/30">
                          MR
                        </button>
                        <button type="button" onClick={() => router.push(`/initialFormData?admId=${encodeURIComponent(r.AdmitionId)}`)} title="Receipt" className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-violet-500 hover:text-white hover:shadow-md hover:shadow-violet-500/30">
                          <Receipt className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => whatsApp(r)} title="Send WhatsApp" className="rounded-lg p-1.5 text-emerald-500 transition-all hover:bg-emerald-500 hover:text-white hover:shadow-md hover:shadow-emerald-500/30">
                          <MessageCircle className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => openLabel(r)} title="Print Barcode Sticker" className="rounded-lg p-1.5 text-slate-400 transition-all hover:bg-slate-600 hover:text-white hover:shadow-md">
                          <Tag className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => deleteRow(r)} title="Delete admission" className="rounded-lg p-1.5 text-rose-400 transition-all hover:bg-rose-500 hover:text-white hover:shadow-md hover:shadow-rose-500/30">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className="inline-block rounded-lg bg-sky-100 px-2 py-0.5 font-mono text-[11px] font-black text-sky-700">
                        {r.AdmitionNo ?? r.AdmitionId}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-semibold text-slate-600 tabular-nums">
                      {fmtDate(r.AdmitionDate)}
                      <span className="block text-[10px] font-medium text-slate-400">{r.AdmitionTime}</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-[10px] font-black text-white shadow-md shadow-sky-500/25">
                          {initialsOf(r.PatientName)}
                        </span>
                        <span className="truncate font-bold text-slate-900">{r.PatientName ?? '—'}</span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black tabular-nums text-slate-600 ring-1 ring-slate-200">
                        {ageLabel(r)} / {r.Sex === 'F' ? 'F' : r.Sex === 'M' ? 'M' : (r.Sex ?? '—')}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-[12px] font-semibold tabular-nums text-slate-600">{r.PhoneNo ?? '—'}</td>
                    <td className="max-w-[140px] truncate px-3 py-2 text-[11px] font-medium leading-snug text-slate-500" title={[r.Add1, r.Add2, r.Add3].filter(Boolean).join(', ')}>
                      {[r.Add1, r.Add2, r.Add3].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="px-3 py-2 text-[11px] font-bold text-teal-700">
                      {r.DepartmentName ?? '—'}
                    </td>
                    <td className="px-3 py-2">
                      {r.Bed ? (
                        <span className="inline-block rounded-lg bg-violet-100 px-2 py-0.5 font-mono text-[11px] font-black text-violet-700">
                          {r.Bed}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="max-w-[120px] truncate px-3 py-2 text-[11px] font-semibold text-slate-700" title={r.DoctorName ?? ''}>
                      {r.DoctorName ? `DR. ${r.DoctorName.toUpperCase()}` : '—'}
                    </td>
                    <td className="px-3 py-2">
                      {r.MarketingExec ? (
                        <span className="inline-block rounded-lg bg-fuchsia-100 px-2 py-0.5 text-[11px] font-bold text-fuchsia-700">
                          {r.MarketingExec}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {r.CashLess === 'Y' ? (
                        <span className="inline-block rounded-lg bg-orange-100 px-2 py-0.5 text-[10px] font-black text-orange-700">
                          {r.CashLessName ?? 'Yes'}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {r.Status === 'O' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 py-1 text-[10px] font-black text-white shadow-md shadow-emerald-500/25">
                          <span className="h-1 w-1 rounded-full bg-white" />
                          Open
                        </span>
                      ) : r.Status === 'C' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-rose-500 to-red-500 px-2.5 py-1 text-[10px] font-black text-white shadow-md shadow-rose-500/25">
                          <span className="h-1 w-1 rounded-full bg-white" />
                          Closed
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-300">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-black tabular-nums text-slate-800">
                      {r.BedRate != null ? `₹${money(Number(r.BedRate))}` : '₹0'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* ================= pagination ================= */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-500">
            <CalendarDays className="h-3.5 w-3.5 text-sky-500" />
            <span>
              <strong className="font-black tabular-nums text-slate-800">{paging.total.toLocaleString('en-IN')}</strong>
              {' '}patients · {fmtDateRange(fromDate || new Date())} → {fmtDateRange(toDate || new Date())}
              {' '}· page <strong className="font-black tabular-nums text-slate-800">{paging.page}</strong>/{Math.max(paging.totalPages, 1)}
            </span>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={paging.page <= 1}
              onClick={() => load(paging.page - 1)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-[12px] font-black text-slate-600 shadow-sm transition-all hover:border-sky-300 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ← Previous
            </button>
            <button
              type="button"
              disabled={paging.page >= paging.totalPages}
              onClick={() => load(paging.page + 1)}
              className="rounded-xl bg-slate-900 px-4 py-2 text-[12px] font-black text-white shadow-md transition-all hover:bg-gradient-to-r hover:from-sky-600 hover:to-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next →
            </button>
          </div>
        </div>
      </div>

      {/* ================= Barcode sticker modal ================= */}
      {barRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" onClick={() => setBarRow(null)}>
          <div className="rise-in w-full max-w-[470px] overflow-hidden rounded-3xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-800 to-slate-700 px-5 py-4 text-white">
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
                    <Tag className="h-5 w-5" />
                  </span>
                  <div>
                    <h5 className="text-base font-black tracking-tight">Barcode Sticker</h5>
                    <p className="truncate text-[11px] text-slate-300">{barRow.PatientName} · {barRow.AdmitionNo ?? barRow.AdmitionId}</p>
                  </div>
                </div>
                <button type="button" onClick={() => setBarRow(null)} aria-label="Close" className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="p-5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                <p className="mb-2 text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Live preview · 60mm × 30.6mm</p>
                <div id="barcode-sticker" className="w-[60mm] max-w-full rounded-md border border-slate-900 bg-white p-[1.5mm]">
                  <p className="truncate text-center text-[9px] font-black leading-none tracking-wide">LORDS HEALTH CARE</p>
                  <BarcodeSvg value={barLabel || barRow.AdmitionNo || barRow.AdmitionId} />
                  <div className="space-y-[1px] text-[9px] leading-tight">
                    <div className="flex justify-between gap-1">
                      <span className="text-slate-500">Patient ID</span>
                      <span className="truncate font-mono font-black">{barLabel || barRow.AdmitionNo || barRow.AdmitionId}</span>
                    </div>
                    <div className="flex justify-between gap-1">
                      <span className="text-slate-500">Patient</span>
                      <span className="truncate font-bold">{barRow.PatientName}</span>
                    </div>
                    <div className="flex justify-between gap-1">
                      <span className="text-slate-500">Doctor</span>
                      <span className="truncate font-semibold">{barRow.DoctorName ? `Dr. ${barRow.DoctorName}` : '—'}</span>
                    </div>
                    <div className="flex justify-between gap-1">
                      <span className="text-slate-500">Adm. Date</span>
                      <span className="font-semibold">{fmtDate(barRow.AdmitionDate)}</span>
                    </div>
                    <div className="flex justify-between gap-1">
                      <span className="text-slate-500">Gen</span>
                      <span className="font-semibold">{barRow.Sex === 'M' ? 'Male' : barRow.Sex === 'F' ? 'Female' : (barRow.Sex ?? '—')}</span>
                      <span className="text-slate-500">BG</span>
                      <span className="font-semibold">{barRow.BloodGroup ?? '—'}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-[1fr_90px] gap-3">
                <div>
                  <label className="mb-1.5 block text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Barcode value</label>
                  <input
                    value={barLabel}
                    onChange={(e) => setBarLabel(e.target.value)}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 font-mono text-[13px] font-bold shadow-sm outline-none transition-all focus:border-slate-400 focus:bg-white focus:ring-4 focus:ring-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Copies</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={barCopies}
                    onChange={(e) => setBarCopies(Number(e.target.value) || 1)}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-center font-mono text-[13px] font-bold shadow-sm outline-none transition-all focus:border-slate-400 focus:bg-white focus:ring-4 focus:ring-slate-100"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setBarRow(null)}
                className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-[13px] font-bold text-slate-600 transition-all hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={printSticker}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-slate-900 px-5 py-2.5 text-[13px] font-black text-white shadow-lg transition-all hover:bg-gradient-to-r hover:from-slate-700 hover:to-slate-900 active:scale-[0.98]"
              >
                <Printer className="h-4 w-4" /> Print Sticker
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  )
}

function barcodeBars(value: string) {
  const src = value || 'N/A'
  let h = 0
  for (const ch of src) h = (h * 31 + ch.charCodeAt(0)) % 9973
  const bars: { x: number; w: number }[] = []
  let x = 0
  for (let i = 0; i < src.length; i++) {
    const v = (src.charCodeAt(i) * 7 + h + i * 13) % 9973
    const w = 1 + (v % 2)
    bars.push({ x, w })
    x += w + 1
  }
  return { src, bars, width: Math.min(380, x + 10) }
}

function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function barcodeSvgMarkup(value: string) {
  const { src, bars, width } = barcodeBars(value)
  const rects = bars.map((b) => `<rect x="${b.x + 5}" y="2" width="${b.w}" height="28" fill="#000" />`).join('')
  return `<div class="barcode"><svg width="100%" viewBox="0 0 ${width} 42" preserveAspectRatio="xMidYMid meet">${rects}<text x="50%" y="39" text-anchor="middle" font-size="9" font-weight="600" fill="#000" font-family="monospace">${escapeHtml(src)}</text></svg></div>`
}

/** Thin, wide, borderless barcode (Code-128 style) for the sticker label. */
function BarcodeSvg({ value }: { value: string }) {
  const { src, bars, width } = barcodeBars(value)
  return (
    <svg width="100%" viewBox={`0 0 ${width} 42`} preserveAspectRatio="xMidYMid meet" aria-label={`Barcode ${value}`}>
      {bars.map((b, i) => (
        <rect key={i} x={b.x + 5} y={2} width={b.w} height={28} fill="#000" />
      ))}
      <text x="50%" y="39" textAnchor="middle" fontSize="9" fontWeight="600" fill="#000" fontFamily="monospace">
        {src}
      </text>
    </svg>
  )
}
