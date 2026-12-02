'use client'

import { useEffect, useState } from 'react'
import { Search, Plus, Eye, PencilLine, Trash2, HandCoins } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Item = {
  OtherChId: number
  OtherCharge?: string | null
  Rate?: number | null
  UNIT?: string | null
  OT?: string | null
  OTSLOTID?: number | null
  Active?: number | null
}

export default function OutdoorOtherChargeMasterPage() {
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState<'add'|'edit'|'view'>('add')
  const [selected, setSelected] = useState<Item|null>(null)
  const [form, setForm] = useState({ OtherCharge:'', Rate:'', UNIT:'', OT:'', OTSLOTID:'' })

  const fetchItems = async () => {
    setLoading(true); setError('')
    try {
      const qs = showInactive ? '?inactive=1' : ''
      const res = await fetch(`/api/outdoor-other-charges${qs}`).then(r=>r.json())
      if (res.success) setItems(res.data || [])
      else setError(res.message || 'Failed to load')
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed') } finally { setLoading(false) }
  }
  useEffect(()=>{ fetchItems() },[showInactive])

  const handleAdd = () => { setForm({ OtherCharge:'', Rate:'', UNIT:'', OT:'', OTSLOTID:'' }); setSelected(null); setModalType('add'); setShowModal(true) }
  const handleView = (it: Item) => { setForm({ OtherCharge: it.OtherCharge||'', Rate: String(it.Rate||''), UNIT: it.UNIT||'', OT: it.OT||'', OTSLOTID: String(it.OTSLOTID||'') }); setSelected(it); setModalType('view'); setShowModal(true) }
  const handleEdit = (it: Item) => { setForm({ OtherCharge: it.OtherCharge||'', Rate: String(it.Rate||''), UNIT: it.UNIT||'', OT: it.OT||'', OTSLOTID: String(it.OTSLOTID||'') }); setSelected(it); setModalType('edit'); setShowModal(true) }
  const handleDelete = async (id:number) => {
    if (!(await swalConfirm('Delete this charge?'))) return
    try { const res = await fetch(`/api/outdoor-other-charges/${id}`, { method:'DELETE' }).then(r=>r.json()); if (!res.success) throw new Error(res.message); fetchItems() } catch(e){ setError(e instanceof Error?e.message:'Delete failed') }
  }
  const handleToggle = async (id:number) => {
    try { await fetch(`/api/outdoor-other-charges/${id}/toggle-status`, { method:'PATCH' }).then(r=>r.json()); fetchItems() } catch(e){ setError('Toggle failed') }
  }
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const payload = { OtherCharge: form.OtherCharge, Rate: form.Rate ? Number(form.Rate) : null, UNIT: form.UNIT || null, OT: form.OT || null, OTSLOTID: form.OTSLOTID ? Number(form.OTSLOTID) : null }
    try {
      if (modalType==='edit' && selected) {
        const res = await fetch(`/api/outdoor-other-charges/${selected.OtherChId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(r=>r.json())
        if (!res.success) throw new Error(res.message)
      } else {
        const res = await fetch('/api/outdoor-other-charges', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(r=>r.json())
        if (!res.success) throw new Error(res.message)
      }
      setShowModal(false); fetchItems()
    } catch(e){ setError(e instanceof Error?e.message:'Save failed') }
  }

  const filtered = items.filter(i=> !search || String(i.OtherCharge||'').toLowerCase().includes(search.toLowerCase()) || String(i.OtherChId).includes(search))

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-amber-50/20 to-orange-50/30 p-5 shadow-sm">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-amber-100 opacity-30 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg"><HandCoins className="h-6 w-6" /></div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900">Outdoor Other Charge Master</h1>
              <p className="text-sm text-slate-500">Master — OPD other charges • {filtered.length} items</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search..." className="w-48 rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-amber-500 focus:ring-1 focus:ring-amber-500" />
            </div>
            <button onClick={()=>setShowInactive(v=>!v)} className={`rounded-xl px-4 py-2.5 text-sm font-bold ${showInactive ? 'bg-amber-500 text-white' : 'border border-slate-300 bg-white text-slate-700'}`}>{showInactive ? 'Show Active' : 'Show Inactive'}</button>
            <button onClick={handleAdd} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"><Plus className="h-4 w-4" /> Add New</button>
          </div>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-amber-50/20 text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Charge Name</th>
                <th className="px-4 py-3">Rate</th>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">OT</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">Loading...</td></tr>
              ) : filtered.length===0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">No records found.</td></tr>
              ) : filtered.map(it=>(
                <tr key={it.OtherChId} className="border-b border-slate-100 hover:bg-amber-50/30">
                  <td className="px-4 py-2 font-mono text-xs font-bold text-slate-900">{it.OtherChId}</td>
                  <td className="px-4 py-2 font-medium text-slate-900">{it.OtherCharge || '-'}</td>
                  <td className="px-4 py-2 text-slate-600">₹{it.Rate ?? '—'}</td>
                  <td className="px-4 py-2 text-slate-600">{it.UNIT || '—'}</td>
                  <td className="px-4 py-2 text-slate-600">{it.OT || '—'}</td>
                  <td className="px-4 py-2">
                    <button onClick={()=>handleToggle(it.OtherChId)} className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${it.Active===1 ? 'bg-emerald-500' : 'bg-slate-300'}`} title={it.Active===1 ? 'Active' : 'Inactive'}>
                      <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${it.Active===1 ? 'translate-x-5' : 'translate-x-1'}`} />
                    </button>
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex items-center justify-center gap-1">
                      <button onClick={()=>handleView(it)} title="View" className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-50 hover:text-sky-600"><Eye className="h-4 w-4" /></button>
                      <button onClick={()=>handleEdit(it)} title="Edit" className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"><PencilLine className="h-4 w-4" /></button>
                      <button onClick={()=>handleDelete(it.OtherChId)} title="Delete" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={()=>setShowModal(false)} />
          <div className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="bg-gradient-to-r from-slate-900 to-slate-700 px-6 py-4 text-white">
              <h3 className="text-lg font-black">{modalType==='add' ? 'Add' : modalType==='edit' ? 'Edit' : 'View'} Outdoor Other Charge</h3>
            </div>
            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Charge Name *</span><input value={form.OtherCharge} onChange={e=>setForm(s=>({...s, OtherCharge:e.target.value}))} disabled={modalType==='view'} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" /></label>
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Rate</span><input type="number" step="0.01" value={form.Rate} onChange={e=>setForm(s=>({...s, Rate:e.target.value}))} disabled={modalType==='view'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" /></label>
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Unit</span><input value={form.UNIT} onChange={e=>setForm(s=>({...s, UNIT:e.target.value}))} disabled={modalType==='view'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" /></label>
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">OT</span><input value={form.OT} onChange={e=>setForm(s=>({...s, OT:e.target.value}))} disabled={modalType==='view'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" /></label>
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">OT Slot ID</span><input value={form.OTSLOTID} onChange={e=>setForm(s=>({...s, OTSLOTID:e.target.value}))} disabled={modalType==='view'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" /></label>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button>
                {modalType!=='view' && <button type="submit" className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white hover:bg-blue-700">Save</button>}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
