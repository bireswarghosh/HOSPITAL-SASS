'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

export type InventoryRow = Record<string, unknown>

export type InventoryColumn = {
  header: string
  accessor?: string
  width?: string
  render?: (row: InventoryRow) => ReactNode
}

export type InventoryField = {
  name: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'date' | 'email' | 'select'
  required?: boolean
  options?: { value: string; label: string }[]
}

export type InventoryPageConfig = {
  slug: string
  title: string
  subtitle: string
  columns: InventoryColumn[]
  fields: InventoryField[]
  data: InventoryRow[]
  searchPlaceholder?: string
  pageSize?: number
  canAdd?: boolean
  canEdit?: boolean
  canDelete?: boolean
  addLabel?: string
}

const inputClass =
  'h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100'

const labelClass = 'mb-1 block text-[10px] font-black uppercase tracking-widest text-slate-500'

function money(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  if (!Number.isFinite(n)) return String(value)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(n)
}

function isMoneyColumn(column: InventoryColumn): boolean {
  const key = (column.accessor ?? column.header).toLowerCase()
  return /(price|amount|total|cost|credit_limit|estimated_loss|value|balance|mrp|rate)/.test(key)
}

function isDateColumn(column: InventoryColumn): boolean {
  const key = (column.accessor ?? column.header).toLowerCase()
  return /(date|created_at|updated_at|time)/.test(key)
}

function isStatusColumn(column: InventoryColumn): boolean {
  const key = (column.accessor ?? column.header).toLowerCase()
  return /(status|severity|priority|read|stage)/.test(key)
}

function formatDate(value: unknown, withTime: boolean): string {
  if (!value) return '—'
  const date = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return String(value)
  return withTime ? date.toLocaleString() : date.toLocaleDateString()
}

function statusTone(value: string): string {
  const v = value.toLowerCase()
  if (/(active|approved|completed|received|issued|verified|matched|success|read|closed|resolved|delivered)/.test(v)) {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-200'
  }
  if (/(pending|draft|scheduled|in_progress|in transit|partially|processing|open|low|warning)/.test(v)) {
    return 'bg-amber-50 text-amber-700 ring-amber-200'
  }
  if (/(rejected|cancelled|expired|damaged|critical|failed|inactive|missing|high|urgent)/.test(v)) {
    return 'bg-rose-50 text-rose-700 ring-rose-200'
  }
  if (/(medium|info|info|normal)/.test(v)) return 'bg-sky-50 text-sky-700 ring-sky-200'
  return 'bg-slate-50 text-slate-600 ring-slate-200'
}

function StatusPill({ value }: { value: string }) {
  const label = value === '1' || value === 'true' ? 'Active' : value === '0' || value === 'false' ? 'Inactive' : value
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide ring-1 ring-inset ${statusTone(label)}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {label}
    </span>
  )
}

function emptyForm(fields: InventoryField[], row?: InventoryRow | null): Record<string, string> {
  return Object.fromEntries(
    fields.map((field) => [
      field.name,
      row?.[field.name] !== undefined && row?.[field.name] !== null ? String(row[field.name]) : '',
    ])
  )
}

