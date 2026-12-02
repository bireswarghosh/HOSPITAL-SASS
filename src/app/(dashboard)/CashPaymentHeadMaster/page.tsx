'use client'

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Banknote, PencilLine, Plus, RefreshCw, Search, Trash2, UserRound, X } from 'lucide-react'

type Head = {
  CashPaymentHeadId: number
  CashPaymentHead: string | null
  doctorId: number | null
  doctorY: number | null
}

type Doctor = { DoctorId: number; Doctor: string | null }

type FormState = { CashPaymentHead: string; doctorId: string; doctorY: number }

const EMPTY_FORM: FormState = { CashPaymentHead: '', doctorId: '', doctorY: 0 }

const DOCTOR_LIMIT = 60

export default function CashPaymentHeadMasterPage() {
  const [rows, setRows] = useState<Head[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [searchInput, setSearchInput] = useState('')
  const [doctorSearch, setDoctorSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<Head | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [formError, setFormError] = useState<string | null>(null)

  const [confirmDelete, setConfirmDelete] = useState<Head | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const search = useDeferredValue(searchInput)
  const docSearch = useDeferredValue(doctorSearch)
  const key = search.trim()

  const apply = useCallback((data: Head[]) => {
    setRows(data)
    setError(null)
  }, [])

  const loadHeads = useCallback(
    async (signal?: AbortSignal): Promise<Head[]> => {
      const r = await fetch('/api/cashpaymenthead', { signal }).then((x) => x.json())
      if (!r.success) throw new Error(r.message || 'Failed to fetch cash payment heads')
      return (r.data ?? []) as Head[]
    },
    []
  )

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        apply(await loadHeads(ctrl.signal))
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message)
      } finally {
        setLoading(false)
      }
    })()
    return () => ctrl.abort()
  }, [loadHeads, apply])

  // The doctor list is only needed while the drawer is open.
  useEffect(() => {
    if (!drawerOpen || doctors.length > 0) return
    void (async () => {
      try {
        const r = await fetch('/api/doctors').then((x) => x.json())
        if (r.success) setDoctors(r.data ?? [])
      } catch {
        /* doctor list is optional */
      }
    })()
  }, [drawerOpen, doctors.length])

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      apply(await loadHeads())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [loadHeads, apply])

  const filtered = useMemo(() => {
    const q = key.toLowerCase()
    if (!q) return rows
    return rows.filter((r) => (r.CashPaymentHead || '').toLowerCase().includes(q))
  }, [rows, key])

  const doctorOptions = useMemo(() => {
    const q = docSearch.trim().toLowerCase()
    const list = q
      ? doctors.filter((d) => (d.Doctor || '').toLowerCase().includes(q))
      : doctors
    return list.slice(0, DOCTOR_LIMIT)
  }, [doctors, docSearch])

  const openDrawer = (row?: Head) => {
    setEditing(row ?? null)
    setForm(
      row
        ? {
            CashPaymentHead: row.CashPaymentHead ?? '',
            doctorId: row.doctorId ? String(row.doctorId) : '',
            doctorY: row.doctorY === 1 ? 1 : 0,
          }
        : EMPTY_FORM
    )
    setFormError(null)
    setDoctorSearch('')
    setDrawerOpen(true)
  }

  const closeDrawer = () => {
    setDrawerOpen(false)
    setEditing(null)
    setFormError(null)
  }

  const toggleDoctorY = (on: boolean) =>
    setForm((f) => ({ ...f, doctorY: on ? 1 : 0, doctorId: on ? f.doctorId : '' }))

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.CashPaymentHead.trim()) {
      setFormError('Cash payment head name is required')
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const payload = {
        CashPaymentHead: form.CashPaymentHead.trim(),
        doctorY: form.doctorY,
        doctorId: form.doctorY === 1 && form.doctorId ? Number(form.doctorId) : null,
      }
      const r = editing
        ? await fetch(`/api/cashpaymenthead/${editing.CashPaymentHeadId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())
        : await fetch('/api/cashpaymenthead', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).then((x) => x.json())

      if (r.success) {
        setNotice(r.message ?? (editing ? 'Cash payment head updated successfully' : 'Cash payment head created successfully'))
        closeDrawer()
        await reload()
      } else {
        setFormError(r.message || r.error || 'Failed to save cash payment head')
      }
    } catch {
      setFormError('Failed to save cash payment head')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const r = await fetch(`/api/cashpaymenthead/${confirmDelete.CashPaymentHeadId}`, {
        method: 'DELETE',
      }).then((x) => x.json())
      if (r.success) {
        setNotice('Cash payment head deleted successfully')
        setConfirmDelete(null)
        await reload()
      } else {
        setDeleteError(r.message || 'Failed to delete cash payment head')
      }
    } catch {
      setDeleteError('Failed to delete cash payment head')
    } finally {
      setDeleting(false)
    }
  }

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
      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">
          {notice}
          <button onClick={() => setNotice(null)} className="rounded-lg p-1 hover:bg-emerald-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header / toolbar */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-emerald-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-lg">
              <Banknote className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight">💰 Cash Payment Head Master - List</h1>
              <p className="text-xs text-slate-500">
                {loading ? 'Loading…' : `${filtered.length} of ${rows.length} head(s)`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search cash payment head..."
                className="w-64 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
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
            <button
              onClick={() => openDrawer()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> ADD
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
                <th className="px-4 py-3 text-center w-[120px]">Action</th>
                <th className="px-4 py-3 w-20">Sl.No</th>
                <th className="px-4 py-3 text-center">💰 Cash Payment Head Name</th>
                <th className="px-4 py-3 text-center w-[150px]">👨‍⚕️ Doctor</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-slate-400">
                    <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-slate-500">
                    💰 No cash payment head records found
                  </td>
                </tr>
              ) : (
                filtered.map((row, i) => {
                  const doctor = row.doctorId ? doctors.find((d) => d.DoctorId === row.doctorId) : null
                  return (
                    <tr key={row.CashPaymentHeadId} className="border-b border-slate-100 hover:bg-emerald-50/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openDrawer(row)}
                            disabled={deleting}
                            title="Edit"
                            className="rounded-lg border border-blue-200 bg-blue-50 p-1.5 text-blue-700 hover:bg-blue-100 disabled:opacity-40"
                          >
                            <PencilLine className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setConfirmDelete(row)
                              setDeleteError(null)
                            }}
                            disabled={deleting}
                            title="Delete"
                            className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{i + 1}</td>
                      <td className="px-4 py-3 text-center font-semibold text-slate-800">
                        {row.CashPaymentHead || '-'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {row.doctorY === 1 && row.doctorId ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                            <UserRound className="h-3 w-3" />
                            {doctor?.Doctor || `#${row.doctorId}`}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-300">N/A</span>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / edit drawer, matching the legacy right sidebar */}
      {drawerOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm" onClick={closeDrawer} />
          <div className="fixed right-0 top-0 z-50 flex h-full w-full max-w-[500px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">
                💰 {editing ? 'Edit Cash Payment Head' : 'Add New Cash Payment Head'}
              </h3>
              <button onClick={closeDrawer} className="rounded-lg p-1 text-white/70 hover:bg-white/10">
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 space-y-5 p-6">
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
                    💰 Cash Payment Head Name <span className="text-red-500">*</span>
                  </span>
                  <input
                    type="text"
                    value={form.CashPaymentHead}
                    onChange={(e) => setForm((f) => ({ ...f, CashPaymentHead: e.target.value }))}
                    placeholder="Enter cash payment head name"
                    autoFocus
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                  />
                </label>

                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.doctorY === 1}
                    onChange={(e) => toggleDoctorY(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span className="text-sm font-bold text-slate-700">👨‍⚕️ Doctor</span>
                  <span className="text-xs text-slate-500">
                    {form.doctorY === 1 ? 'Yes' : 'No'}
                  </span>
                </label>

                {form.doctorY === 1 && (
                  <div className="space-y-2">
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        👨‍⚕️ Select Doctor
                      </span>
                      <div className="relative mt-1">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          value={doctorSearch}
                          onChange={(e) => setDoctorSearch(e.target.value)}
                          placeholder={`Search ${doctors.length} doctors...`}
                          className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                        />
                      </div>
                    </label>

                    <select
                      value={form.doctorId}
                      onChange={(e) => setForm((f) => ({ ...f, doctorId: e.target.value }))}
                      size={Math.min(8, Math.max(4, doctorOptions.length))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                    >
                      <option value="">--select--</option>
                      {doctorOptions.map((d) => (
                        <option key={d.DoctorId} value={String(d.DoctorId)}>
                          {d.Doctor} (#{d.DoctorId})
                        </option>
                      ))}
                    </select>

                    <p className="text-[11px] text-slate-400">
                      {doctorOptions.length === 0
                        ? 'No matching doctor.'
                        : `Showing ${doctorOptions.length}${doctorOptions.length === DOCTOR_LIMIT ? ' of many - refine the search' : ''}.`}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex gap-3 border-t border-slate-200 p-4">
                <button
                  type="button"
                  onClick={closeDrawer}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50"
                >
                  ❌ Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  💾 {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </>
      )}

      {/* Delete confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="absolute inset-0" onClick={() => !deleting && setConfirmDelete(null)} />
          <div className="relative w-full max-w-sm rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-5 py-3.5 text-white">
              <h3 className="text-base font-black">🗑️ Delete?</h3>
              <button
                onClick={() => !deleting && setConfirmDelete(null)}
                className="rounded-lg p-1 text-white/70 hover:bg-white/10"
              >
                ✕
              </button>
            </div>
            <div className="space-y-3 p-5 text-center">
              <p className="text-sm text-slate-600">
                Are you sure you want to delete{' '}
                <span className="font-bold text-slate-900">“{confirmDelete.CashPaymentHead}”</span>?
              </p>
              {deleteError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-left text-xs font-semibold text-red-600">
                  {deleteError}
                </div>
              )}
            </div>
            <div className="flex gap-3 border-t border-slate-200 p-4">
              <button
                onClick={() => !deleting && setConfirmDelete(null)}
                disabled={deleting}
                className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        Heads already used by cash payment transactions cannot be deleted from here.
      </p>
    </div>
  )
}
