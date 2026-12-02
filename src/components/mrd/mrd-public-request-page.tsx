'use client'

import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, ClipboardList, Download, FileText, Loader2, Upload, XCircle } from 'lucide-react'

type UploadRow = { id: number; item: string | null; original_name: string; mime_type: string; size_bytes: number; status: string; reason: string | null; created_at: string }
type RequestData = { id: number; patient_name: string; patient_id: string | null; items: string[] | null; due_date: string | null; status: string; uploads: UploadRow[] }

function formatBytes(bytes: number) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index += 1 }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`
}

export default function MrdPublicRequestPage({ token }: { token: string }) {
  const [data, setData] = useState<RequestData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [item, setItem] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [toast, setToast] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/mrd/request/${encodeURIComponent(token)}`, { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'This request is not available')
      setData(json.data)
    } catch (err) { setError(err instanceof Error ? err.message : 'This request is not available') } finally { setLoading(false) }
  }, [token])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const upload = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!files.length) return
    setUploading(true)
    setError('')
    try {
      const form = new FormData()
      if (item) form.append('item', item)
      for (const file of files) form.append('files', file)
      const response = await fetch(`/api/mrd/request/${encodeURIComponent(token)}`, { method: 'POST', body: form })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Upload failed')
      setFiles([])
      setToast('Files uploaded successfully.')
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Upload failed') } finally { setUploading(false) }
  }

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-10">
      {toast ? <div className="fixed right-4 top-4 z-50 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">{toast}</div> : null}
      <div className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 px-6 py-5 text-white">
          <div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><ClipboardList className="h-5 w-5" /></span><div><p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-200">Secure Document Request</p><h1 className="text-lg font-black">Upload your records</h1></div></div>
        </div>
        <div className="p-6">
          {loading ? <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading request…</div> : error && !data ? <div className="py-12 text-center"><XCircle className="mx-auto h-10 w-10 text-rose-300" /><p className="mt-2 text-sm font-bold text-slate-800">Request unavailable</p><p className="text-xs text-slate-500">{error}</p></div> : data ? (
            <div>
              <div className="rounded-xl bg-slate-50 p-4"><h2 className="text-base font-black text-slate-900">{data.patient_name}</h2><p className="mt-1 text-xs text-slate-500">{data.patient_id ? `Patient ID: ${data.patient_id} · ` : ''}{data.due_date ? `Due ${new Date(data.due_date).toLocaleDateString('en-IN')}` : 'No due date'} · <span className="font-bold capitalize">{data.status}</span></p>{data.items?.length ? <div className="mt-2 flex flex-wrap gap-1.5">{data.items.map((entry) => <span key={entry} className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200">{entry}</span>)}</div> : null}</div>
              {data.status === 'cancelled' || data.status === 'completed' ? <p className={`mt-4 rounded-xl border p-3 text-xs ${data.status === 'cancelled' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>{data.status === 'cancelled' ? 'This request has been cancelled. Contact the hospital if you need to upload records.' : 'This request is complete. You can still download the files already uploaded.'}</p> : (
                <form onSubmit={(event) => void upload(event)} className="mt-4 space-y-3">
                  <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Which item are you uploading?</span><select value={item} onChange={(event) => setItem(event.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-sm"><option value="">General upload</option>{(data.items ?? []).map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select></label>
                  <label className="block rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 p-4 text-center"><Upload className="mx-auto h-6 w-6 text-indigo-500" /><span className="mt-1 block text-xs font-bold text-indigo-900">Choose files</span><span className="block text-[10px] text-indigo-600">PDF, images, Office documents and scans</span><input type="file" multiple className="mt-2 block w-full text-xs text-slate-600" onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />{files.length ? <p className="mt-1 text-[10px] font-bold text-indigo-700">{files.length} file(s) selected</p> : null}</label>
                  {error ? <p className="text-xs font-semibold text-rose-600">{error}</p> : null}
                  <button type="submit" disabled={uploading || !files.length} className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white disabled:opacity-50">{uploading ? 'Uploading…' : 'Upload Records'}</button>
                </form>
              )}
              <div className="mt-5"><h3 className="text-xs font-black text-slate-900">Uploaded files</h3>{data.uploads.length ? <div className="mt-2 space-y-1.5">{data.uploads.map((row) => <div key={row.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-100 bg-white px-2.5 py-2 text-[10px]"><FileText className="h-3.5 w-3.5 text-indigo-500" /><span className="min-w-0 flex-1 truncate font-bold text-slate-700">{row.original_name}</span><span className="text-slate-500">{formatBytes(row.size_bytes)}</span><span className={`rounded px-1.5 py-0.5 font-black ${row.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : row.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>{row.status}</span>{row.status === 'approved' ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : null}{row.status === 'rejected' ? <XCircle className="h-3.5 w-3.5 text-rose-500" /> : null}<a href={`/api/mrd/request/${token}/file/${row.id}`} className="rounded p-0.5 text-indigo-600"><Download className="h-3.5 w-3.5" /></a></div>)}</div> : <p className="mt-1 text-[10px] text-slate-400">No files uploaded yet.</p>}</div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
