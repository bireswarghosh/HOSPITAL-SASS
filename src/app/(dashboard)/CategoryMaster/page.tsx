'use client'

import { useCallback, useEffect, useState } from 'react'
import { Eye, Layers, Package, PencilLine, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { CATEGORY_MAX, CATEGORY_TYPES, DEFAULT_CATEGORY_TYPE, type Category } from '@/lib/category-types'

export default function CategoryMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [viewOnly, setViewOnly] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [deleting, setDeleting] = useState<Category | null>(null)
  const [form, setForm] = useState<{ Category: string; CategoryType: number }>({
    Category: '',
    CategoryType: DEFAULT_CATEGORY_TYPE,
  })

  const fetchCategories = useCallback(async (signal?: AbortSignal) => {
    const r = await fetch('/api/categories', { signal }).then((x) => x.json())
    if (!r.success) throw new Error(r.error || r.message || 'Failed to fetch categories')
    return r as { data?: Category[] }
  }, [])

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        const r = await fetchCategories(ctrl.signal)
        setCategories(r.data ?? [])
        setError(null)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message)
      } finally {
        setLoading(false)
      }
    })()
    return () => ctrl.abort()
  }, [fetchCategories])

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const r = await fetchCategories()
      setCategories(r.data ?? [])
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [fetchCategories])

  const filtered = categories.filter(
    (c) =>
      c.Category?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.CategoryId?.toString().includes(searchTerm)
  )

  const openAdd = () => {
    setEditing(null)
    setViewOnly(false)
    setForm({ Category: '', CategoryType: DEFAULT_CATEGORY_TYPE })
    setError(null)
    setShowModal(true)
  }

  const openEdit = (c: Category) => {
    setEditing(c)
    setViewOnly(false)
    setForm({ Category: c.Category || '', CategoryType: c.CategoryType ?? DEFAULT_CATEGORY_TYPE })
    setError(null)
    setShowModal(true)
  }

  const openView = (c: Category) => {
    setEditing(c)
    setViewOnly(true)
    setForm({ Category: c.Category || '', CategoryType: c.CategoryType ?? DEFAULT_CATEGORY_TYPE })
    setError(null)
    setShowModal(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = form.Category.trim()
    if (!name) {
      setError('Category name is required')
      return
    }
    setSaving(true)
    setError(null)
    const payload = { Category: name, CategoryType: form.CategoryType }
    try {
      const r = editing
        ? await fetch(`/api/categories/${editing.CategoryId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())
        : await fetch('/api/categories', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())
      if (r.success) {
        setShowModal(false)
        reload()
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
      const r = await fetch(`/api/categories/${deleting.CategoryId}`, { method: 'DELETE' }).then((x) =>
        x.json()
      )
      if (r.success) {
        setDeleting(null)
        reload()
      } else {
        setError(r.error || r.message || 'Failed to delete')
      }
    } catch {
      setError('Failed to delete')
    }
    setSaving(false)
  }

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
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-indigo-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight">Category Master</h1>
              <p className="text-xs text-slate-500">
                {loading ? 'Loading...' : `${filtered.length} categor${filtered.length === 1 ? 'y' : 'ies'}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search..."
                className="w-52 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              onClick={reload}
              title="Refresh"
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> Add Category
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
                <th className="w-[90px] px-4 py-3 text-center">SLNO.</th>
                <th className="px-4 py-3">Category</th>
                <th className="w-[150px] px-4 py-3 text-center">Type</th>
                <th className="w-[110px] px-4 py-3 text-center">Items</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                    <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                    {searchTerm ? 'No category matches your search' : 'No data found'}
                  </td>
                </tr>
              ) : (
                filtered.map((c, i) => {
                  const type = CATEGORY_TYPES.find((t) => t.value === c.CategoryType)
                  return (
                    <tr key={c.CategoryId} className="border-b border-slate-100 hover:bg-indigo-50/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => openView(c)}
                            title="View"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
                          >
                            <Eye className="h-3 w-3" /> View
                          </button>
                          <button
                            onClick={() => openEdit(c)}
                            title="Edit"
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"
                          >
                            <PencilLine className="h-3 w-3" /> Edit
                          </button>
                          <button
                            onClick={() => setDeleting(c)}
                            title="Delete"
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100"
                          >
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-slate-400">{i + 1}</td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{c.Category || '-'}</td>
                      <td className="px-4 py-3 text-center">
                        {type ? (
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              type.value === 1
                                ? 'bg-sky-100 text-sky-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {type.label}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold ${
                            c.ItemCount ? 'text-slate-700' : 'text-slate-300'
                          }`}
                        >
                          <Package className="h-3 w-3" />
                          {c.ItemCount ?? 0}
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="relative flex max-h-[90vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">
                {viewOnly ? 'View Category' : editing ? 'Edit Category' : 'Add Category'}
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
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Category *</span>
                <input
                  type="text"
                  value={form.Category}
                  onChange={(e) => setForm({ ...form, Category: e.target.value })}
                  disabled={viewOnly}
                  maxLength={CATEGORY_MAX}
                  required
                  autoFocus
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50"
                />
                <span className="mt-1 block text-[11px] text-slate-400">
                  Stored uppercase, maximum {CATEGORY_MAX} characters ({form.Category.trim().length}/
                  {CATEGORY_MAX})
                </span>
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Category Type</span>
                <select
                  value={form.CategoryType}
                  onChange={(e) => setForm({ ...form, CategoryType: Number(e.target.value) })}
                  disabled={viewOnly}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50"
                >
                  {CATEGORY_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.value} &ndash; {t.label}
                    </option>
                  ))}
                </select>
              </label>
              {editing && (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                  ID <span className="font-mono font-bold">{editing.CategoryId}</span> &middot;{' '}
                  {editing.ItemCount ?? 0} item{(editing.ItemCount ?? 0) === 1 ? '' : 's'} reference this category,
                  so it cannot be deleted while they exist.
                </p>
              )}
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
            <h3 className="text-lg font-black text-slate-800">Delete category?</h3>
            <p className="mt-2 text-sm text-slate-500">
              &ldquo;{deleting.Category}&rdquo; will be removed permanently.
            </p>
            {!!deleting.ItemCount && (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                {deleting.ItemCount} item{deleting.ItemCount === 1 ? '' : 's'} still reference this category, so
                the delete will be refused.
              </p>
            )}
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
                {saving ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
