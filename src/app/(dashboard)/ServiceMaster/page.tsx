'use client'

import { useEffect, useState } from 'react'
import { Search, Plus, Eye, PencilLine, Trash2, Wrench } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Svc = { SERVICEId: number; SERVICE?: string | null; SERVICECODE?: number | null }

export default function ServiceMasterPage() {
  const [rows, setRows] = useState<Svc[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [drawer, setDrawer] = useState(false)
  const [mode, setMode] = useState<'add'|'edit'|'view'>('add')
  const [editing, setEditing] = useState<Svc|null>(null)
  const [form, setForm] = useState({ SERVICE:'', SERVICECODE:'' })
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true); setError('')
    try { const r = await fetch('/api/services').then(x=>x.json()); if (r.success) setRows(r.data||[]) } catch { setError('Failed to load') } finally { setLoading(false) }
  }
  useEffect(()=>{ load() },[])

  const openAdd = () => { setForm({ SERVICE:'', SERVICECODE:'' }); setEditing(null); setMode('add'); setDrawer(true) }
  const openView = (it: Svc) => { setForm({ SERVICE: it.SERVICE||'', SERVICECODE: String(it.SERVICECODE||'') }); setEditing(it); setMode('view'); setDrawer(true) }
  const openEdit = (it: Svc) => { setForm({ SERVICE: it.SERVICE||'', SERVICECODE: String(it.SERVICECODE||'') }); setEditing(it); setMode('edit'); setDrawer(true) }
  const handleDelete = async (id:number) => {
    if (!(await swalConfirm('Delete this service?'))) return
    await fetch(`/api/services/${id}`, { method:'DELETE' }); load()
  }
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const payload = { SERVICE: form.SERVICE, SERVICECODE: form.SERVICECODE ? Number(form.SERVICECODE) : null }
    if (mode==='edit' && editing) await fetch(`/api/services/${editing.SERVICEId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) })
    else await fetch('/api/services', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) })
    setDrawer(false); load()
  }

  const filtered = rows.filter(r=> !search || String(r.SERVICE||'').toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-blue-50/20 to-indigo-50/30 p-5 shadow-sm">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-blue-100 opacity-30 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg"><Wrench className="h-6 w-6" /></div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900">Service Master</h1>
              <p className="text-sm text-slate-500">Outdoor master — services • {filtered.length} items</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search..." className="w-48 rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm" />
            </div>
            <button onClick={openAdd} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"><Plus className="h-4 w-4" /> Add Service</button>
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
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Service Code</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-400">Loading...</td></tr>
              ) : filtered.length===0 ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500">No services found.</td></tr>
              ) : filtered.map(it=>(
                <tr key={it.SERVICEId} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-1">
                      <button onClick={()=>openView(it)} title="View" className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-50 hover:text-sky-600"><Eye className="h-4 w-4" /></button>
                      <button onClick={()=>openEdit(it)} title="Edit" className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"><PencilLine className="h-4 w-4" /></button>
                      <button onClick={()=>handleDelete(it.SERVICEId)} title="Delete" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                  <td className="px-4 py-2 font-mono text-xs font-bold">{it.SERVICEId}</td>
                  <td className="px-4 py-2 font-medium">{it.SERVICE || '-'}</td>
                  <td className="px-4 py-2 text-slate-600">{it.SERVICECODE ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={()=>setDrawer(false)} />
          <div className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="bg-gradient-to-r from-slate-900 to-slate-700 px-6 py-4 text-white">
              <h3 className="text-lg font-black">{mode==='add' ? 'Add Service' : mode==='edit' ? 'Edit Service' : 'View Service'}</h3>
            </div>
            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Service *</span><input value={form.SERVICE} onChange={e=>setForm(s=>({...s, SERVICE:e.target.value}))} disabled={mode==='view'} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" /></label>
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Service Code</span><input value={form.SERVICECODE} onChange={e=>setForm(s=>({...s, SERVICECODE:e.target.value}))} disabled={mode==='view'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" /></label>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={()=>setDrawer(false)} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button>
                {mode!=='view' && <button type="submit" className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white">Save</button>}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
