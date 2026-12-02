'use client'

import { useEffect, useState } from 'react'
import { Search, Plus, Eye, PencilLine, Trash2, Wallet } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Head = { CashPaymentHeadId: number; CashPaymentHead?: string | null; doctorId?: number | null; doctorY?: number | null }

export default function CashPaymentHeadPage() {
  const [rows, setRows] = useState<Head[]>([])
  const [doctors, setDoctors] = useState<{ DoctorId:number; Doctor:string }[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [mode, setMode] = useState<'add'|'edit'|'view'>('add')
  const [selected, setSelected] = useState<Head|null>(null)
  const [form, setForm] = useState({ CashPaymentHead:'', doctorId:'', doctorY:0 })
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true); setError('')
    try { const r = await fetch('/api/cashpaymenthead').then(x=>x.json()); if (r.success) setRows(r.data||[]) } catch { setError('Failed') } finally { setLoading(false) }
  }

  // Mount-time fetch. The first await comes before any setState so this does not
  // trigger a cascading render.
  useEffect(() => {
    const ctrl = new AbortController()
    void (async () => {
      try {
        const r = await fetch('/api/cashpaymenthead', { signal: ctrl.signal }).then(x=>x.json())
        if (r.success) setRows(r.data||[])
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError('Failed')
      } finally {
        setLoading(false)
      }
      try {
        const r = await fetch('/api/doctors', { signal: ctrl.signal }).then(x=>x.json())
        if (r.success) setDoctors(r.data||[])
      } catch {}
    })()
    return () => ctrl.abort()
  },[])

  const openAdd = () => { setForm({ CashPaymentHead:'', doctorId:'', doctorY:0 }); setSelected(null); setMode('add'); setShowModal(true) }
  const openView = (h: Head) => { setForm({ CashPaymentHead: h.CashPaymentHead||'', doctorId: String(h.doctorId||''), doctorY: h.doctorY||0 }); setSelected(h); setMode('view'); setShowModal(true) }
  const openEdit = (h: Head) => { setForm({ CashPaymentHead: h.CashPaymentHead||'', doctorId: String(h.doctorId||''), doctorY: h.doctorY||0 }); setSelected(h); setMode('edit'); setShowModal(true) }
  const handleDelete = async (id:number) => {
    if (!(await swalConfirm('Delete?'))) return
    // The API refuses to delete a head that still has cashpaymenttrans rows.
    const r = await fetch(`/api/cashpaymenthead/${id}`, { method:'DELETE' }).then(x=>x.json())
    if (r.success) load()
    else setError(r.message || 'Failed to delete cash payment head')
  }
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const payload = { CashPaymentHead: form.CashPaymentHead, doctorId: form.doctorId ? Number(form.doctorId) : null, doctorY: form.doctorY }
    const r = mode==='edit' && selected
      ? await fetch(`/api/cashpaymenthead/${selected.CashPaymentHeadId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
      : await fetch('/api/cashpaymenthead', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
    if (r.success) { setShowModal(false); load() }
    else setError(r.message || 'Failed to save cash payment head')
  }

  const filtered = rows.filter(r=> !search || String(r.CashPaymentHead||'').toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-emerald-50/20 to-teal-50/30 p-5 shadow-sm">
        <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-emerald-100 opacity-30 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-500 text-white shadow-lg"><Wallet className="h-6 w-6" /></div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900">Cash Payment Head</h1>
              <p className="text-sm text-slate-500">Outdoor master — {filtered.length} heads</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search..." className="w-48 rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm" />
            </div>
            <button onClick={openAdd} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"><Plus className="h-4 w-4" /> Add New</button>
          </div>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Cash Payment Head</th>
                <th className="px-4 py-3">Doctor ID</th>
                <th className="px-4 py-3">Doctor Y</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-400">Loading...</td></tr>
              ) : filtered.length===0 ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-500">No heads found.</td></tr>
              ) : filtered.map(h=>(
                <tr key={h.CashPaymentHeadId} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2 font-mono text-xs font-bold">{h.CashPaymentHeadId}</td>
                  <td className="px-4 py-2 font-medium">{h.CashPaymentHead || '-'}</td>
                  <td className="px-4 py-2 text-slate-600">{h.doctorId ? (doctors.find(d=>d.DoctorId===h.doctorId)?.Doctor || h.doctorId) : 'N/A'}</td>
                  <td className="px-4 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${h.doctorY===1 ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-slate-100 text-slate-600'}`}>{h.doctorY===1 ? 'Yes' : 'No'}</span></td>
                  <td className="px-4 py-2">
                    <div className="flex items-center justify-center gap-1">
                      <button onClick={()=>openView(h)} title="View" className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-50 hover:text-sky-600"><Eye className="h-4 w-4" /></button>
                      <button onClick={()=>openEdit(h)} title="Edit" className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"><PencilLine className="h-4 w-4" /></button>
                      <button onClick={()=>handleDelete(h.CashPaymentHeadId)} title="Delete" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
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
            <div className="bg-gradient-to-r from-emerald-600 to-teal-500 px-6 py-4 text-white">
              <h3 className="text-lg font-black">{mode==='add' ? 'Add' : mode==='edit' ? 'Edit' : 'View'} Cash Payment Head</h3>
            </div>
            <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-6">
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Cash Payment Head Name *</span><input value={form.CashPaymentHead} onChange={e=>setForm(s=>({...s, CashPaymentHead:e.target.value}))} disabled={mode==='view'} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" /></label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.doctorY===1} onChange={e=>setForm(s=>({...s, doctorY:e.target.checked?1:0}))} disabled={mode==='view'} className="h-4 w-4 rounded" /><span className="text-sm font-medium">Doctor Y</span><span className="text-xs text-slate-500">{form.doctorY===1 ? 'Yes' : 'No'}</span></label>
              {form.doctorY===1 && (
                <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Doctor Name</span>
                  <select value={form.doctorId} onChange={e=>setForm(s=>({...s, doctorId:e.target.value}))} disabled={mode==='view'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100">
                    <option value="">Select Doctor</option>
                    {doctors.map(d=><option key={d.DoctorId} value={String(d.DoctorId)}>{d.Doctor}</option>)}
                  </select>
                </label>
              )}
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button>
                {mode!=='view' && <button type="submit" className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white">Save</button>}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
