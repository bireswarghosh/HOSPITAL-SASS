'use client'

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  BadgeCheck,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Filter,
  HeartPulse,
  IndianRupee,
  Loader2,
  Package,
  Pencil,
  Pill,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react'

type MasterRow = {
  medicine_id: number
  record_type: string | null
  generic_name: string
  brand_name: string | null
  composition: string | null
  strength: string | null
  form: string | null
  route: string | null
  category: string | null
  subcategory: string | null
  indication: string | null
  how_to_use: string | null
  adult_dose: string | null
  precautions: string | null
  side_effects: string | null
  prescription_required: string | null
  manufacturer: string | null
  pack_size: string | null
  verification_status: string | null
  mrp: string | number | null
}

type MasterResponse = {
  success: boolean
  message?: string
  data: MasterRow[]
  pagination: { page: number; limit: number; total: number; totalPages: number }
  stats: { totalAll: number; genericCount: number; prescriptions: { label: string; count: number }[] }
  filters: { forms: string[]; categories: string[] }
}

const inputClass = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'

export default function GenericMedicineMasterTab() {
  const [rows, setRows] = useState<MasterRow[]>([])
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 })
  const [stats, setStats] = useState<MasterResponse['stats']>({ totalAll: 0, genericCount: 0, prescriptions: [] })
  const [filters, setFilters] = useState<MasterResponse['filters']>({ forms: [], categories: [] })
  const [page, setPage] = useState(1)
  const [q, setQ] = useState('')
  const [form, setForm] = useState('')
  const [category, setCategory] = useState('')
  const [prescription, setPrescription] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [editingMrpId, setEditingMrpId] = useState<number | null>(null)
  const [mrpDraft, setMrpDraft] = useState('')
  const [mrpSaving, setMrpSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25' })
      if (q.trim()) params.set('q', q.trim())
      if (form) params.set('form', form)
      if (category) params.set('category', category)
      if (prescription) params.set('prescription', prescription)
      const response = await fetch(`/api/generic-medicines/master?${params}`, { cache: 'no-store' })
      const json = (await response.json()) as MasterResponse
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not load master')
      setRows(json.data)
      setPagination(json.pagination)
      setStats(json.stats)
      setFilters(json.filters)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load master')
    } finally {
      setLoading(false)
    }
  }, [page, q, form, category, prescription])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 250)
    return () => window.clearTimeout(timer)
  }, [load])

  const activeFilters = [q, form, category, prescription].filter(Boolean).length
  const clearFilters = () => {
    setQ('')
    setForm('')
    setCategory('')
    setPrescription('')
    setPage(1)
  }

  const beginMrpEdit = (row: MasterRow) => {
    setEditingMrpId(row.medicine_id)
    setMrpDraft(row.mrp === null || row.mrp === undefined ? '' : String(row.mrp))
  }

  const saveMrp = async (row: MasterRow) => {
    setMrpSaving(true)
    setError('')
    try {
      const response = await fetch(`/api/generic-medicines/master/${row.medicine_id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mrp: mrpDraft.trim() === '' ? null : Number(mrpDraft) }),
      })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not update MRP')
      setRows((current) => current.map((item) => item.medicine_id === row.medicine_id ? { ...item, mrp: json.data.mrp } : item))
      setEditingMrpId(null)
      setMrpDraft('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update MRP')
    } finally {
      setMrpSaving(false)
    }
  }

  const formatMrp = (value: string | number | null) => {
    if (value === null || value === undefined || value === '') return null
    const n = Number(value)
    if (!Number.isFinite(n)) return null
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(n)
  }

  const prescriptionStats = useMemo(() => {
    const map = new Map(stats.prescriptions.map((row) => [row.label.toLowerCase(), row.count]))
    return {
      required: map.get('yes') ?? map.get('required') ?? 0,
      notRequired: map.get('no') ?? map.get('not required') ?? 0,
    }
  }, [stats.prescriptions])

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 p-4 text-white shadow-lg">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="absolute right-[-3rem] top-[-4rem] h-48 w-48 rounded-full bg-cyan-500/25 blur-3xl" />
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 via-blue-600 to-indigo-600 shadow-lg shadow-cyan-500/30">
              <Pill className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-cyan-300">India Reference Database</p>
              <h2 className="text-lg font-black">Generic Medicine Master</h2>
              <p className="text-[11px] text-slate-300">20,000-row reference workbook, searchable by generic name, brand, composition or manufacturer.</p>
            </div>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-[10px] font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20 disabled:opacity-50">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        <div className="relative mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
          {[
            { label: 'Total rows', value: stats.totalAll.toLocaleString('en-IN'), icon: Pill, tone: 'from-sky-500 to-blue-600' },
            { label: 'Unique generics', value: stats.genericCount.toLocaleString('en-IN'), icon: BadgeCheck, tone: 'from-indigo-500 to-violet-600' },
            { label: 'Prescription', value: prescriptionStats.required.toLocaleString('en-IN'), icon: ShieldCheck, tone: 'from-amber-500 to-orange-600' },
            { label: 'Filtered results', value: pagination.total.toLocaleString('en-IN'), icon: Search, tone: 'from-emerald-500 to-teal-600' },
          ].map((stat) => (
            <div key={stat.label} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur">
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br ${stat.tone} text-white shadow`}>
                <stat.icon className="h-3.5 w-3.5" />
              </span>
              <span>
                <span className="block text-base leading-none font-black tabular-nums">{stat.value}</span>
                <span className="mt-1 block text-[8px] font-black uppercase tracking-[0.14em] text-slate-300">{stat.label}</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wide text-white"><Filter className="h-3 w-3" /> Filters{activeFilters ? <span className="rounded-full bg-cyan-400 px-1.5 py-0.5 text-[8px] text-slate-950">{activeFilters}</span> : null}</span>
          <span className="text-[10px] font-semibold text-slate-400">Search across 20,000 medicine reference rows</span>
          {activeFilters ? <button type="button" onClick={clearFilters} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-bold text-slate-600 hover:bg-slate-200"><X className="h-3 w-3" /> Clear</button> : null}
        </div>
        <div className="grid gap-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(event) => { setQ(event.target.value); setPage(1) }} placeholder="Search generic, brand, composition, manufacturer…" className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
          </div>
          <select value={form} onChange={(event) => { setForm(event.target.value); setPage(1) }} className={inputClass}>
            <option value="">All Forms</option>
            {filters.forms.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1) }} className={inputClass}>
            <option value="">All Categories</option>
            {filters.categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select value={prescription} onChange={(event) => { setPrescription(event.target.value); setPage(1) }} className={inputClass}>
            <option value="">All Prescription</option>
            <option value="Yes">Prescription required</option>
            <option value="No">No prescription</option>
            <option value="Verify product status">Verify status</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] font-semibold text-amber-800">
        <IndianRupee className="h-3.5 w-3.5" />
        MRP is not present in the source workbook. Use the <strong>Set MRP</strong> editor on each row with a verified price — unverified prices are left blank rather than guessed.
      </div>

      {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div> : null}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1380px] text-left text-xs">
            <thead className="sticky top-0 z-10 bg-gradient-to-r from-slate-50 via-slate-50 to-indigo-50/50 text-[9px] uppercase tracking-wide text-slate-500 shadow-sm">
              <tr>
                <th className="px-3 py-3 font-black">Medicine</th>
                <th className="px-3 py-3 font-black">Composition</th>
                <th className="px-3 py-3 font-black">Strength / Form</th>
                <th className="px-3 py-3 font-black">Category</th>
                <th className="px-3 py-3 font-black">Rx</th>
                <th className="px-3 py-3 font-black">Manufacturer</th>
                <th className="px-3 py-3 text-right font-black">MRP</th>
                <th className="px-3 py-3 font-black">Verification</th>
                <th className="px-2 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={9} className="px-3 py-16 text-center"><span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading Generic Medicine Master…</span></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={9} className="px-3 py-16 text-center text-sm font-semibold text-slate-400">No records match these filters.</td></tr>
              ) : rows.map((row, index) => {
                const mrp = formatMrp(row.mrp)
                const expanded = expandedId === row.medicine_id
                const clinicalDetails = [
                  { label: 'Indication', value: row.indication, icon: HeartPulse, card: 'border-sky-100 bg-gradient-to-br from-sky-50 to-white', iconTone: 'from-sky-500 to-blue-600' },
                  { label: 'How to use', value: row.how_to_use, icon: BookOpen, card: 'border-emerald-100 bg-gradient-to-br from-emerald-50 to-white', iconTone: 'from-emerald-500 to-teal-600' },
                  { label: 'Adult dose', value: row.adult_dose, icon: Pill, card: 'border-amber-100 bg-gradient-to-br from-amber-50 to-white', iconTone: 'from-amber-500 to-orange-600' },
                  { label: 'Precautions', value: row.precautions, icon: ShieldAlert, card: 'border-rose-100 bg-gradient-to-br from-rose-50 to-white', iconTone: 'from-rose-500 to-red-600' },
                  { label: 'Side effects', value: row.side_effects, icon: AlertTriangle, card: 'border-violet-100 bg-gradient-to-br from-violet-50 to-white', iconTone: 'from-violet-500 to-fuchsia-600' },
                  { label: 'Pack size', value: row.pack_size, icon: Package, card: 'border-indigo-100 bg-gradient-to-br from-indigo-50 to-white', iconTone: 'from-indigo-500 to-cyan-600' },
                ]
                return (
                  <Fragment key={row.medicine_id}>
                    <tr className={`align-top transition hover:bg-indigo-50/40 ${index % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'}`}>
                      <td className="px-3 py-3">
                        <div className="flex items-start gap-2">
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-50 to-violet-100 text-indigo-600 ring-1 ring-indigo-100"><Pill className="h-3.5 w-3.5" /></span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[9px] font-bold text-slate-400">#{row.medicine_id}</span>
                              {row.brand_name && !/not populated/i.test(row.brand_name) ? <span className="rounded bg-cyan-50 px-1.5 py-0.5 text-[8px] font-black text-cyan-700 ring-1 ring-cyan-100">{row.brand_name}</span> : null}
                            </div>
                            <p className="font-black text-slate-900">{row.generic_name}</p>
                            <p className="text-[9px] text-slate-400">{row.record_type ?? 'Generic reference'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[260px] px-3 py-3 text-[10px] leading-relaxed text-slate-600">
                        <p className="line-clamp-3">{row.composition ?? '—'}</p>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          <span className="rounded-md bg-sky-50 px-1.5 py-0.5 font-bold text-sky-700 ring-1 ring-sky-100">{row.strength ?? '—'}</span>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-bold text-slate-600">{row.form ?? '—'}</span>
                        </div>
                        <p className="mt-1 text-[9px] text-slate-400">{row.route ?? ''}</p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-slate-700">{row.category ?? '—'}</p>
                        <p className="text-[9px] text-slate-400">{row.subcategory ?? ''}</p>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-black ${/^yes$/i.test(row.prescription_required ?? '') ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-100' : /^no$/i.test(row.prescription_required ?? '') ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100' : 'bg-slate-100 text-slate-500'}`}>
                          {row.prescription_required ?? '—'}
                        </span>
                      </td>
                      <td className="max-w-[170px] px-3 py-3 text-[10px] text-slate-600">{row.manufacturer ?? '—'}</td>
                      <td className="px-3 py-3 text-right">
                        {editingMrpId === row.medicine_id ? (
                          <div className="flex items-center justify-end gap-1">
                            <input
                              value={mrpDraft}
                              onChange={(event) => setMrpDraft(event.target.value)}
                              inputMode="decimal"
                              autoFocus
                              placeholder="0.00"
                              className="h-7 w-20 rounded-md border border-indigo-200 bg-white px-1.5 text-right text-[11px] font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-100"
                            />
                            <button type="button" onClick={() => void saveMrp(row)} disabled={mrpSaving} className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500 text-white disabled:opacity-50" title="Save MRP"><Check className="h-3 w-3" /></button>
                            <button type="button" onClick={() => setEditingMrpId(null)} disabled={mrpSaving} className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-200 text-slate-600 disabled:opacity-50" title="Cancel"><X className="h-3 w-3" /></button>
                          </div>
                        ) : (
                          <button type="button" onClick={() => beginMrpEdit(row)} className="group/mrp inline-flex items-center gap-1 rounded-lg px-2 py-1 text-right transition hover:bg-indigo-50" title="Set verified MRP">
                            {mrp ? <span className="font-black text-emerald-700">{mrp}</span> : <span className="text-[9px] font-bold text-slate-400">Set MRP</span>}
                            <Pencil className="h-2.5 w-2.5 text-slate-300 opacity-0 transition group-hover/mrp:opacity-100" />
                          </button>
                        )}
                      </td>
                      <td className="max-w-[180px] px-3 py-3 text-[10px] text-slate-500">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[9px] font-bold ${/verified|approved/i.test(row.verification_status ?? '') ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100' : 'bg-amber-50 text-amber-700 ring-1 ring-amber-100'}`}>
                          {row.verification_status ?? 'Not verified'}
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        <button type="button" onClick={() => setExpandedId(expanded ? null : row.medicine_id)} className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600" title={expanded ? 'Hide details' : 'Show details'}>
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                        </button>
                      </td>
                    </tr>
                    {expanded ? (
                      <tr className="bg-indigo-50/30">
                        <td colSpan={9} className="px-4 py-3">
                          <div className="overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-sm">
                            <div className="flex flex-wrap items-center gap-2 border-b border-indigo-100 bg-gradient-to-r from-indigo-50 via-white to-cyan-50/50 px-3 py-2">
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-sm"><ClipboardList className="h-3.5 w-3.5" /></span>
                              <p className="text-[10px] font-black text-slate-800">Clinical details</p>
                              <span className="rounded-full bg-white px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-indigo-600 ring-1 ring-indigo-100">Reference row</span>
                            </div>
                            <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3">
                              {clinicalDetails.map((detail) => (
                                <div key={detail.label} className={`rounded-xl border p-2.5 ${detail.card}`}>
                                  <div className="flex items-center gap-2">
                                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br ${detail.iconTone} text-white shadow-sm`}>
                                      <detail.icon className="h-3 w-3" />
                                    </span>
                                    <p className="text-[8px] font-black uppercase tracking-[0.12em] text-slate-500">{detail.label}</p>
                                  </div>
                                  <p className="mt-1.5 line-clamp-4 text-[10px] font-semibold leading-relaxed text-slate-700">{detail.value || 'Not recorded'}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-500 shadow-sm">
        <span className="font-semibold">Page <span className="font-black text-slate-800">{pagination.page}</span> of {pagination.totalPages} · {pagination.total.toLocaleString('en-IN')} rows</span>
        <div className="flex gap-1">
          <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || loading} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40"><ChevronLeft className="h-3.5 w-3.5" /> Previous</button>
          <button type="button" onClick={() => setPage((value) => Math.min(pagination.totalPages, value + 1))} disabled={page >= pagination.totalPages || loading} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40">Next <ChevronRight className="h-3.5 w-3.5" /></button>
        </div>
      </div>
    </div>
  )
}
