'use client'

import { useEffect, useMemo, useState } from 'react'
import { PencilLine, Plus, RefreshCw, Search, Trash2, UserRound, X } from 'lucide-react'

import { swalAlert, swalConfirm, swalError, swalSuccess } from '@/lib/swal'
type Nurse = { NurseId: number; Nurse: string | null; Add1: string | null; Add2: string | null; Add3: string | null; GroupType: string | null }

export default function NurseMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [items, setItems] = useState<Nurse[]>([])
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [selected, setSelected] = useState<Nurse | null>(null)
  const [form, setForm] = useState({ Nurse: '', Add1: '', Add2: '', Add3: '', GroupType: '' })

  const fetchNurses = async () => {
    try {
      setLoading(true); setError(null)
      const r = await fetch('/api/nurses?limit=1000').then(x=>x.json())
      if (r.success) setItems(r.data)
      else setError('Failed to load nurses')
    } catch {
      setError('Error fetching nurses')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchNurses() }, [])

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return items
    return items.filter(x => (x.Nurse || '').toLowerCase().includes(q) || (x.GroupType || '').toLowerCase().includes(q))
  }, [items, searchQuery])

  const resetForm = () => setForm({ Nurse: '', Add1: '', Add2: '', Add3: '', GroupType: '' })

  const handleAddNew = () => { resetForm(); setSelected(null); setIsEditMode(false); setShowModal(true) }

  const handleEdit = (n: Nurse) => {
    setForm({ Nurse: n.Nurse || '', Add1: n.Add1 || '', Add2: n.Add2 || '', Add3: n.Add3 || '', GroupType: n.GroupType || '' })
    setSelected(n); setIsEditMode(true); setShowModal(true)
  }

  const handleDelete = async (n: Nurse) => {
    if (!await swalConfirm('Are you sure you want to delete this nurse?')) return
    try {
      const r = await fetch(`/api/nurses/${n.NurseId}`, { method:'DELETE' }).then(x=>x.json())
      if (r.success) { swalSuccess('Nurse deleted successfully!'); fetchNurses() }
      else swalError('Error deleting nurse')
    } catch { swalError('Error deleting nurse') }
  }

  const handleInputChange = (field: string, value: string) => setForm(p => ({ ...p, [field]: value }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.Nurse.trim()) { swalAlert('Nurse name is required'); return }
    const payload = { Nurse: form.Nurse.trim(), Add1: form.Add1.trim(), Add2: form.Add2.trim(), Add3: form.Add3.trim(), GroupType: form.GroupType.trim() }
    try {
      const r = isEditMode && selected
        ? await fetch(`/api/nurses/${selected.NurseId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
        : await fetch('/api/nurses', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
      if (r.success) {
        swalSuccess(isEditMode ? 'Nurse updated successfully!' : 'Nurse created successfully!')
        setShowModal(false); setSelected(null); resetForm(); await fetchNurses()
      } else swalError(r.error || 'Error saving nurse')
    } catch { swalError('Error saving nurse') }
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
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-indigo-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-600 to-pink-500 text-white shadow-lg"><UserRound className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-black tracking-tight">👩‍⚕️ Nurse Master</h1>
              <p className="text-xs text-slate-500">{loading ? 'Loading…' : `${filtered.length} of ${items.length} nurses`}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={e=>setSearchQuery(e.target.value)}
                placeholder="Search nurse..."
                className="w-56 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-fuchsia-400 focus:ring-2 focus:ring-fuchsia-100"
              />
              {searchQuery && <button onClick={()=>setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500">✕</button>}
            </div>
            <button onClick={fetchNurses} title="Refresh" className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50"><RefreshCw className="h-4 w-4" /></button>
            <button onClick={handleAddNew} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"><Plus className="h-4 w-4" /> Add New</button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-white">
            <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 w-[60px]">Sl No</th>
              <th className="px-4 py-3">Nurse Name</th>
              <th className="px-4 py-3">Address 1</th>
              <th className="px-4 py-3">Address 2</th>
              <th className="px-4 py-3">Address 3</th>
              <th className="px-4 py-3">Group Type</th>
              <th className="px-4 py-3 text-center w-[180px]">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
              </td></tr>
            ) : filtered.length===0 ? (
              <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">No nurses found</td></tr>
            ) : filtered.map((n, i) => (
              <tr key={n.NurseId} className="border-b border-slate-100 hover:bg-fuchsia-50/30">
                <td className="px-4 py-3 text-slate-500">{i + 1}</td>
                <td className="px-4 py-3 font-semibold text-slate-800">{n.Nurse || '-'}</td>
                <td className="px-4 py-3">{n.Add1 || '-'}</td>
                <td className="px-4 py-3">{n.Add2 || '-'}</td>
                <td className="px-4 py-3">{n.Add3 || '-'}</td>
                <td className="px-4 py-3"><span className="inline-flex rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-bold text-violet-700 ring-1 ring-violet-200">{n.GroupType || '-'}</span></td>
                <td className="px-4 py-3 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <button onClick={()=>handleEdit(n)} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"><PencilLine className="h-3 w-3" /> Edit</button>
                    <button onClick={()=>handleDelete(n)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100"><Trash2 className="h-3 w-3" /> Delete</button>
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
          <div className="relative flex w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-[#0a1735] px-6 py-4 text-white">
              <h3 className="text-lg font-black">{isEditMode ? '✏️ Edit Nurse' : '➕ Add Nurse'}</h3>
              <button onClick={()=>setShowModal(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6">
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">👩‍⚕️ Nurse Name *</span>
                <input
                  type="text"
                  value={form.Nurse}
                  onChange={e=>handleInputChange('Nurse', e.target.value)}
                  required
                  autoFocus
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-fuchsia-400 focus:ring-2 focus:ring-fuchsia-100"
                />
              </label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">🏠 Address 1</span>
                  <input type="text" value={form.Add1} onChange={e=>handleInputChange('Add1', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label>
                <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">🏠 Address 2</span>
                  <input type="text" value={form.Add2} onChange={e=>handleInputChange('Add2', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label>
                <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">🏠 Address 3</span>
                  <input type="text" value={form.Add3} onChange={e=>handleInputChange('Add3', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label>
              </div>
              <label className="block"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">👥 Group Type</span>
                <input type="text" value={form.GroupType} onChange={e=>handleInputChange('GroupType', e.target.value)} placeholder="e.g. GENERAL, ICU" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label>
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