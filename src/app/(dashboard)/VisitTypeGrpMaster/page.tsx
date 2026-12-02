'use client'
import { useEffect, useState } from 'react'
import { Search, Plus, Eye, PencilLine, Trash2, Layers } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'
type Row = { VisitTypeGrpId: number; VisitTypeGrp?: string | null }
export default function VisitTypeGrpMasterPage(){
  const [rows,setRows]=useState<Row[]>([]); const [loading,setLoading]=useState(true); const [search,setSearch]=useState(''); const [show,setShow]=useState(false); const [mode,setMode]=useState<'add'|'edit'|'view'>('add'); const [sel,setSel]=useState<Row|null>(null); const [form,setForm]=useState({ VisitTypeGrp:'' })
  const load=async()=>{ setLoading(true); try{ const r=await fetch('/api/visit-type-groups').then(x=>x.json()); if(r.success) setRows(r.data||[]) }catch{} finally{ setLoading(false)}}
  useEffect(()=>{ load() },[])
  const openAdd=()=>{ setForm({ VisitTypeGrp:'' }); setSel(null); setMode('add'); setShow(true) }
  const openView=(r:Row)=>{ setForm({ VisitTypeGrp: r.VisitTypeGrp||'' }); setSel(r); setMode('view'); setShow(true) }
  const openEdit=(r:Row)=>{ setForm({ VisitTypeGrp: r.VisitTypeGrp||'' }); setSel(r); setMode('edit'); setShow(true) }
  const handleDelete=async(id:number)=>{ if(!(await swalConfirm('Delete?')))return; await fetch(`/api/visit-type-groups/${id}`,{method:'DELETE'}); load() }
  const handleSubmit=async(e:React.FormEvent)=>{ e.preventDefault(); if(mode==='edit'&&sel) await fetch(`/api/visit-type-groups/${sel.VisitTypeGrpId}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)}); else await fetch('/api/visit-type-groups',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)}); setShow(false); load() }
  const filtered=rows.filter(r=>!search||String(r.VisitTypeGrp||'').toLowerCase().includes(search.toLowerCase()))
  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-blue-50/20 to-cyan-50/30 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg"><Layers className="h-6 w-6" /></div><div><h1 className="text-xl font-black tracking-tight">Visit Type Group Master</h1><p className="text-sm text-slate-500">{filtered.length} items</p></div></div>
          <div className="flex items-center gap-2"><div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search..." className="w-48 rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm" /></div><button onClick={openAdd} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white"><Plus className="h-4 w-4" /> Add New</button></div>
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><th className="px-4 py-3">Action</th><th className="px-4 py-3">ID</th><th className="px-4 py-3">Visit Type Group</th></tr></thead>
          <tbody>{loading ? <tr><td colSpan={3} className="px-4 py-10 text-center text-slate-400">Loading...</td></tr> : filtered.length===0 ? <tr><td colSpan={3} className="px-4 py-10 text-center text-slate-500">No data</td></tr> : filtered.map(r=>(
            <tr key={r.VisitTypeGrpId} className="border-b border-slate-100 hover:bg-slate-50"><td className="px-4 py-2"><div className="flex gap-1"><button onClick={()=>openView(r)} className="rounded-lg p-1.5 text-slate-400 hover:bg-sky-50 hover:text-sky-600"><Eye className="h-4 w-4" /></button><button onClick={()=>openEdit(r)} className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"><PencilLine className="h-4 w-4" /></button><button onClick={()=>handleDelete(r.VisitTypeGrpId)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></div></td><td className="px-4 py-2 font-mono text-xs font-bold">{r.VisitTypeGrpId}</td><td className="px-4 py-2">{r.VisitTypeGrp||'-'}</td></tr>
          ))}</tbody>
        </table></div>
      </div>
      {show && (
        <div className="fixed inset-0 z-50 flex justify-end"><div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={()=>setShow(false)} /><div className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl"><div className="bg-gradient-to-r from-blue-600 to-cyan-500 px-6 py-4 text-white"><h3 className="text-lg font-black">{mode==='add'?'Add':mode==='edit'?'Edit':'View'} Visit Type Group</h3></div><form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6"><label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Visit Type Group *</span><input value={form.VisitTypeGrp} onChange={e=>setForm(s=>({...s, VisitTypeGrp:e.target.value}))} disabled={mode==='view'} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100" /></label><div className="flex gap-2 pt-2"><button type="button" onClick={()=>setShow(false)} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button>{mode!=='view'&&<button type="submit" className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white">Save</button>}</div></form></div></div>
      )}
    </div>
  )
}
