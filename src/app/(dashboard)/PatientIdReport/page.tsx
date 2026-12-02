'use client'

/**
 * Ported from legacy `templates/DiagnosisMaster/report/PatientIdReport.jsx`
 * (route `/PatientIdReport`, permission `diagReport_patientId`).
 *
 * Legacy shape kept: a date-range filter, All/Selective selection options, a
 * scrollable checkbox list of patients (only cases that have test lines), and
 * a Print action that renders the same patient-wise lab report - outer table
 * (Sl No, Patient ID, Name, Age, Sex, Date) with a nested tests table and a
 * totals row per patient.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy re-fetched on *every* date keystroke (both dates sat in the
 *    `useAxiosFetch` dependency array), so typing a range fired requests for
 *    half-chosen dates. Here the range is typed but only applied when Load is
 *    pressed, and the page loads the most recent cases on mount.
 * 2. Legacy's print window pulled Bootstrap from a CDN, so the report lost all
 *    styling offline. The print document below is fully inline-styled (same
 *    pink header / totals shading as legacy) with no external requests.
 * 3. Legacy read the hospital name from `localStorage`; here it comes from
 *    `/api/hospital-settings` with the same fallback name.
 * 4. Data comes from the tenant-scoped `/api/case-dtl-01/cases-with-tests`
 *    instead of the unscoped legacy endpoint, so one hospital can never list
 *    another's patients.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  Download,
  Eye,
  FlaskConical,
  Inbox,
  ListChecks,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import type { CaseWithTests } from '@/app/api/case-dtl-01/cases-with-tests/route'
import {
  generatePatientLabPDF,
  isReportReady,
} from '@/components/patient-id-report/patient-id-report-pdf'

type ApiResponse = {
  success: boolean
  message?: string
  data?: CaseWithTests[]
  pagination?: { page: number; limit: number; total: number; totalPages: number }
}

const DEFAULT_HOSPITAL_NAME = 'LORDS HEALTH CARE (NURSING HOME)'

function todayApi(): string {
  return new Date().toISOString().split('T')[0]
}

function formatCaseDate(value: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? String(value).slice(0, 10) : d.toLocaleDateString('en-IN')
}

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg,#3b82f6,#1d4ed8)',
  'linear-gradient(135deg,#10b981,#047857)',
  'linear-gradient(135deg,#8b5cf6,#5b21b6)',
  'linear-gradient(135deg,#f59e0b,#b45309)',
  'linear-gradient(135deg,#ec4899,#be185d)',
  'linear-gradient(135deg,#0ea5e9,#0369a1)',
]

function initialsOf(name: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function avatarGradient(name: string | null): string {
  const s = (name ?? '?').toUpperCase()
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997
  return AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length]
}

function cell(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '-'
  return String(value)
}

/** casedtl01."CancelTast" flag: '1'/'Y' = cancelled, '2' = pending, else reported. */
function testStatus(cancel: string | null | undefined): { label: string; pill: string } {
  const v = (cancel ?? '').trim().toUpperCase()
  if (v === '1' || v === 'Y') return { label: 'Cancelled', pill: 'bg-red-50 text-red-700' }
  if (v === '2') return { label: 'Pending', pill: 'bg-amber-50 text-amber-700' }
  return { label: 'Reported', pill: 'bg-emerald-50 text-emerald-700' }
}

