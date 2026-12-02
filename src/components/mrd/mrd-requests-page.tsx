'use client'

import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, ClipboardList, Copy, Download, FileText, Loader2, Plus, X, XCircle } from 'lucide-react'

type Upload = { id: number; item: string | null; original_name: string; mime_type: string; size_bytes: number; status: string; reason: string | null; created_at: string }
type Request = {
  id: number
  document_id: number | null
  patient_name: string
  patient_id: string | null
  email: string | null
  phone: string | null
  token: string
  items: string[] | null
  due_date: string | null
  status: string
  created_at: string
  public_url: string
  document: { id: number; document_no: string; name: string } | null
  uploads: Upload[]
}
type Document = { id: number; document_no: string; name: string }

const inputClass = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'
const statusStyle: Record<string, string> = { pending: 'bg-amber-100 text-amber-800', partial: 'bg-blue-100 text-blue-800', completed: 'bg-emerald-100 text-emerald-800', cancelled: 'bg-slate-100 text-slate-600' }

export default function MrdRequestsPage() {
  const [requests, setRequests] = useState<Request[]>([])
  const [documents, setDocuments] = useState<Document[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [patientName, setPatientName] = useState('')
  const [patientId, setPatientId] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [items, setItems] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [documentId, setDocumentId] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [requestResponse, documentResponse] = await Promise.all([
        fetch('/api/mrd/requests', { cache: 'no-store' }),
        fetch('/api/mrd/documents?status=active&limit=100', { cache: 'no-store' }),
      ])
      const requestJson = await requestResponse.json()
      const documentJson = await documentResponse.json()
      if (!requestResponse.ok || !requestJson.success) throw new Error(requestJson.message ?? 'Could not load requests')
      setRequests(requestJson.data)
      if (documentJson.success) setDocuments(documentJson.data)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load requests') } finally { setLoading(false) }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const create = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    try {
      const response = await fetch('/api/mrd/requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ patient_name: patientName, patient_id: patientId, email, phone, items: items.split('\n').map((item) => item.trim()).filter(Boolean), due_date: dueDate, document_id: documentId || null }) })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not create request')
      setShowForm(false)
      setPatientName('')
      setPatientId('')
      setEmail('')
      setPhone('')
      setItems('')
      setDueDate('')
      setDocumentId('')
      setToast('Document request created.')
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create request') } finally { setSaving(false) }
  }

  const update = async (request: Request, action: string, uploadId?: number) => {
    const body: Record<string, unknown> = { action }
    if (uploadId) body.upload_id = uploadId
    if (action === 'reject') {
      const reason = window.prompt('Rejection reason:')
      if (!reason?.trim()) return
      body.reason = reason
    }
    const response = await fetch(`/api/mrd/requests/${request.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const json = await response.json()
    if (!response.ok || !json.success) { setError(json.message ?? 'Could not update request'); return }
    setToast(json.message)
    await load()
  }

  const copyLink = async (request: Request) => {
    const url = `${window.location.origin}${request.public_url}`
    await navigator.clipboard.writeText(url)
    setToast('Public request link copied.')
  }

  return (
    <div className="space-y-4">
      {toast ? <div className="fixed right-4 top-4 z-50 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">{toast}</div> : null}
      <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 p-4 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><ClipboardList className="h-5 w-5" /></span><div><h1 className="text-lg font-black">Document Requests</h1><p className="text-xs text-slate-300">Request missing records from patients through a secure upload link.</p></div></div>
          <button type="button" onClick={() => setShowForm(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-indigo-900 shadow"><Plus className="h-4 w-4" /> New Request</button>
        </div>
      </div>
      {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div> : null}
      {loading ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading requests…</div> : requests.length === 0 ? <div className="rounded-xl border border-slate-200 bg-white py-14 text-center shadow-sm"><ClipboardList className="mx-auto h-12 w-12 text-slate-300" /><p className="mt-2 text-sm font-bold text-slate-800">No document requests</p></div> : (
        <div className="space-y-3">
          {requests.map((request) => (
            <div key={request.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="text-sm font-black text-slate-900">{request.patient_name}</p><p className="text-[10px] text-slate-500">{request.patient_id ?? '—'} · {request.email ?? request.phone ?? 'No contact'} · {new Date(request.created_at).toLocaleDateString('en-IN')}</p>{request.items?.length ? <p className="mt-1 text-[10px] text-slate-600">Checklist: {request.items.join(' · ')}</p> : null}{request.document ? <p className="text-[10px] text-indigo-600">Linked: {request.document.document_no} · {request.document.name}</p> : null}</div>
                <div className="flex items-center gap-1.5"><span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${statusStyle[request.status] ?? statusStyle.pending}`}>{request.status}</span><button type="button" onClick={() => void copyLink(request)} className="rounded p-1 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600" title="Copy public link"><Copy className="h-4 w-4" /></button></div>
              </div>
              {request.uploads.length ? <div className="mt-2 space-y-1">{request.uploads.map((upload) => <div key={upload.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px]"><FileText className="h-3.5 w-3.5 text-indigo-500" /><span className="min-w-0 flex-1 truncate font-bold text-slate-700">{upload.original_name}</span><span className="text-slate-500">{upload.item ?? 'General'}</span><span className={`rounded px-1.5 py-0.5 font-black ${upload.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : upload.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>{upload.status}</span>{upload.status === 'pending' ? <><button type="button" onClick={() => void update(request, 'approve', upload.id)} className="rounded p-0.5 text-emerald-600" title="Approve"><CheckCircle2 className="h-3.5 w-3.5" /></button><button type="button" onClick={() => void update(request, 'reject', upload.id)} className="rounded p-0.5 text-rose-600" title="Reject"><XCircle className="h-3.5 w-3.5" /></button></> : null}<a href={`/api/mrd/request/${request.token}/file/${upload.id}`} className="rounded p-0.5 text-indigo-600" title="Download"><Download className="h-3.5 w-3.5" /></a></div>)}</div> : null}
              <div className="mt-2 flex justify-end gap-2">{request.status !== 'completed' && request.status !== 'cancelled' ? <><button type="button" onClick={() => void update(request, 'cancel')} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[10px] font-bold text-slate-600">Cancel</button><button type="button" onClick={() => void update(request, 'complete')} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[10px] font-bold text-white">Mark Complete</button></> : null}</div>
            </div>
          ))}
        </div>
      )}

      {showForm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-white"><h2 className="text-sm font-black">New Document Request</h2><button type="button" onClick={() => setShowForm(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button></div>
            <form onSubmit={(event) => void create(event)} className="space-y-3 p-5">
              <div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Patient Name *</span><input value={patientName} onChange={(event) => setPatientName(event.target.value)} required className={inputClass} /></label><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Patient ID</span><input value={patientId} onChange={(event) => setPatientId(event.target.value)} className={inputClass} /></label><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Email</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} /></label><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Phone</span><input value={phone} onChange={(event) => setPhone(event.target.value)} className={inputClass} /></label><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Due Date</span><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className={inputClass} /></label><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Link to Existing Document</span><select value={documentId} onChange={(event) => setDocumentId(event.target.value)} className={inputClass}><option value="">No linked document</option>{documents.map((document) => <option key={document.id} value={document.id}>{document.document_no} · {document.name}</option>)}</select></label></div>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Checklist Items (one per line)</span><textarea rows={4} value={items} onChange={(event) => setItems(event.target.value)} placeholder={'ID proof\nDischarge summary\nInsurance card'} className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" /></label>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button><button type="submit" disabled={saving || !patientName.trim()} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">{saving ? 'Saving…' : 'Create Request'}</button></div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