export default function InventoryListPage({ config }: { config: InventoryPageConfig }) {
  const storageKey = `lords-inventory:${config.slug}`
  const [rows, setRows] = useState<InventoryRow[]>(() => config.data.map((row) => ({ ...row })))
  const [hydrated, setHydrated] = useState(false)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(config.pageSize ?? 10)
  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState<InventoryRow | null>(null)
  const [viewItem, setViewItem] = useState<InventoryRow | null>(null)
  const [form, setForm] = useState<Record<string, string>>(() => emptyForm(config.fields))
  const [formError, setFormError] = useState('')

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHydrated(true)
    try {
      const saved = window.localStorage.getItem(storageKey)
      if (saved) {
        const parsed = JSON.parse(saved) as InventoryRow[]
        if (Array.isArray(parsed) && parsed.length > 0) setRows(parsed)
      }
    } catch {
      /* storage unavailable */
    }
  }, [storageKey])

  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(rows))
    } catch {
      /* storage unavailable */
    }
  }, [rows, hydrated, storageKey])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((row) =>
      Object.values(row).some((value) => String(value ?? '').toLowerCase().includes(q))
    )
  }, [rows, query])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const visible = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize]
  )

  useEffect(() => {
    if (page > totalPages) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPage(totalPages)
    }
  }, [page, totalPages])

  const statusCounts = useMemo(() => {
    const counts = { active: 0, pending: 0, other: 0 }
    for (const row of rows) {
      const raw = String(row.status ?? row.severity ?? row.is_read ?? '').toLowerCase()
      if (/(active|approved|completed|received|issued|verified|matched|success|read|1$|true)/.test(raw)) counts.active += 1
      else if (/(pending|draft|scheduled|in_progress|open|warning)/.test(raw)) counts.pending += 1
      else counts.other += 1
    }
    return counts
  }, [rows])

  const openAdd = () => {
    setEditItem(null)
    setForm(emptyForm(config.fields))
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (row: InventoryRow) => {
    setEditItem(row)
    setForm(emptyForm(config.fields, row))
    setFormError('')
    setModalOpen(true)
  }

  const save = () => {
    for (const field of config.fields) {
      if (field.required && !form[field.name]?.trim()) {
        setFormError(`${field.label} is required`)
        return
      }
    }
    const next: InventoryRow = { ...form }
    for (const field of config.fields) {
      if (field.type === 'number' && next[field.name] !== '') {
        const n = Number(next[field.name])
        next[field.name] = Number.isFinite(n) ? n : next[field.name]
      }
    }
    if (editItem) {
      setRows((prev) => prev.map((row) => (row.id === editItem.id ? { ...row, ...next } : row)))
    } else {
      const maxId = rows.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0)
      setRows((prev) => [{ id: maxId + 1, ...next, created_at: new Date().toISOString() }, ...prev])
    }
    setModalOpen(false)
    setEditItem(null)
  }

  const remove = async (row: InventoryRow) => {
    if (!(await swalConfirm('Delete this record? This cannot be undone.'))) return
    setRows((prev) => prev.filter((item) => item.id !== row.id))
  }

  const exportCsv = () => {
    const columns = config.columns.filter((column) => column.accessor)
    const header = columns.map((column) => column.header)
    const lines = filtered.map((row) =>
      columns.map((column) => {
        const value = row[column.accessor as string]
        return `"${String(value ?? '').replace(/"/g, '""')}"`
      }).join(',')
    )
    const csv = [header.join(','), ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${config.slug}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const print = () => {
    const win = window.open('', '_blank')
    if (!win) return
    const columns = config.columns.filter((column) => column.accessor)
    const th = columns.map((column) => `<th>${column.header}</th>`).join('')
    const body = filtered
      .map(
        (row) =>
          `<tr>${columns
            .map((column) => `<td>${String(row[column.accessor as string] ?? '')}</td>`)
            .join('')}</tr>`
      )
      .join('')
    win.document.write(`<!doctype html><html><head><title>${config.title}</title>
      <style>
        @page{size:A4 landscape;margin:10mm}body{font-family:Segoe UI,Arial,sans-serif;font-size:11px;color:#0f172a}
        h1{font-size:18px;margin:0 0 2px}h2{font-size:12px;font-weight:400;color:#64748b;margin:0 0 12px}
        table{width:100%;border-collapse:collapse}th{background:#0f172a;color:#fff;text-align:left;padding:6px;font-size:10px}
        td{border:1px solid #e2e8f0;padding:5px}tr:nth-child(even) td{background:#f8fafc}
        .foot{margin-top:12px;border-top:1px solid #cbd5e1;padding-top:4px;font-size:9px;color:#64748b}
      </style></head><body>
      <h1>${config.title}</h1><h2>${config.subtitle} · ${filtered.length} records · ${new Date().toLocaleString()}</h2>
      <table><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>
      <div class="foot">Generated by Lords Health Care · Inventory &amp; Store</div>
      <script>window.onload=()=>window.print()</script></body></html>`)
    win.document.close()
  }

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-cyan-950 to-slate-900 p-5 text-white shadow-xl shadow-cyan-950/20">
        <div className="absolute -right-16 -top-20 h-60 w-60 rounded-full bg-cyan-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
              <Package className="h-6 w-6 text-cyan-200" />
            </span>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-cyan-200">Inventory &amp; Store</p>
              <h1 className="mt-1 text-xl font-black tracking-tight">{config.title}</h1>
              <p className="mt-1 max-w-2xl text-xs text-slate-300">{config.subtitle}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-cyan-100 ring-1 ring-white/15">{rows.length} records</span>
                <span className="rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200 ring-1 ring-emerald-300/20">{statusCounts.active} active</span>
                <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-200 ring-1 ring-amber-300/20">{statusCounts.pending} pending</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={print} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20">
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20">
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            {config.canAdd !== false ? (
              <button type="button" onClick={openAdd} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-500 px-4 py-2 text-xs font-black text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:brightness-110">
                <Plus className="h-3.5 w-3.5" /> {config.addLabel ?? 'Add New'}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1) }}
              placeholder={config.searchPlaceholder ?? `Search ${config.title.toLowerCase()}...`}
              className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
            />
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <span>Rows</span>
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }} className="h-8 rounded-lg border border-slate-200 bg-white px-2 font-bold">
              {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <span className="rounded-full bg-white px-2.5 py-1 font-bold text-slate-600 ring-1 ring-slate-200">{filtered.length} matches</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                {config.columns.map((column, index) => (
                  <th key={`${column.header}-${index}`} className="whitespace-nowrap px-3 py-3 font-black" style={column.width ? { width: column.width } : undefined}>
                    {column.header}
                  </th>
                ))}
                <th className="px-3 py-3 text-center font-black">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={config.columns.length + 1} className="px-4 py-14 text-center">
                    <AlertTriangle className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-bold text-slate-600">No records found</p>
                    <p className="text-[11px] text-slate-400">Try a different search or add a new record.</p>
                  </td>
                </tr>
              ) : (
                visible.map((row, rowIndex) => (
                  <tr key={String(row.id ?? rowIndex)} className="border-b border-slate-50 align-top last:border-0 hover:bg-cyan-50/30">
                    {config.columns.map((column, columnIndex) => {
                      const raw = column.accessor ? row[column.accessor] : ''
                      return (
                        <td key={`${column.header}-${columnIndex}`} className="px-3 py-2.5 text-slate-600">
                          {column.render ? (
                            column.render(row)
                          ) : isStatusColumn(column) ? (
                            raw === undefined || raw === null || raw === '' ? '—' : <StatusPill value={String(raw)} />
                          ) : isMoneyColumn(column) ? (
                            <span className="font-semibold text-slate-700">{money(raw)}</span>
                          ) : isDateColumn(column) ? (
                            <span className="whitespace-nowrap text-[11px]">{formatDate(raw, /time|created_at/.test(column.accessor ?? ''))}</span>
                          ) : (
                            <span className={(column.accessor ?? '').includes('name') ? 'font-semibold text-slate-800' : ''}>
                              {String(raw ?? '—')}
                            </span>
                          )}
                        </td>
                      )
                    })}
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        <button type="button" onClick={() => setViewItem(row)} title="View" className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-50">
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {config.canEdit !== false ? (
                          <button type="button" onClick={() => openEdit(row)} title="Edit" className="rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-500 p-1.5 text-white shadow transition hover:brightness-110">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        {config.canDelete !== false ? (
                          <button type="button" onClick={() => void remove(row)} title="Delete" className="rounded-lg bg-gradient-to-r from-rose-500 to-red-500 p-1.5 text-white shadow transition hover:brightness-110">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500">
          <span>Showing {filtered.length === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} of {filtered.length}</span>
          <div className="flex items-center gap-1">
            <button type="button" disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold disabled:opacity-40">
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="px-2 font-bold text-slate-700">{page} / {totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold disabled:opacity-40">
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Add/Edit */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setModalOpen(false)} />
          <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center gap-3 bg-gradient-to-r from-slate-950 via-cyan-950 to-slate-900 px-5 py-4 text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10"><Package className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-black">{editItem ? `Edit ${config.title}` : `Add ${config.title}`}</h2>
                <p className="text-[10px] text-slate-300">{config.subtitle}</p>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-1.5 hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {formError ? <p className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600 ring-1 ring-inset ring-rose-200">{formError}</p> : null}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {config.fields.map((field) => (
                  <label key={field.name} className={`block ${field.type === 'textarea' ? 'sm:col-span-2' : ''}`}>
                    <span className={labelClass}>{field.label}{field.required ? <span className="ml-0.5 text-rose-500">*</span> : null}</span>
                    {field.type === 'textarea' ? (
                      <textarea
                        rows={3}
                        value={form[field.name] ?? ''}
                        onChange={(e) => setForm((prev) => ({ ...prev, [field.name]: e.target.value }))}
                        className={`${inputClass} h-auto py-2`}
                      />
                    ) : field.type === 'select' ? (
                      <select
                        value={form[field.name] ?? ''}
                        onChange={(e) => setForm((prev) => ({ ...prev, [field.name]: e.target.value }))}
                        className={inputClass}
                      >
                        <option value="">Select {field.label}</option>
                        {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    ) : (
                      <input
                        type={field.type}
                        value={form[field.name] ?? ''}
                        onChange={(e) => setForm((prev) => ({ ...prev, [field.name]: e.target.value }))}
                        className={inputClass}
                      />
                    )}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">Cancel</button>
              <button type="button" onClick={save} className="rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 px-5 py-2 text-xs font-black text-white shadow hover:brightness-110">
                {editItem ? 'Save Changes' : 'Create Record'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* View */}
      {viewItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setViewItem(null)} />
          <div className="relative flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center gap-3 bg-gradient-to-r from-slate-950 via-cyan-950 to-slate-900 px-5 py-4 text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10"><CheckCircle2 className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-black">{config.title} record</h2>
                <p className="text-[10px] text-slate-300">ID: {String(viewItem.id ?? '—')}</p>
              </div>
              <button type="button" onClick={() => setViewItem(null)} className="rounded-lg p-1.5 hover:bg-white/10"><X className="h-4 w-4" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {config.fields.map((field) => (
                  <div key={field.name} className={`rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 ${field.type === 'textarea' ? 'sm:col-span-2' : ''}`}>
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{field.label}</p>
                    <p className="mt-0.5 break-words text-xs font-semibold text-slate-700">{String(viewItem[field.name] ?? '—')}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end border-t border-slate-100 p-4">
              <button type="button" onClick={() => setViewItem(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">Close</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
