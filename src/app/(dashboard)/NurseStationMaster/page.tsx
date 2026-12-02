'use client'

import { useEffect, useMemo, useState } from 'react'
import { Hospital, PencilLine, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'

import { swalAlert, swalConfirm, swalError, swalSuccess } from '@/lib/swal'
type Station = { NurseStationId: number; NurseStation: string | null }

export default function NurseStationMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [items, setItems] = useState<Station[]>([])
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [selected, setSelected] = useState<Station | null>(null)
  const [formName, setFormName] = useState('')

  const fetchStations = async () => {
    try {
      setLoading(true); setError(null)
      const r = await fetch('/api/nurse-stations?limit=1000').then(x=>x.json())
      if (r.success) setItems(r.data)
      else setError('Failed to fetch nurse stations')
    } catch {
      setError('Error fetching nurse stations')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchStations() }, [])

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return items
    return items.filter(x => (x.NurseStation || '').toLowerCase().includes(q))
  }, [items, searchQuery])

  const handleAddNew = () => { setFormName(''); setSelected(null); setIsEditMode(false); setShowModal(true) }

  const handleEdit = (s: Station) => { setFormName(s.NurseStation || ''); setSelected(s); setIsEditMode(true); setShowModal(true) }

  const handleDelete = async (s: Station) => {
    if (!await swalConfirm('Are you sure you want to delete this station?')) return
    try {
      const r = await fetch(`/api/nurse-stations/${s.NurseStationId}`, { method:'DELETE' }).then(x=>x.json())
      if (r.success) { swalSuccess('Station deleted successfully!'); fetchStations() }
      else swalError('Error deleting station')
    } catch { swalError('Error deleting station') }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formName.trim()) { swalAlert('Station name is required'); return }
    const payload = { NurseStation: formName.trim() }
    try {
      const r = isEditMode && selected
        ? await fetch(`/api/nurse-stations/${selected.NurseStationId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
        : await fetch('/api/nurse-stations', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
      if (r.success) {
        swalSuccess(isEditMode ? 'Station updated successfully!' : 'Station created successfully!')
        setShowModal(false); setSelected(null); setFormName(''); await fetchStations()
      } else swalError(r.error || 'Error saving station')
    } catch { swalError('Error saving station') }
  }

  return (
    <div className={embedded ? 'flex min-h-0 flex-1 flex-col space-y-3' : 'flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={()=>setError(null)} className="rounded-lg p-1 hover:bg-red-100"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-emerald-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-500 text-white shadow-lg"><Hospital className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-black tracking-tight">🏥 Nurse Station Master</h1>
              <p className="text-xs text-slate-500">{loading ? 'Loading…' : `${filtered.length} of ${items.length} stations`}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={e=>setSearchQuery(e.target.value)}
                placeholder="Search station..."
                className="w-56 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
              />
              {searchQuery && <button onClick={()=>setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500">✕</button>}
            </div>
            <button onClick={fetchStations} title="Refresh" className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50"><RefreshCw className="h-4 w-4" /></button>
            <button onClick={handleAddNew} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"><Plus className="h-4 w-4" /> Add New</button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-white">
            <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 w-[60px]">Sl No.</th>
              <th className="px-4 py-3">Station Name</th>
              <th className="px-4 py-3 text-center w-[180px]">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={3} className="px-4 py-12 text-center text-slate-400">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
              </td></tr>
            ) : filtered.length===0 ? (
              <tr><td colSpan={3} className="px-4 py-12 text-center text-slate-500">No stations found</td></tr>
            ) : filtered.map((s, i) => (
              <tr key={s.NurseStationId} className="border-b border-slate-100 hover:bg-emerald-50/40">
                <td className="px-4 py-3 text-slate-500">{i + 1}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                    <Hospital className="h-4 w-4 text-emerald-600" /> {s.NurseStation || '-'}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <button onClick={()=>handleEdit(s)} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"><PencilLine className="h-3 w-3" /> Edit</button>
                    <button onClick={()=>handleDelete(s)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100"><Trash2 className="h-3 w-3" /> Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={()=>setShowModal(false)} />
          <div className="relative flex w-full max-w-md flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">{isEditMode ? '✏️ Edit Nurse Station' : '➕ Add Station'}</h3>
              <button onClick={()=>setShowModal(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">🏥 Station Name *</span>
                <input
                  type="text"
                  value={formName}
                  onChange={e=>setFormName(e.target.value)}
                  maxLength={12}
                  required
                  autoFocus
                  placeholder="Enter station name (max 12)"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                />
                <span className="mt-1 block text-right text-[11px] text-slate-400">{formName.length}/12</span>
              </label>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={loading} className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60">{isEditMode ? 'Update' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}