'use client'

import { useCallback, useEffect, useState } from 'react'
import { Search, Plus, MapPin } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type Area = { AreaId: number; Area: string; ZoneId: number | null; Rate: number | null }
type Zone = { ZoneId: number; Zone: string }

export default function AreaMasterPage() {
  const [areas, setAreas] = useState<Area[]>([])
  const [zones, setZones] = useState<Zone[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [selected, setSelected] = useState<Area | null>(null)
  const [formData, setFormData] = useState({ Area: '', ZoneId: '', Rate: 0 })

  const fetchZones = async () => {
    try { const r = await fetch('/api/zone').then(x=>x.json()); if (r.success) setZones(r.data||[]) } catch {}
  }
  const fetchAreas = useCallback(async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/area?limit=1000').then(x=>x.json())
      if (r.success) setAreas(r.data||[])
      else if (Array.isArray(r)) setAreas(r)
    } catch { setError('Failed to fetch areas') } finally { setLoading(false) }
  }, [])

  useEffect(()=>{ fetchAreas(); fetchZones() },[fetchAreas])

  const handleAddNew = () => { setFormData({ Area:'', ZoneId: zones[0]?.ZoneId ? String(zones[0].ZoneId) : '', Rate:0 }); setSelected(null); setIsEditMode(false); setShowModal(true) }
  const handleEdit = (a: Area) => { setFormData({ Area: a.Area||'', ZoneId: String(a.ZoneId||''), Rate: a.Rate||0 }); setSelected(a); setIsEditMode(true); setShowModal(true) }
  const handleDelete = async (id:number) => {
    if (!(await swalConfirm('Delete this area?'))) return
    await fetch(`/api/area/${id}`, { method:'DELETE' }); fetchAreas()
  }
  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!formData.Area.trim()) { setError('Area name is required'); return }
    const payload = { Area: formData.Area.trim(), ZoneId: formData.ZoneId ? Number(formData.ZoneId) : null, Rate: Number(formData.Rate)||0 }
    if (isEditMode && selected) await fetch(`/api/area/${selected.AreaId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) })
    else await fetch('/api/area', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) })
    fetchAreas(); setShowModal(false)
  }
  const getZoneName = (id:number|null) => {
    if (!id) return 'N/A'
    const z = zones.find(x=> Number(x.ZoneId)===Number(id))
    return z ? z.Zone : `Zone #${id}`
  }
  const filtered = areas.filter(a=>{
    if (!searchTerm) return true
    const t = searchTerm.toLowerCase()
    return (a.Area||'').toLowerCase().includes(t) || getZoneName(a.ZoneId).toLowerCase().includes(t)
  })

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-amber-50/20 to-orange-50/30 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg"><MapPin className="h-6 w-6" /></div><div><h1 className="text-xl font-black tracking-tight">Area Master - List</h1><p className="text-sm text-slate-500">{filtered.length} areas</p></div></div>
          <div className="flex items-center gap-2">
            <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} placeholder="Search area..." className="w-48 rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm" /></div>
            <button onClick={handleAddNew} className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-white"><Plus className="h-4 w-4" /> Add Area</button>
          </div>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center justify-between"><span>{error}</span><button onClick={()=>setError(null)} className="text-red-400">✕</button></div>}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Area Name</th>
                <th className="px-4 py-3">Zone</th>
                <th className="px-4 py-3 text-right">Rate</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-400">Loading areas...</td></tr>
              ) : filtered.length===0 ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500">No areas found</td></tr>
              ) : filtered.map(a=>(
                <tr key={a.AreaId} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{a.Area}</td>
                  <td className="px-4 py-3"><span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">{getZoneName(a.ZoneId)}</span></td>
                  <td className="px-4 py-3 text-right">₹{(a.Rate||0).toLocaleString('en-IN',{minimumFractionDigits:2})}</td>
                  <td className="px-4 py-3 text-center">
                    <div className="inline-flex gap-1">
                      <button onClick={()=>handleEdit(a)} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100">Edit</button>
                      <button onClick={()=>handleDelete(a.AreaId)} className="rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100">Delete</button>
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
            <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-4 text-white">
              <h3 className="text-lg font-black">{isEditMode ? 'Edit' : 'Add'} Area</h3>
            </div>
            <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-6">
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Area Name</span><input value={formData.Area} onChange={e=>setFormData(s=>({...s, Area:e.target.value}))} placeholder="Enter area name" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" required /></label>
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Zone</span>
                <select value={formData.ZoneId} onChange={e=>setFormData(s=>({...s, ZoneId:e.target.value}))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Select Zone</option>
                  {zones.map(z=><option key={z.ZoneId} value={String(z.ZoneId)}>{z.Zone}</option>)}
                </select>
              </label>
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Rate ₹</span><input type="number" step="0.01" value={formData.Rate} onChange={e=>setFormData(s=>({...s, Rate:Number(e.target.value)}))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label>
              <div className="flex gap-2 pt-2"><button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button><button type="submit" className="flex-1 rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-white">Save</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
