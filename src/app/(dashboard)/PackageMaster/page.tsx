'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Gift,
  Layers,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import {
  DEFAULT_LIMIT,
  DPACKAGE_MAX,
  type DpackageLine,
  type DpackageRow,
  type Lookup,
  type Lookups,
} from '@/lib/dpackage-types'

type Pagination = { page: number; limit: number; total: number; totalPages: number }

type Draft = { Dpackage: string; Rate: string; SubDepartmentId: string }
type DraftLine = { key: string; Profileyn: '' | 'Y' | 'N'; TestId: string; ProfileID: string }

const EMPTY_DRAFT: Draft = { Dpackage: '', Rate: '', SubDepartmentId: '' }

const emptyLine = (): DraftLine => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  Profileyn: '',
  TestId: '',
  ProfileID: '',
})

export default function PackageMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [rows, setRows] = useState<DpackageRow[]>([])
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: DEFAULT_LIMIT,
    total: 0,
    totalPages: 1,
  })
  const [lookups, setLookups] = useState<Lookups>({ subdepartments: [], tests: [], profiles: [] })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const [showModal, setShowModal] = useState(false)
  const [viewOnly, setViewOnly] = useState(false)
  const [editing, setEditing] = useState<DpackageRow | null>(null)
  const [deleting, setDeleting] = useState<DpackageRow | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [lines, setLines] = useState<DraftLine[]>([])

  const load = useCallback(async (page: number, term: string, signal?: AbortSignal) => {
    const qs = new URLSearchParams({ page: String(page), limit: String(DEFAULT_LIMIT) })
    if (term) qs.set('search', term)
    const r = await fetch(`/api/dpackage?${qs.toString()}`, { signal }).then((x) => x.json())
    if (!r.success) throw new Error(r.error || r.message || 'Failed to fetch packages')
    return r as { data?: DpackageRow[]; pagination?: Pagination }
  }, [])

  const loadLookups = useCallback(async (signal?: AbortSignal) => {
    const r = await fetch('/api/dpackage/lookups', { signal }).then((x) => x.json())
    if (!r.success) throw new Error(r.error || r.message || 'Failed to load dropdowns')
    return r as { data?: Lookups }
  }, [])

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        const [list, lk] = await Promise.all([
          load(1, '', ctrl.signal),
          loadLookups(ctrl.signal),
        ])
        setRows(list.data ?? [])
        if (list.pagination) setPagination(list.pagination)
        if (lk.data) setLookups(lk.data)
        setError(null)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message)
      } finally {
        setLoading(false)
      }
    })()
    return () => ctrl.abort()
  }, [load, loadLookups])

  const refresh = useCallback(
    async (page: number, term: string) => {
      setLoading(true)
      try {
        const r = await load(page, term)
        setRows(r.data ?? [])
        if (r.pagination) setPagination(r.pagination)
        setError(null)
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setLoading(false)
      }
    },
    [load]
  )

  const goToPage = (p: number) => {
    if (p < 1 || p > pagination.totalPages || p === pagination.page) return
    refresh(p, search.trim())
  }

  const openAdd = () => {
    setEditing(null)
    setViewOnly(false)
    setDraft(EMPTY_DRAFT)
    setLines([emptyLine()])
    setError(null)
    setShowModal(true)
  }

  const openEdit = async (row: DpackageRow) => {
    setEditing(row)
    setViewOnly(false)
    setDraft({
      Dpackage: row.Dpackage ?? '',
      Rate: row.Rate != null ? String(row.Rate) : '',
      SubDepartmentId: row.SubDepartmentId != null ? String(row.SubDepartmentId) : '',
    })
    setError(null)
    setShowModal(true)
    setLoading(true)
    try {
      // The list endpoint does not carry the lines, so fetch the full package.
      const r = await fetch(`/api/dpackage/${row.DpackageId}`).then((x) => x.json())
      if (r.success) {
        const items: DpackageLine[] = r.data?.items ?? []
        setLines(
          items.length
            ? items.map((it) => ({
                key: `${it.SlNo}-${it.TestId ?? it.ProfileID}`,
                Profileyn: it.Profileyn,
                TestId: it.TestId != null ? String(it.TestId) : '',
                ProfileID: it.ProfileID != null ? String(it.ProfileID) : '',
              }))
            : [emptyLine()]
        )
      }
    } catch {
      setError('Failed to load package items')
    } finally {
      setLoading(false)
    }
  }

  const openView = (row: DpackageRow) => {
    // View reuses the edit loader so the item list is populated read-only.
    openEdit(row)
    setViewOnly(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = draft.Dpackage.trim()
    if (!name) {
      setError('Package name is required')
      return
    }
    if (!draft.SubDepartmentId) {
      setError('PATHOLOGY sub-department is required')
      return
    }

    const items = lines
      .filter((l) => l.Profileyn !== '')
      .map((l) =>
        l.Profileyn === 'Y'
          ? { Profileyn: 'Y', ProfileID: Number(l.ProfileID), TestId: null }
          : { Profileyn: 'N', TestId: Number(l.TestId), ProfileID: null }
      )
    const incomplete = lines.some(
      (l) => l.Profileyn !== '' && (l.Profileyn === 'Y' ? !l.ProfileID : !l.TestId)
    )
    if (incomplete) {
      setError('Every item row needs a test or profile selected')
      return
    }

    setSaving(true)
    setError(null)
    const payload = {
      Dpackage: name,
      Rate: draft.Rate === '' ? null : Number(draft.Rate),
      SubDepartmentId: Number(draft.SubDepartmentId),
      items,
    }
    try {
      const r = editing
        ? await fetch(`/api/dpackage/${editing.DpackageId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())
        : await fetch('/api/dpackage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())
      if (r.success) {
        setShowModal(false)
        refresh(pagination.page, search.trim())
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
      const r = await fetch(`/api/dpackage/${deleting.DpackageId}`, { method: 'DELETE' }).then((x) =>
        x.json()
      )
      if (r.success) {
        setDeleting(null)
        const target = rows.length === 1 && pagination.page > 1 ? pagination.page - 1 : pagination.page
        refresh(target, search.trim())
      } else {
        setError(r.error || r.message || 'Failed to delete')
      }
    } catch {
      setError('Failed to delete')
    }
    setSaving(false)
  }

  const testById = useMemo(() => new Map(lookups.tests.map((t) => [t.id, t.name])), [lookups.tests])
  const profileById = useMemo(
    () => new Map(lookups.profiles.map((p) => [p.id, p.name])),
    [lookups.profiles]
  )
  const activeList: Lookup[] = useMemo(() => {
    if (!draft.SubDepartmentId) return lookups.tests
    const sd = Number(draft.SubDepartmentId)
    const scoped = lookups.tests.filter((t) => t.subDepartmentId === sd)
    // Fall back to the full list when the sub-department has no mapped tests.
    return scoped.length ? scoped : lookups.tests
  }, [lookups.tests, draft.SubDepartmentId])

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
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-amber-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-lg">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight">Package Master</h1>
              <p className="text-xs text-slate-500">
                {loading ? 'Loading...' : `${pagination.total} package${pagination.total === 1 ? '' : 's'}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && refresh(1, search.trim())}
                placeholder="Package name..."
                aria-label="Search package"
                className="w-48 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
              />
            </div>
            <button
              onClick={() => refresh(1, search.trim())}
              title="Search"
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              onClick={() => {
                setSearch('')
                refresh(1, '')
              }}
              title="Clear search"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Clear
            </button>
            <button
              onClick={() => refresh(pagination.page, search.trim())}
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
                <th className="w-[80px] px-4 py-3 text-center">Sl No</th>
                <th className="px-4 py-3">Package Name</th>
                <th className="w-[180px] px-4 py-3">Sub Department</th>
                <th className="w-[110px] px-4 py-3 text-right">Rate (Rs.)</th>
                <th className="w-[100px] px-4 py-3 text-center">Items</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                    <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    No data found
                  </td>
                </tr>
              ) : (
                rows.map((row, i) => (
                  <tr key={row.DpackageId} className="border-b border-slate-100 hover:bg-amber-50/40">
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
                    <td className="px-4 py-3 font-semibold text-slate-800">{row.Dpackage || '-'}</td>
                    <td className="px-4 py-3 text-slate-600">{row.SubDepartment || '-'}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700">
                      {row.Rate != null ? row.Rate.toFixed(2) : '-'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold ${
                          row.ItemCount ? 'text-slate-700' : 'text-slate-300'
                        }`}
                      >
                        <Layers className="h-3 w-3" />
                        {row.ItemCount ?? 0}
                      </span>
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
          <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">
                {viewOnly ? 'View Package' : editing ? 'Edit Package' : 'Add Package'}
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

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Package Name *</span>
                  <input
                    type="text"
                    value={draft.Dpackage}
                    onChange={(e) => setDraft({ ...draft, Dpackage: e.target.value })}
                    disabled={viewOnly}
                    maxLength={DPACKAGE_MAX}
                    required
                    autoFocus
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100 disabled:bg-slate-50"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    PATHOLOGY Sub Department *
                  </span>
                  <select
                    value={draft.SubDepartmentId}
                    onChange={(e) => setDraft({ ...draft, SubDepartmentId: e.target.value })}
                    disabled={viewOnly}
                    required
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100 disabled:bg-slate-50"
                  >
                    <option value="">-- Select --</option>
                    {lookups.subdepartments.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Rate (Rs.)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={draft.Rate}
                    onChange={(e) => setDraft({ ...draft, Rate: e.target.value })}
                    disabled={viewOnly}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100 disabled:bg-slate-50"
                  />
                </label>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Tests / Profiles in this package
                  </span>
                  {!viewOnly && (
                    <button
                      type="button"
                      onClick={() => setLines((ls) => [...ls, emptyLine()])}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"
                    >
                      <Plus className="h-3 w-3" /> Add item
                    </button>
                  )}
                </div>

                {lines.length === 0 ? (
                  <p className="rounded-lg bg-slate-50 px-3 py-3 text-center text-xs text-slate-500">
                    No items yet. A package can be saved without any.
                  </p>
                ) : (
                  <div className="overflow-hidden rounded-lg border border-slate-200">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="w-[60px] px-3 py-2 text-center">Sl No</th>
                          <th className="w-[130px] px-3 py-2">Type</th>
                          <th className="px-3 py-2">Test / Profile Name</th>
                          <th className="w-[60px] px-3 py-2" />
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((l, i) => {
                          const name =
                            l.Profileyn === 'Y'
                              ? (profileById.get(Number(l.ProfileID)) ?? '')
                              : l.Profileyn === 'N'
                                ? (testById.get(Number(l.TestId)) ?? '')
                                : ''
                          return (
                            <tr key={l.key} className="border-t border-slate-100">
                              <td className="px-3 py-2 text-center font-mono font-bold text-slate-400">{i + 1}</td>
                              <td className="px-3 py-2">
                                <select
                                  value={l.Profileyn}
                                  disabled={viewOnly}
                                  onChange={(e) =>
                                    setLines((ls) =>
                                      ls.map((x) =>
                                        x.key === l.key
                                          ? {
                                              ...x,
                                              Profileyn: e.target.value as '' | 'Y' | 'N',
                                              // Switching type clears the other id.
                                              TestId: e.target.value === 'Y' ? '' : x.TestId,
                                              ProfileID: e.target.value === 'N' ? '' : x.ProfileID,
                                            }
                                          : x
                                      )
                                    )
                                  }
                                  aria-label={`Item ${i + 1} type`}
                                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-amber-400 disabled:bg-slate-50"
                                >
                                  <option value="">--select--</option>
                                  <option value="N">Test</option>
                                  <option value="Y">Profile</option>
                                </select>
                              </td>
                              <td className="px-3 py-2">
                                {l.Profileyn === '' ? (
                                  <span className="text-xs text-slate-400">Choose Test or Profile first</span>
                                ) : l.Profileyn === 'N' ? (
                                  <select
                                    value={l.TestId}
                                    disabled={viewOnly}
                                    onChange={(e) =>
                                      setLines((ls) =>
                                        ls.map((x) => (x.key === l.key ? { ...x, TestId: e.target.value } : x))
                                      )
                                    }
                                    aria-label={`Item ${i + 1} test`}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-amber-400 disabled:bg-slate-50"
                                  >
                                    <option value="">--select test--</option>
                                    {activeList.map((t) => (
                                      <option key={t.id} value={t.id}>
                                        {t.name}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <select
                                    value={l.ProfileID}
                                    disabled={viewOnly}
                                    onChange={(e) =>
                                      setLines((ls) =>
                                        ls.map((x) => (x.key === l.key ? { ...x, ProfileID: e.target.value } : x))
                                      )
                                    }
                                    aria-label={`Item ${i + 1} profile`}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs outline-none focus:border-amber-400 disabled:bg-slate-50"
                                  >
                                    <option value="">--select profile--</option>
                                    {lookups.profiles.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.name}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                {name && <p className="mt-1 truncate text-[11px] text-slate-400">{name}</p>}
                              </td>
                              <td className="px-3 py-2 text-center">
                                {!viewOnly && lines.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                                    aria-label={`Remove item ${i + 1}`}
                                    className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="mt-1 text-[11px] text-slate-400">
                  {lookups.tests.length} tests and {lookups.profiles.length} profiles available.
                </p>
              </div>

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
              Are you sure you want to delete &ldquo;{deleting.Dpackage}&rdquo;?
            </p>
            <p className="mt-1 text-xs text-slate-500">
              This also removes its {deleting.ItemCount ?? 0} package item
              {deleting.ItemCount === 1 ? '' : 's'}. This cannot be undone.
            </p>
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
