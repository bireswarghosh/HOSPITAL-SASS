'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, Clock, FileText, Loader2, LogOut, Upload, XCircle } from 'lucide-react'

type UploadRow = { id: number; item: string | null; original_name: string; status: string; reason: string | null; created_at: string }
type RequestRow = { id: number; token: string; patient_name: string; patient_id: string | null; status: string; due_date: string | null; created_at: string; items: string[] | null; uploads: UploadRow[] }
type Data = { email: string; expiresAt: string; hospital: { hospital_name: string; slug: string; hospital_email: string | null; hospital_phone: string | null } | null; requests: RequestRow[] }

const statusStyle: Record<string, string> = { pending: 'bg-amber-100 text-amber-800', partial: 'bg-sky-100 text-sky-800', completed: 'bg-emerald-100 text-emerald-800', cancelled: 'bg-slate-100 text-slate-600' }

export default function MrdPortalDashboardPage() {
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/mrd/portal/me', { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Portal session expired')
      setData(json.data)
    } catch (err) { setError(err instanceof Error ? err.message : 'Portal session expired') } finally { setLoading(false) }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const logout = async () => {
    await fetch('/api/mrd/portal/logout', { method: 'POST' })
    window.location.href = '/mrd/portal'
  }

  if (loading) return <div className="flex min-h-screen items-center justify-center gap-2 bg-slate-50 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Opening your portal…</div>
  if (error || !data) return <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4"><div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm"><XCircle className="mx-auto h-10 w-10 text-rose-500" /><p className="mt-2 text-sm font-black text-slate-900">Portal link expired</p><p className="mt-1 text-xs text-slate-500">{error || 'Request a new link from the portal login.'}</p><Link href="/mrd/portal" className="mt-4 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white">Request a new link</Link></div></div>

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 px-4 py-5 text-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <div><p className="text-[10px] font-bold uppercase tracking-widest text-indigo-200">{data.hospital?.hospital_name ?? 'Hospital'} · Patient Portal</p><h1 className="mt-1 text-xl font-black">Your document requests</h1><p className="text-xs text-slate-300">{data.email}</p></div>
          <div className="flex gap-2"><Link href="/mrd/portal" className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/20">New link</Link><button type="button" onClick={() => void logout()} className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-black text-indigo-900"><LogOut className="h-3.5 w-3.5" /> Sign out</button></div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-3 p-4">
        {data.requests.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white py-14 text-center shadow-sm"><FileText className="mx-auto h-12 w-12 text-slate-300" /><p className="mt-2 text-sm font-bold text-slate-800">No document requests</p><p className="mt-1 text-xs text-slate-500">Contact the records desk if you expected a request.</p></div> : data.requests.map((request) => (
          <div key={request.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="text-sm font-black text-slate-900">{request.patient_name}</p><p className="text-[10px] text-slate-500">Request #{request.id} · created {new Date(request.created_at).toLocaleDateString('en-IN')}{request.patient_id ? ` · patient ID ${request.patient_id}` : ''}</p></div>
              <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${statusStyle[request.status] ?? statusStyle.pending}`}>{request.status}</span>
            </div>
            {request.items?.length ? <div className="mt-2 flex flex-wrap gap-1.5">{request.items.map((item) => <span key={item} className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">{item}</span>)}</div> : null}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap gap-2 text-[10px] text-slate-500"><span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Due {request.due_date ? new Date(request.due_date).toLocaleDateString('en-IN') : '—'}</span><span className="inline-flex items-center gap-1"><Upload className="h-3.5 w-3.5" /> {request.uploads.length} uploaded file(s)</span>{request.uploads.some((upload) => upload.status === 'approved') ? <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> approved</span> : null}</div>
              <Link href={`/mrd/request/${request.token}`} className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-[10px] font-black text-white">Open request <ArrowRight className="h-3.5 w-3.5" /></Link>
            </div>
            {request.uploads.length ? <div className="mt-2 space-y-1">{request.uploads.map((upload) => <div key={upload.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px]"><span className="font-bold text-slate-700">{upload.original_name}{upload.item ? ` · ${upload.item}` : ''}</span><span className={upload.status === 'approved' ? 'text-emerald-700' : upload.status === 'rejected' ? 'text-rose-700' : 'text-slate-500'}>{upload.status}{upload.reason ? ` · ${upload.reason}` : ''}</span></div>)}</div> : null}
          </div>
        ))}
      </main>
    </div>
  )
}
