'use client'

import { useState } from 'react'
import { Check, Link2 } from 'lucide-react'

/**
 * Shareable public registration link card for `/saas-admin/hospitals`.
 * Copies `${origin}/hospital-registration` — the page needs no session.
 */
export default function RegistrationLinkCard({ pendingCount }: { pendingCount: number }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    const url = `${window.location.origin}/hospital-registration`
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = url
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 to-cyan-50 p-3.5 sm:flex-row sm:items-center">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-md">
        <Link2 className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-black text-slate-800">
          Public registration link
          {pendingCount > 0 ? (
            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-700">
              {pendingCount} awaiting review
            </span>
          ) : (
            <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-700">
              inbox zero
            </span>
          )}
        </p>
        <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
          /hospital-registration <span className="font-sans">· share with hospital owners, no sign-in needed</span>
        </p>
      </div>
      <button
        type="button"
        onClick={copy}
        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-500 px-3 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition-all hover:from-indigo-500 hover:to-cyan-400 active:scale-[0.97]"
      >
        {copied ? <Check size={14} aria-hidden /> : <Link2 size={14} aria-hidden />}
        {copied ? 'Copied!' : 'Copy link'}
      </button>
    </div>
  )
}
