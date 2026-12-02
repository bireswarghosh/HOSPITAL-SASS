'use client'

import { useCallback, useEffect, useState } from 'react'
import { PencilLine, Plus, RefreshCw, Search, Trash2, X, Wrench } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type OTType = { OtTypeId: number; OtType: string | null; Status: string | null }

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '–'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function OTTypePage({ embedded = false }: { embedded?: boolean }) {
  const [types, setTypes] = useState<OTType[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [editingType, setEditingType] = useState<OTType | null>(null)
  const [form, setForm] = useState({ OtType: '', Status: 'Y' })

  const fetchOtTypes = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const r = await fetch('/api/ot-type').then(x=>x.json())
      if (r.success) setTypes(r.data); else setError(r.error || 'Error loading OT types')
    } catch { setError('Failed to fetch OT types') }
    setLoading(false)
  }, [])

  // Initial load only; refreshes are triggered by the actions below.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchOtTypes() }, [fetchOtTypes])

  const filtered = types.filter(
    (t) => t.OtType?.toLowerCase().includes(searchTerm.toLowerCase()) || t.OtTypeId?.toString().includes(searchTerm)
  )

  const handleAddNew = () => { setEditingType(null); setForm({ OtType: '', Status: 'Y' }); setShowModal(true) }

  const handleEdit = (type: OTType) => {
    setEditingType(type)
    setForm({ OtType: type.OtType || '', Status: type.Status === 'N' ? 'N' : 'Y' })
    setShowModal(true)
  }

  const handleDelete = async (type: OTType) => {
    if (!(await swalConfirm(`Delete ${type.OtType || 'this OT Type'}?`))) return
    setLoading(true); setError(null)
    try {
      const r = await fetch(`/api/ot-type/${type.OtTypeId}`, { method: 'DELETE' }).then(x=>x.json())
      if (r.success) fetchOtTypes(); else { setError(r.error || 'Failed to delete'); setLoading(false) }
    } catch { setError('Failed to delete'); setLoading(false) }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.OtType.trim()) return
    setLoading(true); setError(null)
    const payload = { OtType: form.OtType.trim(), Status: form.Status }
    try {
      const r = editingType
        ? await fetch(`/api/ot-type/${editingType.OtTypeId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(x=>x.json())
        : await fetch('/api/ot-type', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(x=>x.json())
      if (r.success) { setShowModal(false); fetchOtTypes() } else { setError(r.error || 'Failed to save'); setLoading(false) }
    } catch { setError('Failed to save'); setLoading(false) }
  }

  return (
    <div className={`${embedded ? 'flex min-h-0 flex-1 flex-col space-y-3' : 'flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'}`} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="rise-in flex shrink-0 items-center gap-2.5 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-2.5 text-[12px] font-bold text-red-700 shadow-sm">
          <span>{error}</span>
          <button onClick={()=>setError(null)} className="ml-auto rounded-lg p-1 hover:bg-red-100"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="relative shrink-0 overflow-hidden rounded-3xl border border-white bg-white px-4 py-3 shadow-[0_16px_44px_-24px_rgba(15,23,42,0.3)]">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-orange-200/60 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-lg shadow-orange-500/30"><Wrench className="h-5 w-5" /></div>
            <div>
              <h1 className="text-base font-black tracking-tight text-slate-900">OT Type</h1>
              <p className="text-[11px] font-semibold text-slate-400 tabular-nums">{loading ? 'Syncing…' : `${filtered.length} type${filtered.length === 1 ? '' : 's'}`}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchTerm}
                onChange={e=>setSearchTerm(e.target.value)}
                placeholder="Search type or ID…"
                className="h-9 w-52 rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-8 text-[13px] font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-100"
              />
              {searchTerm && <button onClick={()=>setSearchTerm('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500"><X className="h-3.5 w-3.5" /></button>}
            </div>
            <button onClick={fetchOtTypes} title="Refresh" className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition-all hover:border-orange-300 hover:text-orange-600"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
            <button onClick={handleAddNew} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-4 text-xs font-black text-white shadow-lg shadow-orange-500/30 transition-all hover:brightness-110 active:scale-[0.98]"><Plus className="h-4 w-4" strokeWidth={3} /> Add Type</button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)]">
        <div className="scroll-orange min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="bg-gradient-to-r from-orange-950 via-amber-900 to-orange-950 text-[10px] font-black uppercase tracking-[0.14em] text-white shadow-[0_2px_0_0_rgba(251,146,60,0.55)]">
              <th className="px-4 py-3">Actions</th>
              <th className="px-4 py-3 text-center">ID</th>
              <th className="px-4 py-3">OT Type</th>
              <th className="px-4 py-3 text-center">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              [0, 1, 2, 3].map((i) => (
                <tr key={i} className="border-b border-slate-50 last:border-0">
                  <td className="px-4 py-3.5"><div className="mx-auto h-7 w-28 animate-pulse rounded-xl bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-5 w-12 animate-pulse rounded-lg bg-slate-100" /></td>
                  <td className="px-4 py-3.5">
                    <div className="flex animate-pulse items-center gap-3">
                      <div className="h-9 w-9 rounded-xl bg-slate-200" />
                      <div className="h-3.5 w-32 rounded bg-slate-200" />
                    </div>
                  </td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-5 w-16 animate-pulse rounded-full bg-slate-100" /></td>
                </tr>
              ))
            ) : filtered.length===0 ? (
              <tr><td colSpan={4} className="px-4 py-14 text-center">
                <Wrench className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-600">No OT types found</p>
                <p className="mt-0.5 text-xs text-slate-400">Add your first type or clear the search.</p>
              </td></tr>
            ) : filtered.map((type, i) => {
              const on = type.Status === 'Y'
              return (
                <tr key={type.OtTypeId} className={`group border-b border-slate-50 transition-colors last:border-0 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-orange-50/60`}>
                  <td className="px-4 py-3">
                    <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                      <button onClick={()=>handleEdit(type)} title="Edit" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-orange-500 hover:text-white hover:shadow-md hover:shadow-orange-500/30"><PencilLine className="h-3.5 w-3.5" /> Edit</button>
                      <button onClick={()=>handleDelete(type)} title="Delete" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-500/30"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="rounded-lg bg-slate-900 px-2 py-1 font-mono text-[11px] font-black text-white tabular-nums">#{type.OtTypeId}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 text-[11px] font-black text-white shadow-md shadow-orange-500/25">
                        {initialsOf(type.OtType || '-')}
                      </span>
                      <span className="truncate font-bold text-slate-900">{type.OtType || '-'}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-black ${on ? 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200' : 'bg-red-100 text-red-700 ring-1 ring-red-200'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-emerald-500' : 'bg-red-500'}`} />
                      {on ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={()=>setShowModal(false)} />
          <div className="rise-in relative flex w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-slate-900 via-orange-950 to-slate-900 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-orange-500/30 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 shadow-lg shadow-orange-500/30">
                    <Wrench className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black tracking-tight">{editingType ? 'Edit OT Type' : 'Add OT Type'}</h3>
                    <p className="text-xs text-slate-300">{editingType ? `#${editingType.OtTypeId} · ${form.OtType || '—'}` : 'Create a new OT type.'}</p>
                  </div>
                </div>
                <button onClick={()=>setShowModal(false)} aria-label="Close" className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
              </div>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6">
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">OT Type *</span>
                <input
                  type="text"
                  value={form.OtType}
                  onChange={e=>setForm({...form, OtType: e.target.value})}
                  required
                  autoFocus
                  placeholder="e.g. Major"
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-100"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Status</span>
                <select
                  value={form.Status}
                  onChange={e=>setForm({...form, Status: e.target.value})}
                  className="mt-1.5 w-full cursor-pointer rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-100"
                >
                  <option value="Y">Active</option>
                  <option value="N">Inactive</option>
                </select>
              </label>
              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={loading} className="flex-1 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 py-3 text-sm font-black text-white shadow-lg shadow-orange-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60">{loading ? 'Saving…' : editingType ? 'Update' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
