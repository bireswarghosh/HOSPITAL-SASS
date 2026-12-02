'use client'

import { useCallback, useEffect, useState } from 'react'
import { Download, FileText, Loader2, Lock, ShieldCheck } from 'lucide-react'

type ShareData = {
  document: { id: number; document_no: string; name: string; description: string | null; created_at: string }
  files: { id: number; original_name: string; mime_type: string; size_bytes: number }[]
  allow_download: boolean
  expires_at: string | null
  views_left: number | null
}

function formatBytes(bytes: number) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let index = 0
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index += 1 }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`
}

export default function MrdPublicSharePage({ token }: { token: string }) {
  const [data, setData] = useState<ShareData | null>(null)
  const [password, setPassword] = useState('')
  const [requiresPassword, setRequiresPassword] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (pw = '') => {
    setLoading(true)
    setError('')
    try {
      const url = `/api/mrd/share/${encodeURIComponent(token)}${pw ? `?password=${encodeURIComponent(pw)}` : ''}`
      const response = await fetch(url, { cache: 'no-store' })
      const json = await response.json()
      if (response.status === 401 && json.requiresPassword) {
        setRequiresPassword(true)
        if (pw) setError(json.message ?? 'Incorrect password')
        return
      }
      if (!response.ok || !json.success) throw new Error(json.message ?? 'This link is not available')
      setData(json.data)
      setRequiresPassword(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This link is not available')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const unlock = async (event: React.FormEvent) => {
    event.preventDefault()
    await load(password)
  }

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-10">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 px-6 py-5 text-white">
          <div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><FileText className="h-5 w-5" /></span><div><p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-200">Secure MRD Share</p><h1 className="text-lg font-black">Medical Record</h1></div></div>
        </div>
        <div className="p-6">
          {loading ? <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading secure link…</div> : requiresPassword ? (
            <form onSubmit={(event) => void unlock(event)} className="mx-auto max-w-sm py-8 text-center">
              <Lock className="mx-auto h-10 w-10 text-indigo-500" />
              <h2 className="mt-3 text-sm font-black text-slate-900">Password required</h2>
              <p className="mt-1 text-xs text-slate-500">This link is protected. Enter the password shared with you.</p>
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-4 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" placeholder="Password" />
              {error ? <p className="mt-2 text-xs font-semibold text-rose-600">{error}</p> : null}
              <button type="submit" className="mt-3 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white">Unlock Document</button>
            </form>
          ) : data ? (
            <div>
              <div className="rounded-xl bg-slate-50 p-4">
                <h2 className="text-base font-black text-slate-900">{data.document.name}</h2>
                <p className="mt-1 text-xs text-slate-500">{data.document.document_no} · {new Date(data.document.created_at).toLocaleDateString('en-IN')}</p>
                {data.document.description ? <p className="mt-2 text-xs text-slate-600">{data.document.description}</p> : null}
                {data.views_left !== null ? <p className="mt-2 text-[10px] font-bold text-amber-700">{data.views_left} view(s) remaining</p> : null}
              </div>
              <div className="mt-4 space-y-2">
                {data.files.map((file) => <div key={file.id} className="flex items-center gap-2 rounded-lg border border-slate-100 bg-white px-3 py-2.5"><FileText className="h-4 w-4 text-indigo-500" /><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-slate-800">{file.original_name}</p><p className="text-[10px] text-slate-500">{formatBytes(file.size_bytes)} · {file.mime_type}</p></div>{data.allow_download ? <a href={`/api/mrd/share/${encodeURIComponent(token)}/download?fileId=${file.id}${password ? `&password=${encodeURIComponent(password)}` : ''}`} className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[10px] font-bold text-white"><Download className="h-3.5 w-3.5" /> Download</a> : <span className="text-[10px] text-slate-400">Download disabled</span>}</div>)}
              </div>
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-[10px] text-blue-800"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> This link is time-limited and tenant-controlled. Contact the hospital if you need help accessing the record.</div>
            </div>
          ) : <div className="py-12 text-center"><Lock className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-2 text-sm font-bold text-slate-800">This link is unavailable</p><p className="text-xs text-slate-500">{error || 'It may have expired, been revoked, or reached its view limit.'}</p></div>}
        </div>
      </div>
    </div>
  )
}
