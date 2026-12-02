'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import ErrorFallbackCard from '@/components/common/error-fallback-card'

/**
 * Root route boundary for screens outside the dashboard group (login, patient,
 * registration, saas-admin, public links). The root layout stays mounted, so a
 * single bad route cannot take the whole document down.
 */
export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  useEffect(() => {
    console.error('[app] route error:', error)
  }, [error])

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <div className="w-full max-w-xl">
        <ErrorFallbackCard
          title="This page could not load"
          description="The rest of the application is unaffected. Go back to the previous page, or retry."
          detail={process.env.NODE_ENV === 'production' ? undefined : error?.message}
          onRetry={retry}
        />
        <Link
          href="/"
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  )
}
