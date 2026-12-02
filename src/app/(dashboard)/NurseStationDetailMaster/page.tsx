'use client'

import { useEffect, useState } from 'react'
import { BedDouble, PencilLine, Plus, RefreshCw, Stethoscope, Trash2, X } from 'lucide-react'

import { swalConfirm, swalError, swalSuccess } from '@/lib/swal'
type Detail = { NurseStationId: number; BedId: number; NurseStation: string | null; BedNo: string | null }
type Station = { NurseStationId: number; NurseStation: string | null }
type Bed = { BedId: number; BedNo: string | null; Ward: string | null }

export default function NurseStationDetailMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [details, setDetails] = useState<Detail[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [availableBeds, setAvailableBeds] = useState<Bed[]>([])
  const [loading, setLoading] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [editingDetail, setEditingDetail] = useState<Detail | null>(null)
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })
  const [form, setForm] = useState({ NurseStationId: '', BedId: '' })

  const fetchDetails = async (page = 1) => {
    setLoading(true)
    try {
      const r = await fetch(`/api/nurse-station-details?page=${page}&limit=100`).then(x=>x.json())
      if (r.success) {
        setDetails(r.data)
        setPagination(r.pagination)
      }
    } catch { /* ignore */ }
    setLoading(false)
  }

  const fetchStations = async () => {
    try {
      const r = await fetch('/api/nurse-stations?limit=1000').then(x=>x.json())
      if (r.success) setStations(r.data)
    } catch { /* ignore */ }
  }

  const fetchAvailableBeds = async () => {
    try {
      const r = await fetch('/api/available-beds').then(x=>x.json())
      if (r.success) setAvailableBeds(r.data)
    } catch { /* ignore */ }
  }

  useEffect(() => { fetchDetails(); fetchStations(); fetchAvailableBeds() }, [])

  const handleAddNew = () => { setEditingDetail(null); setForm({ NurseStationId: '', BedId: '' }); setShowModal(true) }

  const handleEdit = (d: Detail) => {
    setEditingDetail(d)
    setForm({ NurseStationId: String(d.NurseStationId), BedId: String(d.BedId) })
    setShowModal(true)
  }

  const handleDelete = async (d: Detail) => {
    if (!await swalConfirm('Are you sure you want to delete this assignment?')) return
    try {
      const r = await fetch(`/api/nurse-station-details/${d.NurseStationId}/${d.BedId}`, { method:'DELETE' }).then(x=>x.json())
      if (r.success) { swalSuccess('Assignment deleted successfully!'); fetchDetails(pagination.page); fetchAvailableBeds() }
      else swalError('Error deleting assignment')
    } catch { swalError('Error deleting assignment') }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const payload = { NurseStationId: Number(form.NurseStationId), BedId: Number(form.BedId) }
    try {
      const r = editingDetail
        ? await fetch(`/api/nurse-station-details/${editingDetail.NurseStationId}/${editingDetail.BedId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
        : await fetch('/api/nurse-station-details', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
      if (r.success) {
        swalSuccess(editingDetail ? 'Nurse station detail updated successfully!' : 'Nurse station detail created successfully!')
        setShowModal(false); setEditingDetail(null); setForm({ NurseStationId: '', BedId: '' })
        fetchDetails(pagination.page); fetchAvailableBeds()
      } else swalError(r.error || 'Error saving nurse station detail')
    } catch { swalError('Error saving nurse station detail') }
  }

  const goToPage = (page: number) => {
    if (page < 1 || page > pagination.totalPages || page === pagination.page) return
    fetchDetails(page)
  }

  const renderPagination = () => {
    if (pagination.totalPages <= 1) return null
    const maxPages = 5
    let start = Math.max(1, pagination.page - Math.floor(maxPages/2))
    let end = Math.min(pagination.totalPages, start + maxPages - 1)
    if (end - start + 1 < maxPages) start = Math.max(1, end - maxPages + 1)
    const pages = []
    for (let i = start; i <= end; i++) pages.push(i)
    return (
      <div key={pagination.page} className="floating-pager z-20 mt-3 flex shrink-0 items-center justify-center">
        <div className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white/95 px-3 py-2 shadow-xl shadow-slate-900/10 backdrop-blur">
          <span className="mr-2 hidden text-xs font-bold text-slate-500 sm:inline">Page</span>
          <button onClick={()=>goToPage(1)} disabled={pagination.page===1} title="First" className="min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-600 transition-all hover:bg-teal-50 hover:text-teal-700 disabled:opacity-30 disabled:hover:bg-transparent">«</button>
          <button onClick={()=>goToPage(pagination.page-1)} disabled={pagination.page===1} title="Previous" className="min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-600 transition-all hover:bg-teal-50 hover:text-teal-700 disabled:opacity-30 disabled:hover:bg-transparent">‹</button>
          {pages.map(p=>(
            <button
              key={p}
              onClick={()=>goToPage(p)}
              className={`min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold transition-all ${p===pagination.page ? 'scale-110 bg-teal-600 text-white shadow-lg shadow-teal-600/40' : 'text-slate-600 hover:bg-teal-50 hover:text-teal-700'}`}
            >{p}</button>
          ))}
          <button onClick={()=>goToPage(pagination.page+1)} disabled={pagination.page===pagination.totalPages} title="Next" className="min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-600 transition-all hover:bg-teal-50 hover:text-teal-700 disabled:opacity-30 disabled:hover:bg-transparent">›</button>
          <button onClick={()=>goToPage(pagination.totalPages)} disabled={pagination.page===pagination.totalPages} title="Last" className="min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-600 transition-all hover:bg-teal-50 hover:text-teal-700 disabled:opacity-30 disabled:hover:bg-transparent">»</button>
          <span className="ml-2 hidden rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-500 sm:inline">{pagination.page} / {pagination.totalPages}</span>
        </div>
      </div>
    )
  }

  return (
    <div className={embedded ? 'flex min-h-0 flex-1 flex-col space-y-3' : 'flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-teal-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-cyan-500 text-white shadow-lg"><Stethoscope className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-black tracking-tight">🛏️ Nurse Station Bed Assignment</h1>
              <p className="text-xs text-slate-500">{loading ? 'Loading…' : `Showing ${details.length} of ${pagination.total}`}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={()=>{ fetchDetails(pagination.page); fetchAvailableBeds() }} title="Refresh" className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50"><RefreshCw className="h-4 w-4" /></button>
            <button onClick={handleAddNew} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"><Plus className="h-4 w-4" /> Assign Bed</button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-white">
            <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 text-center w-[160px]">Action</th>
              <th className="px-4 py-3">Station ID</th>
              <th className="px-4 py-3">Station Name</th>
              <th className="px-4 py-3">Bed ID</th>
              <th className="px-4 py-3">Bed Name</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
              </td></tr>
            ) : details.length===0 ? (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">No assignments found</td></tr>
            ) : details.map((d) => (
              <tr key={`${d.NurseStationId}-${d.BedId}`} className="border-b border-slate-100 hover:bg-teal-50/40">
                <td className="px-4 py-3 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <button onClick={()=>handleEdit(d)} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"><PencilLine className="h-3 w-3" /> Edit</button>
                    <button onClick={()=>handleDelete(d)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono font-bold text-slate-700">{d.NurseStationId}</td>
                <td className="px-4 py-3 font-semibold text-slate-800">{d.NurseStation || '-'}</td>
                <td className="px-4 py-3 font-mono font-bold text-slate-700">{d.BedId}</td>
                <td className="px-4 py-3">{d.BedNo || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {renderPagination()}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={()=>setShowModal(false)} />
          <div className="relative flex w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">{editingDetail ? '✏️ Edit Bed Assignment' : '➕ Assign Bed to Station'}</h3>
              <button onClick={()=>setShowModal(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">🏥 Nurse Station *</span>
                <select required value={form.NurseStationId} onChange={e=>setForm({...form, NurseStationId: e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="">-- Select Station --</option>
                  {stations.map(st=> <option key={st.NurseStationId} value={st.NurseStationId}>{st.NurseStation}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">🛏️ Available Bed *</span>
                <select required value={form.BedId} onChange={e=>setForm({...form, BedId: e.target.value})} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="">-- Select Bed --</option>
                  {availableBeds.map(bed=> <option key={bed.BedId} value={bed.BedId}>{bed.BedNo} - {bed.Ward}</option>)}
                </select>
                <span className="mt-1 block text-[11px] text-slate-400">{availableBeds.length} beds available</span>
              </label>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={loading} className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60">{editingDetail ? 'Update' : 'Assign'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}