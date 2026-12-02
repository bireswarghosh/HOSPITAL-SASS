'use client'

import { useCallback, useEffect, useState } from 'react'
import { Bell, CheckCircle2, Clock, Loader2, Plus, Trash2, X, XCircle } from 'lucide-react'

type Reminder = {
  id: number
  document_id: number | null
  subject: string
  message: string | null
  remind_at: string
  assigned_to: number | null
  created_by_name: string | null
  status: 'pending' | 'sent' | 'cancelled'
  sent_at: string | null
  document: { id: number; document_no: string; name: string } | null
  assigned_name: string | null
}

type Document = { id: number; document_no: string; name: string }
type User = { id: number; name: string; role: string }

const inputClass = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'

export default function MrdRemindersPage() {
  const [reminders, setReminders] = useState<Reminder[]>([])
  const [documents, setDocuments] = useState<Document[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [filter, setFilter] = useState('pending')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [remindAt, setRemindAt] = useState('')
  const [documentId, setDocumentId] = useState('')
  const [assignedTo, setAssignedTo] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [reminderResponse, documentResponse, lookupResponse] = await Promise.all([
        fetch(`/api/mrd/reminders?status=${filter}`, { cache: 'no-store' }),
        fetch('/api/mrd/documents?status=active&limit=100', { cache: 'no-store' }),
        fetch('/api/mrd/lookups', { cache: 'no-store' }),
      ])
      const reminderJson = await reminderResponse.json()
      const documentJson = await documentResponse.json()
      const lookupJson = await lookupResponse.json()
      if (!reminderResponse.ok || !reminderJson.success) throw new Error(reminderJson.message ?? 'Could not load reminders')
      setReminders(reminderJson.data)
      if (documentJson.success) setDocuments(documentJson.data)
      if (lookupJson.success) setUsers(lookupJson.data.users)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load reminders')
    } finally {
      setLoading(false)
    }
  }, [filter])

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
    setError('')
    try {
      const response = await fetch('/api/mrd/reminders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ subject, message, remind_at: remindAt, document_id: documentId || null, assigned_to: assignedTo || null }),
      })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not create reminder')
      setShowForm(false)
      setSubject('')
      setMessage('')
      setRemindAt('')
      setDocumentId('')
      setAssignedTo('')
      setToast('Reminder created.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create reminder')
    } finally {
      setSaving(false)
    }
  }

  const updateStatus = async (reminder: Reminder, status: string) => {
    const response = await fetch(`/api/mrd/reminders/${reminder.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status }) })
    const json = await response.json()
    if (!response.ok || !json.success) { setError(json.message ?? 'Could not update reminder'); return }
    setToast(json.message)
    await load()
  }

  const remove = async (reminder: Reminder) => {
    if (!window.confirm('Delete this reminder?')) return
    const response = await fetch(`/api/mrd/reminders/${reminder.id}`, { method: 'DELETE' })
    const json = await response.json()
    if (!response.ok || !json.success) { setError(json.message ?? 'Could not delete reminder'); return }
    setToast(json.message)
    await load()
  }

  return (
    <div className="space-y-4">
      {toast ? <div className="fixed right-4 top-4 z-50 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">{toast}</div> : null}
      <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 p-4 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><Bell className="h-5 w-5" /></span><div><h1 className="text-lg font-black">MRD Reminders</h1><p className="text-xs text-slate-300">Schedule follow-ups for medical records and document requests.</p></div></div>
          <button type="button" onClick={() => setShowForm(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-indigo-900 shadow"><Plus className="h-4 w-4" /> New Reminder</button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
        {['pending', 'sent', 'cancelled', 'all'].map((status) => <button key={status} type="button" onClick={() => setFilter(status)} className={`rounded-lg px-3 py-1.5 text-[10px] font-black capitalize ${filter === status ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{status}</button>)}
      </div>
      {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div> : null}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {loading ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading reminders…</div> : reminders.length === 0 ? (
          <div className="py-14 text-center"><Bell className="mx-auto h-12 w-12 text-slate-300" /><p className="mt-2 text-sm font-bold text-slate-800">No reminders</p><p className="text-xs text-slate-500">Create a reminder for a document follow-up.</p></div>
        ) : (
          <div className="divide-y divide-slate-100">
            {reminders.map((reminder) => (
              <div key={reminder.id} className="flex flex-wrap items-start gap-3 px-3 py-3 hover:bg-slate-50/70">
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${reminder.status === 'sent' ? 'bg-emerald-100 text-emerald-600' : reminder.status === 'cancelled' ? 'bg-slate-100 text-slate-500' : 'bg-amber-100 text-amber-600'}`}>{reminder.status === 'sent' ? <CheckCircle2 className="h-4 w-4" /> : reminder.status === 'cancelled' ? <XCircle className="h-4 w-4" /> : <Clock className="h-4 w-4" />}</span>
                <div className="min-w-0 flex-1"><p className="text-xs font-bold text-slate-900">{reminder.subject}</p>{reminder.message ? <p className="mt-0.5 text-[10px] text-slate-500">{reminder.message}</p> : null}<div className="mt-1 flex flex-wrap gap-2 text-[10px] text-slate-500"><span>{new Date(reminder.remind_at).toLocaleString('en-IN')}</span>{reminder.document ? <span>· {reminder.document.document_no} · {reminder.document.name}</span> : null}{reminder.assigned_name ? <span>· Assigned to {reminder.assigned_name}</span> : null}</div></div>
                <div className="flex items-center gap-1">
                  {reminder.status === 'pending' ? <><button type="button" onClick={() => void updateStatus(reminder, 'sent')} className="rounded p-1 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600" title="Mark sent"><CheckCircle2 className="h-4 w-4" /></button><button type="button" onClick={() => void updateStatus(reminder, 'cancelled')} className="rounded p-1 text-slate-400 hover:bg-amber-50 hover:text-amber-600" title="Cancel"><XCircle className="h-4 w-4" /></button></> : null}
                  <button type="button" onClick={() => void remove(reminder)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Delete"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showForm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-white"><h2 className="text-sm font-black">New MRD Reminder</h2><button type="button" onClick={() => setShowForm(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button></div>
            <form onSubmit={(event) => void create(event)} className="space-y-3 p-5">
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Subject *</span><input value={subject} onChange={(event) => setSubject(event.target.value)} required className={inputClass} /></label>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Reminder Date / Time *</span><input type="datetime-local" value={remindAt} onChange={(event) => setRemindAt(event.target.value)} required className={inputClass} /></label>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Document</span><select value={documentId} onChange={(event) => setDocumentId(event.target.value)} className={inputClass}><option value="">No document</option>{documents.map((document) => <option key={document.id} value={document.id}>{document.document_no} · {document.name}</option>)}</select></label>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Assign To</span><select value={assignedTo} onChange={(event) => setAssignedTo(event.target.value)} className={inputClass}><option value="">Unassigned</option>{users.map((user) => <option key={user.id} value={user.id}>{user.name} · {user.role}</option>)}</select></label>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Message</span><textarea rows={3} value={message} onChange={(event) => setMessage(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" /></label>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button><button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-black text-white shadow disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Create Reminder</button></div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