function fmtMoney(value: number | string | null | undefined): string {
  const n = typeof value === 'string' ? parseFloat(value) : (value ?? 0)
  if (Number.isNaN(n)) return '—'
  return '₹' + Math.round(n).toLocaleString('en-IN')
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export default function PatientIdReportPage() {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState(() => todayApi())
  const [selectionFilter, setSelectionFilter] = useState<'all' | 'selective'>('selective')
  const [patients, setPatients] = useState<CaseWithTests[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [printing, setPrinting] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [activePreset, setActivePreset] = useState<string | null>(null)
  const [detailCase, setDetailCase] = useState<CaseWithTests | null>(null)

  const load = useCallback(async (fromDate: string, toDate: string) => {
    if (fromDate && toDate && fromDate > toDate) {
      setError('Date From cannot be after Date To')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams({
        PatientName: '',
        startDate: fromDate,
        endDate: toDate,
        page: '1',
        limit: '500',
      })
      const res = await fetch(`/api/case-dtl-01/cases-with-tests?${qs}`)
      const json = (await res.json()) as ApiResponse
      if (!res.ok || !json.success) throw new Error(json.message || 'Request failed')
      const rows = json.data ?? []
      setPatients(rows)
      setSelected((prev) => prev.filter((id) => rows.some((r) => r.CaseId === id)))
    } catch (e) {
      console.error('Error fetching patient id report:', e)
      setPatients([])
      setError('Error fetching data from server')
    } finally {
      setLoading(false)
    }
  }, [])

  // Mount: most recent cases first, mirroring legacy's blank-range fetch.
  useEffect(() => {
    load('', '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Close the test-details popup on Escape.
  useEffect(() => {
    if (!detailCase) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailCase(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [detailCase])

  const applyPreset = (id: 'today' | '7d' | 'month' | 'all') => {
    const t = todayApi()
    setActivePreset(id)
    if (id === 'today') {
      setFrom(t)
      setTo(t)
      load(t, t)
    } else if (id === '7d') {
      const s = new Date()
      s.setDate(s.getDate() - 6)
      const f = s.toISOString().split('T')[0]
      setFrom(f)
      setTo(t)
      load(f, t)
    } else if (id === 'month') {
      const n = new Date()
      const f = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-01`
      setFrom(f)
      setTo(t)
      load(f, t)
    } else {
      setFrom('')
      setTo('')
      load('', '')
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return patients
    return patients.filter(
      (p) =>
        (p.PatientId ?? '').toLowerCase().includes(q) ||
        (p.PatientName ?? '').toLowerCase().includes(q)
    )
  }, [patients, query])

  const totalTests = useMemo(() => patients.reduce((s, p) => s + p.tests.length, 0), [patients])
  const selectedCount = selected.length
  const selectPct = patients.length > 0 ? Math.round((selectedCount / patients.length) * 100) : 0
  const rangeLabel = from || to ? `${from || '…'} → ${to || '…'}` : 'Most recent'

  const handleSelectionFilter = (type: 'all' | 'selective') => {
    setSelectionFilter(type)
    setSelected(type === 'all' ? patients.map((p) => p.CaseId) : [])
  }

  const toggleOne = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const printPatients = async (list: CaseWithTests[]) => {
    if (list.length === 0) {
      setError('Please select at least one patient!')
      return
    }
    setPrinting(true)
    setError(null)
    try {
      // Same letterhead fields as legacy `getHtmlReportHeader`, fetched from
      // `/api/hospital-settings` instead of `localStorage`.
      let settings = {
        hospitalName: DEFAULT_HOSPITAL_NAME,
        address:
          '13/3, Circular 2nd Bye Lane, Kona Expressway,\n(Near Jumanabala Balika Vidyalaya) Shibpur. Howrah-711 102, W.B.',
        phone: '8272904444 | Helpline: 7003378414 | Toll Free: 1800-309-0895',
        email: 'patientdesk@lordshealthcare.org',
        website: 'www.lordshealthcare.org',
        logoTimestamp: Date.now(),
      }
      try {
        const res = await fetch('/api/hospital-settings')
        const json = await res.json()
        if (res.ok && json?.success && json?.data) {
          settings = { ...settings, ...json.data }
        }
      } catch {
        // Fall through to the default letterhead details.
      }

      const rows = list
      const hospitalName = settings.hospitalName || DEFAULT_HOSPITAL_NAME
      const addressHtml = escapeHtml(settings.address).replace(/\\n/g, '<br/>').replace(/\n/g, '<br/>')
      const unitLine = hospitalName.toUpperCase().includes('LORDS')
        ? '<div style="font-size: 10px; font-weight: 700; letter-spacing: 1px; margin-top: 2px; color: #64748b;">(A UNIT OF MJJ ENTERPRISES PVT. LTD.)</div>'
        : ''
      const logoUrl = `${window.location.origin}/assets/lords.png?t=${settings.logoTimestamp}`
      const headerHtml = `
          <table style="width: 100%; border-collapse: collapse; border: none; margin-bottom: 0; font-family: 'Segoe UI', Arial, sans-serif;">
            <tr>
              <td style="width: 84px; text-align: left; vertical-align: middle; border: none; padding: 0;">
                <img src="${logoUrl}" style="width: 76px; height: auto; display: block;" alt="Logo"/>
              </td>
              <td style="text-align: center; padding: 0 12px; vertical-align: middle; border: none;">
                <div style="font-size: 22px; font-weight: 800; margin: 0; text-transform: uppercase; color: #1e3a8a; letter-spacing: 0.5px; line-height: 1.15;">${escapeHtml(hospitalName)}</div>
                ${unitLine}
                <div style="font-size: 10.5px; line-height: 1.5; margin-top: 5px; color: #475569;">
                  ${addressHtml}<br/>
                  <span>Email: ${escapeHtml(settings.email)} &nbsp;|&nbsp; Website: ${escapeHtml(settings.website)}</span><br/>
                  <span>Phone: ${escapeHtml(settings.phone)}</span>
                </div>
              </td>
              <td style="width: 200px; text-align: right; vertical-align: middle; border: none; padding: 0;">
                <div style="display: inline-block; text-align: right; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 8px 12px; font-size: 10.5px; line-height: 1.6; color: #1e3a8a;">
                  <div style="font-size: 13px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #1d4ed8; margin-bottom: 2px;">Patient Id Wise Report</div>
                  <div>Date From: <b>${escapeHtml(from || '-')}</b></div>
                  <div>Date To: <b>${escapeHtml(to || '-')}</b></div>
                  <div>Patients: <b>${rows.length}</b></div>
                </div>
              </td>
            </tr>
          </table>
          <div style="height: 3px; border-radius: 2px; background: #1d4ed8; margin: 10px 0 14px 0;"></div>`

      const body = rows
        .map((p, index) => {
          const tests = p.tests
            .map(
              (t) => `
            <tr>
              <td>${escapeHtml(t.TestName)}</td>
              <td class="num">${escapeHtml(cell(t.Rate))}</td>
              <td class="num"></td><td class="num"></td><td class="num"></td><td class="num"></td><td class="num"></td>
            </tr>`
            )
            .join('')
          return `
          <tr>
            <td>${index + 1}</td>
            <td><span class="pid">${escapeHtml(cell(p.PatientId))}</span></td>
            <td><span class="pname">${escapeHtml(cell(p.PatientName))}</span></td>
            <td>${escapeHtml(cell(p.Age))}</td>
            <td>${escapeHtml(cell(p.Sex))}</td>
            <td>${escapeHtml(formatCaseDate(p.CaseDate))}</td>
            <td>
              <table class="inner">
                <thead>
                  <tr>
                    <th>Test</th>
                    <th style="width:70px; text-align:right;">Amount</th>
                    <th style="width:70px; text-align:right;">Discount</th>
                    <th style="width:80px; text-align:right;">Net Amount</th>
                    <th style="width:70px; text-align:right;">Receipt</th>
                    <th style="width:80px; text-align:right;">Receipt Date</th>
                    <th style="width:70px; text-align:right;">Due</th>
                  </tr>
                </thead>
                <tbody>
                  ${tests}
                  <tr class="sep"><td colspan="7" style="border-top: 1px solid #e2e8f0;"></td></tr>
                  <tr class="total-row">
                    <td>Total</td>
                    <td class="num">${escapeHtml(cell(p.Total))}</td>
                    <td class="num">${escapeHtml(cell(p.DescAmt))}</td>
                    <td class="num">${escapeHtml(cell(p.GrossAmt))}</td>
                    <td class="num"></td>
                    <td class="num">-</td>
                    <td class="num">${escapeHtml(cell(p.DueBillPrint))}</td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>`
        })
        .join('')

      const printWindow = window.open('', '', 'width=900,height=700')
      if (!printWindow) {
        setError('Popup blocked - allow popups to print')
        return
      }
      printWindow.document.write(`
      <html>
        <head>
          <title>Patient Wise Lab Report</title>
          <style>
            * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            @page { size: A4; margin: 11mm 10mm 14mm 10mm; }
            body { font-family: 'Segoe UI', Arial, sans-serif; padding: 0; margin: 0; color: #1e293b; font-size: 11px; }
            thead { display: table-header-group; }
            tr { break-inside: avoid; }
            table.outer { width: 100%; border-collapse: separate; border-spacing: 0; margin-top: 0; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; }
            table.outer thead th { background: #1e3a8a; color: #fff; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; padding: 7px 8px; text-align: left; white-space: nowrap; }
            table.outer > tbody > tr > td { padding: 7px 8px; font-size: 11px; border-top: 1px solid #e2e8f0; vertical-align: top; }
            table.outer > tbody > tr:nth-child(even) > td { background: #f8fafc; }
            table.outer > tbody > tr > td:nth-child(1),
            table.outer > tbody > tr > td:nth-child(4),
            table.outer > tbody > tr > td:nth-child(5),
            table.outer > tbody > tr > td:nth-child(6) { text-align: center; white-space: nowrap; }
            table.outer > tbody > tr > td:nth-child(1) { font-weight: 700; color: #475569; }
            .pid { font-weight: 700; color: #1d4ed8; white-space: nowrap; }
            .pname { font-weight: 600; color: #0f172a; }
            table.inner { width: 100%; border-collapse: collapse; margin: 0; border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; }
            table.inner thead th { background: #e2e8f0; color: #334155; font-size: 9.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.3px; padding: 5px 7px; text-align: left; }
            table.inner tbody td { padding: 4px 7px; font-size: 10.5px; border-top: 1px solid #eef2f7; color: #334155; }
            table.inner tbody tr:nth-child(even) td { background: #f8fafc; }
            table.inner td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
            tr.sep td { padding: 0 !important; border: none !important; background: transparent !important; }
            tr.total-row td { background: #dbeafe; font-weight: 800; color: #1e3a8a; border-top: 2px solid #1d4ed8; }
            .footer { margin-top: 18px; padding-top: 8px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
            .pageno::after { content: 'Page ' counter(page) ' of ' counter(pages); }
          </style>
        </head>
        <body>
          ${headerHtml}
          <table class="outer">
            <thead>
              <tr>
                <th style="width:44px; text-align:center;">Sl</th>
                <th>Patient ID</th>
                <th>Patient Name</th>
                <th style="text-align:center;">Age</th>
                <th style="text-align:center;">Sex</th>
                <th style="text-align:center;">Date</th>
                <th>Tests</th>
              </tr>
            </thead>
            <tbody>${body}</tbody>
          </table>
          <div class="footer">
            <span>Generated on: ${escapeHtml(new Date().toLocaleString('en-IN'))}</span>
            <span>${escapeHtml(hospitalName)}</span>
            <span class="pageno"></span>
          </div>
        </body>
      </html>`)
      printWindow.document.close()
      setTimeout(() => printWindow.print(), 400)
    } finally {
      setPrinting(false)
    }
  }

  const handlePrint = () => {
    printPatients(patients.filter((p) => selected.includes(p.CaseId)))
  }

  const fetchLetterhead = async () => {
    try {
      const res = await fetch('/api/hospital-settings')
      const json = await res.json()
      if (res.ok && json?.success && json?.data) return json.data
    } catch {
      // Letterhead falls back to built-in defaults.
    }
    return {}
  }

  const downloadSinglePDF = async (p: CaseWithTests) => {
    setPdfBusy(true)
    setError(null)
    try {
      const doc = await generatePatientLabPDF(p, await fetchLetterhead())
      doc.save(`PatientLabReport-${(p.PatientId ?? p.CaseId).replace(/[^A-Za-z0-9_-]+/g, '_')}.pdf`)
    } catch (e) {
      console.error('Error generating PDF:', e)
      setError('Could not generate the PDF')
    } finally {
      setPdfBusy(false)
    }
  }

  const viewSingleReport = async (p: CaseWithTests) => {
    setPdfBusy(true)
    setError(null)
    try {
      const doc = await generatePatientLabPDF(p, await fetchLetterhead())
      window.open(doc.output('bloburl') as unknown as string, '_blank')
    } catch (e) {
      console.error('Error generating PDF:', e)
      setError('Could not generate the PDF')
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-col gap-3 min-h-[calc(100dvh-32px)] lg:min-h-0" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}>
      {/* ---------------------------------------------------------- hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-950 via-blue-900 to-cyan-800 px-5 py-5 text-white shadow-lg">
        <div className="orb left-[8%] top-[-60%] h-[22rem] w-[22rem] bg-cyan-400/25" aria-hidden />
        <div className="orb right-[-4%] bottom-[-80%] h-[24rem] w-[24rem] bg-indigo-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur">
                <FlaskConical className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-black tracking-wide uppercase">
                  Patient ID Report
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-bold">
                  <p className="truncate text-[11px] font-semibold text-blue-100">
                    Lab cases with test lines · pick patients and print the report
                  </p>
                  <span className="rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap backdrop-blur">
                    {rangeLabel}
                  </span>
                  <span className="rounded-full bg-white/15 px-2.5 py-1 whitespace-nowrap tabular-nums backdrop-blur">
                    {loading ? 'Syncing…' : `${patients.length} cases · ${totalTests} tests`}
                  </span>
                  {selectedCount > 0 && (
                    <span className="rounded-full bg-amber-400 px-2.5 py-1 whitespace-nowrap font-black text-amber-950 tabular-nums">
                      {selectedCount} selected
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">
                {loading ? '…' : patients.length}
              </div>
              <div className="text-[9px] font-bold tracking-widest text-blue-200 uppercase">Cases</div>
            </div>
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">
                {loading ? '…' : totalTests}
              </div>
              <div className="text-[9px] font-bold tracking-widest text-blue-200 uppercase">Tests</div>
            </div>
            <button
              type="button"
              onClick={handlePrint}
              disabled={printing || selectedCount === 0}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-5 text-[13px] font-black text-blue-950 shadow-lg transition hover:bg-blue-50 disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              {printing ? 'Preparing…' : `Print${selectedCount ? ` (${selectedCount})` : ''}`}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* ---------------------------------------------------------- controls */}
      <section className="shrink-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <label className="dt-field shrink-0" title="Date From">
              <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => {
                  setFrom(e.target.value)
                  setActivePreset(null)
                }}
              />
            </label>
            <span className="shrink-0 text-xs font-black text-slate-300">→</span>
            <label className="dt-field shrink-0" title="Date To">
              <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => {
                  setTo(e.target.value)
                  setActivePreset(null)
                }}
              />
            </label>
            <div className="flex shrink-0 rounded-xl bg-slate-100 p-0.5">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7D' },
                  { id: 'month', label: 'Month' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-black whitespace-nowrap transition ${
                    activePreset === p.id
                      ? 'bg-blue-700 text-white shadow'
                      : 'text-slate-500 hover:text-blue-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => load(from, to)}
              disabled={loading}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-blue-700 px-4 text-xs font-black text-white shadow transition hover:bg-blue-800 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Loading…' : 'Load'}
            </button>
          </div>

          <label className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100 xl:w-72">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID or name…"
              className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none placeholder:text-slate-400"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} title="Clear search">
                <X className="h-4 w-4 text-slate-400 hover:text-slate-600" />
              </button>
            )}
          </label>
        </div>
      </section>

      {/* ---------------------------------------------------------- selection */}
      <section className="shrink-0 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl bg-slate-100 p-0.5">
            {(
              [
                { id: 'all', label: 'All', Icon: ListChecks },
                { id: 'selective', label: 'Selective', Icon: Sparkles },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectionFilter(id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-black whitespace-nowrap transition ${
                  selectionFilter === id
                    ? 'bg-white text-blue-800 shadow'
                    : 'text-slate-500 hover:text-blue-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex min-w-[140px] flex-1 items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 transition-all duration-500"
                style={{ width: `${selectPct}%` }}
              />
            </div>
            <span className="shrink-0 text-[11px] font-black text-slate-500 tabular-nums">
              {selectedCount}/{patients.length}
            </span>
          </div>

          {query.trim() && (
            <button
              type="button"
              onClick={() =>
                setSelected((prev) => Array.from(new Set([...prev, ...filtered.map((p) => p.CaseId)])))
              }
              className="rounded-full bg-blue-50 px-3 py-1.5 text-[11px] font-black text-blue-700 transition hover:bg-blue-100"
            >
              Select visible ({filtered.length})
            </button>
          )}
          {selectedCount > 0 && (
            <button
              type="button"
              onClick={() => setSelected([])}
              className="rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-black text-slate-500 transition hover:bg-slate-200"
            >
              Clear
            </button>
          )}
        </div>
      </section>

      {/* ---------------------------------------------------------- list */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-2.5">
          <h2 className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-slate-500 uppercase">
            <Users className="h-3.5 w-3.5" />
            Patients
            {!loading && filtered.length !== patients.length && (
              <span className="rounded-full bg-blue-100 px-2 py-0.5 font-black text-blue-700 normal-case">
                {filtered.length} of {patients.length}
              </span>
            )}
          </h2>
          <span className="text-[11px] font-bold text-slate-400">Tick to include in print</span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto" style={{ maxHeight: 380 }}>
          {loading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex animate-pulse items-center gap-3 rounded-xl bg-slate-50 p-3">
                  <div className="h-10 w-10 rounded-full bg-slate-200" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-2/5 rounded bg-slate-200" />
                    <div className="h-2.5 w-3/5 rounded bg-slate-100" />
                  </div>
                  <div className="h-6 w-16 rounded-full bg-slate-200" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-12 text-slate-400">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
                <Inbox className="h-6 w-6" />
              </span>
              <p className="text-[12px] font-bold">
                {patients.length === 0 ? 'No patients with tests in this range' : `No match for "${query.trim()}"`}
              </p>
              {patients.length === 0 && (
                <p className="text-[11px]">Try a wider date range or the All preset</p>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filtered.map((p, i) => {
                const checked = selected.includes(p.CaseId)
                return (
                  <li key={p.CaseId}>
                    <label
                      className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 transition ${
                        checked ? 'bg-blue-50/70 hover:bg-blue-50' : 'hover:bg-slate-50'
                      } ${i < 40 ? 'rise-in' : ''}`}
                      style={i < 40 ? { animationDelay: `${Math.min(i, 20) * 25}ms` } : undefined}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOne(p.CaseId)}
                        className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-blue-700"
                      />
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[11px] font-black text-white shadow"
                        style={{ background: avatarGradient(p.PatientName) }}
                      >
                        {initialsOf(p.PatientName)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-black text-slate-800">
                          {p.PatientName ?? '—'}
                        </span>
                        <span className="mt-0.5 block truncate text-[10.5px] font-semibold text-slate-400">
                          {p.Age ?? '—'} yrs · {p.Sex ?? '—'} · {formatCaseDate(p.CaseDate)}
                        </span>
                      </span>
                      <span className="hidden shrink-0 rounded-lg bg-slate-100 px-2 py-1 font-mono text-[10.5px] font-bold text-slate-600 sm:block">
                        {p.PatientId ?? '—'}
                      </span>
                      {isReportReady(p) && (
                        <span className="flex shrink-0 animate-pulse items-center gap-1 rounded-full bg-emerald-500 px-2 py-1 text-[9px] font-black tracking-wider text-white shadow shadow-emerald-500/40">
                          <span className="h-1.5 w-1.5 rounded-full bg-white" />
                          READY
                        </span>
                      )}
                      <button
                        type="button"
                        title="View test details"
                        onClick={(e) => {
                          // The row is a <label>: stop the click from toggling the checkbox.
                          e.preventDefault()
                          setDetailCase(p)
                        }}
                        className="flex shrink-0 items-center gap-1 rounded-full bg-cyan-50 px-2.5 py-1 text-[10.5px] font-black text-cyan-700 tabular-nums transition hover:bg-cyan-100 hover:ring-2 hover:ring-cyan-200"
                      >
                        <FlaskConical className="h-3 w-3" />
                        {p.tests.length}
                      </button>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>

      {/* ---------------------------------------------------------- action bar */}
      <div className="sticky bottom-3 z-10 flex shrink-0 items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-white/90 px-4 py-3 shadow-[0_12px_32px_-12px_rgba(29,78,216,0.45)] backdrop-blur">
        <div className="min-w-0 text-[11px] font-bold text-slate-500">
          {selectedCount === 0 ? (
            <>Select patients above to enable printing</>
          ) : (
            <>
              <strong className="text-blue-800">{selectedCount} patient{selectedCount === 1 ? '' : 's'}</strong>
              {' '}ready · {patients.filter((p) => selected.includes(p.CaseId)).reduce((s, p) => s + p.tests.length, 0)} test lines
            </>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {selectedCount > 0 && (
            <button
              type="button"
              onClick={() => setSelected([])}
              className="rounded-xl px-3 py-2.5 text-[12px] font-black text-slate-500 transition hover:bg-slate-100"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={handlePrint}
            disabled={printing || selectedCount === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-600 px-6 py-2.5 text-[13px] font-black text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            {printing ? 'Preparing…' : `Print Report${selectedCount ? ` (${selectedCount})` : ''}`}
          </button>
        </div>
      </div>

      {/* ---------------------------------------------------------- test details popup */}
      {detailCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Test details">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setDetailCase(null)}
          />
          <div className="rise-in relative flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-blue-800 to-cyan-700 px-5 py-4 text-white">
              <div className="orb right-[-10%] top-[-80%] h-[10rem] w-[10rem] bg-white/20" aria-hidden />
              <div className="relative flex items-center gap-3">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[12px] font-black text-white shadow"
                  style={{ background: avatarGradient(detailCase.PatientName) }}
                >
                  {initialsOf(detailCase.PatientName)}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="flex items-center gap-2 truncate text-[15px] font-black">
                    <span className="truncate">{detailCase.PatientName ?? '—'}</span>
                    {isReportReady(detailCase) ? (
                      <span className="flex shrink-0 animate-pulse items-center gap-1 rounded-full bg-emerald-400 px-2 py-0.5 text-[9px] font-black tracking-wider text-emerald-950">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-950" />
                        READY
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-black tracking-wider text-amber-950">
                        PENDING
                      </span>
                    )}
                  </h2>
                  <p className="truncate text-[11px] font-semibold text-blue-100">
                    {detailCase.PatientId ?? '—'} · {detailCase.Age ?? '—'} yrs · {detailCase.Sex ?? '—'} · {formatCaseDate(detailCase.CaseDate)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailCase(null)}
                  title="Close"
                  className="shrink-0 rounded-full bg-white/15 p-1.5 transition hover:bg-white/30"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {detailCase.tests.length === 0 ? (
                <p className="py-6 text-center text-[12px] font-semibold text-slate-400">No test lines on this case</p>
              ) : (
                <ul className="space-y-1.5">
                  {detailCase.tests.map((t, i) => {
                    const st = testStatus(t.Cancel)
                    return (
                      <li
                        key={`${t.TestId ?? i}-${i}`}
                        className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2"
                      >
                        <span className="w-6 shrink-0 text-center text-[11px] font-black text-slate-400 tabular-nums">
                          {i + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] font-bold text-slate-800">
                            {t.TestName}
                          </span>
                          <span className="block text-[10.5px] font-semibold text-slate-400">
                            {fmtMoney(t.Rate)}
                          </span>
                        </span>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black ${st.pill}`}>
                          {st.label}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-[11px] font-bold text-slate-500">
              <span className="tabular-nums">
                {detailCase.tests.length} test{detailCase.tests.length === 1 ? '' : 's'} · Total{' '}
                <strong className="text-blue-800">
                  {fmtMoney(detailCase.tests.reduce((s, t) => s + (parseFloat(t.Rate ?? '') || 0), 0))}
                </strong>
              </span>
              <div className="flex items-center gap-1.5">
                {isReportReady(detailCase) ? (
                  <>
                    <button
                      type="button"
                      onClick={() => viewSingleReport(detailCase)}
                      disabled={pdfBusy}
                      title="View the lab report PDF"
                      className="flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-[12px] font-black text-white transition hover:bg-cyan-700 disabled:opacity-60"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {pdfBusy ? '…' : 'View'}
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadSinglePDF(detailCase)}
                      disabled={pdfBusy}
                      title="Download the lab report PDF"
                      className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-[12px] font-black text-white transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {pdfBusy ? '…' : 'Download'}
                    </button>
                  </>
                ) : (
                  <span className="px-1 text-[11px] font-bold text-amber-600">
                    Report not ready yet
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setDetailCase(null)}
                  className="rounded-xl bg-blue-700 px-4 py-2 text-[12px] font-black text-white transition hover:bg-blue-800"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
