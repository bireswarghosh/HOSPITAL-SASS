'use client'

/**
 * Ported from legacy `components/outdoor/SpecialityMaster.jsx`
 * (route `/SpecialityMaster`, permission `doctor_speciality`).
 *
 * Legacy shape kept: the active/inactive toggle, the table
 * (Sl, Speciality, Code, OT, Status switch, Actions) and the right-hand
 * slide-over form (Speciality Name, Code, OT as a Yes/No select). The three
 * action buttons are View, Edit and Delete, as in legacy.
 *
 * Legacy differences worth naming:
 *
 * 1. Legacy's toggle hit a second endpoint, `/speciality/inactive`, so the list
 *    was either the active set or the inactive set. That is `?active=0` here;
 *    `includeInactive=true` (all rows) is a different thing and already had
 *    callers in /doctor and friends.
 * 2. Legacy's DELETE was a soft delete - the legacy model ran
 *    `UPDATE speciality SET Active = 0` - so the trash button does not remove
 *    a row, it deactivates it. Preserved, because 9,093 doctors carry a
 *    `SpecialityId` and the column has no foreign key, so a hard delete would
 *    orphan them silently.
 * 3. Legacy saved with no client validation and surfaced every failure as a
 *    generic 500. The name is required and capped at 50 chars and the code at
 *    3 here, matching legacy's express-validator, with the reason shown in the
 *    drawer.
 * 4. Legacy's view mode reused the add/edit form with inputs disabled. The
 *    fields are marked read-only instead of disabled so they are still
 *    selectable and screen-reader reachable.
 * 5. Legacy had no search on this screen. A name/code filter is added because
 *    the list is 44 active rows, and the `x of y shown` counter makes clear it
 *    is filtering the already-fetched set, not a server query.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Eye,
  Hash,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Speciality = {
  SpecialityId: number
  Speciality: string | null
  Code: string | null
  OT: string | null
  Active: number | null
}

type FormState = {
  Speciality: string
  Code: string
  OT: string
}

type ModalType = 'add' | 'edit' | 'view'

const EMPTY_FORM: FormState = { Speciality: '', Code: '', OT: 'N' }

const MAX_NAME = 50
const MAX_CODE = 3

export default function SpecialityMasterPage() {
  const [rows, setRows] = useState<Speciality[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [showInactive, setShowInactive] = useState(false)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [modalType, setModalType] = useState<ModalType>('add')
  const [selected, setSelected] = useState<Speciality | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const fetchRows = useCallback(async (inactive: boolean) => {
    const res = await fetch(`/api/speciality?active=${inactive ? 0 : 1}`)
    const json = await res.json()
    if (!res.ok || !json.success) throw new Error(json.message || 'Failed to fetch specialities')
    return (json.data ?? []) as Speciality[]
  }, [])

  useEffect(() => {
    let cancelled = false
    // The toggle is the fetch key, so switching it re-runs this effect. The
    // effect only sets state from async callbacks - the toggle handler owns the
    // synchronous `setLoading(true)` (React Compiler lint: set-state-in-effect).
    fetchRows(showInactive)
      .then((next) => {
        if (!cancelled) setRows(next)
      })
      .catch((e) => {
        if (cancelled) return
        console.error('Error fetching specialities:', e)
        setRows([])
        setError('Failed to fetch specialities')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [fetchRows, showInactive])

  const handleToggleView = () => {
    setLoading(true)
    setError(null)
    setShowInactive((v) => !v)
  }

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    if (!term) return rows
    return rows.filter(
      (s) => (s.Speciality || '').toLowerCase().includes(term) || (s.Code || '').toLowerCase().includes(term)
    )
  }, [rows, searchTerm])

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setRows(await fetchRows(showInactive))
    } catch (e) {
      console.error('Error fetching specialities:', e)
      setRows([])
      setError('Failed to fetch specialities')
    } finally {
      setLoading(false)
    }
  }, [fetchRows, showInactive])

  const openModal = (type: ModalType, item?: Speciality) => {
    setModalType(type)
    setError(null)
    if (item) {
      setSelected(item)
      setForm({
        Speciality: item.Speciality || '',
        // A NULL code is an empty input, not the string "null".
        Code: item.Code || '',
        // The single legacy row with a NULL OT shows as "No", which is the
        // same thing legacy's select did.
        OT: item.OT || 'N',
      })
    } else {
      setSelected(null)
      setForm(EMPTY_FORM)
    }
    setDrawerOpen(true)
  }

  const closeDrawer = () => {
    setDrawerOpen(false)
    setSelected(null)
    setModalType('add')
    setError(null)
  }

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()
    if (modalType === 'view') return

    const name = form.Speciality.trim()
    if (!name) {
      setError('Speciality name is required')
      return
    }
    if (name.length > MAX_NAME) {
      setError(`Speciality name must be max ${MAX_NAME} characters`)
      return
    }

    setSaving(true)
    setError(null)
    try {
      const payload = { Speciality: name, Code: form.Code.trim(), OT: form.OT }
      const res = await fetch(
        modalType === 'edit' ? `/api/speciality/${selected?.SpecialityId}` : '/api/speciality',
        {
          method: modalType === 'edit' ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      )
      const json = await res.json()
      if (!res.ok || !json.success) {
        setError(json.errors?.[0]?.message || json.message || 'Failed to save speciality')
        return
      }
      closeDrawer()
      await reload()
    } catch (e) {
      console.error('Error saving speciality:', e)
      setError('Failed to save speciality')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (row: Speciality) => {
    const name = row.Speciality || `ID ${row.SpecialityId}`
    if (!(await swalConfirm(`Delete "${name}"?\n\nThis deactivates the speciality. Doctors already linked to it keep the link.`))) return
    try {
      const res = await fetch(`/api/speciality/${row.SpecialityId}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok || !json.success) {
        setError(json.message || 'Failed to delete speciality')
        return
      }
      await reload()
    } catch (e) {
      console.error('Error deleting speciality:', e)
      setError('Failed to delete speciality')
    }
  }

  const handleToggle = async (row: Speciality) => {
    // Optimistic: the switch is the only status control, and a round trip here
    // feels like the click was ignored. Reverted if the write fails.
    const previous = rows
    const nextActive = row.Active === 1 ? 0 : 1
    setRows((cur) => cur.map((r) => (r.SpecialityId === row.SpecialityId ? { ...r, Active: nextActive } : r)))
    setError(null)
    try {
      const res = await fetch(`/api/speciality/${row.SpecialityId}/toggle-status`, { method: 'PATCH' })
      const json = await res.json()
      if (!res.ok || !json.success) {
        setRows(previous)
        setError(json.message || 'Failed to update status')
      }
    } catch (e) {
      console.error('Error toggling speciality status:', e)
      setRows(previous)
      setError('Failed to update status')
    }
  }

  const activeCount = filtered.filter((r) => r.Active === 1).length

  return (
    <div
      className="flex min-h-0 flex-col gap-3"
      style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 12 }}
    >
      {/* ---------------------------------------------------------- hero */}
      <div className="relative shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-violet-950 via-purple-900 to-indigo-800 px-5 py-5 text-white shadow-lg">
        <div className="orb left-[6%] top-[-60%] h-[22rem] w-[22rem] bg-violet-400/25" aria-hidden />
        <div className="orb right-[-4%] bottom-[-80%] h-[24rem] w-[24rem] bg-indigo-500/30" aria-hidden />
        <div className="grid-bg absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur">
              <Stethoscope className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-black tracking-wide uppercase">Speciality Master</h1>
              <p className="truncate text-[11px] font-semibold text-violet-100">
                Department master for doctors, appointments and OPD reports
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">{loading ? '…' : rows.length}</div>
              <div className="text-[9px] font-bold tracking-widest text-violet-200 uppercase">
                {showInactive ? 'Inactive' : 'Active'}
              </div>
            </div>
            <div className="hidden rounded-2xl bg-black/25 px-4 py-2 text-center backdrop-blur sm:block">
              <div className="text-xl font-black tabular-nums">{loading ? '…' : activeCount}</div>
              <div className="text-[9px] font-bold tracking-widest text-violet-200 uppercase">Active Flag</div>
            </div>
            <button
              type="button"
              onClick={reload}
              disabled={loading}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-4 text-[13px] font-black text-violet-950 shadow-lg transition hover:bg-violet-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Loading…' : 'Reload'}
            </button>
            <button
              type="button"
              onClick={handleToggleView}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-white/15 px-4 text-[13px] font-black text-white shadow-inner backdrop-blur transition hover:bg-white/25"
            >
              {showInactive ? 'Show Active' : 'Show Inactive'}
            </button>
            <button
              type="button"
              onClick={() => openModal('add')}
              className="inline-flex h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 text-[13px] font-black text-white shadow-lg transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" strokeWidth={3} />
              Add Speciality
            </button>
          </div>
        </div>
      </div>

      {error && !drawerOpen && (
        <div className="flex shrink-0 items-center justify-between rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-[11px] font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* ---------------------------------------------------------- search */}
      <section className="flex shrink-0 flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-violet-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-violet-100 sm:max-w-sm">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search speciality or code..."
            className="w-full bg-transparent text-[12px] font-semibold text-slate-700 outline-none placeholder:text-slate-400"
          />
          {searchTerm && (
            <button type="button" onClick={() => setSearchTerm('')} title="Clear search">
              <X className="h-4 w-4 text-slate-400 hover:text-slate-600" />
            </button>
          )}
        </label>
        <span className="text-[11px] font-bold text-slate-400 tabular-nums">
          {loading ? 'Loading…' : `${filtered.length} of ${rows.length} shown`}
        </span>
      </section>

      {/* ---------------------------------------------------------- table */}
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[12px]">
            <thead>
              <tr className="bg-gradient-to-r from-violet-700 via-purple-700 to-indigo-700 text-[10.5px] tracking-wider text-white uppercase">
                <th className="px-4 py-2.5 text-left font-black">Sl</th>
                <th className="px-4 py-2.5 text-left font-black">Speciality</th>
                <th className="px-4 py-2.5 text-left font-black">Code</th>
                <th className="px-4 py-2.5 text-left font-black">OT</th>
                <th className="px-4 py-2.5 text-center font-black">Status</th>
                <th className="px-4 py-2.5 text-center font-black">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [0, 1, 2, 3].map((i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td className="px-4 py-3">
                      <div className="h-4 w-6 animate-pulse rounded bg-slate-100" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-44 animate-pulse rounded bg-slate-100" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-14 animate-pulse rounded bg-slate-100" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="h-4 w-8 animate-pulse rounded bg-slate-100" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="mx-auto h-6 w-11 animate-pulse rounded-full bg-slate-100" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="mx-auto h-7 w-20 animate-pulse rounded-xl bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-14 text-center">
                    <Stethoscope className="mx-auto h-7 w-7 text-slate-300" />
                    <p className="mt-2 text-[12px] font-bold text-slate-600">
                      No {showInactive ? 'inactive' : 'active'} specialities
                    </p>
                    {searchTerm && (
                      <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                        Nothing matches &quot;{searchTerm}&quot;
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((row, i) => (
                  <tr
                    key={row.SpecialityId}
                    className={`border-b border-slate-100 transition-colors hover:bg-violet-50/60 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'}`}
                  >
                    <td className="px-4 py-2.5 font-mono text-[11px] font-bold text-slate-400 tabular-nums">{i + 1}</td>
                    <td className="px-4 py-2.5">
                      <span className="font-bold text-slate-800">{row.Speciality}</span>
                      <span className="mt-0.5 block font-mono text-[10px] font-semibold text-slate-400 tabular-nums">
                        ID {row.SpecialityId}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      {row.Code ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 font-mono text-[11px] font-black text-sky-700 ring-1 ring-sky-100">
                          <Hash className="h-3 w-3" />
                          {row.Code}
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block rounded-lg px-2.5 py-1 text-[10.5px] font-black ring-1 ${
                          row.OT === 'Y'
                            ? 'bg-amber-50 text-amber-700 ring-amber-100'
                            : 'bg-slate-50 text-slate-500 ring-slate-200'
                        }`}
                      >
                        {row.OT === 'Y' ? 'Yes' : 'No'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-center">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={row.Active === 1}
                          aria-label={`Toggle status of ${row.Speciality || `ID ${row.SpecialityId}`}`}
                          onClick={() => handleToggle(row)}
                          className={`relative h-5.5 w-10 rounded-full transition ${
                            row.Active === 1 ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-all ${
                              row.Active === 1 ? 'left-5' : 'left-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => openModal('view', row)}
                          title="View"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-sky-100 hover:text-sky-600"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openModal('edit', row)}
                          title="Edit"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-violet-100 hover:text-violet-700"
                        >
                          <PencilLine className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(row)}
                          title="Delete (deactivates)"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-100 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ---------------------------------------------------------- drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close panel"
            onClick={closeDrawer}
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]"
          />
          <div className="relative flex h-full w-full max-w-md flex-col overflow-y-auto bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-violet-700 via-purple-700 to-indigo-700 px-5 py-4 text-white">
              <div>
                <h2 className="text-[15px] font-black tracking-wide uppercase">
                  {modalType === 'add'
                    ? 'Add Speciality'
                    : modalType === 'edit'
                      ? 'Edit Speciality'
                      : 'View Speciality'}
                </h2>
                <p className="text-[10.5px] font-semibold text-violet-100">
                  {selected
                    ? `ID ${selected.SpecialityId} · ${selected.Speciality || ''}`
                    : 'Name, code and OT flag'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                className="rounded-xl p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex flex-1 flex-col gap-4 p-5">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">
                  Speciality Name <span className="text-red-500">*</span>
                </label>
                <input
                  value={form.Speciality}
                  onChange={(e) => setForm({ ...form, Speciality: e.target.value })}
                  placeholder="e.g. General Medicine"
                  readOnly={modalType === 'view'}
                  maxLength={MAX_NAME}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-violet-500 focus:bg-white focus:ring-2 focus:ring-violet-100 read-only:bg-slate-100 read-only:text-slate-600"
                />
                <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                  {form.Speciality.trim().length}/{MAX_NAME}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">Code</label>
                  <input
                    value={form.Code}
                    onChange={(e) => setForm({ ...form, Code: e.target.value })}
                    placeholder="Optional"
                    readOnly={modalType === 'view'}
                    maxLength={MAX_CODE}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-[12px] font-bold text-slate-800 outline-none transition focus:border-violet-500 focus:bg-white focus:ring-2 focus:ring-violet-100 read-only:bg-slate-100 read-only:text-slate-600"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10.5px] font-black tracking-wider text-slate-500 uppercase">OT</label>
                  <select
                    value={form.OT}
                    onChange={(e) => setForm({ ...form, OT: e.target.value })}
                    disabled={modalType === 'view'}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] font-semibold text-slate-800 outline-none transition focus:border-violet-500 focus:bg-white focus:ring-2 focus:ring-violet-100 disabled:bg-slate-100 disabled:text-slate-600"
                  >
                    <option value="Y">Yes</option>
                    <option value="N">No</option>
                  </select>
                </div>
              </div>

              {selected && modalType !== 'view' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] font-semibold text-slate-600">
                  Current status:{' '}
                  <span className={selected.Active === 1 ? 'text-emerald-600' : 'text-slate-500'}>
                    {selected.Active === 1 ? 'Active' : 'Inactive'}
                  </span>
                  <p className="mt-0.5 text-[10.5px] text-slate-400">
                    Saving does not change the status - use the switch in the list.
                  </p>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-[11px] font-bold text-red-700">
                  {error}
                </div>
              )}

              {modalType !== 'view' && (
                <div className="mt-auto flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 py-2.5 text-[12px] font-black text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
                  >
                    {saving ? 'Saving…' : modalType === 'edit' ? 'Update Speciality' : 'Add Speciality'}
                  </button>
                  <button
                    type="button"
                    onClick={closeDrawer}
                    disabled={saving}
                    className="rounded-xl border border-slate-200 px-5 py-2.5 text-[12px] font-black text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
