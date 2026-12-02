'use client'

import { useCallback, useEffect, useState } from 'react'
import { Banknote, PencilLine, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'

import { swalConfirm, swalError } from '@/lib/swal'
type Rate = { DayCareId: number; DayCare: string | null; Rate: number | null }

export default function DayCareBedRatePage() {
  const [rates, setRates] = useState<Rate[]>([])
  const [all, setAll] = useState<Rate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingRate, setEditingRate] = useState<Rate | null>(null)
  const [form, setForm] = useState({ DayCare: '', Rate: '' })
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })

  const fetchRates = useCallback(async (page = 1, search = '') => {
    setLoading(true)
    try {
      const r = await fetch(`/api/day-care?page=${page}&limit=100&search=${encodeURIComponent(search)}`).then(x=>x.json())
      if (r.success) {
        setRates(r.data)
        setPagination(r.pagination)
        const allR = await fetch('/api/day-care?limit=1000').then(x=>x.json()).catch(()=>null)
        if (allR?.success) setAll(allR.data)
      } else setError(r.error || 'Error loading rates')
    } catch { setError('Error loading rates') }
    setLoading(false)
  }, [])

  useEffect(() => { fetchRates() }, [fetchRates])

  const goToPage = (page: number) => {
    if (page < 1 || page > pagination.totalPages || page === pagination.page) return
    fetchRates(page, searchQuery)
  }

  const handleSearch = (v: string) => {
    setSearchQuery(v)
    fetchRates(1, v)
  }

  const handleAddNew = () => { setEditingRate(null); setForm({ DayCare: '', Rate: '' }); setShowModal(true) }

  const handleEdit = (item: Rate) => {
    setEditingRate(item)
    const d = item
    setForm({ DayCare: d.DayCare || '', Rate: d.Rate !== null && d.Rate !== undefined ? String(d.Rate) : '' })
    setShowModal(true)
  }

  const handleDelete = async (item: Rate) => {
    if (!await swalConfirm(`Delete ${item.DayCare || 'this particular'}?`)) return
    try {
      const r = await fetch(`/api/day-care/${item.DayCareId}`, { method:'DELETE' }).then(x=>x.json())
      if (r.success) { fetchRates(pagination.page, searchQuery) }
      else swalError(r.error || 'Error deleting rate')
    } catch { swalError('Error deleting rate') }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.DayCare.trim()) return
    const payload = { DayCare: form.DayCare.trim(), Rate: form.Rate === '' ? null : Number(form.Rate) }
    try {
      const r = editingRate
        ? await fetch(`/api/day-care/${editingRate.DayCareId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
        : await fetch('/api/day-care', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
      if (r.success) {
        setShowModal(false); fetchRates(pagination.page, searchQuery)
      } else swalError(r.error || 'Error saving rate')
    } catch { swalError('Error saving rate') }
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
          <button onClick={()=>goToPage(1)} disabled={pagination.page===1} title="First" className="min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-600 transition-all hover:bg-amber-50 hover:text-amber-700 disabled:opacity-30 disabled:hover:bg-transparent">«</button>
          <button onClick={()=>goToPage(pagination.page-1)} disabled={pagination.page===1} title="Previous" className="min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-600 transition-all hover:bg-amber-50 hover:text-amber-700 disabled:opacity-30 disabled:hover:bg-transparent">‹</button>
          {pages.map(p=>(
            <button
              key={p}
              onClick={()=>goToPage(p)}
              className={`min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold transition-all ${p===pagination.page ? 'scale-110 bg-amber-500 text-white shadow-lg shadow-amber-500/40' : 'text-slate-600 hover:bg-amber-50 hover:text-amber-700'}`}
            >{p}</button>
          ))}
          <button onClick={()=>goToPage(pagination.page+1)} disabled={pagination.page===pagination.totalPages} title="Next" className="min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-600 transition-all hover:bg-amber-50 hover:text-amber-700 disabled:opacity-30 disabled:hover:bg-transparent">›</button>
          <button onClick={()=>goToPage(pagination.totalPages)} disabled={pagination.page===pagination.totalPages} title="Last" className="min-w-[34px] rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-600 transition-all hover:bg-amber-50 hover:text-amber-700 disabled:opacity-30 disabled:hover:bg-transparent">»</button>
          <span className="ml-2 hidden rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-500 sm:inline">{pagination.page} / {pagination.totalPages}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-[calc(100vh-32px)] lg:h-[calc(100vh-112px)] flex-col space-y-3" style={{ fontFamily: 'Tahoma, Arial, sans-serif', fontSize: 13 }}>
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
          {error}
          <button onClick={()=>setError(null)} className="rounded-lg p-1 hover:bg-red-100"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-amber-100/70 blur-2xl" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-lg"><Banknote className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-black tracking-tight">💰 Day Care Bed Rate</h1>
              <p className="text-xs text-slate-500">{loading ? 'Loading…' : `${pagination.total} rate${pagination.total===1?'':'s'}`}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={e=>handleSearch(e.target.value)}
                placeholder="Search particular..."
                className="w-56 rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
              />
              {searchQuery && <button onClick={()=>handleSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-red-500">✕</button>}
            </div>
            <button onClick={()=>fetchRates(pagination.page, searchQuery)} title="Refresh" className="rounded-xl border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-50"><RefreshCw className="h-4 w-4" /></button>
            <button onClick={handleAddNew} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"><Plus className="h-4 w-4" /> Add Rate</button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-white">
            <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3 text-center w-[160px]">Action</th>
              <th className="px-4 py-3">Particular</th>
              <th className="px-4 py-3 text-right">Rate (₹)</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={3} className="px-4 py-12 text-center text-slate-400">
                <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />
              </td></tr>
            ) : rates.length===0 ? (
              <tr><td colSpan={3} className="px-4 py-12 text-center text-slate-500">No data found</td></tr>
            ) : rates.map((r) => (
              <tr key={r.DayCareId} className="border-b border-slate-100 hover:bg-amber-50/40">
                <td className="px-4 py-3 text-center">
                  <div className="flex items-center justify-center gap-2">
                    <button onClick={()=>handleEdit(r)} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"><PencilLine className="h-3 w-3" /> Edit</button>
                    <button onClick={()=>handleDelete(r)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </td>
                <td className="px-4 py-3 font-semibold text-slate-800">{r.DayCare || '-'}</td>
                <td className="px-4 py-3 text-right font-mono font-bold text-slate-700">
                  ₹ {r.Rate !== null && r.Rate !== undefined ? Number(r.Rate).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-'}
                </td>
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
              <h3 className="text-lg font-black">{editingRate ? '✏️ Edit Rate' : '➕ Add Rate'}</h3>
              <button onClick={()=>setShowModal(false)} className="rounded-lg p-1 text-white/70 hover:bg-white/10">✕</button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6">
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">📋 Particular *</span>
                <input
                  type="text"
                  value={form.DayCare}
                  onChange={e=>setForm({...form, DayCare: e.target.value})}
                  required
                  autoFocus
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">💰 Rate (₹) *</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.Rate}
                  onChange={e=>setForm({...form, Rate: e.target.value})}
                  required
                  placeholder="e.g. 1500"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
                />
              </label>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={()=>setShowModal(false)} className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold">Cancel</button>
                <button type="submit" disabled={loading} className="flex-1 rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white disabled:opacity-60">{editingRate ? 'Update' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}