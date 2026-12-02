'use client'

import { useEffect, useMemo, useState } from 'react'
import { PencilLine, Plus, RefreshCw, ScrollText, Search, Trash2, X, Sparkles } from 'lucide-react'
import { swalAlert, swalConfirm, swalError } from '@/lib/swal'

type Religion = { ReligionId: number; Religion: string | null }

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '–'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function ReligionMasterPage() {
  const [items, setItems] = useState<Religion[]>([])
  const [loading, setLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [selected, setSelected] = useState<Religion | null>(null)
  const [formName, setFormName] = useState('')

  const fetchReligions = async () => {
    try {
      setLoading(true)
      setError(null)
      const r = await fetch('/api/religion?limit=100').then(x=>x.json())
      if (r.success) setItems(r.data)
    } catch {
      setError('Failed to fetch religions')
    } finally {
      setLoading(false)
    }
  }

  // Initial load only; refreshes are triggered by the actions below.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchReligions() }, [])

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return items
    return items.filter(x => (x.Religion || '').toLowerCase().includes(q))
  }, [items, searchQuery])

  const handleAddNew = () => { setFormName(''); setSelected(null); setIsEditMode(false); setShowModal(true) }

  const handleEdit = (rel: Religion) => { setFormName(rel.Religion || ''); setSelected(rel); setIsEditMode(true); setShowModal(true) }

  const handleDelete = async (rel: Religion) => {
    if (!(await swalConfirm('Are you sure you want to delete this religion?'))) return
    try {
      const r = await fetch(`/api/religion/${rel.ReligionId}`, { method:'DELETE' }).then(x=>x.json())
      if (r.success) fetchReligions()
      else swalError('Error deleting religion')
    } catch { swalError('Error deleting religion') }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = formName.trim()
    if (!name) { swalAlert('Religion name is required'); return }
    try {
      const payload = { Religion: name }
      const r = isEditMode && selected
        ? await fetch(`/api/religion/${selected.ReligionId}`, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
        : await fetch('/api/religion', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) }).then(x=>x.json())
      if (r.success) {
        await fetchReligions(); setShowModal(false)
      } else swalError(r.error || 'Error saving religion')
    } catch { swalError('Error saving religion') }
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="rise-in flex items-center gap-3 rounded-2xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-red-500 text-white shadow-md shadow-red-500/30">
            <X className="h-4 w-4" />
          </span>
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-black text-red-500 hover:bg-red-100">
            Dismiss
          </button>
        </div>
      )}

      {/* ── Hero ── */}
      <div className="relative overflow-hidden rounded-3xl bg-[#070a16] p-6 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-violet-600/50" />
          <div className="orb bottom-[-7rem] left-[30%] h-64 w-64 bg-indigo-500/40" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-fuchsia-500/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-400/60 to-transparent" />
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-500 shadow-lg shadow-violet-500/40">
                <ScrollText className="h-7 w-7 text-white" />
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-violet-400 ring-4 ring-[#070a16]">
                <Sparkles className="h-2.5 w-2.5 text-violet-950" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.28em] text-violet-300">
                Master data
              </p>
              <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
                Religion{' '}
                <span className="bg-gradient-to-r from-violet-300 via-purple-300 to-fuchsia-300 bg-clip-text text-transparent">
                  Master
                </span>
              </h1>
              <p className="mt-1 text-[13px] text-slate-300 tabular-nums">
                {loading ? 'Syncing…' : `${filtered.length} of ${items.length} religions`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search religion…"
                className="h-10 w-52 rounded-2xl border border-white/15 bg-white/[0.07] pl-10 pr-8 text-[13px] font-medium text-white shadow-inner outline-none backdrop-blur transition-all placeholder:text-slate-400 focus:border-violet-300/60 focus:ring-4 focus:ring-violet-400/15"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-0.5 text-slate-400 transition-colors hover:text-red-300"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              onClick={fetchReligions}
              title="Refresh"
              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.07] text-slate-300 backdrop-blur transition-all hover:bg-white/15 hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleAddNew}
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 text-xs font-black text-white shadow-lg shadow-indigo-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={3} /> Add Religion
            </button>
          </div>
        </div>
      </div>

      {/* ── Table ── */}
      <div className="overflow-hidden rounded-3xl border border-white bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.25)]">
        <div className="scroll-violet max-h-[60vh] overflow-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gradient-to-r from-slate-950 via-violet-950 to-slate-950 text-[11px] uppercase tracking-[0.14em] text-white shadow-[0_2px_0_0_rgba(167,139,250,0.55)]">
                <th className="px-5 py-3.5 font-black">Sl No</th>
                <th className="px-4 py-3.5 font-black">Religion</th>
                <th className="px-4 py-3.5 text-center font-black">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [0, 1, 2, 3].map((i) => (
                  <tr key={i} className="border-b border-slate-50 last:border-0">
                    <td className="px-5 py-3.5"><div className="h-5 w-8 animate-pulse rounded-lg bg-slate-100" /></td>
                    <td className="px-4 py-3.5">
                      <div className="flex animate-pulse items-center gap-3">
                        <div className="h-10 w-10 rounded-2xl bg-slate-200" />
                        <div className="h-3.5 w-32 rounded bg-slate-200" />
                      </div>
                    </td>
                    <td className="px-4 py-3.5"><div className="mx-auto h-7 w-36 animate-pulse rounded-xl bg-slate-100" /></td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-14 text-center">
                    <ScrollText className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-bold text-slate-600">No religions found</p>
                    <p className="mt-0.5 text-xs text-slate-400">Add your first entry or clear the search.</p>
                  </td>
                </tr>
              ) : filtered.map((row, i) => (
                <tr
                  key={row.ReligionId}
                  className={`group border-b border-slate-50 transition-colors last:border-0 ${i % 2 ? 'bg-slate-50/60' : 'bg-white'} hover:bg-violet-50/60`}
                >
                  <td className="px-5 py-3">
                    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-slate-100 px-1.5 text-[10px] font-black tabular-nums text-slate-500">
                      {i + 1}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-[13px] font-black text-white shadow-md shadow-indigo-500/25">
                        {initialsOf(row.Religion || '-')}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-bold text-slate-900">{row.Religion || '-'}</span>
                        <span className="block font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
                          ID {row.ReligionId}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100/80 p-1 ring-1 ring-slate-200/60 transition-colors group-hover:bg-white group-hover:shadow-sm">
                      <button
                        onClick={() => handleEdit(row)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-indigo-600 hover:text-white hover:shadow-md hover:shadow-indigo-500/30"
                      >
                        <PencilLine className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        onClick={() => handleDelete(row)}
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-500 transition-all hover:bg-red-500 hover:text-white hover:shadow-md hover:shadow-red-500/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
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
          <div className="fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="rise-in relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full bg-indigo-500/30 blur-3xl" />
              </div>
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 shadow-lg shadow-indigo-500/30">
                    <ScrollText className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black tracking-tight">{isEditMode ? 'Edit Religion' : 'Add Religion'}</h3>
                    <p className="text-xs text-slate-300">
                      {isEditMode ? `ID ${selected?.ReligionId ?? '—'} · ${formName || '—'}` : 'Create a new master entry.'}
                    </p>
                  </div>
                </div>
                <button onClick={() => setShowModal(false)} aria-label="Close" className="rounded-xl p-2 text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <form onSubmit={handleSave} className="space-y-4 p-6">
              <label className="block">
                <span className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Religion Name *</span>
                <input
                  type="text"
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder="Enter religion"
                  autoFocus
                  className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm font-medium text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
                />
              </label>
              <div className="flex gap-2.5 pt-1">
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-600 transition-all hover:bg-slate-50">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3 text-sm font-black text-white shadow-lg shadow-indigo-500/30 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
                >
                  {isEditMode ? 'Update' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
