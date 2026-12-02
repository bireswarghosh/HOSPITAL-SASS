'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, Clock, Download, FileCheck2, Loader2, MapPin, PenLine, Plus, RefreshCw, Trash2, X, XCircle } from 'lucide-react'

type Signer = { id: number; user_id: number; user_name: string | null; position: number; status: string; decline_reason: string | null; signed_at: string | null; page_no: number; position_x: number; position_y: number; width_pct: number }
type Request = {
  id: number
  document_id: number
  requested_by: number
  requested_by_name: string | null
  status: string
  sequential: boolean
  due_date: string | null
  message: string | null
  created_at: string
  completed_at: string | null
  signed_storage_key: string | null
  signed_sha256: string | null
  signed_size: number | null
  signed_generated_at: string | null
  document: { id: number; document_no: string; name: string } | null
  signers: Signer[]
  my_signer: Signer | null
}
type Document = { id: number; document_no: string; name: string }
type User = { id: number; name: string; role: string }

const inputClass = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100'
const statusStyle: Record<string, string> = { pending: 'bg-amber-100 text-amber-800', completed: 'bg-emerald-100 text-emerald-800', declined: 'bg-rose-100 text-rose-800', cancelled: 'bg-slate-100 text-slate-600' }
const signerStyle: Record<string, string> = { pending: 'bg-amber-100 text-amber-800', waiting: 'bg-slate-100 text-slate-500', signed: 'bg-emerald-100 text-emerald-800', declined: 'bg-rose-100 text-rose-800' }

