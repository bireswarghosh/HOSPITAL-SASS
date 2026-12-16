'use client'

/**
 * Discharge register - the `/discharge` list.
 *
 * Ports legacy `Discharge.jsx` (the `/discharge` route) with the same
 * behaviour and a filter that is kept until Reset, matching the BedTransfer
 * register. Filters: date range, patient name, admission id, discharge
 * number, phone, and the discharge outcome.
 *
 * The phone filter is applied server-side here. Legacy filtered `PhoneNo` in
 * the browser after the page had already been cut, so it only ever matched the
 * 20 rows on screen and the result count disagreed with what was displayed.
 *
 * 6,622 of the 11,414 certificates carry no `DisCerDate`, so any date range
 * excludes them. That is called out on the page rather than left looking like
 * missing data, and clearing the dates is one click.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  BedDouble,
  CalendarDays,
  DoorOpen,
  Download,
  Eye,
  FileDown,
  Filter,
  Loader2,
  MapPin,
  MessageCircle,
  PencilLine,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  User,
  Utensils,
  X,
} from 'lucide-react'
import { DISCHARGE_TYPES, dischargeTypeLabel } from '@/lib/discharge'
import {
  AgeText,
  DischargeHero,
  DischargeTypeBadge,
  SexText,
  filterLabel,
  fmtDate,
  initialsOf,
  inputCls,
  toneFor,
  typeRail,
  useStoredFilter,
} from './_components'
import { DischargeSummary } from './_summary'
import { DischargePrintSheet } from './_print-sheet'
import { DischargeWorkspace } from './_workspace'

type Row = {
  DisCerId: string
  DisCerNo?: string | null
  DisCerDate?: string | null
  DisCerTime?: string | null
  AdmitionId?: string | null
  DiscType?: number | null
  Remarks?: string | null
  significantFindings?: string | null
  investigationResults?: string | null
  conditionAtDischarge?: string | null
  followUp?: string | null
  PatientName?: string | null
  Age?: number | null
  AgeType?: string | null
  Sex?: string | null
  PhoneNo?: string | null
  Bed?: string | null
  DepartmentName?: string | null
  MedicineCount?: number | null
}

type TypeCount = { DiscType: number | null; count: number }

const FILTER_KEY = 'discharge:list-filter'
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/** Sentinel for "DiscType is null". Distinct from '' which means "All". */
const NULL_TYPE = 'null'

function todayLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Opens on a 30-day window: the register is a working list, not a diary. */
const defaultFilter = () => {
  const to = todayLocal()
  const from = new Date()
  from.setDate(from.getDate() - 30)
  return {
    fromDate: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`,
    toDate: to,
    field: 'name' as 'name' | 'admission' | 'dischargeNo' | 'phone',
    search: '',
    discType: '',
  }
}

type Filter = ReturnType<typeof defaultFilter>

function validateFilter(raw: unknown): Filter | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Record<string, unknown>
  const d = defaultFilter()
  const iso = (v: unknown, fallback: string) => {
    const s = String(v ?? '')
    return ISO_DAY.test(s) ? s : fallback
  }
  let fromDate = iso(p.fromDate, d.fromDate)
  let toDate = iso(p.toDate, d.toDate)
  // An inverted range would swap the min/max on the date inputs and make both
  // unpickable, so order it on the way in.
  if (fromDate > toDate) [fromDate, toDate] = [toDate, fromDate]
  const field = ['name', 'admission', 'dischargeNo', 'phone'].includes(String(p.field))
    ? (p.field as Filter['field'])
    : d.field
  return {
    fromDate,
    toDate,
    field,
    search: typeof p.search === 'string' ? p.search : '',
    // '' means every outcome, 'null' means a NULL DiscType, digits 0-7 mean
    // one outcome. Anything else is a stale value and falls back to All.
    discType:
      p.discType === NULL_TYPE
        ? NULL_TYPE
        : typeof p.discType === 'string' && /^\d$/.test(p.discType)
          ? p.discType
          : d.discType,
  }
}

async function readJson(res: Response) {
  const text = await res.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return { success: false, message: 'Unexpected response from the server' }
  }
}

const FIELDS: [Filter['field'], string, string][] = [
  ['name', 'By Patient Name', 'Patient name'],
  ['admission', 'By Admission No', 'Admission number'],
  ['dischargeNo', 'By Discharge No', 'Discharge number'],
  ['phone', 'By Phone', 'Phone number'],
]

export default function DischargeListPage() {
  const router = useRouter()

  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [typeCounts, setTypeCounts] = useState<TypeCount[]>([])
  const [notice, setNotice] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [confirm, setConfirm] = useState<Row | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [exporting, setExporting] = useState(false)

  const { value: filter, setValue: setFilter, ready, reset } = useStoredFilter(
    FILTER_KEY,
    validateFilter,
    defaultFilter()
  )

  const flash = useCallback((tone: 'ok' | 'bad', text: string) => {
    setNotice({ tone, text })
    setTimeout(() => setNotice(null), 5000)
  }, [])

  const load = useCallback(
    async (targetPage: number, f: Filter) => {
      setLoading(true)
      try {
        const params = new URLSearchParams()
        params.set('page', String(targetPage))
        params.set('limit', '20')
        if (f.fromDate) params.set('startDate', f.fromDate)
        if (f.toDate) params.set('endDate', f.toDate)
        if (f.search.trim()) {
          const term = f.search.trim()
          if (f.field === 'name') params.set('PatientName', term)
          else if (f.field === 'admission') params.set('AdmitionId', term)
          else if (f.field === 'dischargeNo') params.set('DisCerNo', term)
          else params.set('PhoneNo', term)
        }
        if (f.discType !== '') params.set('discType', f.discType)

        const j = await readJson(await fetch(`/api/discert?${params.toString()}`))
        if (!j.success) {
          flash('bad', j.message ?? 'Could not load discharges')
          setRows([])
          setTotal(0)
          setTotalPages(0)
          return
        }
        setRows(j.data ?? [])
        setTotal(Number(j.pagination?.total ?? 0))
        setTotalPages(Number(j.pagination?.totalPages ?? 0))
        setPage(Number(j.pagination?.page ?? targetPage))
        setTypeCounts(Array.isArray(j.discTypes) ? j.discTypes : [])
      } catch {
        flash('bad', 'Network error while loading discharges')
      } finally {
        setLoading(false)
      }
    },
    [flash]
  )

  // Restore on mount once, then follow every filter change from here on. The
  // fetch is kicked off from a timer so the state updates belong to the
  // network response rather than to the render pass.
  // Deep link (parity with the legacy admission-driven entry): `?admissionId=`
  // presets the register to that admission, e.g. from PatientWiseDueDetails.
  const deepDone = useRef(false)
  useEffect(() => {
    if (!ready) return
    let next = filter
    if (!deepDone.current) {
      deepDone.current = true
      try {
        const deepId = new URLSearchParams(window.location.search).get('admissionId')?.trim()
        if (deepId) {
          next = { ...filter, field: 'admission', search: deepId }
          setFilter(next)
        }
      } catch {
        // Non-browser or malformed query: register still loads normally.
      }
    }
    const t = setTimeout(() => void load(1, next), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  // useStoredFilter owns persistence, so there is no second write here.

  const apply = (patch: Partial<Filter>) => {    const next = { ...filter, ...patch }
    setFilter(next)
    void load(1, next)
  }

  const resetAll = () => {
    reset()
    void load(1, defaultFilter())
  }

  const go = (row: Row, mode: 'view' | 'edit') => {
    // View and edit both open as popups over the register. The
    // `/discharge/[id]` and `/discharge/[id]/edit` routes stay as deep links.
    if (mode === 'view') {
      setViewId(row.DisCerId)
      return
    }
    setEditId(row.DisCerId)
  }

  /* Popups — Escape dismisses the topmost and the page behind must not scroll. */
  const [viewId, setViewId] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  /* Print preview popup — same sheet as the print route, printable in place. */
  const [previewId, setPreviewId] = useState<string | null>(null)

  /** Print only the preview sheet: open it in a print window instead of
   * printing the register behind the modal (browser print of a fixed,
   * blurred, scroll-clipped overlay never comes out clean). */
  const printPreviewSheet = useCallback(() => {
    const sheet = document.getElementById('discharge-print-sheet')?.querySelector('article')
    if (!sheet) {
      window.print()
      return
    }
    const win = window.open('', '_blank', 'width=1000,height=800')
    if (!win) {
      window.print()
      return
    }
    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((n) => n.outerHTML)
      .join('\n')
    win.document.write(
      `<!doctype html><html><head><title>Discharge ${previewId ?? ''}</title>${styles}<style>html,body{margin:0;padding:0;background:#fff;}@page{size:A4;margin:10mm;}</style></head><body>${sheet.outerHTML}</body></html>`
    )
    win.document.close()
    win.focus()
    window.setTimeout(() => {
      try {
        win.print()
      } catch {
        // The new window owns printing from here.
      }
    }, 450)
  }, [previewId])
  useEffect(() => {
    if (!viewId && !previewId && !editId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewId) setPreviewId(null)
        else if (editId) setEditId(null)
        else setViewId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [viewId, previewId, editId])

  const remove = async () => {
    if (!confirm) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/discert/${encodeURIComponent(confirm.DisCerId)}`, { method: 'DELETE' })
      const j = await readJson(res)
      if (!res.ok || !j.success) {
        flash('bad', j.message ?? 'Delete failed')
        return
      }
      flash('ok', `Deleted ${confirm.DisCerNo ?? confirm.DisCerId}`)
      setConfirm(null)
      // Stepping back a page avoids landing on an empty last page.
      const nextPage = rows.length === 1 && page > 1 ? page - 1 : page
      await load(nextPage, filter)
    } catch {
      flash('bad', 'Network error while deleting')
    } finally {
      setDeleting(false)
    }
  }

  /** Prints the current filter as a PDF via the browser's print dialog. */
  const exportPdf = () => {
    setExporting(true)
    try {
      const win = window.open('', '_blank', 'width=980,height=760')
      if (!win) {
        flash('bad', 'The browser blocked the print window. Allow pop-ups and try again.')
        return
      }
      const today = fmtDate(new Date().toISOString())
      const term = filter.search.trim()
      const rowsHtml = rows
        .map(
          (r, i) => `<tr>
        <td>${i + 1}</td>
        <td>${esc(r.DisCerNo ?? r.DisCerId)}</td>
        <td>${esc(fmtDate(r.DisCerDate))}</td>
        <td>${esc(r.PatientName ?? '')}</td>
        <td>${esc(r.Age ?? '')} ${esc(r.AgeType ?? '')}</td>
        <td>${esc(r.Sex ?? '')}</td>
        <td>${esc(r.AdmitionId ?? '')}</td>
        <td>${esc(r.Bed ?? '')}</td>
        <td>${esc(dischargeTypeLabel(r.DiscType))}</td>
      </tr>`
        )
        .join('')
      win.document.write(`<!doctype html><html><head><title>Discharge Register</title><style>
        body{font-family:'Segoe UI',Arial,sans-serif;font-size:11px;color:#0f172a;margin:18px}
        h1{font-size:16px;margin:0 0 4px} .meta{color:#64748b;font-size:10px;margin-bottom:10px}
        table{width:100%;border-collapse:collapse} th,td{border:1px solid #cbd5e1;padding:4px 6px;text-align:left}
        th{background:#f1f5f9;font-size:9px;text-transform:uppercase;letter-spacing:.04em}
        @page{size:A4 landscape;margin:10mm}
      </style></head><body>
        <h1>Discharge Register</h1>
        <div class="meta">${esc(today)} &middot; ${total} record(s) &middot; page ${page} of ${totalPages || 1}
          ${filter.fromDate || filter.toDate ? ` &middot; ${esc(filter.fromDate || 'any')} to ${esc(filter.toDate || 'any')}` : ''}
          ${term ? ` &middot; ${esc(FIELDS.find(([f]) => f === filter.field)?.[1] ?? '')}: ${esc(term)}` : ''}
          ${filter.discType !== '' ? ` &middot; ${esc(typeLabelOf(filter.discType))}` : ''}
        </div>
        <table><thead><tr>
          <th>#</th><th>Discharge No</th><th>Date</th><th>Patient</th><th>Age</th><th>Sex</th>
          <th>Admission</th><th>Bed</th><th>Type</th>
        </tr></thead><tbody>${rowsHtml}</tbody></table>
      </body></html>`)
      win.document.close()
      win.focus()
      setTimeout(() => win.print(), 400)
    } catch {
      flash('bad', 'Could not open the export window')
    } finally {
      setExporting(false)
    }
  }

  /** CSV register export (parity with the legacy Word/Excel/CSV exports). */
  const exportCsv = () => {
    if (rows.length === 0) return
    const head = ['SL', 'Discharge No', 'Discharge Date', 'Discharge Time', 'Patient Name', 'Admission No', 'Admission Date', 'Phone', 'Age', 'Sex', 'Discharge Type']
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const lines = [head.join(',')]
    rows.forEach((r, i) => {
      lines.push(
        [
          i + 1,
          q(r.DisCerNo ?? r.DisCerId),
          q(fmtDate(r.DisCerDate)),
          q(r.DisCerTime ?? ''),
          q(r.PatientName ?? ''),
          q(r.AdmitionId ?? ''),
          q(fmtDate((r as unknown as Record<string, unknown>).AdmitionDate)),
          q(r.PhoneNo ?? ''),
          q(r.Age ?? ''),
          q(r.Sex ?? ''),
          q(dischargeTypeLabel(r.DiscType)),
        ].join(',')
      )
    })
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Discharge_Register_${filter.fromDate || 'any'}_to_${filter.toDate || 'any'}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  /** Always lists every outcome, with 0 for ones absent from the range. */
  const typeOptions = useMemo(() => {
    const counts = new Map<string, number>()
    let unknown = 0
    for (const t of typeCounts) {
      const key = t.DiscType === null ? '' : String(t.DiscType)
      const n = Number(t.count) || 0
      if (!key) {
        unknown += n
        continue
      }
      counts.set(key, (counts.get(key) ?? 0) + n)
    }
    const allCount = typeCounts.reduce((n, t) => n + (Number(t.count) || 0), 0)
    const options = [{ code: '', label: 'All', count: allCount }]
    for (const d of DISCHARGE_TYPES) {
      options.push({ code: String(d.value), label: d.label, count: counts.get(String(d.value)) ?? 0 })
    }
    if (unknown > 0) options.push({ code: NULL_TYPE, label: 'Unspecified', count: unknown })
    return options
  }, [typeCounts])

  const dateActive = Boolean(filter.fromDate || filter.toDate)
  const canPrev = page > 1 && !loading
  const canNext = page < totalPages && !loading

  return (
    <>
    <div className={`flex min-h-full flex-col gap-4 p-4 lg:p-6 ${previewId ? 'print:hidden' : ''}`}>
      <DischargeHero
        eyebrow="Indoor · Medical records"
        title="Discharge Register"
        icon={<DoorOpen className="h-5 w-5" />}
        subtitle={
          <>
            {total.toLocaleString('en-IN')} certificate{total === 1 ? '' : 's'} in this view
            {filter.discType !== '' ? ` · ${dischargeTypeLabel(filter.discType)}` : ''}
          </>
        }
      >
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportPdf}
            disabled={exporting || rows.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-3.5 text-[11px] font-black text-white transition-all hover:bg-white/20 disabled:opacity-40"
          >
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
            Export PDF
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={rows.length === 0}
            title="Download the current register as CSV"
            className="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-3.5 text-[11px] font-black text-white transition-all hover:bg-white/20 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => router.push('/discharge/add')}
            className="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Plus className="h-3.5 w-3.5" /> New Discharge
          </button>
        </div>
      </DischargeHero>

      {/* ── Related links (parity map: legacy sidebar + due-details shortcuts) ── */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-3xl border border-amber-100 bg-amber-50/60 px-4 py-2 text-[11px] font-bold text-slate-600">
        <span className="font-black uppercase tracking-[0.12em] text-amber-600/80">Related:</span>
        <a href="/PatientRegistrationList" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Admission List</a>
        <a href="/discharge/add" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">New Discharge</a>
        <a href="/BedTransfer" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Bed Transfer</a>
        <a href="/PatientWiseDueDetails" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Patient Due Details</a>
        <a href="/fina-bill-list2" className="rounded-full bg-white px-2.5 py-1 ring-1 ring-amber-200/70 transition hover:bg-amber-500 hover:text-white">Final Bill Query</a>
        <span className="ml-auto hidden font-mono font-semibold text-slate-400 md:inline">deep link: ?admissionId=…</span>
      </div>

      {notice ? (
        <div
          className={`rise-in flex items-center gap-2 rounded-2xl px-4 py-2.5 text-[11px] font-bold shadow-sm ${
            notice.tone === 'ok'
              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
              : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
          }`}
        >
          {notice.tone === 'ok' ? <Filter className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
          {notice.text}
        </div>
      ) : null}

      {/* Filters */}
      <section className="rounded-3xl border border-white bg-white p-4 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[210px] flex-1">
            <label className={filterLabel}>Search</label>
            <div className="relative">
              {filter.field === 'phone' ? (
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              ) : filter.field === 'name' ? (
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              ) : (
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              )}
              <input
                className={`${inputCls} pl-10 ${filter.field === 'phone' ? 'font-mono tabular-nums' : ''}`}
                value={filter.search}
                onChange={(e) => setFilter((f) => ({ ...f, search: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') apply({ search: filter.search })
                }}
                placeholder={FIELDS.find(([f]) => f === filter.field)?.[2]}
              />
            </div>
          </div>

          <div className="min-w-[150px] flex-1">
            <label className={filterLabel}>From Date</label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                className={`${inputCls} pl-10 tabular-nums`}
                value={filter.fromDate}
                max={filter.toDate || undefined}
                onChange={(e) => apply({ fromDate: e.target.value })}
              />
            </div>
          </div>
          <div className="min-w-[150px] flex-1">
            <label className={filterLabel}>To Date</label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="date"
                className={`${inputCls} pl-10 tabular-nums`}
                value={filter.toDate}
                min={filter.fromDate || undefined}
                onChange={(e) => apply({ toDate: e.target.value })}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => apply({ search: filter.search })}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 text-[11px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110 active:scale-[0.97]"
          >
            <Search className="h-3.5 w-3.5" /> Search
          </button>
          <button
            type="button"
            onClick={resetAll}
            title="Clear the saved filter and restore the last 30 days"
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-5 text-[11px] font-black text-slate-500 shadow-sm transition-all hover:bg-slate-50 active:scale-[0.97]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <Filter className="h-3 w-3 text-slate-300" />
          {FIELDS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => apply({ field: value, search: '' })}
              className={`rounded-xl px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.1em] transition-all ${
                filter.field === value
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30'
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}

          <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />
          <span className="text-[10px] font-black uppercase tracking-[0.1em] text-slate-400">Type</span>
          {typeOptions.map((o) => (
            <button
              key={o.code || 'all'}
              type="button"
              onClick={() => apply({ discType: o.code })}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.1em] transition-all ${
                filter.discType === o.code
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30'
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}
            >
              {o.label}
              <span
                className={`rounded-md px-1 py-px text-[9px] font-black tabular-nums ${
                  filter.discType === o.code
                    ? 'bg-white/25 text-white'
                    : 'bg-white text-slate-400'
                }`}
              >
                {o.count}
              </span>
            </button>
          ))}

          {dateActive ? (
            <button
              type="button"
              onClick={() => apply({ fromDate: '', toDate: '' })}
              className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-rose-600 ring-1 ring-rose-200 transition-all hover:bg-rose-100"
            >
              <X className="h-3 w-3" /> Clear dates
            </button>
          ) : null}

          <span className="ml-auto text-[10px] font-bold text-slate-400">
            Filter is kept until you press Reset
          </span>
        </div>

        {dateActive ? (
          <p className="mt-2 flex items-start gap-1.5 text-[10px] font-semibold text-amber-700">
            <AlertTriangle className="mt-px h-3 w-3 shrink-0" />
            <span>
              A large share of older certificates have no discharge date recorded, so a date range
              never includes them. Use &ldquo;Clear dates&rdquo; to search the whole register.
            </span>
          </p>
        ) : null}
      </section>

      {/* Table */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)]">
        <div className="scroll-warm min-h-0 flex-1 overflow-auto">
          <table className="w-full min-w-[1100px] border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gradient-to-r from-amber-950 via-orange-900 to-amber-950 text-left text-[10px] font-black uppercase tracking-[0.12em] text-white shadow-[0_2px_0_0_rgba(251,191,36,0.55)]">
                <th className="border-l-[3px] border-l-transparent px-3 py-3">Actions</th>
                <th className="px-3 py-3">Discharge No</th>
                <th className="px-3 py-3">Patient</th>
                <th className="px-3 py-3">Admission</th>
                <th className="px-3 py-3">Discharge Date</th>
                <th className="px-3 py-3">Phone</th>
                <th className="px-3 py-3">Bed</th>
                <th className="px-3 py-3">Department</th>
                <th className="px-3 py-3 text-center">Type of Discharge</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-3 py-14 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-amber-500" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-14 text-center">
                    <p className="text-slate-400">No discharge certificates match this filter.</p>
                    <button
                      type="button"
                      onClick={resetAll}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-[10px] font-black text-slate-500 transition-all hover:bg-slate-200"
                    >
                      <RotateCcw className="h-3 w-3" /> Clear the filter
                    </button>
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const isFinal = row.DiscType === 3 || row.DiscType === 7
                  return (
                    <tr
                      key={row.DisCerId}
                      className={`group border-b border-slate-100 transition-colors last:border-0 ${typeRail(
                        row.DiscType
                      )} odd:bg-white even:bg-slate-50/70 hover:bg-gradient-to-r hover:from-amber-50 hover:to-white`}
                    >
                      <td className="whitespace-nowrap px-2.5 py-1.5">
                        <span className="inline-flex gap-1">
                          <button
                            type="button"
                            title="View summary"
                            onClick={() => go(row, 'view')}
                            className="rounded-lg p-1.5 text-cyan-500 transition-all hover:bg-cyan-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Edit discharge"
                            onClick={() => go(row, 'edit')}
                            className="rounded-lg p-1.5 text-violet-500 transition-all hover:bg-violet-50"
                          >
                            <PencilLine className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Write the summary"
                            onClick={() => router.push(`/discharge/${encodeURIComponent(row.DisCerId)}/advice`)}
                            className="rounded-lg p-1.5 text-amber-500 transition-all hover:bg-amber-50"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Open Diet Chart"
                            onClick={() =>
                              router.push(
                                `/PatientDietChart?admitionId=${encodeURIComponent(row.AdmitionId ?? '')}&disCerId=${encodeURIComponent(row.DisCerId)}`
                              )
                            }
                            className="rounded-lg p-1.5 text-emerald-600 transition-all hover:bg-emerald-50"
                          >
                            <Utensils className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete this certificate"
                            onClick={() => setConfirm(row)}
                            className="rounded-lg p-1.5 text-rose-500 transition-all hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <span className="block">
                          <span className="rounded-lg bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-black tabular-nums text-indigo-700 ring-1 ring-inset ring-indigo-100">
                            {row.DisCerNo ?? row.DisCerId}
                          </span>
                          {isFinal ? (
                            <span className="mt-1 block text-[9px] font-black uppercase tracking-wider text-rose-500">
                              Ends the admission
                            </span>
                          ) : null}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <span className="flex items-center gap-2">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-[10px] font-black text-white shadow-sm ring-1 ring-white/30 ${toneFor(
                              row.DisCerId
                            )}`}
                          >
                            {initialsOf(row.PatientName)}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-bold text-slate-800">
                              {row.PatientName ?? '-'}
                            </span>
                            <span className="block text-[10px] font-semibold text-slate-400">
                              <AgeText age={row.Age} ageType={row.AgeType} /> ·{' '}
                              <SexText sex={row.Sex} />
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-600">
                        {row.AdmitionId ?? '-'}
                      </td>
                      <td className="px-2.5 py-1.5">
                        {row.DisCerDate ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2 py-0.5 font-semibold tabular-nums text-slate-600 ring-1 ring-inset ring-slate-100">
                            <CalendarDays className="h-3 w-3 shrink-0 text-amber-400" />
                            {fmtDate(row.DisCerDate)}
                            {row.DisCerTime ? (
                              <span className="font-mono text-[10px] text-slate-400">{row.DisCerTime}</span>
                            ) : null}
                          </span>
                        ) : (
                          <span
                            title="No discharge date is recorded on this certificate"
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600"
                          >
                            <AlertTriangle className="h-3 w-3" /> Not recorded
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5">
                        {row.PhoneNo ? (
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold tabular-nums text-teal-700">
                            <Phone className="h-3 w-3 shrink-0 text-teal-400" />
                            {row.PhoneNo}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5">
                        {row.Bed ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 px-2 py-0.5 font-mono text-[11px] font-black text-white shadow-sm shadow-violet-500/30">
                            <BedDouble className="h-3 w-3" />
                            {row.Bed}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="max-w-[150px] truncate px-2.5 py-1.5" title={row.DepartmentName ?? ''}>
                        {row.DepartmentName ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 ring-1 ring-inset ring-sky-100">
                            <MapPin className="h-3 w-3 shrink-0 text-sky-400" />
                            <span className="truncate">{row.DepartmentName}</span>
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-center">
                        <DischargeTypeBadge value={row.DiscType} />
                        {Number(row.MedicineCount ?? 0) > 0 ? (
                          <span className="mt-1 block text-[9px] font-bold text-slate-400">
                            {row.MedicineCount} medicine line{Number(row.MedicineCount) === 1 ? '' : 's'}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3">
          <span className="text-[11px] font-bold text-slate-500">
            {loading && !ready ? 'Loading…' : `Page ${page} of ${totalPages || 1} · ${total.toLocaleString('en-IN')} records`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => load(page - 1, filter)}
              disabled={!canPrev}
              className="inline-flex h-8 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 text-[11px] font-black text-slate-600 shadow-sm transition-all hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => load(page + 1, filter)}
              disabled={!canNext}
              className="inline-flex h-8 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 text-[11px] font-black text-slate-600 shadow-sm transition-all hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Delete confirmation */}
      {confirm ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirm(null)
          }}
        >
          <div className="rise-in w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="bg-gradient-to-r from-rose-500 to-pink-600 px-5 py-3 text-white">
              <h2 className="text-sm font-black">Delete this discharge certificate?</h2>
            </div>
            <div className="space-y-2 px-5 py-4 text-[11px] font-semibold text-slate-600">
              <p>
                <span className="font-black text-slate-800">{confirm.DisCerNo ?? confirm.DisCerId}</span> for{' '}
                <span className="font-black text-slate-800">{confirm.PatientName ?? 'this patient'}</span> will be
                removed.
              </p>
              <p className="rounded-2xl bg-rose-50 px-3 py-2 text-rose-700">
                This also deletes the medicine lines and the diagnosis, complaints, past history and
                investigation entries attached to it. It cannot be undone.
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <button
                type="button"
                onClick={() => setConfirm(null)}
                className="inline-flex h-9 items-center rounded-2xl border border-slate-200 bg-white px-4 text-[11px] font-black text-slate-600 transition-all hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={remove}
                disabled={deleting}
                className="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-600 px-4 text-[11px] font-black text-white transition-all hover:brightness-110 disabled:opacity-50"
              >
                {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ── Summary popup: medicines | summary & blocks | linked records ── */}
      {viewId ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-4"
          onClick={() => setViewId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Discharge summary"
            className="rise-in flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-amber-300 via-orange-400 to-rose-400 p-1 shadow-2xl shadow-orange-950/40"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[20px] bg-slate-50">
              <div className="scroll-warm min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
                <DischargeSummary
                key={viewId}
                disCerId={viewId}
                embedded
                onClose={() => setViewId(null)}
                onPrintPreview={() => {
                  setViewId(null)
                  setPreviewId(viewId)
                }}
              />
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {/* ── Edit popup (same form as the edit route) ── */}
      {editId ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-4"
          onClick={() => setEditId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit discharge"
            className="rise-in flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-amber-300 via-orange-400 to-rose-400 p-1 shadow-2xl shadow-orange-950/40"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[20px] bg-slate-50">
              <div className="scroll-warm min-h-0 flex-1 overflow-y-auto">
                <DischargeWorkspace
                  key={editId}
                  disCerId={editId}
                  onClose={() => setEditId(null)}
                  onSaved={() => {
                    setEditId(null)
                    void load(page, filter)
                  }}
                  onPrintPreview={(id) => {
                    setEditId(null)
                    setPreviewId(id)
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}

    </div>
      {/* ── Print preview popup (same sheet as the print route) ── */}
      {previewId ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm print:bg-white print:p-0 sm:p-4"
          onClick={() => setPreviewId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Print preview"
            className="rise-in flex h-[92vh] w-full max-w-[210mm] flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-amber-300 via-orange-400 to-rose-400 p-1 shadow-2xl shadow-orange-950/40 print:h-auto print:max-w-none print:bg-none print:p-0 print:shadow-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[20px] bg-white print:rounded-none">
              <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-4 py-2.5 print:hidden">
                <span className="font-mono text-[11px] font-black text-slate-700">
                  Print preview · {previewId}
                </span>
                <span className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={printPreviewSheet}
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 text-[10px] font-black text-white shadow-lg shadow-amber-500/30 transition-all hover:brightness-110"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewId(null)}
                    title="Close preview"
                    className="rounded-xl p-1.5 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </span>
              </div>
              <div className="scroll-warm min-h-0 flex-1 overflow-y-auto bg-slate-100 p-3 sm:p-4 print:overflow-visible print:bg-white print:p-0">
                <div id="discharge-print-sheet">
                  <DischargePrintSheet key={previewId} disCerId={previewId} />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** '' is every outcome, 'null' is a NULL DiscType, anything else is 0-7. */
function typeLabelOf(code: string): string {
  if (code === NULL_TYPE) return 'Unspecified'
  return dischargeTypeLabel(code) || 'Unspecified'
}
