'use client'

import { useEffect, useState } from 'react'
import { Search, Plus, Eye, PencilLine, Trash2, Tag } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Item = { VisitTypeId: number; VisitType?: string | null }

export default function VisitTypeMasterPage() {
  const [rows, setRows] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [mode, setMode] = useState<'add'|'edit'|'view'>('add')
  const [selected, setSelected] = useState<Item|null>(null)
  const [form, setForm] = useState({ VisitType:'' })
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true); setError('')
    try { const r=await fetch('/api/visittype').then(x=>x.json()); if(r.success) setRows(r.data||[]) } catch { setError('Failed') } finally { setLoading(false) }
  }
  useEffect(()=>{ load() },[])

  const openAdd = () => { setForm({ VisitType:'' }); setSelected(null); setMode('add'); setShowModal(true) }
  const openView = (it: Item) => { setForm({ VisitType: it.VisitType||'' }); setSelected(it); setMode('view'); setShowModal(true) }
  const openEdit = (it: Item) => { setForm({ VisitType: it.VisitType||'' }); setSelected(it); setMode('edit'); setShowModal(true) }
  const handleDelete = async (id:number) => {
    if (!(await swalConfirm('Delete?'))) return
    await fetch(`/api/visittype/${id}`, { method:'DELETE' }); load()
  }
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (mode==='edit' && selected) await fetch(`/api/visittype/${selected.VisitTypeId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(form) })
    else await fetch('/api/visittype', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(form) })
    setShowModal(false); load()
  }

  const filtered = rows.filter(r=> !search || String(r.VisitType||'').toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-violet-50/20 to-indigo-50/30 p-5 shadow-sm">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-violet-100 opacity-30 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-500 text-white shadow-lg"><Tag className="h-6 w-6" /></div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900">Visit Type Master</h1>
              <p className="text-sm text-slate-500">Outdoor master — visit types • {filtered.length} items</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search..." className="w-48 rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm" />
            </div>
            <button onClick={openAdd} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-700"><Plus className="h-4 w-4" /> Add New</button>
          </div>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Visit Type</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={3} className="px-4 py-10 text-center text-slate-400">Loading...</td></tr>
              ) : filtered.length===0 ? (
                <tr><td colSpan={3} className="px-4 py-10 text-center text-slate-500">No visit types found</td></tr>
              ) : filtered.map(it=>(
                <tr key={it.VisitTypeId} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-1">
                      <button onClick={()=>openView(it)} title="View" className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-50 hover:text-sky-600"><Eye className="h-4 w-4" /></button>
                      <button onClick={()=>openEdit(it)} title="Edit" className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"><PencilLine className="h-4 w-4" /></button>
                      <button onClick={()=>handleDelete(it.VisitTypeId)} title="Delete" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                  <td className="px-4 py-2 font-mono text-xs font-bold">{it.VisitTypeId}</td>
                  <td className="px-4 py-2 font-medium">{it.VisitType || '-'}</td>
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
            <div className="bg-gradient-to-r from-violet-600 to-indigo-500 px-6 py-4 text-white">
              <h3 className="text-lg font-black">{mode==='add' ? 'Add Visit Type' : mode==='edit' ? 'Edit Visit Type' : 'View Visit Type'}</h3>
            </div>
            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Visit Type *</span><input value={form.VisitType} onChange={e=>setForm(s=>({...s, VisitType:e.target.value}))} disabled={mode==='view'} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" /></label>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button>
                {mode!=='view' && <button type="submit" className="flex-1 rounded-xl bg-violet-600 py-2.5 text-sm font-bold text-white">Save</button>}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
