'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, FileText, Loader2, Mail, ShieldCheck } from 'lucide-react'

export default function MrdPortalLoginPage() {
  const [email, setEmail] = useState('')
  const [slug, setSlug] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [devUrl, setDevUrl] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setLoading(true)
    setError('')
    setMessage('')
    setDevUrl('')
    try {
      const response = await fetch('/api/mrd/portal/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, hospital_slug: slug }) })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Could not send portal link')
      setMessage(json.message)
      if (json.data?.dev_url) setDevUrl(json.data.dev_url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send portal link')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-white/10 bg-white shadow-2xl">
        <div className="bg-gradient-to-br from-indigo-600 via-violet-600 to-slate-950 p-6 text-white">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20"><FileText className="h-5 w-5" /></span>
          <h1 className="mt-3 text-xl font-black">Patient Document Portal</h1>
          <p className="mt-1 text-xs text-indigo-100">Open your MRD document requests, upload requested files and track their status.</p>
        </div>
        <form onSubmit={(event) => void submit(event)} className="space-y-3 p-6">
          <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Email used on your request</span><input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" placeholder="you@example.com" /></label>
          <label className="block"><span className="mb-1 block text-[9px] font-black uppercase tracking-widest text-slate-500">Hospital slug (only if needed)</span><input value={slug} onChange={(event) => setSlug(event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" placeholder="lords-health-care" /></label>
          {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div> : null}
          {message ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">{message}</div> : null}
          {devUrl ? <a href={devUrl} className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-[10px] font-bold text-indigo-700"><span className="truncate">Development portal link</span><ArrowRight className="h-4 w-4 shrink-0" /></a> : null}
          <button type="submit" disabled={loading || !email.trim()} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-xs font-black text-white disabled:opacity-50">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Email me a portal link</button>
          <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-500"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" /> The link is single-use, expires in 24 hours and only shows requests matching your email.</p>
          <p className="text-center text-[10px] text-slate-400"><Link href="/" className="font-bold text-indigo-600">Back to hospital site</Link></p>
        </form>
      </div>
    </div>
  )
}
