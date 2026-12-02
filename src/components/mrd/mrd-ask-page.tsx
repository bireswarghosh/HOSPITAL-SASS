'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Bot, FileText, Loader2, Send, Sparkles, UserRound } from 'lucide-react'

type Source = { id: number; document_no: string; name: string; category: string | null; tags: string[]; files: string[]; created_at: string }
type Message = { role: 'user' | 'assistant'; text: string; sources?: Source[] }

const prompts = [
  'Which documents expire in the next 30 days?',
  'Show me records for patient registration 1001',
  'What consent documents are on legal hold?',
  'Find discharge summaries and latest versions',
]

export default function MrdAskPage() {
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const ask = async (text?: string) => {
    const value = (text ?? question).trim()
    if (!value || loading) return
    setQuestion('')
    setError('')
    setMessages((current) => [...current, { role: 'user', text: value }])
    setLoading(true)
    try {
      const response = await fetch('/api/mrd/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: value }) })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not answer')
      setMessages((current) => [...current, { role: 'assistant', text: json.data.answer, sources: json.data.sources }])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not answer')
      setMessages((current) => [...current, { role: 'assistant', text: 'I could not complete that request. Please try again.' }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-indigo-950 to-violet-950 p-4 text-white shadow-lg">
        <div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><Bot className="h-5 w-5" /></span><div><h1 className="text-lg font-black">Ask MRD Documents</h1><p className="text-xs text-slate-300">Grounded answers over this hospital&apos;s live document register, with source links.</p></div></div>
      </div>

      {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div> : null}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-[46vh] space-y-4 p-4">
          {!messages.length ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><Sparkles className="h-7 w-7" /></span>
              <h2 className="mt-3 text-sm font-black text-slate-900">Ask about records, patients, expiry or compliance</h2>
              <p className="mt-1 max-w-md text-xs text-slate-500">Answers are limited to metadata visible to your role. The assistant will not invent clinical contents that are not in the register.</p>
              <div className="mt-4 grid w-full max-w-2xl gap-2 sm:grid-cols-2">{prompts.map((prompt) => <button key={prompt} type="button" onClick={() => void ask(prompt)} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-[11px] font-semibold text-slate-700 hover:border-indigo-200 hover:bg-indigo-50">{prompt}</button>)}</div>
            </div>
          ) : messages.map((message, index) => (
            <div key={`${message.role}-${index}`} className={`flex gap-2 ${message.role === 'user' ? 'justify-end' : ''}`}>
              {message.role === 'assistant' ? <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white"><Bot className="h-4 w-4" /></span> : null}
              <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${message.role === 'user' ? 'bg-indigo-600 text-white' : 'bg-slate-50 text-slate-700 ring-1 ring-slate-100'}`}>
                <p className="whitespace-pre-wrap">{message.text}</p>
                {message.sources?.length ? (
                  <div className="mt-2 space-y-1 border-t border-slate-200/70 pt-2">
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Sources</p>
                    {message.sources.map((source) => <Link key={source.id} href={`/mrd/documents/${source.id}`} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2 py-1.5 text-[10px] font-bold text-indigo-700 ring-1 ring-slate-100 hover:bg-indigo-50"><span className="truncate">{source.name} · {source.document_no}</span><ArrowRight className="h-3 w-3 shrink-0" /></Link>)}
                  </div>
                ) : null}
              </div>
              {message.role === 'user' ? <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-600"><UserRound className="h-4 w-4" /></span> : null}
            </div>
          ))}
          {loading ? <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Searching the MRD register…</div> : null}
        </div>
        <form onSubmit={(event) => { event.preventDefault(); void ask() }} className="flex gap-2 border-t border-slate-100 p-3">
          <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about a patient, document number, category, expiry or legal hold…" className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
          <button type="submit" disabled={!question.trim() || loading} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-black text-white disabled:opacity-50"><Send className="h-4 w-4" /> Ask</button>
        </form>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 p-3 text-[10px] text-amber-800"><FileText className="mt-0.5 h-4 w-4 shrink-0" /><p>AI answers are advisory. Always open the source document before making a clinical, legal or retention decision. Provider-backed answers are used when configured; otherwise you get metadata matches only.</p></div>
    </div>
  )
}
