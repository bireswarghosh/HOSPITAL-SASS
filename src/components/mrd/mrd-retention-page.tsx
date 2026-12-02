'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Archive, Clock, Loader2, Play, Plus, ShieldAlert, Trash2, X } from 'lucide-react'

type Policy = { id: number; category_id: number | null; category: string | null; action: string; after_days: number; active: boolean }
type Expiring = { id: number; document_no: string; name: string; expires_at: string; category: string | null }
type Data = { policies: Policy[]; categories: { id: number; title: string }[]; held: number; expiring: Expiring[]; canManage: boolean }

const inputClass = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'

export default function MrdRetentionPage() {
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [categoryId, setCategoryId] = useState('')
  const [action, setAction] = useState('archive')
  const [afterDays, setAfterDays] = useState('365')
  const [working, setWorking] = useState(false)
  const [toast, setToast] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/mrd/retention', { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not load retention settings')
      setData(json.data)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load retention settings') } finally { setLoading(false) }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const create = async (event: React.FormEvent) => {
    event.preventDefault()
    setWorking(true)
    try {
      const response = await fetch('/api/mrd/retention', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ category_id: categoryId || null, action, after_days: Number(afterDays) }) })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not create policy')
      setShowForm(false)
      setToast('Retention policy added.')
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create policy') } finally { setWorking(false) }
  }

  const remove = async (policy: Policy) => {
    if (!window.confirm('Remove this retention policy?')) return
    await fetch(`/api/mrd/retention?id=${policy.id}`, { method: 'DELETE' })
    setToast('Policy removed.')
    await load()
  }

  const run = async () => {
    if (!window.confirm('Run retention policies now? Documents may be archived or moved to trash.')) return
    setWorking(true)
    try {
      const response = await fetch('/api/mrd/retention', { method: 'PUT' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Retention run failed')
      setToast(json.message)
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Retention run failed') } finally { setWorking(false) }
  }

  return (
    <div className="space-y-4">
      {toast ? <div className="fixed right-4 top-4 z-50 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">{toast}</div> : null}
      <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 p-4 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><Clock className="h-5 w-5" /></span><div><h1 className="text-lg font-black">Retention & Legal Hold</h1><p className="text-xs text-slate-300">Automate archival and protect records under legal hold.</p></div></div>
          <div className="flex gap-2">{data?.canManage ? <button type="button" onClick={() => void run()} disabled={working} className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/20 hover:bg-white/20 disabled:opacity-50"><Play className="h-4 w-4" /> Run Now</button> : null}{data?.canManage ? <button type="button" onClick={() => setShowForm(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-indigo-900 shadow"><Plus className="h-4 w-4" /> New Policy</button> : null}</div>
        </div>
      </div>
      {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div> : null}
      {loading ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading retention settings…</div> : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"><p className="text-[10px] font-bold text-slate-500">Active Policies</p><p className="text-2xl font-black text-slate-900">{data.policies.filter((policy) => policy.active).length}</p></div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 shadow-sm"><p className="text-[10px] font-bold text-amber-700">Documents on Legal Hold</p><p className="text-2xl font-black text-amber-800">{data.held}</p></div>
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 shadow-sm"><p className="text-[10px] font-bold text-rose-700">Expiring in 30 Days</p><p className="text-2xl font-black text-rose-800">{data.expiring.length}</p></div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="text-sm font-black text-slate-900">Retention Policies</h2>
            {data.policies.length ? <div className="mt-2 divide-y divide-slate-100">{data.policies.map((policy) => <div key={policy.id} className="flex flex-wrap items-center gap-2 py-2 text-[11px]"><span className={`flex h-8 w-8 items-center justify-center rounded-lg ${policy.action === 'archive' ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-rose-600'}`}>{policy.action === 'archive' ? <Archive className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}</span><div className="min-w-0 flex-1"><p className="font-bold text-slate-800">{policy.category ?? 'All categories'}</p><p className="text-[10px] text-slate-500">{policy.action === 'archive' ? 'Archive' : 'Move to trash'} after {policy.after_days} days</p></div><span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${policy.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{policy.active ? 'Active' : 'Paused'}</span>{data.canManage ? <button type="button" onClick={() => void remove(policy)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button> : null}</div>)}</div> : <p className="py-8 text-center text-xs text-slate-400">No retention policies yet.</p>}
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <h2 className="flex items-center gap-1.5 text-sm font-black text-slate-900"><AlertTriangle className="h-4 w-4 text-rose-500" /> Expiring Documents</h2>
            {data.expiring.length ? <div className="mt-2 space-y-1">{data.expiring.map((doc) => <a key={doc.id} href={`/mrd/documents/${doc.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px] hover:bg-rose-50"><span className="font-bold text-slate-700">{doc.name} · {doc.document_no}</span><span className="text-rose-600">{new Date(doc.expires_at).toLocaleDateString('en-IN')}</span></a>)}</div> : <p className="py-6 text-center text-xs text-slate-400">No documents expire in the next 30 days.</p>}
          </div>
          <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-[10px] text-blue-800"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> Documents under legal hold are never archived or trashed by retention. Remove legal hold from the document record first.</div>
        </>
      ) : null}

      {showForm ? <div className="fixed inset-0 z-50 flex items-center justify-center p-4"><div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowForm(false)} /><div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-2xl"><div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-white"><h2 className="text-sm font-black">New Retention Policy</h2><button type="button" onClick={() => setShowForm(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button></div><form onSubmit={(event) => void create(event)} className="space-y-3 p-5"><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Category</span><select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className={inputClass}><option value="">All categories</option>{data?.categories.map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}</select></label><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Action</span><select value={action} onChange={(event) => setAction(event.target.value)} className={inputClass}><option value="archive">Archive</option><option value="trash">Move to trash</option></select></label><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">After Days</span><input type="number" min="1" max="36500" value={afterDays} onChange={(event) => setAfterDays(event.target.value)} required className={inputClass} /></label><div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button><button type="submit" disabled={working} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">{working ? 'Saving…' : 'Add Policy'}</button></div></form></div></div> : null}
    </div>
  )
}
