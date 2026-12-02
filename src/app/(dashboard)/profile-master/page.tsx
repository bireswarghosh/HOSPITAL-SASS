'use client'

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import {
  BadgeIndianRupee,
  Beaker,
  FlaskConical,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { swalConfirm, swalError } from '@/lib/swal'

type ProfileRow = {
  ProfileId: number
  Profile: string | null
  Rate: number | null
  DeliveryAfter: number | null
  NotReq: number | null
  Interpretation: string | null
  SubDepartmentId: number | null
  cost: number | null
  SubDepartmentName: string | null
  LinkedTests: number
}

type Department = { id: number; name: string | null }

type ProfileListResponse = {
  success: boolean
  data?: ProfileRow[]
  departments?: Department[]
  pagination?: { page: number; limit: number; total: number; totalPages: number }
}

type FormState = {
  Profile: string
  Rate: string
  SubDepartmentId: string
  DeliveryAfter: string
  NotReq: string
  Interpretation: string
  cost: string
}

type Mode = 'add' | 'edit' | 'view'

const EMPTY_FORM: FormState = {
  Profile: '',
  Rate: '',
  SubDepartmentId: '',
  DeliveryAfter: '',
  NotReq: '0',
  Interpretation: '',
  cost: '',
}

const PAGE_SIZE = 20

const money = (v: number | null | undefined) =>
  v === null || v === undefined ? '-' : `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export default function ProfileMasterPage() {
  const [rows, setRows] = useState<ProfileRow[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<number>>(new Set())

  const [mode, setMode] = useState<Mode | null>(null)
  const [editing, setEditing] = useState<ProfileRow | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Keeps typing responsive while the list refetches.
  const search = useDeferredValue(searchInput)

  // Derived loading state: the spinner shows whenever the rendered list no
  // longer matches the requested page/search, so no effect has to flip a flag.
  const requestKey = `${page}|${search.trim()}`
  const [loadedKey, setLoadedKey] = useState('')
  const loading = loadedKey !== requestKey

  const applyResult = useCallback((r: ProfileListResponse) => {
    setRows(r.data ?? [])
    setDepartments(r.departments ?? [])
    setTotal(r.pagination?.total ?? 0)
    setTotalPages(Math.max(1, r.pagination?.totalPages ?? 1))
    setSelected(new Set())
    setError(null)
  }, [])

  const load = useCallback(async (signal?: AbortSignal): Promise<ProfileListResponse> => {
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) })
    if (search.trim()) params.set('q', search.trim())
    const r = await fetch(`/api/profile?${params}`, { signal }).then((x) => x.json())
    if (!r.success) throw new Error(r.message || r.error || 'Failed to fetch profiles')
    return r as ProfileListResponse
  }, [page, search])

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        applyResult(await load(ctrl.signal))
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message)
      } finally {
        setLoadedKey(requestKey)
      }
    })()
    return () => ctrl.abort()
  }, [load, applyResult, requestKey])

  /** Refetch after a mutation; clears loadedKey so the spinner returns. */
  const reload = useCallback(async () => {
    setLoadedKey('')
    try {
      applyResult(await load())
    } catch (e) {
      setError((e as Error).message)
      setLoadedKey(requestKey)
    }
  }, [load, applyResult, requestKey])

  const openModal = (next: Mode, row?: ProfileRow) => {
    setMode(next)
    setEditing(row ?? null)
    setFormError(null)
    setForm(
      row
        ? {
            Profile: row.Profile ?? '',
            Rate: row.Rate === null || row.Rate === undefined ? '' : String(row.Rate),
            SubDepartmentId:
              row.SubDepartmentId === null || row.SubDepartmentId === undefined
                ? ''
                : String(row.SubDepartmentId),
            DeliveryAfter:
              row.DeliveryAfter === null || row.DeliveryAfter === undefined
                ? ''
                : String(row.DeliveryAfter),
            NotReq: String(row.NotReq ?? 0),
            Interpretation: row.Interpretation ?? '',
            cost: row.cost === null || row.cost === undefined ? '' : String(row.cost),
          }
        : EMPTY_FORM
    )
  }

  const closeModal = () => {
    setMode(null)
    setEditing(null)
    setFormError(null)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.Profile.trim()) {
      setFormError('Profile name is required')
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const payload = {
        Profile: form.Profile.trim(),
        Rate: form.Rate === '' ? null : Number(form.Rate),
        SubDepartmentId: form.SubDepartmentId === '' ? null : Number(form.SubDepartmentId),
        DeliveryAfter: form.DeliveryAfter === '' ? null : Number(form.DeliveryAfter),
        NotReq: form.NotReq === '' ? null : Number(form.NotReq),
        Interpretation: form.Interpretation,
        cost: form.cost === '' ? null : Number(form.cost),
      }
      const url = mode === 'edit' && editing ? `/api/profile/${editing.ProfileId}` : '/api/profile'
      const r = await fetch(url, {
        method: mode === 'edit' ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((x) => x.json())

      if (r.success) {
        closeModal()
        await reload()
      } else {
        setFormError(r.error || r.message || 'Failed to save profile')
      }
    } catch {
      setFormError('Failed to save profile')
    } finally {
      setSaving(false)
    }
  }

  const removeOne = async (row: ProfileRow, force = false): Promise<boolean> => {
    const r = await fetch(`/api/profile/${row.ProfileId}${force ? '?force=true' : ''}`, {
      method: 'DELETE',
    }).then((x) => x.json())

    if (r.success) return true
    // profiletest has no FK, so the API refuses an unguarded delete.
    if (r.needsForce) {
      const ok = await swalConfirm(`${r.error}\n\nDelete this profile anyway?`)
      return ok ? removeOne(row, true) : false
    }
    swalError(r.error || r.message || 'Failed to delete profile')
    return false
  }

  const handleDelete = async (row: ProfileRow) => {
    if (!(await swalConfirm(`Are you sure you want to delete "${row.Profile}"?`))) return
    setDeleting(true)
    try {
      if (await removeOne(row)) await reload()
    } finally {
      setDeleting(false)
    }
  }

  const handleBulkDelete = async () => {
    const chosen = rows.filter((r) => selected.has(r.ProfileId))
    if (chosen.length === 0) return
    const linked = chosen.reduce((s, r) => s + (r.LinkedTests || 0), 0)
    const extra = linked > 0 ? `\n\n${linked} linked test mapping(s) will also be removed.` : ''
    if (!(await swalConfirm(`Delete ${chosen.length} profile(s)?${extra}`))) return

    setDeleting(true)
    try {
      let removed = 0
      for (const row of chosen) {
        if (await removeOne(row, linked > 0)) removed++
      }
      if (removed > 0) await reload()
    } finally {
      setDeleting(false)
    }
  }

  const toggleRow = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.ProfileId))
  const linkedTotal = useMemo(() => rows.reduce((s, r) => s + (r.LinkedTests || 0), 0), [rows])

  const readOnly = mode === 'view'

  return (
    <div className="space-y-4" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={() => setError(null)} className="rounded-lg p-1 hover:bg-red-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header / toolbar */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-cyan-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-600 to-blue-600 text-white shadow-lg">
              <UserRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight">👤 Profile Master</h1>
              <p className="text-xs text-slate-500">
                {loading ? 'Loading…' : `Page ${page} of ${totalPages} · ${total} profile${total === 1 ? '' : 's'}`}
                {linkedTotal > 0 && ` · ${linkedTotal} linked test(s) on this page`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value)
                  if (page !== 1) setPage(1)
                }}
                placeholder="Search name, ID or rate..."
                className="w-64 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100"
              />
              {searchInput && (
                <button
                  onClick={() => setSearchInput('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500"
                >
                  ✕
                </button>
              )}
            </div>
            <button
              onClick={reload}
              title="Refresh"
              disabled={loading || deleting}
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            {selected.size > 0 && (
              <button
              onClick={handleBulkDelete}
              disabled={deleting}
              className="inline-flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm font-bold text-red-600 hover:bg-red-100 disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" /> Delete ({selected.size})
              </button>
            )}
            <button
              onClick={() => openModal('add')}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> Add New
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 bg-white">
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={() =>
                      setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.ProfileId)))
                    }
                    title="Select all on this page"
                    className="h-4 w-4 cursor-pointer rounded border-slate-300"
                  />
                </th>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">👤 Profile Name</th>
                <th className="px-4 py-3">💰 Rate</th>
                <th className="px-4 py-3">🏥 Sub Department</th>
                <th className="px-4 py-3 text-center">🧪 Tests</th>
                <th className="px-4 py-3 text-center w-[200px]">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                    <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    👤 No profile records found
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.ProfileId}
                    className={`border-b border-slate-100 hover:bg-cyan-50/40 ${
                      selected.has(row.ProfileId) ? 'bg-cyan-50/60' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selected.has(row.ProfileId)}
                        onChange={() => toggleRow(row.ProfileId)}
                        className="h-4 w-4 cursor-pointer rounded border-slate-300"
                      />
                    </td>
                    <td className="px-4 py-3 text-slate-500">{row.ProfileId}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{row.Profile || '-'}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-700">
                        <BadgeIndianRupee className="h-3 w-3" />
                        {money(row.Rate)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.SubDepartmentName || '-'}
                      {row.SubDepartmentId ? (
                        <span className="ml-1 text-xs text-slate-400">#{row.SubDepartmentId}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {row.LinkedTests > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700">
                          <FlaskConical className="h-3 w-3" />
                          {row.LinkedTests}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => openModal('view', row)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
                        >
                          <Search className="h-3 w-3" /> View
                        </button>
                        <button
                          onClick={() => openModal('edit', row)}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"
                        >
                          <PencilLine className="h-3 w-3" /> Edit
                        </button>
                        <button
                          onClick={() => handleDelete(row)}
                          disabled={deleting}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100 disabled:opacity-40"
                        >
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {rows.length > 0 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/60 px-4 py-3 text-sm">
            <span className="text-slate-500">
              Page <span className="font-bold text-slate-700">{page}</span> of{' '}
              <span className="font-bold text-slate-700">{totalPages}</span> · {total} record(s)
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || loading}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ← Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right slide-in drawer, matching the legacy layout */}
      {mode && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm"
            onClick={closeModal}
          />
          <div className="fixed right-0 top-0 z-50 flex h-full w-full max-w-[500px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">
                {mode === 'add' ? '➕ Add' : mode === 'edit' ? '✏️ Edit' : '👁️ View'} Profile
              </h3>
              <button
                onClick={closeModal}
                className="rounded-lg p-1 text-white/70 hover:bg-white/10"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-4 overflow-auto p-6">
                {formError && (
                  <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                    {formError}
                    <button type="button" onClick={() => setFormError(null)}>
                      ✕
                    </button>
                  </div>
                )}

                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    👤 Profile Name <span className="text-red-500">*</span>
                  </span>
                  <input
                    type="text"
                    value={form.Profile}
                    disabled={readOnly}
                    onChange={(e) => setForm((f) => ({ ...f, Profile: e.target.value }))}
                    placeholder="e.g. EXECUTIVE HEALTH CHECK UP"
                    autoFocus={!readOnly}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-600"
                  />
                </label>

                <div className="grid grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">💰 Rate (₹)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={form.Rate}
                      disabled={readOnly}
                      onChange={(e) => setForm((f) => ({ ...f, Rate: e.target.value }))}
                      placeholder="0.00"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-600"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">🏥 Sub Department</span>
                    <select
                      value={form.SubDepartmentId}
                      disabled={readOnly}
                      onChange={(e) => setForm((f) => ({ ...f, SubDepartmentId: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-600"
                    >
                      <option value="">-- None --</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} (#{d.id})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-4">
                  <p className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-wide text-slate-500">
                    <Beaker className="h-3.5 w-3.5" /> Optional panel settings
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Delivery After (Days)
                      </span>
                      <input
                        type="number"
                        min="0"
                        value={form.DeliveryAfter}
                        disabled={readOnly}
                        onChange={(e) => setForm((f) => ({ ...f, DeliveryAfter: e.target.value }))}
                        placeholder="0"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-600"
                      />
                    </label>

                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Not Required
                      </span>
                      <select
                        value={form.NotReq}
                        disabled={readOnly}
                        onChange={(e) => setForm((f) => ({ ...f, NotReq: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-600"
                      >
                        <option value="0">No</option>
                        <option value="1">Yes</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">💵 Cost (₹)</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={form.cost}
                        disabled={readOnly}
                        onChange={(e) => setForm((f) => ({ ...f, cost: e.target.value }))}
                        placeholder="0.00"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-600"
                      />
                    </label>
                  </div>

                  <label className="mt-4 block">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Interpretation
                    </span>
                    <textarea
                      rows={3}
                      value={form.Interpretation}
                      disabled={readOnly}
                      onChange={(e) => setForm((f) => ({ ...f, Interpretation: e.target.value }))}
                      placeholder="Optional notes shown with the result"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-100 disabled:bg-slate-50 disabled:text-slate-600"
                    />
                  </label>
                </div>
              </div>

              <div className="flex gap-3 border-t border-slate-200 p-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50"
                >
                  ❌ Close
                </button>
                {!readOnly && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    💾 {saving ? 'Saving…' : mode === 'edit' ? 'Update' : 'Save'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  )
}
