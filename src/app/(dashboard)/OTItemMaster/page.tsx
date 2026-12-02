'use client'

import { useCallback, useEffect, useState } from 'react'
import { Filter, PencilLine, Plus, RefreshCw, Search, Settings2, Trash2, X, IndianRupee } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type OTItem = {
  OtItemId: number; OtItem: string | null; OtCategoryId: number | null; Rate: number | null
  Unit: string | null; ServiceChYN: string | null; Active: number | null; OtCategory: string | null
}

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '–'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function OTItemMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [items, setItems] = useState<OTItem[]>([])
  const [categories, setCategories] = useState<{ OtCategoryId: number; OtCategory: string | null }[]>([])
  const [loading, setLoading] = useState(true)
  const [showInactive, setShowInactive] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [editingItem, setEditingItem] = useState<OTItem | null>(null)
  const [form, setForm] = useState({ OtItem: '', OtCategoryId: '', Rate: '', Unit: '', ServiceChYN: 'Y' })

  const fetchItems = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const r = await fetch(`/api/ot-item?status=${showInactive ? 'inactive' : 'active'}`).then(x=>x.json())
      if (r.success) setItems(r.data); else setError(r.error || 'Error loading OT items')
    } catch { setError('Failed to fetch OT items') }
    setLoading(false)
  }, [showInactive])

  const fetchCategories = useCallback(async () => {
    try {
      const r = await fetch('/api/ot-item/categories').then(x=>x.json())
      if (r.success) setCategories(r.data)
    } catch { /* ignore */ }
  }, [])

  // Initial load only; refreshes are triggered by the actions below.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchItems(); fetchCategories() }, [fetchItems, fetchCategories])

  const filtered = items.filter(
    (i) =>
      i.OtItem?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      i.OtCategory?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      i.OtItemId?.toString().includes(searchTerm)
  )

  const handleAddNew = () => { setEditingItem(null); setForm({ OtItem: '', OtCategoryId: '', Rate: '', Unit: '', ServiceChYN: 'Y' }); setShowModal(true) }

  const handleEdit = (item: OTItem) => {
    setEditingItem(item)
    setForm({
      OtItem: item.OtItem || '',
      OtCategoryId: item.OtCategoryId ? String(item.OtCategoryId) : '',
      Rate: item.Rate !== null && item.Rate !== undefined ? String(item.Rate) : '0',
      Unit: item.Unit || '',
      ServiceChYN: item.ServiceChYN === 'N' ? 'N' : 'Y',
    })
    setShowModal(true)
  }

  const handleDelete = async (item: OTItem) => {
    if (!(await swalConfirm(`Delete ${item.OtItem || 'this item'}?`))) return
    setLoading(true); setError(null)
    try {
      const r = await fetch(`/api/ot-item/${item.OtItemId}`, { method: 'DELETE' }).then(x=>x.json())
      if (r.success) fetchItems(); else { setError(r.error || 'Failed to delete'); setLoading(false) }
    } catch { setError('Failed to delete'); setLoading(false) }
  }

  const handleToggleStatus = async (id: number) => {
    setLoading(true); setError(null)
    try {
      const r = await fetch(`/api/ot-item/${id}/toggle-status`, { method: 'PATCH' }).then(x=>x.json())
      if (r.success) fetchItems(); else { setError(r.error || 'Failed to toggle status'); setLoading(false) }
    } catch { setError('Failed to toggle status'); setLoading(false) }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.OtItem.trim() || !form.OtCategoryId) return
    const payload = {
      OtItem: form.OtItem.trim(),
      OtCategoryId: Number(form.OtCategoryId),
      Rate: Number(form.Rate) || 0,
      Unit: form.Unit.trim(),
      ServiceChYN: form.ServiceChYN,
    }
    setLoading(true); setError(null)
    try {
      const r = editingItem
        ? await fetch(`/api/ot-item/${editingItem.OtItemId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(x=>x.json())
        : await fetch('/api/ot-item', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(x=>x.json())
      if (r.success) { setShowModal(false); fetchItems() } else { setError(r.error || 'Failed to save'); setLoading(false) }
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
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-cyan-200/60 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-teal-600 text-white shadow-lg shadow-cyan-500/30"><Settings2 className="h-5 w-5" /></div>
            <div>
              <h1 className="text-base font-black tracking-tight text-slate-900">OT Item Master</h1>
              <p className="text-[11px] font-semibold text-slate-400 tabular-nums">{loading ? 'Syncing…' : showInactive ? `${filtered.length} inactive items` : `${filtered.length} active items`}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchTerm}
                onChange={e=>setSearchTerm(e.target.value)}
                placeholder="Search item, category, ID…"
                className="h-9 w-52 rounded-xl border border-slate-200 bg-slate-50/60 pl-9 pr-8 text-[13px] font-medium shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
              />
              {searchTerm && <button onClick={()=>setSearchTerm('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500"><X className="h-3.5 w-3.5" /></button>}
            </div>
            <button
              onClick={()=>setShowInactive(!showInactive)}
              title={showInactive ? 'Show active items' : 'Show inactive items'}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-black transition-all ${showInactive ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-md shadow-amber-500/30' : 'border border-slate-200 bg-white text-slate-500 shadow-sm hover:border-fuchsia-300 hover:text-fuchsia-600'}`}
            >
              <Filter className="h-3.5 w-3.5" /> {showInactive ? 'Show Active' : 'Show Inactive'}
            </button>
            <button onClick={()=>{ fetchItems(); fetchCategories() }} title="Refresh" className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition-all hover:border-cyan-300 hover:text-cyan-600"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
            <button onClick={handleAddNew} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-4 text-xs font-black text-white shadow-lg shadow-cyan-500/30 transition-all hover:brightness-110 active:scale-[0.98]"><Plus className="h-4 w-4" strokeWidth={3} /> Add Item</button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-28px_rgba(15,23,42,0.3)]">
        <div className="scroll-cyan min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[920px] text-left text-sm">
          <thead className="sticky top-0 z-10">
            <tr className="bg-gradient-to-r from-cyan-950 via-teal-900 to-cyan-950 text-[10px] font-black uppercase tracking-[0.14em] text-white shadow-[0_2px_0_0_rgba(34,211,238,0.55)]">
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Item Name</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Rate</th>
              <th className="px-4 py-3">Unit</th>
              <th className="px-4 py-3 text-center">Service</th>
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
                    <div className="flex animate-pulse items-center gap-2.5">
                      <div className="h-9 w-9 rounded-xl bg-slate-200" />
                      <div className="h-3.5 w-32 rounded bg-slate-200" />
                    </div>
                  </td>
                  <td className="px-4 py-3.5"><div className="h-5 w-20 animate-pulse rounded-full bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="ml-auto h-5 w-20 animate-pulse rounded-lg bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="h-3.5 w-14 animate-pulse rounded bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-5 w-12 animate-pulse rounded-full bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-5 w-12 animate-pulse rounded-full bg-slate-100" /></td>
                  <td className="px-4 py-3.5"><div className="mx-auto h-7 w-28 animate-pulse rounded-xl bg-slate-100" /></td>
                </tr>
              ))
            ) : filtered.length===0 ? (
              <tr><td colSpan={8} className="px-4 py-14 text-center">
                <Settings2 className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm font-bold text-slate-600">No items found</p>
                <p className="mt-0.5 text-xs text-slate-400">Add your first OT item or clear the search.</p>
              </td></tr>
            ) : filtered.map((item, i) => {
              const on = item.Active === 1
              return (
                <tr key={item.OtItemId} className={`group border-b border-slate-50 transition-colors last:border-0 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-cyan-50/60`}>
                  <td className="px-4 py-3">
                    <span className="rounded-lg bg-slate-900 px-2 py-1 font-mono text-[11px] font-black text-white tabular-nums">#{item.OtItemId}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-teal-600 text-[11px] font-black text-white shadow-md shadow-cyan-500/25">
                        {initialsOf(item.OtItem || '-')}
                      </span>
                      <span className="truncate font-bold text-slate-900">{item.OtItem || '-'}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-cyan-50 px-2.5 py-1 text-[11px] font-bold text-cyan-700 ring-1 ring-cyan-100">{item.OtCategory || 'N/A'}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="inline-block rounded-xl bg-cyan-50 px-2.5 py-1 text-[13px] font-black text-cyan-700 ring-1 ring-cyan-100 tabular-nums">
                      ₹ {(item.Rate || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-lg bg-slate-100 px-2 py-1 font-mono text-[11px] font-bold text-slate-600">{item.Unit || 'N/A'}</span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black ${item.ServiceChYN === 'Y' ? 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200' : 'bg-slate-100 text-slate-500 ring-1 ring-slate-200'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${item.ServiceChYN === 'Y' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                      {item.ServiceChYN === 'Y' ? 'Yes' : 'No'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={()=>handleToggleStatus(item.OtItemId)}
                      title={on ? 'Active — click to deactivate' : 'Inactive — click to activate'}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-all duration-300 ${on ? 'bg-gradient-to-r from-emerald-400 to-teal-500 shadow-[0_0_12px_rgba(16,185,129,0.45)]' : 'bg-slate-200 hover:bg-slate-300'}`}
                    >
                      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform duration-300 ${on ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                      <button onClick={()=>handleEdit(item)} title="Edit" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-cyan-500 hover:text-white hover:shadow-md hover:shadow-cyan-500/30"><PencilLine className="h-3.5 w-3.5" /> Edit</button>
                      <button onClick={()=>handleDelete(item)} title="Delete" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-500/30"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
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
          <div className="rise-in relative flex w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-slate-900 via-cyan-950 to-slate-900 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-cyan-500/30 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-teal-500 shadow-lg shadow-cyan-500/30">
                    <Settings2 className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black tracking-tight">{editingItem ? 'Edit OT Item' : 'Add OT Item'}</h3>
                    <p className="text-xs text-slate-300">{editingItem ? `#${editingItem.OtItemId} · ${form.OtItem || '—'}` : 'Create a new chargeable OT item.'}</p>
                  </div>
                </div>
                <button onClick={()=>setShowModal(false)} aria-label="Close" className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
              </div>
            </div>
            <form onSubmit={handleSubmit} className="theme-scroll max-h-[70vh] space-y-4 overflow-y-auto p-6">
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Item Name *</span>
                <input
                  type="text"
                  value={form.OtItem}
                  onChange={e=>setForm({...form, OtItem: e.target.value})}
                  required
                  autoFocus
                  placeholder="e.g. OT Charge – Major"
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Category *</span>
                <select
                  value={form.OtCategoryId}
                  onChange={e=>setForm({...form, OtCategoryId: e.target.value})}
                  required
                  className="mt-1.5 w-full cursor-pointer rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
                >
                  <option value="">Select Category</option>
                  {categories.map((cat) => (
                    <option key={cat.OtCategoryId} value={String(cat.OtCategoryId)}>{cat.OtCategory}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-4">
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
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-4 text-sm font-bold tabular-nums text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
                    />
                  </div>
                </label>
                <label className="block">
                  <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Unit *</span>
                  <input
                    type="text"
                    value={form.Unit}
                    onChange={e=>setForm({...form, Unit: e.target.value})}
                    required
                    placeholder="e.g., PCS / UNIT"
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={()=>setForm({...form, ServiceChYN: form.ServiceChYN === 'Y' ? 'N' : 'Y'})}
                className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 shadow-sm transition-colors hover:border-cyan-300"
              >
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Service Charge</span>
                <span className={`relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${form.ServiceChYN === 'Y' ? 'bg-gradient-to-r from-emerald-400 to-teal-500' : 'bg-slate-300'}`}>
                  <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${form.ServiceChYN === 'Y' ? 'translate-x-5' : 'translate-x-0'}`} />
                </span>
              </button>
              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50">Cancel</button>
                <button type="submit" disabled={loading} className="flex-1 rounded-2xl bg-gradient-to-r from-cyan-500 to-teal-500 py-3 text-sm font-black text-white shadow-lg shadow-cyan-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60">{loading ? 'Saving…' : editingItem ? 'Update' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
