'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, CheckCircle2, Clock, Loader2, Plus, ShieldCheck, X, XCircle } from 'lucide-react'

type Step = { id: number; user_id: number; user_name: string | null; position: number; status: string; comment: string | null; decided_at: string | null }
type Approval = {
  id: number
  document_id: number
  requested_by: number
  requested_by_name: string | null
  status: string
  note: string | null
  due_date: string | null
  sequential: boolean
  created_at: string
  document: { id: number; document_no: string; name: string } | null
  steps: Step[]
  my_step: Step | null
}

type Document = { id: number; document_no: string; name: string }
type User = { id: number; name: string; role: string }

const inputClass = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'
const statusStyle: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-rose-100 text-rose-800',
  cancelled: 'bg-slate-100 text-slate-600',
}
const stepStyle: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  waiting: 'bg-slate-100 text-slate-500',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-rose-100 text-rose-800',
}

export default function MrdApprovalsPage() {
  const [approvals, setApprovals] = useState<Approval[]>([])
  const [documents, setDocuments] = useState<Document[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [userId, setUserId] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [documentId, setDocumentId] = useState('')
  const [approvers, setApprovers] = useState<number[]>([])
  const [sequential, setSequential] = useState(true)
  const [dueDate, setDueDate] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [approvalResponse, documentResponse, lookupResponse] = await Promise.all([
        fetch('/api/mrd/approvals', { cache: 'no-store' }),
        fetch('/api/mrd/documents?status=active&limit=100', { cache: 'no-store' }),
        fetch('/api/mrd/lookups', { cache: 'no-store' }),
      ])
      const approvalJson = await approvalResponse.json()
      const documentJson = await documentResponse.json()
      const lookupJson = await lookupResponse.json()
      if (!approvalResponse.ok || !approvalJson.success) throw new Error(approvalJson.message ?? 'Could not load approvals')
      setApprovals(approvalJson.data)
      setUserId(approvalJson.access?.userId ?? 0)
      if (documentJson.success) setDocuments(documentJson.data)
      if (lookupJson.success) setUsers(lookupJson.data.users)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load approvals')
    } finally {
      setLoading(false)
    }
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
    if (!documentId || !approvers.length) return
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/mrd/approvals', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ document_id: documentId, approvers, sequential, due_date: dueDate, note }) })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not request approval')
      setShowForm(false)
      setDocumentId('')
      setApprovers([])
      setDueDate('')
      setNote('')
      setToast('Approval requested.')
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not request approval') } finally { setSaving(false) }
  }

  const decide = async (approval: Approval, action: 'approve' | 'reject' | 'cancel') => {
    let comment = ''
    if (action !== 'cancel') {
      comment = window.prompt(action === 'approve' ? 'Approval comment (optional):' : 'Rejection reason:') ?? ''
      if (action === 'reject' && !comment.trim()) return
    } else if (!window.confirm('Cancel this approval request?')) return
    const response = await fetch(`/api/mrd/approvals/${approval.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, comment }) })
    const json = await response.json()
    if (!response.ok || !json.success) { setError(json.message ?? 'Could not update approval'); return }
    setToast(json.message)
    await load()
  }

  const toggleApprover = (id: number) => setApprovers((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])

  return (
    <div className="space-y-4">
      {toast ? <div className="fixed right-4 top-4 z-50 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">{toast}</div> : null}
      <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 p-4 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><ShieldCheck className="h-5 w-5" /></span><div><h1 className="text-lg font-black">MRD Approvals</h1><p className="text-xs text-slate-300">Route medical records through sequential or parallel review.</p></div></div>
          <button type="button" onClick={() => setShowForm(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-indigo-900 shadow"><Plus className="h-4 w-4" /> New Approval</button>
        </div>
      </div>
      {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div> : null}
      {loading ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading approvals…</div> : approvals.length === 0 ? <div className="rounded-xl border border-slate-200 bg-white py-14 text-center shadow-sm"><ShieldCheck className="mx-auto h-12 w-12 text-slate-300" /><p className="mt-2 text-sm font-bold text-slate-800">No approval requests</p></div> : (
        <div className="space-y-3">
          {approvals.map((approval) => (
            <div key={approval.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="text-sm font-black text-slate-900">{approval.document?.name ?? `Document #${approval.document_id}`}</p><p className="text-[10px] text-slate-500">{approval.document?.document_no ?? ''} · Requested by {approval.requested_by_name ?? '—'} · {new Date(approval.created_at).toLocaleDateString('en-IN')}</p>{approval.note ? <p className="mt-1 text-[11px] text-slate-600">{approval.note}</p> : null}</div>
                <div className="flex items-center gap-1.5"><span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${statusStyle[approval.status] ?? statusStyle.pending}`}>{approval.status}</span><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-600">{approval.sequential ? 'Sequential' : 'Parallel'}</span></div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">{approval.steps.map((step) => <span key={step.id} className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-bold ${stepStyle[step.status] ?? stepStyle.waiting}`}>{step.status === 'approved' ? <CheckCircle2 className="h-3 w-3" /> : step.status === 'rejected' ? <XCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />} {step.position}. {step.user_name ?? `User ${step.user_id}`} · {step.status}</span>)}</div>
              <div className="mt-2 flex flex-wrap justify-end gap-2">
                {approval.status === 'pending' && approval.my_step ? <><button type="button" onClick={() => void decide(approval, 'reject')} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[10px] font-bold text-rose-700">Reject</button><button type="button" onClick={() => void decide(approval, 'approve')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[10px] font-bold text-white"><Check className="h-3.5 w-3.5" /> Approve</button></> : null}
                {approval.status === 'pending' && approval.requested_by === userId ? <button type="button" onClick={() => void decide(approval, 'cancel')} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[10px] font-bold text-slate-600">Cancel</button> : null}
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-white"><h2 className="text-sm font-black">Request Document Approval</h2><button type="button" onClick={() => setShowForm(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button></div>
            <form onSubmit={(event) => void create(event)} className="space-y-3 p-5">
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Document *</span><select value={documentId} onChange={(event) => setDocumentId(event.target.value)} required className={inputClass}><option value="">Select document</option>{documents.map((document) => <option key={document.id} value={document.id}>{document.document_no} · {document.name}</option>)}</select></label>
              <div><p className="mb-1 text-[9px] font-black uppercase tracking-widest text-slate-500">Approvers *</p><div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2">{users.map((user) => <button key={user.id} type="button" onClick={() => toggleApprover(user.id)} className={`rounded-full border px-2 py-1 text-[10px] font-bold ${approvers.includes(user.id) ? 'border-indigo-300 bg-indigo-100 text-indigo-800' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>{user.name} · {user.role}</button>)}</div><p className="mt-1 text-[10px] text-slate-400">Selection order becomes the approval sequence.</p></div>
              <div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Due Date</span><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className={inputClass} /></label><label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[10px] font-semibold text-slate-600"><input type="checkbox" checked={sequential} onChange={(event) => setSequential(event.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600" /> Sequential approval</label></div>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Note</span><textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" /></label>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button><button type="submit" disabled={saving || !documentId || !approvers.length} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Request Approval</button></div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
