'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import JsBarcode from 'jsbarcode'
import {
  BedDouble,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileCode2,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  Users,
  Utensils,
  X,
} from 'lucide-react'

const GOOGLE_DOC_BASE = 'https://docs.google.com/document/d/'
const PAGE_SIZE = 20

const STATUS_PILLS = [
  { value: 'discharged', label: 'Discharged Patients' },
  { value: 'admitted', label: 'Currently Admitted' },
  { value: 'all', label: 'All Indoor Patients' },
] as const

type TemplateItem = {
  id: number
  title: string
  top_margin_mode: 'standard' | 'letterhead'
  is_default: number
  html_content?: string | null
}

type PatientRow = {
  AdmitionId: string
  AdmitionNo?: string | null
  PatientName?: string | null
  PhoneNo?: string | null
  Age?: number | string | null
  AgeType?: string | null
  Sex?: string | null
  AdmitionDate?: string | null
  Discharge?: string | null
  DoctorName?: string | null
  BedName?: string | null
  DisCerId?: string | null
  DisCerNo?: string | null
  DisCerDate?: string | null
  google_doc_id?: string | null
  html_content?: string | null
  template_id?: number | null
}

type HospitalPrintInfo = {
  hospitalName: string
  address: string
  phone: string
  email: string
  logoTimestamp?: number
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return map[ch] ?? ch
  })
}

function fmtDate(value: unknown): string {
  if (!value) return '-'
  const s = String(value)
  const dPart = s.includes('T') ? s.split('T')[0] : s.slice(0, 10)
  const parts = dPart.split('-')
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`
  }
  return dPart || '-'
}

function buildBarcodeSvg(value: string): string {
  if (!value) return ''
  try {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    JsBarcode(svg, String(value), {
      format: 'CODE128',
      lineColor: '#000',
      width: 1.5,
      height: 46,
      displayValue: true,
      fontSize: 12,
      margin: 0,
    })
    return svg.outerHTML
  } catch {
    return ''
  }
}

function writeSplash(tab: Window | null, patientName: string) {
  if (!tab || tab.closed) return
  tab.document.open()
  tab.document.write(
    `<!DOCTYPE html><html><head><title>Preparing Diet Chart...</title></head><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#f8fafc;color:#1e293b;"><div style="text-align:center;"><div style="width:38px;height:38px;border:4px solid #e2e8f0;border-top-color:#10b981;border-radius:50%;animation:pdx-spin .8s linear infinite;margin:0 auto 14px;"></div><div style="font-weight:600;font-size:15px;">Preparing Diet Chart for ${escapeHtml(patientName)}...</div><div style="font-size:12px;color:#64748b;margin-top:4px;">Please wait a moment</div></div><style>@keyframes pdx-spin{to{transform:rotate(360deg)}}</style></body></html>`
  )
  tab.document.close()
}

function PatientDietChartInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialAdmId = searchParams.get('admitionId') ?? ''

  const [templates, setTemplates] = useState<TemplateItem[]>([])
  const [googleConnected, setGoogleConnected] = useState(false)
  const [hospitalInfo, setHospitalInfo] = useState<HospitalPrintInfo>({
    hospitalName: 'Hospital',
    address: '',
    phone: '',
    email: '',
  })

  const [rows, setRows] = useState<PatientRow[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [busyKey, setBusyKey] = useState('')
  const [status, setStatus] = useState<'discharged' | 'admitted' | 'all'>(
    initialAdmId ? 'all' : 'discharged'
  )

  const [draft, setDraft] = useState({
    search: initialAdmId,
    startDate: '',
    endDate: '',
    templateId: '',
  })
  const [applied, setApplied] = useState({
    search: initialAdmId,
    startDate: '',
    endDate: '',
    templateId: '',
  })

  const [editModal, setEditModal] = useState<{
    row: PatientRow
    html: string
  } | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const notify = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text })
    setTimeout(() => setToast(null), 4500)
  }, [])

  const templateMap = useMemo(() => {
    const m = new Map<string, TemplateItem>()
    for (const t of templates) m.set(String(t.id), t)
    return m
  }, [templates])

  useEffect(() => {
    fetch('/api/diet-chart-docs/templates')
      .then((r) => r.json())
      .then((j) => {
        if (j.success) {
          setTemplates(Array.isArray(j.data) ? j.data : [])
          setGoogleConnected(Boolean(j.googleConnected))
        }
      })
      .catch(() => {})

    fetch('/api/hospital-settings')
      .then((r) => r.json())
      .then((j) => {
        if (j.success && j.data) {
          setHospitalInfo({
            hospitalName: j.data.hospitalName || 'Hospital',
            address: j.data.address || '',
            phone: j.data.phone || '',
            email: j.data.email || '',
            logoTimestamp: j.data.logoTimestamp,
          })
        }
      })
      .catch(() => {})
  }, [])

  const loadPatientsQuery = useCallback(async () => {
    const qs = new URLSearchParams({
      status,
      page: String(page),
      limit: String(PAGE_SIZE),
    })
    if (applied.search.trim()) qs.set('search', applied.search.trim())
    if (applied.startDate) qs.set('startDate', applied.startDate)
    if (applied.endDate) qs.set('endDate', applied.endDate)
    if (applied.templateId) qs.set('templateId', applied.templateId)

    const res = await fetch(`/api/diet-chart-docs/patients?${qs.toString()}`)
    const j = await res.json()
    if (!res.ok || !j.success) throw new Error(j.message || 'Failed to load patients')
    return j
  }, [status, page, applied])

  const fetchPatients = useCallback(async () => {
    setLoading(true)
    try {
      const j = await loadPatientsQuery()
      setRows(Array.isArray(j.data) ? j.data : [])
      setTotal(Number(j.pagination?.total ?? 0))
      setTotalPages(Math.max(1, Number(j.pagination?.totalPages ?? 1)))
    } catch (err) {
      notify('err', (err as Error).message)
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [loadPatientsQuery, notify])

  useEffect(() => {
    let active = true
    loadPatientsQuery()
      .then((j) => {
        if (!active) return
        setRows(Array.isArray(j.data) ? j.data : [])
        setTotal(Number(j.pagination?.total ?? 0))
        setTotalPages(Math.max(1, Number(j.pagination?.totalPages ?? 1)))
      })
      .catch((err) => {
        if (!active) return
        notify('err', (err as Error).message)
        setRows([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [loadPatientsQuery, notify])

  const handleSearch = () => {
    setPage(1)
    setApplied({ ...draft })
  }

  const handleClear = () => {
    const empty = { search: '', startDate: '', endDate: '', templateId: '' }
    setDraft(empty)
    setApplied(empty)
    setStatus('discharged')
    setPage(1)
  }

  const openGoogleDoc = async (row: PatientRow, forceRecreate = false) => {
    if (
      forceRecreate &&
      !window.confirm(
        `Recreate the Google Diet Chart for ${row.PatientName || 'patient'}? The existing linked doc will be replaced.`
      )
    ) {
      return
    }
    const key = `${forceRecreate ? 'recreate' : 'open'}-${row.AdmitionId}`
    setBusyKey(key)
    const docTab = window.open('', '_blank')
    writeSplash(docTab, row.PatientName || 'Patient')
    try {
      const res = await fetch('/api/diet-chart-docs/patient/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          admitionId: row.AdmitionId,
          disCerId: row.DisCerId ?? null,
          templateId: applied.templateId || row.template_id || null,
          forceRecreate,
        }),
      })
      const j = await res.json()
      const docId = j.data?.id
      if (!res.ok || !j.success || !docId) {
        if (docTab && !docTab.closed) docTab.close()
        throw new Error(j.message || 'Failed to open Diet Chart Google Doc')
      }
      const url = `${GOOGLE_DOC_BASE}${docId}/edit`
      if (docTab && !docTab.closed) docTab.location.replace(url)
      else window.open(url, '_blank')
      await fetchPatients()
    } catch (err) {
      if (docTab && !docTab.closed) docTab.close()
      notify('err', (err as Error).message)
    } finally {
      setBusyKey('')
    }
  }

  const handleSync = async (row: PatientRow) => {
    const key = `sync-${row.AdmitionId}`
    setBusyKey(key)
    try {
      const res = await fetch('/api/diet-chart-docs/patient/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          admitionId: row.AdmitionId,
          disCerId: row.DisCerId ?? null,
          docId: row.google_doc_id ?? null,
          templateId: applied.templateId || row.template_id || null,
        }),
      })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to sync Diet Chart')
      notify('ok', `Diet chart synced for ${row.PatientName || row.AdmitionId}.`)
      await fetchPatients()
    } catch (err) {
      notify('err', (err as Error).message)
    } finally {
      setBusyKey('')
    }
  }

  const openInlineEditor = async (row: PatientRow) => {
    let initialHtml = row.html_content || ''
    if (!initialHtml) {
      const tpl =
        templateMap.get(String(applied.templateId || row.template_id || '')) ||
        templates.find((t) => t.is_default === 1) ||
        templates[0]
      initialHtml = tpl?.html_content || ''
    }
    setEditModal({ row, html: initialHtml })
  }

  const saveInlineHtml = async () => {
    if (!editModal) return
    setSavingEdit(true)
    try {
      const res = await fetch('/api/diet-chart-docs/patient/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          admitionId: editModal.row.AdmitionId,
          disCerId: editModal.row.DisCerId ?? null,
          templateId: applied.templateId || editModal.row.template_id || null,
          htmlContent: editModal.html,
        }),
      })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to save Diet Chart')
      notify('ok', 'Patient diet chart saved.')
      setEditModal(null)
      await fetchPatients()
    } catch (err) {
      notify('err', (err as Error).message)
    } finally {
      setSavingEdit(false)
    }
  }

  const handleDeletePatientDoc = async (row: PatientRow) => {
    if (!window.confirm(`Clear diet chart data for ${row.PatientName || row.AdmitionId}?`)) return
    setBusyKey(`del-${row.AdmitionId}`)
    try {
      const res = await fetch('/api/diet-chart-docs/patient/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          admitionId: row.AdmitionId,
          templateId: applied.templateId || row.template_id || null,
          docId: row.google_doc_id ?? null,
        }),
      })
      const j = await res.json()
      if (!res.ok || !j.success) throw new Error(j.message || 'Failed to clear diet chart')
      notify('ok', 'Diet chart cleared.')
      await fetchPatients()
    } catch (err) {
      notify('err', (err as Error).message)
    } finally {
      setBusyKey('')
    }
  }

  const buildPrintHtml = (row: PatientRow, htmlContent: string) => {
    const tpl = templateMap.get(String(applied.templateId || row.template_id || ''))
    const marginMode = tpl?.top_margin_mode || 'standard'
    const margin = marginMode === 'letterhead' ? '42mm 14mm 16mm 14mm' : '12mm 12mm 14mm 12mm'
    const admNo = row.AdmitionNo || `A-${row.AdmitionId}`
    const barcode = buildBarcodeSvg(admNo)
    const logoUrl = `${window.location.origin}/assets/lords.png${hospitalInfo.logoTimestamp ? `?t=${hospitalInfo.logoTimestamp}` : ''}`

    return `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>Diet Chart - ${escapeHtml(
      row.PatientName || admNo
    )}</title><style>
      @page { size: A4; margin: ${margin}; }
      * { box-sizing: border-box; }
      body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 12px; color: #111; margin: 0; }
      .pdx-top-hdr { display: flex; align-items: center; justify-content: space-between; gap: 10px; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 8px; }
      .pdx-logo { width: 72px; text-align: center; }
      .pdx-logo img { width: 68px; height: auto; }
      .pdx-hospital { flex: 1; text-align: center; }
      .pdx-hospital h1 { font-size: 17px; font-weight: 900; margin: 0 0 2px; letter-spacing: .4px; text-transform: uppercase; }
      .pdx-hospital p { font-size: 9.5px; font-weight: 600; margin: 1px 0; color: #111; line-height: 1.35; }
      .pdx-barcode-top { width: 130px; text-align: right; }
      .pdx-barcode-top svg { max-width: 100%; height: 42px; }
      .pdx-title { text-align: center; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; font-size: 13px; margin: 6px 0 8px; background: #f1f3f5; border: 1.5px solid #111; padding: 4px 0; }
      table.pdx-info { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
      table.pdx-info td, table.pdx-info th { border: 1px solid #333; padding: 4px 7px; font-size: 11px; text-align: left; vertical-align: middle; }
      table.pdx-info th { background: #f1f5f9; width: 17%; font-weight: 700; }
      .pdx-content { font-size: 12px; line-height: 1.55; }
      .pdx-content img { max-width: 100%; height: auto; }
      .pdx-content table { width: 100%; border-collapse: collapse; }
      .pdx-content table td, .pdx-content table th { border: 1px solid #555; padding: 4px 6px; }
      .pdx-foot { margin-top: 22px; display: flex; justify-content: space-between; font-size: 10.5px; color: #333; }
      .pdx-sign { border-top: 1px solid #111; padding-top: 4px; min-width: 180px; text-align: center; }
    </style></head><body>
      <div class="pdx-top-hdr">
        <div class="pdx-logo"><img src="${logoUrl}" alt="Hospital Logo" onerror="this.style.display='none'" /></div>
        <div class="pdx-hospital">
          <h1>${escapeHtml(hospitalInfo.hospitalName)}</h1>
          ${hospitalInfo.address ? `<p>${escapeHtml(hospitalInfo.address).replace(/\n/g, '<br/>')}</p>` : ''}
          ${hospitalInfo.phone ? `<p>Phone: ${escapeHtml(hospitalInfo.phone)}</p>` : ''}
          ${hospitalInfo.email ? `<p>E-mail: ${escapeHtml(hospitalInfo.email)}</p>` : ''}
        </div>
        <div class="pdx-barcode-top">${barcode || escapeHtml(admNo)}</div>
      </div>
      <div class="pdx-title">Diet Chart</div>
      <table class="pdx-info">
        <tr>
          <th>Patient</th><td>${escapeHtml(row.PatientName || '-')}</td>
          <th>Age / Sex</th><td>${escapeHtml(row.Age ?? '-')} ${escapeHtml(row.AgeType || '')} / ${escapeHtml(row.Sex || '-')}</td>
        </tr>
        <tr>
          <th>Adm No</th><td>${escapeHtml(admNo)}</td>
          <th>Adm Date</th><td>${escapeHtml(fmtDate(row.AdmitionDate))}</td>
        </tr>
        <tr>
          <th>Bed</th><td>${escapeHtml(row.BedName || '-')}</td>
          <th>Disch Date</th><td>${escapeHtml(row.DisCerDate ? fmtDate(row.DisCerDate) : row.Discharge === 'Y' ? 'Discharged' : 'Admitted')}</td>
        </tr>
        <tr>
          <th>Under Care Doctor</th><td colspan="3">${escapeHtml(row.DoctorName || '-')}</td>
        </tr>
      </table>
      <div class="pdx-content">${htmlContent}</div>
      <div class="pdx-foot">
        <div>Printed: ${escapeHtml(new Date().toLocaleString('en-IN'))}</div>
        <div class="pdx-sign">Dietitian Signature</div>
      </div>
    </body></html>`
  }

  const handlePrint = async (row: PatientRow) => {
    const printTab = window.open('', '_blank')
    writeSplash(printTab, row.PatientName || 'Patient')

    let htmlContent = row.html_content || ''
    if (!htmlContent) {
      try {
        const res = await fetch('/api/diet-chart-docs/patient/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            admitionId: row.AdmitionId,
            disCerId: row.DisCerId ?? null,
            docId: row.google_doc_id ?? null,
            templateId: applied.templateId || row.template_id || null,
          }),
        })
        const j = await res.json()
        htmlContent = j.data?.html_content || ''
        if (!res.ok || !j.success || !htmlContent) {
          if (printTab && !printTab.closed) printTab.close()
          throw new Error(j.message || 'No Diet Chart content available to print')
        }
        await fetchPatients()
      } catch (err) {
        if (printTab && !printTab.closed) printTab.close()
        notify('err', (err as Error).message)
        return
      }
    }

    const printHtml = buildPrintHtml(row, htmlContent)
    if (printTab && !printTab.closed) {
      printTab.document.open()
      printTab.document.write(printHtml)
      printTab.document.close()
      setTimeout(() => {
        printTab.focus()
        printTab.print()
      }, 350)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/40 to-sky-50/50 p-4 lg:p-6">
      {toast ? (
        <div
          className={`fixed right-5 top-5 z-50 rounded-2xl px-4 py-2.5 text-xs font-bold text-white shadow-xl ${
            toast.kind === 'ok' ? 'bg-emerald-600' : 'bg-rose-600'
          }`}
        >
          {toast.text}
        </div>
      ) : null}

      <div className="mx-auto max-w-[1420px] space-y-4">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-950 via-emerald-800 to-teal-700 p-6 text-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
                <Utensils className="h-6 w-6 text-emerald-200" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight">Patient Diet Chart</h1>
                <p className="mt-0.5 text-xs text-emerald-100/80">
                  Open, customize, sync and print A4 diet charts for admitted and discharged indoor patients.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => router.push('/DietChartMaster')}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-extrabold text-white hover:bg-white/20"
            >
              <Settings className="h-3.5 w-3.5" /> Diet Chart Master
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {STATUS_PILLS.map((pill) => (
              <button
                key={pill.value}
                type="button"
                onClick={() => {
                  if (status !== pill.value) {
                    setStatus(pill.value)
                    setPage(1)
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  status === pill.value
                    ? 'bg-white text-emerald-900 shadow'
                    : 'border border-white/25 bg-white/10 text-emerald-50 hover:bg-white/20'
                }`}
              >
                {pill.value === 'admitted' ? (
                  <BedDouble className="h-3.5 w-3.5" />
                ) : (
                  <Users className="h-3.5 w-3.5" />
                )}
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* Filters */}
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:grid-cols-6 lg:items-end">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Search Patient
            </label>
            <input
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-emerald-400 focus:bg-white"
              placeholder="Patient Name / Adm No / Disch No / Phone"
              value={draft.search}
              onChange={(e) => setDraft((p) => ({ ...p, search: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch()
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Start Date
            </label>
            <input
              type="date"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-emerald-400 focus:bg-white"
              value={draft.startDate}
              onChange={(e) => setDraft((p) => ({ ...p, startDate: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
              End Date
            </label>
            <input
              type="date"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-emerald-400 focus:bg-white"
              value={draft.endDate}
              onChange={(e) => setDraft((p) => ({ ...p, endDate: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Diet Template
            </label>
            <select
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-emerald-400 focus:bg-white"
              value={draft.templateId}
              onChange={(e) => setDraft((p) => ({ ...p, templateId: e.target.value }))}
            >
              <option value="">Default / Auto</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                  {t.is_default === 1 ? ' (Default)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={handleSearch}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" /> Search
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleClear}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
              {STATUS_PILLS.find((p) => p.value === status)?.label}
            </span>
            <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-[11px] font-bold text-emerald-800">
              {total} record(s)
            </span>
          </div>

          <div className="max-h-[62vh] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-900 text-[10px] uppercase tracking-wider text-slate-200">
                <tr>
                  <th className="px-3 py-3">Actions</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Discharge No</th>
                  <th className="px-3 py-3">Adm No</th>
                  <th className="px-3 py-3">Patient Name</th>
                  <th className="px-3 py-3">Age / Sex</th>
                  <th className="px-3 py-3">Phone</th>
                  <th className="px-3 py-3">Bed</th>
                  <th className="px-3 py-3">Doctor</th>
                  <th className="px-3 py-3">Adm Date</th>
                  <th className="px-3 py-3">Disch Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-12 text-center text-slate-400">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-12 text-center text-slate-400">
                      No matching indoor patients found.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => {
                    const statusBadge = row.html_content
                      ? { label: 'Saved / Synced', cls: 'bg-emerald-100 text-emerald-800' }
                      : row.google_doc_id
                        ? { label: 'Linked', cls: 'bg-sky-100 text-sky-800' }
                        : { label: 'Not Created', cls: 'bg-amber-100 text-amber-800' }
                    const rowBusy = busyKey.endsWith(`-${row.AdmitionId}`)

                    return (
                      <tr key={row.AdmitionId} className="hover:bg-emerald-50/30">
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {googleConnected ? (
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => openGoogleDoc(row, false)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10.5px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <ExternalLink className="h-3 w-3" /> Google Doc
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => openInlineEditor(row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10.5px] font-bold text-emerald-800 hover:bg-emerald-100"
                            >
                              <FileCode2 className="h-3 w-3" /> Customize
                            </button>
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => handlePrint(row)}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[10.5px] font-bold text-sky-700 hover:bg-sky-100"
                            >
                              <Printer className="h-3 w-3" /> Print A4
                            </button>
                            {row.google_doc_id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={rowBusy}
                                  onClick={() => handleSync(row)}
                                  title="Sync from Google Doc"
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-600 hover:bg-slate-50"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={rowBusy}
                                  onClick={() => openGoogleDoc(row, true)}
                                  title="Recreate Google Doc"
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[10.5px] font-semibold text-amber-700 hover:bg-amber-100"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                </button>
                              </>
                            ) : null}
                            {row.google_doc_id || row.html_content ? (
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => handleDeletePatientDoc(row)}
                                title="Clear patient diet chart"
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10.5px] font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            ) : null}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}>
                            {statusBadge.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-indigo-700">
                          {row.DisCerNo || '-'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] font-bold text-slate-700">
                          {row.AdmitionNo || row.AdmitionId}
                        </td>
                        <td className="px-3 py-2.5 font-bold text-slate-900">{row.PatientName || '-'}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                          {row.Age ?? '-'} {row.AgeType || ''} / {row.Sex || '-'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-teal-700">
                          {row.PhoneNo || '-'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-violet-700">
                          {row.BedName || '-'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{row.DoctorName || '-'}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                          {fmtDate(row.AdmitionDate)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-slate-500">
                          {row.DisCerDate ? fmtDate(row.DisCerDate) : row.Discharge === 'Y' ? 'Discharged' : 'Admitted'}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs">
            <span className="font-semibold text-slate-600">
              Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({total} total)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Inline Patient Diet Chart HTML Editor Modal */}
      {editModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-extrabold text-slate-800">
                  Patient Diet Chart — {editModal.row.PatientName} ({editModal.row.AdmitionNo || editModal.row.AdmitionId})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Edit the meal plan HTML directly and save for instant A4 printing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid flex-1 gap-4 overflow-hidden p-5 md:grid-cols-2">
              <textarea
                value={editModal.html}
                onChange={(e) => setEditModal((p) => (p ? { ...p, html: e.target.value } : null))}
                className="h-[58vh] w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 outline-none focus:border-emerald-400"
              />
              <div
                className="h-[58vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-xs"
                dangerouslySetInnerHTML={{ __html: editModal.html }}
              />
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={saveInlineHtml}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save Diet Chart
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default function PatientDietChartPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
          Loading Patient Diet Chart...
        </div>
      }
    >
      <PatientDietChartInner />
    </Suspense>
  )
}
