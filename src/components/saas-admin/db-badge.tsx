'use client'

import { useEffect, useState } from 'react'
import { Database } from 'lucide-react'

type DbStatus = {
  type: string
  host: string
  database: string
  tables: number
}

/**
 * Platform-only connection diagnostic.
 *
 * Lives in the portal, not the hospital dashboard. `/api/db-status` is gated on
 * a platform session (`session.scope === 'superadmin'`), and the hospital
 * `Shell` renders a hospital session, which can never carry that scope: signing
 * in through `/api/auth/*` mints `SESSION_SCOPE_HOSPITAL`, and only
 * `/api/saas/auth/*` mints the superadmin scope. The badge used to live in
 * `Shell`, where it answered 401 for every viewer and showed a permanent red
 * "DB: error" for a database that was working fine.
 */
export default function DbBadge() {
  const [db, setDb] = useState<DbStatus | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let cancelled = false
    fetch('/api/db-status')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j) => {
        if (cancelled) return
        if (j?.success) setDb(j.data)
        else setErr(j?.message || 'DB error')
      })
      .catch((e: unknown) => {
        if (!cancelled) setErr(e instanceof Error ? e.message : 'fetch failed')
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (err)
    return (
      <span
        title={err}
        className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2 py-0.5 text-xs font-semibold text-red-300 ring-1 ring-red-500/30"
      >
        DB: error
      </span>
    )

  if (!db)
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2 py-0.5 text-xs text-slate-400 ring-1 ring-white/10">
        <Database className="h-3 w-3" aria-hidden /> DB…
      </span>
    )

  return (
    <span
      title={`${db.type} • ${db.host} • ${db.database} • ${db.tables} tables`}
      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/20"
    >
      <Database className="h-3 w-3" aria-hidden />
      {db.database}
      <span className="hidden text-emerald-200/70 sm:inline">
        • {db.type} {db.host}
      </span>
      <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] leading-none">
        {db.tables} tables
      </span>
    </span>
  )
}
