'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  TestTube2,
  Trash2,
  X,
} from 'lucide-react'
import {
  COLOURS,
  DEFAULT_LIMIT,
  SAMPLE_TYPE_MAX,
  type SampleTypeRow,
} from '@/lib/sample-type-types'

type Pagination = { page: number; limit: number; total: number; totalPages: number }

const EMPTY_FORM = { SampleType: '', Colour: '' }

export default function SampleTypePage({ embedded = false }: { embedded?: boolean }) {
  const [rows, setRows] = useState<SampleTypeRow[]>([])
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: DEFAULT_LIMIT,
    total: 0,
    totalPages: 1,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Search inputs, applied on submit so a keystroke does not fire a request.
  const [searchType, setSearchType] = useState('')
  const [searchColour, setSearchColour] = useState('')
  const [applied, setApplied] = useState<{ sampletype: string; colour: string }>({
    sampletype: '',
    colour: '',
  })

  const [showModal, setShowModal] = useState(false)
  const [viewOnly, setViewOnly] = useState(false)
  const [editing, setEditing] = useState<SampleTypeRow | null>(null)
  const [deleting, setDeleting] = useState<SampleTypeRow | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)

  const load = useCallback(
    async (page: number, filters: { sampletype: string; colour: string }, signal?: AbortSignal) => {
      const qs = new URLSearchParams()
      qs.set('page', String(page))
      qs.set('limit', String(DEFAULT_LIMIT))
      if (filters.sampletype) qs.set('sampletype', filters.sampletype)
      if (filters.colour) qs.set('colour', filters.colour)

      const r = await fetch(`/api/sample-types?${qs.toString()}`, { signal }).then((x) => x.json())
      if (!r.success) throw new Error(r.error || r.message || 'Failed to fetch sample types')
      return r as { data?: SampleTypeRow[]; pagination?: Pagination }
    },
    []
  )

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        const r = await load(1, { sampletype: '', colour: '' }, ctrl.signal)
        setRows(r.data ?? [])
        if (r.pagination) setPagination(r.pagination)
        setError(null)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message)
      } finally {
        setLoading(false)
      }
    })()
    return () => ctrl.abort()
  }, [load])

  const runSearch = async (page: number, filters = applied) => {
    setLoading(true)
    try {
      const r = await load(page, filters)
      setRows(r.data ?? [])
      if (r.pagination) setPagination(r.pagination)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const handleSearch = () => {
    const next = { sampletype: searchType.trim(), colour: searchColour }
    setApplied(next)
    runSearch(1, next)
  }

  const clearSearch = () => {
    setSearchType('')
    setSearchColour('')
    const next = { sampletype: '', colour: '' }
    setApplied(next)
    runSearch(1, next)
  }

  const goToPage = (p: number) => {
    if (p < 1 || p > pagination.totalPages || p === pagination.page) return
    runSearch(p)
  }

  const openAdd = () => {
    setEditing(null)
    setViewOnly(false)
    setForm(EMPTY_FORM)
    setError(null)
    setShowModal(true)
  }

  const openEdit = (row: SampleTypeRow) => {
    setEditing(row)
    setViewOnly(false)
    setForm({ SampleType: row.SampleType ?? '', Colour: row.Colour ?? '' })
    setError(null)
    setShowModal(true)
  }

  const openView = (row: SampleTypeRow) => {
    setEditing(row)
    setViewOnly(true)
    setForm({ SampleType: row.SampleType ?? '', Colour: row.Colour ?? '' })
    setError(null)
    setShowModal(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = form.SampleType.trim()
    if (!name) {
      setError('Sample type is required')
      return
    }
    if (!form.Colour) {
      setError('Top colour is required')
      return
    }
    setSaving(true)
    setError(null)
    const payload = { SampleType: name, Colour: form.Colour }
    try {
      const r = editing
        ? await fetch(`/api/sample-types/${editing.SampleTypeId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())
        : await fetch('/api/sample-types', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())
      if (r.success) {
        setShowModal(false)
        runSearch(pagination.page)
      } else {
        setError(r.error || r.message || 'Failed to save')
      }
    } catch {
      setError('Failed to save')
    }
    setSaving(false)
  }

  const handleDelete = async () => {
    if (!deleting) return
    setSaving(true)
    setError(null)
    try {
      const r = await fetch(`/api/sample-types/${deleting.SampleTypeId}`, { method: 'DELETE' }).then((x) =>
        x.json()
      )
      if (r.success) {
        setDeleting(null)
        // Step back a page if this was the only row left on the current one.
        const target = rows.length === 1 && pagination.page > 1 ? pagination.page - 1 : pagination.page
        runSearch(target)
      } else {
        setError(r.error || r.message || 'Failed to delete')
      }
    } catch {
      setError('Failed to delete')
    }
    setSaving(false)
  }

  // Keep an unexpected stored colour selectable instead of silently blanking it.
  const colourOptions =
    form.Colour && !COLOURS.includes(form.Colour as (typeof COLOURS)[number])
      ? [form.Colour, ...COLOURS]
      : [...COLOURS]

  return (
    <div
      className={`${embedded ? 'flex min-h-0 flex-1 flex-col space-y-3' : 'flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'}`}
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}
    >
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg p-1 hover:bg-red-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-teal-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-lg">
              <TestTube2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight">Sample Type</h1>
              <p className="text-xs text-slate-500">
                {loading
                  ? 'Loading...'
                  : `${pagination.total} sample type${pagination.total === 1 ? '' : 's'}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={searchType}
              onChange={(e) => setSearchType(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="Sample Type..."
              aria-label="Search sample type"
              className="w-40 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
            />
            <select
              value={searchColour}
              onChange={(e) => setSearchColour(e.target.value)}
              aria-label="Filter by top colour"
              className="w-36 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
            >
              <option value="">Top Colour</option>
              {COLOURS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              onClick={handleSearch}
              title="Search"
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              onClick={clearSearch}
              title="Clear search"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Clear
            </button>
            <button
              onClick={() => runSearch(pagination.page)}
              title="Refresh"
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 bg-white">
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <th className="w-[190px] px-4 py-3">Action</th>
                <th className="w-[90px] px-4 py-3 text-center">Sl No</th>
                <th className="px-4 py-3">Sample Type</th>
                <th className="w-[180px] px-4 py-3">Top Colour</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-slate-400">
                    <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-teal-500 border-t-transparent" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-slate-500">
                    {applied.sampletype || applied.colour ? 'No data found' : 'No data found'}
                  </td>
                </tr>
              ) : (
                rows.map((row, i) => (
                  <tr key={row.SampleTypeId} className="border-b border-slate-100 hover:bg-teal-50/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openView(row)}
                          title="View"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
                        >
                          <Eye className="h-3 w-3" /> View
                        </button>
                        <button
                          onClick={() => openEdit(row)}
                          title="Edit"
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"
                        >
                          <PencilLine className="h-3 w-3" /> Edit
                        </button>
                        <button
                          onClick={() => setDeleting(row)}
                          title="Delete"
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-bold text-slate-400">
                      {(pagination.page - 1) * pagination.limit + i + 1}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{row.SampleType || '-'}</td>
                    <td className="px-4 py-3">
                      {row.Colour ? (
                        <span className="inline-flex items-center gap-2">
                          <span
                            aria-hidden
                            className="h-4 w-4 shrink-0 rounded-full border border-slate-300"
                            style={{ backgroundColor: cssColour(row.Colour) }}
                          />
                          <span className="text-sm text-slate-700">{row.Colour}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-2.5">
          <span className="text-xs text-slate-500">
            Page {pagination.page} of {pagination.totalPages} &middot; {pagination.total} total
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => goToPage(pagination.page - 1)}
              disabled={pagination.page <= 1}
              aria-label="Previous page"
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                onClick={() => goToPage(p)}
                aria-current={p === pagination.page ? 'page' : undefined}
                className={`min-w-8 rounded-lg px-2 py-1.5 text-xs font-bold ${
                  p === pagination.page ? 'bg-blue-600 text-white' : 'border border-slate-300 bg-white text-slate-600'
                }`}
              >
                {p}
              </button>
            ))}
            <button
              onClick={() => goToPage(pagination.page + 1)}
              disabled={pagination.page >= pagination.totalPages}
              aria-label="Next page"
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="relative flex max-h-[90vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">
                {viewOnly ? 'View Sample Type' : editing ? 'Edit Sample Type' : 'Add Sample Type'}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                aria-label="Close"
                className="rounded-lg p-1 text-white/70 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                  {error}
                </div>
              )}
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Sample Type *</span>
                <input
                  type="text"
                  value={form.SampleType}
                  onChange={(e) => setForm({ ...form, SampleType: e.target.value })}
                  disabled={viewOnly}
                  maxLength={SAMPLE_TYPE_MAX}
                  required
                  autoFocus
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Top Colour *</span>
                <select
                  value={form.Colour}
                  onChange={(e) => setForm({ ...form, Colour: e.target.value })}
                  disabled={viewOnly}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50"
                >
                  <option value="">Select colour</option>
                  {colourOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold"
                >
                  Cancel
                </button>
                {!viewOnly && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : editing ? 'Update' : 'Save'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {deleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setDeleting(null)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
            <h3 className="text-lg font-black text-slate-800">Confirm Delete</h3>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to delete &ldquo;{deleting.SampleType}&rdquo;?
            </p>
            <p className="mt-1 text-xs text-slate-500">This cannot be undone.</p>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setDeleting(null)}
                className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={saving}
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                {saving ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Tube-cap swatch for the colour names the master allows. */
function cssColour(colour: string): string {
  switch (colour.toLowerCase()) {
    case 'red':
      return '#dc2626'
    case 'lavender':
      return '#c4b5fd'
    case 'orange':
      return '#f97316'
    case 'light blue':
      return '#7dd3fc'
    case 'gray':
    case 'grey':
      return '#9ca3af'
    case 'green':
      return '#22c55e'
    case 'black':
      return '#1f2937'
    default:
      return '#e2e8f0'
  }
}
