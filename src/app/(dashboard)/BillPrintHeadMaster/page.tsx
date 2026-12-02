'use client'

import { useCallback, useEffect, useState } from 'react'
import { FileText, PencilLine, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { swalConfirm } from '@/lib/swal'

type BillPrintHead = { BillPrintHeadId: number; BillPrintHead: string | null; Slno: number | null }

export default function BillPrintHeadMasterPage({ embedded = false }: { embedded?: boolean }) {
  const [heads, setHeads] = useState<BillPrintHead[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [editingHead, setEditingHead] = useState<BillPrintHead | null>(null)
  const [form, setForm] = useState({ BillPrintHead: '', Slno: 0 })

  const fetchHeads = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const r = await fetch('/api/bill-print-head').then(x=>x.json())
      if (r.success) setHeads(r.data); else setError(r.error || 'Error loading bill print heads')
    } catch { setError('Failed to fetch bill print heads') }
    setLoading(false)
  }, [])

  useEffect(() => { fetchHeads() }, [fetchHeads])

  const filtered = heads.filter(
    (h) =>
      h.BillPrintHead?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      h.BillPrintHeadId?.toString().includes(searchTerm)
  )

  const handleAddNew = () => { setEditingHead(null); setForm({ BillPrintHead: '', Slno: 0 }); setShowModal(true) }

  const handleEdit = (h: BillPrintHead) => {
    setEditingHead(h)
    setForm({ BillPrintHead: h.BillPrintHead || '', Slno: h.Slno ?? 0 })
    setShowModal(true)
  }

  const handleDelete = async (id: number) => {
    if (!(await swalConfirm('Are you sure you want to delete this bill print head?'))) return
    setLoading(true); setError(null)
    try {
      const r = await fetch(`/api/bill-print-head/${id}`, { method: 'DELETE' }).then(x=>x.json())
      if (r.success) fetchHeads(); else { setError(r.error || 'Failed to delete'); setLoading(false) }
    } catch { setError('Failed to delete'); setLoading(false) }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.BillPrintHead.trim()) return
    setLoading(true); setError(null)
    const payload = { BillPrintHead: form.BillPrintHead.trim(), Slno: Number(form.Slno) || 0 }
    try {
      const r = editingHead
        ? await fetch(`/api/bill-print-head/${editingHead.BillPrintHeadId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(x=>x.json())
        : await fetch('/api/bill-print-head', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(x=>x.json())
      if (r.success) { setShowModal(false); fetchHeads() } else { setError(r.error || 'Failed to save'); setLoading(false) }
    } catch { setError('Failed to save'); setLoading(false) }
  }

  return (
    <div className={`${embedded ? 'flex min-h-0 flex-1 flex-col space-y-3' : 'flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3'}`} style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={()=>setError(null)} className="rounded-lg p-1 hover:bg-red-100"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-slate-200/80 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-slate-600 to-slate-800 text-white shadow-lg"><FileText className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-black tracking-tight">Bill Print Head Master</h1>
              <p className="text-xs text-slate-500">{loading ? 'Loading…' : `${filtered.length} head${filtered.length === 1 ? '' : 's'}`}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchTerm}
                onChange={e=>setSearchTerm(e.target.value)}
                placeholder="Search..."
                className="w-52 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
              />
              {searchTerm && <button onClick={()=>setSearchTerm('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500">✕</button>}
            </div>
            <button onClick={fetchHeads} title="Refresh" className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50"><RefreshCw className="h-4 w-4" /></button>
            <button onClick={handleAddNew} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"><Plus className="h-4 w-4" /> Add Head</button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-white">
            <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 w-[150px]">Action</th>
              <th className="px-4 py-3 text-center w-[100px]">Sl.No</th>
              <th className="px-4 py-3">Bill Print Head</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={3} className="px-4 py-12 text-center text-slate-400">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-600 border-t-transparent" />
              </td></tr>
            ) : filtered.length===0 ? (
              <tr><td colSpan={3} className="px-4 py-12 text-center text-slate-500">No data found</td></tr>
            ) : filtered.map((h, index) => (
              <tr key={h.BillPrintHeadId} className="border-b border-slate-100 hover:bg-slate-50/70">
                <td className="px-4 py-3 text-center">
                  <div className="flex items-center justify-start gap-2">
                    <button onClick={()=>handleEdit(h)} title="Edit" className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"><PencilLine className="h-3 w-3" /> Edit</button>
                    <button onClick={()=>handleDelete(h.BillPrintHeadId)} title="Delete" className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </td>
                <td className="px-4 py-3 text-center font-mono font-bold text-slate-700">{index + 1}</td>
                <td className="px-4 py-3 font-semibold text-slate-800">{h.BillPrintHead || '-'}</td>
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
              <h3 className="text-lg font-black">{editingHead ? '✏️ Edit Bill Print Head' : '➕ Add Bill Print Head'}</h3>
              <button onClick={()=>setShowModal(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            <form onSubmit={handleSave} className="space-y-4 overflow-y-auto p-6">
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">📋 Bill Print Head *</span>
                <input
                  type="text"
                  value={form.BillPrintHead}
                  onChange={e=>setForm({...form, BillPrintHead: e.target.value})}
                  required
                  autoFocus
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                />
              </label>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={loading} className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60">{loading ? 'Saving…' : editingHead ? 'Update' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}