export default function MrdSigningPage() {
  const [requests, setRequests] = useState<Request[]>([])
  const [documents, setDocuments] = useState<Document[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [userId, setUserId] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [documentId, setDocumentId] = useState('')
  const [signers, setSigners] = useState<number[]>([])
  const [sequential, setSequential] = useState(true)
  const [dueDate, setDueDate] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')
  const [signingRequest, setSigningRequest] = useState<Request | null>(null)
  const [pageNo, setPageNo] = useState('1')
  const [positionX, setPositionX] = useState('66')
  const [positionY, setPositionY] = useState('8')
  const [widthPct, setWidthPct] = useState('24')
  const [generatingId, setGeneratingId] = useState<number | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [requestResponse, documentResponse, lookupResponse] = await Promise.all([
        fetch('/api/mrd/signing', { cache: 'no-store' }),
        fetch('/api/mrd/documents?status=active&limit=100', { cache: 'no-store' }),
        fetch('/api/mrd/lookups', { cache: 'no-store' }),
      ])
      const requestJson = await requestResponse.json()
      const documentJson = await documentResponse.json()
      const lookupJson = await lookupResponse.json()
      if (!requestResponse.ok || !requestJson.success) throw new Error(requestJson.message ?? 'Could not load signatures')
      setRequests(requestJson.data)
      setUserId(requestJson.access?.userId ?? 0)
      if (documentJson.success) setDocuments(documentJson.data)
      if (lookupJson.success) setUsers(lookupJson.data.users)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load signatures') } finally { setLoading(false) }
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
    if (!documentId || !signers.length) return
    setSaving(true)
    try {
      const response = await fetch('/api/mrd/signing', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ document_id: documentId, signers, sequential, due_date: dueDate, message }) })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not request signature')
      setShowForm(false)
      setDocumentId('')
      setSigners([])
      setDueDate('')
      setMessage('')
      setToast('Signing request created.')
      await load()
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not request signature') } finally { setSaving(false) }
  }

  const openSign = (request: Request) => {
    setSigningRequest(request)
    setError('')
    setPageNo(String(request.my_signer?.page_no ?? 1))
    setPositionX(String(Math.round((request.my_signer?.position_x ?? 0.66) * 100)))
    setPositionY(String(Math.round((request.my_signer?.position_y ?? 0.08) * 100)))
    setWidthPct(String(Math.round((request.my_signer?.width_pct ?? 0.24) * 100)))
    window.setTimeout(() => {
      const canvas = canvasRef.current
      if (!canvas) return
      const context = canvas.getContext('2d')
      if (!context) return
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.strokeStyle = '#111827'
      context.lineWidth = 2.5
      context.lineCap = 'round'
      context.lineJoin = 'round'
    }, 50)
  }

  const pointer = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    return { x: (event.clientX - rect.left) * (canvas.width / rect.width), y: (event.clientY - rect.top) * (canvas.height / rect.height) }
  }

  const startDraw = (event: React.PointerEvent<HTMLCanvasElement>) => {
    drawing.current = true
    const context = canvasRef.current?.getContext('2d')
    if (!context) return
    const point = pointer(event)
    context.beginPath()
    context.moveTo(point.x, point.y)
  }

  const draw = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    const context = canvasRef.current?.getContext('2d')
    if (!context) return
    const point = pointer(event)
    context.lineTo(point.x, point.y)
    context.stroke()
  }

  const endDraw = () => { drawing.current = false }

  const sign = async () => {
    if (!signingRequest) return
    const signature = canvasRef.current?.toDataURL('image/png') ?? ''
    const response = await fetch(`/api/mrd/signing/${signingRequest.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'sign',
        signature_data: signature,
        page_no: Number(pageNo) || 1,
        position_x: (Number(positionX) || 0) / 100,
        position_y: (Number(positionY) || 0) / 100,
        width_pct: (Number(widthPct) || 24) / 100,
      }),
    })
    const json = await response.json()
    if (!response.ok || !json.success) { setError(json.message ?? 'Could not sign'); return }
    setSigningRequest(null)
    setToast(json.message)
    await load()
  }

  const generateSignedPdf = async (request: Request) => {
    setGeneratingId(request.id)
    setError('')
    try {
      const response = await fetch(`/api/mrd/signing/${request.id}/generate`, { method: 'POST' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not generate signed PDF')
      setToast(json.message)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate signed PDF')
    } finally {
      setGeneratingId(null)
    }
  }

  const decline = async (request: Request) => {
    const reason = window.prompt('Decline reason:')
    if (!reason?.trim()) return
    const response = await fetch(`/api/mrd/signing/${request.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'decline', decline_reason: reason }) })
    const json = await response.json()
    if (!response.ok || !json.success) { setError(json.message ?? 'Could not decline'); return }
    setToast(json.message)
    await load()
  }

  const cancel = async (request: Request) => {
    if (!window.confirm('Cancel this signing request?')) return
    const response = await fetch(`/api/mrd/signing/${request.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'cancel' }) })
    const json = await response.json()
    if (!response.ok || !json.success) { setError(json.message ?? 'Could not cancel'); return }
    setToast(json.message)
    await load()
  }

  const toggleSigner = (id: number) => setSigners((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])

  return (
    <div className="space-y-4">
      {toast ? <div className="fixed right-4 top-4 z-50 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-700 shadow-lg">{toast}</div> : null}
      <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 p-4 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><PenLine className="h-5 w-5" /></span><div><h1 className="text-lg font-black">MRD Signatures</h1><p className="text-xs text-slate-300">Request and capture e-signatures for medical records.</p></div></div>
          <button type="button" onClick={() => setShowForm(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-indigo-900 shadow"><Plus className="h-4 w-4" /> Request Signatures</button>
        </div>
      </div>
      {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div> : null}
      {loading ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading signatures…</div> : requests.length === 0 ? <div className="rounded-xl border border-slate-200 bg-white py-14 text-center shadow-sm"><PenLine className="mx-auto h-12 w-12 text-slate-300" /><p className="mt-2 text-sm font-bold text-slate-800">No signing requests</p></div> : (
        <div className="space-y-3">
          {requests.map((request) => (
            <div key={request.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="text-sm font-black text-slate-900">{request.document?.name ?? `Document #${request.document_id}`}</p><p className="text-[10px] text-slate-500">{request.document?.document_no ?? ''} · Requested by {request.requested_by_name ?? '—'} · {new Date(request.created_at).toLocaleDateString('en-IN')}</p>{request.message ? <p className="mt-1 text-[11px] text-slate-600">{request.message}</p> : null}</div>
                <div className="flex gap-1.5"><span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${statusStyle[request.status] ?? statusStyle.pending}`}>{request.status}</span><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-600">{request.sequential ? 'Sequential' : 'Parallel'}</span></div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">{request.signers.map((signer) => <span key={signer.id} className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-bold ${signerStyle[signer.status] ?? signerStyle.waiting}`}>{signer.status === 'signed' ? <CheckCircle2 className="h-3 w-3" /> : signer.status === 'declined' ? <XCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />} {signer.position}. {signer.user_name ?? `User ${signer.user_id}`} · {signer.status}</span>)}</div>
              <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                {request.status === 'completed' && request.signed_storage_key ? <><a href={`/api/mrd/signing/${request.id}/download?inline=1`} target="_blank" rel="noreferrer" className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[10px] font-bold text-indigo-700">Preview signed PDF</a><a href={`/api/mrd/signing/${request.id}/download`} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[10px] font-bold text-white"><Download className="h-3.5 w-3.5" /> Download Signed PDF</a><button type="button" onClick={() => void generateSignedPdf(request)} disabled={generatingId === request.id} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-[10px] font-bold text-slate-600 disabled:opacity-50" title="Regenerate signed PDF"><RefreshCw className={`h-3.5 w-3.5 ${generatingId === request.id ? 'animate-spin' : ''}`} /></button></> : null}
                {request.status === 'completed' && !request.signed_storage_key ? <button type="button" onClick={() => void generateSignedPdf(request)} disabled={generatingId === request.id} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-50">{generatingId === request.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileCheck2 className="h-3.5 w-3.5" />} Generate Signed PDF</button> : null}
                {request.status === 'pending' && request.my_signer ? <><button type="button" onClick={() => void decline(request)} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[10px] font-bold text-rose-700">Decline</button><button type="button" onClick={() => openSign(request)} className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[10px] font-bold text-white"><PenLine className="h-3.5 w-3.5" /> Sign</button></> : null}
                {request.status === 'pending' && request.requested_by === userId ? <button type="button" onClick={() => void cancel(request)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[10px] font-bold text-slate-600">Cancel</button> : null}
              </div>
              {request.signed_sha256 ? <p className="mt-1 text-right font-mono text-[8px] text-slate-400">Signed PDF SHA-256 {request.signed_sha256.slice(0, 20)}… · {request.signed_size ? `${Math.round(request.signed_size / 1024)} KB` : ''} · {request.signed_generated_at ? new Date(request.signed_generated_at).toLocaleString('en-IN') : ''}</p> : null}
            </div>
          ))}
        </div>
      )}

      {showForm ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setShowForm(false)} />
          <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-white"><h2 className="text-sm font-black">Request Signatures</h2><button type="button" onClick={() => setShowForm(false)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button></div>
            <form onSubmit={(event) => void create(event)} className="space-y-3 p-5">
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Document *</span><select value={documentId} onChange={(event) => setDocumentId(event.target.value)} required className={inputClass}><option value="">Select document</option>{documents.map((document) => <option key={document.id} value={document.id}>{document.document_no} · {document.name}</option>)}</select></label>
              <div><p className="mb-1 text-[9px] font-black uppercase tracking-widest text-slate-500">Signers *</p><div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2">{users.map((user) => <button key={user.id} type="button" onClick={() => toggleSigner(user.id)} className={`rounded-full border px-2 py-1 text-[10px] font-bold ${signers.includes(user.id) ? 'border-indigo-300 bg-indigo-100 text-indigo-800' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>{user.name} · {user.role}</button>)}</div><p className="mt-1 text-[10px] text-slate-400">Selection order becomes the signing sequence.</p></div>
              <div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Due Date</span><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className={inputClass} /></label><label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[10px] font-semibold text-slate-600"><input type="checkbox" checked={sequential} onChange={(event) => setSequential(event.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600" /> Sequential signing</label></div>
              <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Message</span><textarea rows={2} value={message} onChange={(event) => setMessage(event.target.value)} className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" /></label>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600">Cancel</button><button type="submit" disabled={saving || !documentId || !signers.length} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white disabled:opacity-50">{saving ? 'Saving…' : 'Request Signatures'}</button></div>
            </form>
          </div>
        </div>
      ) : null}

      {signingRequest ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setSigningRequest(null)} />
          <div className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-4 text-white"><h2 className="text-sm font-black">Sign {signingRequest.document?.document_no ?? 'Document'}</h2><button type="button" onClick={() => setSigningRequest(null)} className="rounded-lg p-1.5 text-white/80 hover:bg-white/15"><X className="h-4 w-4" /></button></div>
            <div className="max-h-[82vh] overflow-y-auto p-5">
              <p className="text-xs text-slate-600">Draw your signature below.</p>
              <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white"><canvas ref={canvasRef} width={600} height={180} className="h-44 w-full touch-none" onPointerDown={startDraw} onPointerMove={draw} onPointerUp={endDraw} onPointerLeave={endDraw} /></div>
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-1.5 text-xs font-black text-slate-900"><MapPin className="h-4 w-4 text-indigo-600" /> Stamp placement</h3><span className="text-[9px] text-slate-500">Page, X and Y are percentages of the PDF page</span></div>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Page</span><input type="number" min="1" max="10000" value={pageNo} onChange={(event) => setPageNo(event.target.value)} className={inputClass} /></label>
                  <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">X from left %</span><input type="number" min="0" max="100" value={positionX} onChange={(event) => setPositionX(event.target.value)} className={inputClass} /></label>
                  <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Y from bottom %</span><input type="number" min="0" max="100" value={positionY} onChange={(event) => setPositionY(event.target.value)} className={inputClass} /></label>
                  <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Width %</span><input type="number" min="8" max="50" value={widthPct} onChange={(event) => setWidthPct(event.target.value)} className={inputClass} /></label>
                </div>
                <div className="mt-2 relative h-24 overflow-hidden rounded-lg border border-dashed border-slate-300 bg-white">
                  <span className="absolute left-2 top-2 text-[9px] font-bold text-slate-300">Page {pageNo || 1}</span>
                  <div className="absolute rounded border-2 border-indigo-500 bg-indigo-200/70" style={{ left: `${Math.min(100, Math.max(0, Number(positionX) || 0))}%`, bottom: `${Math.min(100, Math.max(0, Number(positionY) || 0))}%`, width: `${Math.min(100, Math.max(1, Number(widthPct) || 24))}%`, height: '16%' }} />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[['Bottom right', 66, 8], ['Bottom centre', 38, 8], ['Top right', 66, 80], ['Top left', 8, 80], ['Centre', 38, 45]].map(([label, x, y]) => <button key={String(label)} type="button" onClick={() => { setPositionX(String(x)); setPositionY(String(y)); setWidthPct('24') }} className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[9px] font-bold text-slate-600 hover:border-indigo-200 hover:bg-indigo-50">{String(label)}</button>)}
                </div>
                <p className="mt-2 text-[9px] text-slate-500">Non-PDF sources receive a signature-evidence page. The signed copy is generated automatically after the final signer.</p>
              </div>
              <div className="mt-3 flex justify-end gap-2"><button type="button" onClick={() => { const canvas = canvasRef.current; const context = canvas?.getContext('2d'); if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height) }} className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600"><Trash2 className="mr-1 inline h-3.5 w-3.5" /> Clear</button><button type="button" onClick={() => void sign()} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white">Sign Document</button></div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
