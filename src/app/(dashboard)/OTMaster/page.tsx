'use client'

import { useCallback, useEffect, useState } from 'react'
import { Filter, PencilLine, Plus, RefreshCw, Search, Syringe, Trash2, X, IndianRupee } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type OT = { OtMasterId: number; OtMaster: string | null; Rate: number | null; Active: number | null }

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '–'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function OTMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [ots, setOts] = useState<OT[]>([])
  const [loading, setLoading] = useState(true)
  const [showInactive, setShowInactive] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [editingOT, setEditingOT] = useState<OT | null>(null)
  const [form, setForm] = useState({ OtMaster: '', Rate: '' })

  const fetchOtMasters = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const r = await fetch(`/api/ot-master?status=${showInactive ? 'inactive' : 'active'}`).then(x=>x.json())
      if (r.success) setOts(r.data)
      else setError(r.error || 'Error loading OT masters')
    } catch { setError('Failed to fetch OT masters') }
    setLoading(false)
  }, [showInactive])

  // Initial load only; refreshes are triggered by the actions below.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchOtMasters() }, [fetchOtMasters])

  const filtered = ots.filter(
    (ot) =>
      ot.OtMaster?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ot.OtMasterId?.toString().includes(searchTerm)
  )

  const handleAddNew = () => { setEditingOT(null); setForm({ OtMaster: '', Rate: '' }); setShowModal(true) }

  const handleEdit = (ot: OT) => {
    setEditingOT(ot)
    setForm({ OtMaster: ot.OtMaster || '', Rate: ot.Rate !== null && ot.Rate !== undefined ? String(ot.Rate) : '' })
    setShowModal(true)
  }

  const handleDelete = async (ot: OT) => {
    if (!(await swalConfirm(`Delete ${ot.OtMaster || 'this OT'}?`))) return
    setLoading(true)
    try {
      const r = await fetch(`/api/ot-master/${ot.OtMasterId}`, { method:'DELETE' }).then(x=>x.json())
      if (r.success) { fetchOtMasters() }
      else { setError(r.error || 'Failed to delete'); setLoading(false) }
    } catch { setError('Failed to delete'); setLoading(false) }
  }

  const handleToggleStatus = async (ot: OT) => {
    try {
      const r = await fetch(`/api/ot-master/${ot.OtMasterId}/toggle-status`, { method:'PATCH' }).then(x=>x.json())
      if (r.success) fetchOtMasters()
      else setError(r.error || 'Failed to toggle status')
    } catch { setError('Failed to toggle status') }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.OtMaster.trim()) return
    const payload = { OtMaster: form.OtMaster.trim(), Rate: form.Rate === '' ? null : Number(form.Rate) }
    setLoading(true)
    try {
      const r = editingOT
        ? await fetch(`/api/ot-master/${editingOT.OtMasterId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
        : await fetch('/api/ot-master', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
      if (r.success) { setShowModal(false); fetchOtMasters() }
      else { setError(r.error || 'Failed to save'); setLoading(false) }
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
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-rose-200/60 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-lg shadow-rose-500/30"><Syringe className="h-5 w-5" /></div>
            <div>
              <h1 className="text-base font-black tracking-tight text-slate-900">O.T. Master</h1>
              <p className="text-[11px] font-semibold text-slate-400 tabular-nums">{loading ? 'Syncing…' : showInactive ? `${filtered.length} inactive theatres` : `${filtered.length} active theatres`}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchTerm}
                onChange={e=>setSearchTerm(e.target.value)}
                placeholder="Search name or ID…"
                className="h-9 w-52 rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-8 text-[13px] font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-rose-400 focus:bg-white focus:ring-4 focus:ring-rose-100"
              />
              {searchTerm && <button onClick={()=>setSearchTerm('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500"><X className="h-3.5 w-3.5" /></button>}
            </div>
            <button
              onClick={()=>setShowInactive(!showInactive)}
              title={showInactive ? 'Show active OTs' : 'Show inactive OTs'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-black transition-all ${showInactive ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30' : 'border border-slate-200 bg-white text-slate-500 shadow-sm hover:border-emerald-300 hover:text-emerald-600'}`}
            >
              <Filter className="h-3.5 w-3.5" /> {showInactive ? 'Show Active' : 'Show Inactive'}
            </button>
            <button onClick={fetchOtMasters} title="Refresh" className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition-all hover:border-rose-300 hover:text-rose-600"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
            <button onClick={handleAddNew} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-red-500 px-4 text-xs font-black text-white shadow-lg shadow-rose-500/30 transition-all hover:brightness-110 active:scale-[0.98]"><Plus className="h-4 w-4" strokeWidth={3} /> Add OT</button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)]">
        <div className="scroll-rose min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="bg-gradient-to-r from-rose-950 via-red-900 to-rose-950 text-[10px] font-black uppercase tracking-[0.14em] text-white shadow-[0_2px_0_0_rgba(251,113,133,0.55)]">
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">O.T. Master</th>
              <th className="px-4 py-3 text-right">Rate</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              [0, 1, 2, 3].map((i) => (
                <tr key={i} className="border-b border-slate-50 last:border-0">
                  <td className="px-4 py-3.5"><div className="h-5 w-12 animate-pulse rounded-lg bg-slate-100" /></td>
                  <td className="px-4 py-3.5">
                    <div className="flex animate-pulse items-center gap-3">
                      <div className="h-9 w-9 rounded-xl bg-slate-200" />
                      <div className="h-3.5 w-32 rounded bg-slate-200" />
                    </div>
                  </td>
                  <td className="px-4 py-3.5"><div className="ml-auto h-5 w-20 animate-pulse rounded-lg bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-5 w-12 animate-pulse rounded-full bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-7 w-28 animate-pulse rounded-xl bg-slate-100" /></td>
                </tr>
              ))
            ) : filtered.length===0 ? (
              <tr><td colSpan={5} className="px-4 py-14 text-center">
                <Syringe className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-600">No theatres found</p>
                <p className="mt-0.5 text-xs text-slate-400">Add your first O.T. master or clear the search.</p>
              </td></tr>
            ) : filtered.map((ot, i) => {
              const on = ot.Active === 1
              return (
                <tr key={ot.OtMasterId} className={`group border-b border-slate-50 transition-colors last:border-0 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-rose-50/60`}>
                  <td className="px-4 py-3">
                    <span className="rounded-lg bg-slate-900 px-2 py-1 font-mono text-[11px] font-black text-white tabular-nums">#{ot.OtMasterId}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-[11px] font-black text-white shadow-md shadow-rose-500/25">
                        {initialsOf(ot.OtMaster || '-')}
                      </span>
                      <span className="truncate font-bold text-slate-900">{ot.OtMaster || '-'}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-block rounded-xl bg-rose-50 px-2.5 py-1 text-[13px] font-black text-rose-700 ring-1 ring-rose-100 tabular-nums">
                      ₹ {ot.Rate !== null && ot.Rate !== undefined ? Number(ot.Rate).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={()=>handleToggleStatus(ot)}
                      title={on ? 'Active — click to deactivate' : 'Inactive — click to activate'}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-all duration-300 ${on ? 'bg-gradient-to-r from-emerald-400 to-teal-500 shadow-[0_0_12px_rgba(16,185,129,0.45)]' : 'bg-slate-200 hover:bg-slate-300'}`}
                    >
                      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform duration-300 ${on ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                      <button onClick={()=>handleEdit(ot)} title="Edit" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-rose-500 hover:text-white hover:shadow-md hover:shadow-rose-500/30"><PencilLine className="h-3.5 w-3.5" /> Edit</button>
                      <button onClick={()=>handleDelete(ot)} title="Delete" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-500/30"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                    </div>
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
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-slate-900 via-rose-950 to-slate-900 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-rose-500/30 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-red-500 shadow-lg shadow-rose-500/30">
                    <Syringe className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black tracking-tight">{editingOT ? 'Edit O.T. Master' : 'Add O.T. Master'}</h3>
                    <p className="text-xs text-slate-300">{editingOT ? `#${editingOT.OtMasterId} · ${form.OtMaster || '—'}` : 'Create a new theatre master.'}</p>
                  </div>
                </div>
                <button onClick={()=>setShowModal(false)} aria-label="Close" className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
              </div>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6">
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">O.T. Master *</span>
                <input
                  type="text"
                  value={form.OtMaster}
                  onChange={e=>setForm({...form, OtMaster: e.target.value})}
                  required
                  autoFocus
                  placeholder="e.g. General OT"
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-rose-400 focus:bg-white focus:ring-4 focus:ring-rose-100"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Rate (₹) *</span>
                <div className="relative mt-1.5">
                  <IndianRupee className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.Rate}
                    onChange={e=>setForm({...form, Rate: e.target.value})}
                    required
                    placeholder="e.g. 5000"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm font-bold tabular-nums text-slate-900 shadow-sm outline-none transition-all placeholder:font-normal placeholder:text-slate-400 focus:border-rose-400 focus:bg-white focus:ring-4 focus:ring-rose-100"
                  />
                </div>
              </label>
              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={loading} className="flex-1 rounded-2xl bg-gradient-to-r from-rose-500 to-red-500 py-3 text-sm font-black text-white shadow-lg shadow-rose-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60">{loading ? 'Saving…' : editingOT ? 'Update' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
