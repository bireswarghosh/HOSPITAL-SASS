'use client'

import { useCallback, useEffect, useState } from 'react'
import { Droplets, PencilLine, Plus, RefreshCw, Stethoscope, Trash2, X } from 'lucide-react'

type Disease = { DiseaseId: number; Disease: string | null; Diseasecode: string | null }

type FormState = { Disease: string; Diseasecode: string }

const EMPTY_FORM: FormState = { Disease: '', Diseasecode: '' }

const DISEASE_MAX = 50
const DISEASE_CODE_MAX = 20

export default function DiseaseMasterPage() {
  const [rows, setRows] = useState<Disease[]>([])
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<Disease | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [formError, setFormError] = useState<string | null>(null)

  const [confirmDelete, setConfirmDelete] = useState<Disease | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const fetchDiseases = useCallback(async (signal?: AbortSignal) => {
    const r = await fetch('/api/disease', { signal }).then((x) => x.json())
    if (!r.success) throw new Error(r.message || r.error || 'Failed to fetch diseases')
    return r as { data?: Disease[] }
  }, [])

  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        const r = await fetchDiseases(ctrl.signal)
        setRows(r.data ?? [])
        setError(null)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message)
      } finally {
        setLoaded(true)
      }
    })()
    return () => ctrl.abort()
  }, [fetchDiseases])

  const reload = useCallback(async () => {
    setLoaded(false)
    try {
      const r = await fetchDiseases()
      setRows(r.data ?? [])
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoaded(true)
    }
  }, [fetchDiseases])

  const openDrawer = (row?: Disease) => {
    setEditing(row ?? null)
    setForm(row ? { Disease: row.Disease ?? '', Diseasecode: row.Diseasecode ?? '' } : EMPTY_FORM)
    setFormError(null)
    setDrawerOpen(true)
  }

  const closeDrawer = () => {
    setDrawerOpen(false)
    setEditing(null)
    setFormError(null)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.Disease.trim()) {
      setFormError('Disease name is required')
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const payload = { Disease: form.Disease.trim(), Diseasecode: form.Diseasecode.trim() || null }
      const url = editing ? `/api/disease/${editing.DiseaseId}` : '/api/disease'
      const r = await fetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).then((x) => x.json())

      if (r.success) {
        setNotice(r.message ?? (editing ? 'Disease updated successfully' : 'Disease created successfully'))
        closeDrawer()
        await reload()
      } else {
        setFormError(r.error || r.message || 'Failed to save disease')
      }
    } catch {
      setFormError('Failed to save disease')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const r = await fetch(`/api/disease/${confirmDelete.DiseaseId}`, { method: 'DELETE' }).then((x) =>
        x.json()
      )
      if (r.success) {
        setNotice('Disease deleted successfully')
        setConfirmDelete(null)
        await reload()
      } else {
        setDeleteError(r.error || r.message || 'Failed to delete disease')
      }
    } catch {
      setDeleteError('Failed to delete disease')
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
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-rose-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-rose-600 to-pink-600 text-white shadow-lg">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight">🩺 Disease Master - List</h1>
              <p className="text-xs text-slate-500">
                {!loaded ? 'Loading…' : `${rows.length} disease${rows.length === 1 ? '' : 's'}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={reload}
              title="Refresh"
              disabled={!loaded || deleting}
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-40"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              onClick={() => openDrawer()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> Add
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
                <th className="px-4 py-3 w-16">Sl.No</th>
                <th className="px-4 py-3">🩺 Disease Name</th>
                <th className="px-4 py-3 text-center w-[180px]">🧷 Disease Code</th>
              </tr>
            </thead>
            <tbody>
              {!loaded ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-slate-400">
                    <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-slate-500">
                    🩺 No disease records found
                  </td>
                </tr>
              ) : (
                rows.map((row, i) => (
                  <tr key={row.DiseaseId} className="border-b border-slate-100 hover:bg-rose-50/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => openDrawer(row)}
                          disabled={!loaded || deleting}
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
                          disabled={!loaded || deleting}
                          title="Delete"
                          className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{i + 1}</td>
                    <td className="px-4 py-3 font-semibold text-slate-800">{row.Disease || '-'}</td>
                    <td className="px-4 py-3 text-center">
                      {row.Diseasecode ? (
                        <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                          {row.Diseasecode}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300">-</span>
                      )}
                    </td>
                  </tr>
                ))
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
              <h3 className="text-lg font-black">{editing ? '✏️ Edit Disease' : '➕ Add New Disease'}</h3>
              <button onClick={closeDrawer} className="rounded-lg p-1 text-white/70 hover:bg-white/10">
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
                    🩺 Disease Name <span className="text-red-500">*</span>
                  </span>
                  <input
                    type="text"
                    maxLength={DISEASE_MAX}
                    value={form.Disease}
                    onChange={(e) => setForm((f) => ({ ...f, Disease: e.target.value }))}
                    placeholder="Enter disease name"
                    autoFocus
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                  />
                  <span className="mt-1 block text-right text-[10px] text-slate-400">
                    {form.Disease.length}/{DISEASE_MAX}
                  </span>
                </label>

                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    🧷 Disease Code
                  </span>
                  <input
                    type="text"
                    maxLength={DISEASE_CODE_MAX}
                    value={form.Diseasecode}
                    onChange={(e) => setForm((f) => ({ ...f, Diseasecode: e.target.value }))}
                    placeholder="Enter disease code"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                  />
                  <span className="mt-1 block text-right text-[10px] text-slate-400">
                    {form.Diseasecode.length}/{DISEASE_CODE_MAX}
                  </span>
                </label>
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
                <span className="font-bold text-slate-900">“{confirmDelete.Disease}”</span>?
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

      {!drawerOpen && !confirmDelete && rows.length > 0 && (
        <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <Droplets className="h-3 w-3" />
          Diagnoses referenced by admissions cannot be deleted from here.
        </p>
      )}
    </div>
  )
}
