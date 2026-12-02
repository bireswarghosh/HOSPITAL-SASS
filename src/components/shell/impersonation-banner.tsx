'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'

/**
 * Banner shown across the hospital dashboard while the session came from
 * platform "Auto-login" (`session.impersonatedBy`). The exit calls
 * `POST /api/saas/impersonate/stop`, which swaps the hospital cookie back for
 * the operator's platform session — no password needed.
 */
export default function ImpersonationBanner({ userName }: { userName: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function exit() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/saas/impersonate/stop', { method: 'POST' })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) throw new Error(data?.message ?? 'Could not return to console')
      router.push('/saas-admin')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not return to console')
      setBusy(false)
    }
  }

  return (
    <div className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-violet-700 via-indigo-600 to-violet-700 px-4 py-2 text-white shadow-lg">
      <p className="flex min-w-0 items-center gap-2 text-xs font-semibold">
        <ShieldCheck size={15} className="shrink-0" aria-hidden />
        <span className="truncate">
          Platform support session — signed in as <span className="font-black">{userName}</span>. Actions here are audited.
        </span>
      </p>
      <div className="flex shrink-0 items-center gap-2">
        {error ? <span className="text-[11px] text-amber-200">{error}</span> : null}
        <button
          type="button"
          onClick={exit}
          disabled={busy}
          className="rounded-full bg-white px-4 py-1.5 text-[11px] font-black text-violet-800 shadow transition-all hover:bg-violet-50 active:scale-[0.97] disabled:opacity-60"
        >
          {busy ? 'Returning…' : '← Back to platform superadmin'}
        </button>
      </div>
    </div>
  )
}
