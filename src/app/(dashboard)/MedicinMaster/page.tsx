'use client'

import { useEffect, useState } from 'react'
import { Search, Plus, Eye, PencilLine, Trash2, Pill } from 'lucide-react'

import { swalConfirm } from '@/lib/swal'
type Med = { MedicineId: number; MedicineName?: string | null; Composition?: string | null; Type?: string | null }

export default function MedicinMasterPage() {
  const [rows, setRows] = useState<Med[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [showModal, setShowModal] = useState(false)
  const [mode, setMode] = useState<'add'|'edit'|'view'>('add')
  const [selected, setSelected] = useState<Med|null>(null)
  const [form, setForm] = useState({ MedicineName:'', Type:'' })
  const [error, setError] = useState('')

  const load = async (p=1) => {
    setLoading(true); setError('')
    try {
      const qs = new URLSearchParams({ page: String(p), limit: '20' })
      if (search) qs.set('search', search)
      const r = await fetch(`/api/medicines?${qs.toString()}`).then(x=>x.json())
      if (r.success) { setRows(r.data||[]); setTotalPages(r.pagination?.totalPages||1); setPage(p) }
      else setError(r.message||'Failed')
    } catch { setError('Failed to load') } finally { setLoading(false) }
  }
  useEffect(()=>{ load(1) },[])

  const openAdd = () => { setForm({ MedicineName:'', Type:'' }); setSelected(null); setMode('add'); setShowModal(true) }
  const openView = (m: Med) => { setForm({ MedicineName: m.MedicineName||'', Type: m.Type||'' }); setSelected(m); setMode('view'); setShowModal(true) }
  const openEdit = (m: Med) => { setForm({ MedicineName: m.MedicineName||'', Type: m.Type||'' }); setSelected(m); setMode('edit'); setShowModal(true) }
  const handleDelete = async (id:number) => {
    if (!await swalConfirm('Delete this medicine?')) return
    await fetch(`/api/medicines/${id}`, { method:'DELETE' }); load(page)
  }
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (mode==='edit' && selected) await fetch(`/api/medicines/${selected.MedicineId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(form) })
    else await fetch('/api/medicines', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(form) })
    setShowModal(false); load(page)
  }

  const filtered = rows // search handled server-side via load

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-violet-50/20 to-indigo-50/30 p-5 shadow-sm">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-violet-100 opacity-30 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-500 text-white shadow-lg"><Pill className="h-6 w-6" /></div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900">Medicine Master</h1>
              <p className="text-sm text-slate-500">Outdoor master — medicines • {rows.length} items</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>e.key==='Enter' && load(1)} placeholder="Search..." className="w-48 rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm" />
            </div>
            <button onClick={()=>load(1)} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white"><Search className="h-4 w-4" /></button>
            <button onClick={openAdd} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"><Plus className="h-4 w-4" /> Add New</button>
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
                <th className="px-4 py-3">Medicine Name</th>
                <th className="px-4 py-3">Type</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-400">Loading...</td></tr>
              ) : filtered.length===0 ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500">No medicines found</td></tr>
              ) : filtered.map(m=>(
                <tr key={m.MedicineId} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-1">
                      <button onClick={()=>openView(m)} title="View" className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-50 hover:text-sky-600"><Eye className="h-4 w-4" /></button>
                      <button onClick={()=>openEdit(m)} title="Edit" className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"><PencilLine className="h-4 w-4" /></button>
                      <button onClick={()=>handleDelete(m.MedicineId)} title="Delete" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                  <td className="px-4 py-2 font-mono text-xs font-bold">{m.MedicineId}</td>
                  <td className="px-4 py-2 font-medium">{m.MedicineName || '-'}</td>
                  <td className="px-4 py-2"><span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">{m.Type || '-'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages>1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button disabled={page<=1} onClick={()=>load(page-1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Previous</button>
            <button disabled={page>=totalPages} onClick={()=>load(page+1)} className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={()=>setShowModal(false)} />
          <div className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="bg-gradient-to-r from-violet-600 to-indigo-500 px-6 py-4 text-white">
              <h3 className="text-lg font-black">{mode==='add' ? 'Add Medicine' : mode==='edit' ? 'Edit Medicine' : 'View Medicine'}</h3>
            </div>
            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Medicine Name *</span><input value={form.MedicineName} onChange={e=>setForm(s=>({...s, MedicineName:e.target.value}))} disabled={mode==='view'} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" /></label>
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Type</span>
                <select value={form.Type} onChange={e=>setForm(s=>({...s, Type:e.target.value}))} disabled={mode==='view'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100">
                  <option value="">Select Type</option>
                  <option value="M">M</option>
                  <option value="I">I</option>
                </select>
              </label>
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
