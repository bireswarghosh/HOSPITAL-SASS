'use client'

import { useEffect } from 'react'
import ErrorFallbackCard from '@/components/common/error-fallback-card'

/**
 * Boundary for every route inside the dashboard group.
 *
 * It sits below `(dashboard)/layout.tsx`, so the sidebar, topbar and session
 * chrome stay mounted; only the content area of the failing page is replaced.
 * That keeps navigation working while one feature is broken.
 */
export default function DashboardError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  useEffect(() => {
    console.error('[dashboard] route error:', error)
  }, [error])

  return (
    <div className="flex min-h-[55vh] items-center justify-center p-2">
      <div className="w-full max-w-xl">
        <ErrorFallbackCard
          title="This page could not load"
          description="The problem is limited to this page. Use the sidebar or any other module — they keep working. You can also retry this page."
          detail={process.env.NODE_ENV === 'production' ? undefined : error?.message}
          onRetry={retry}
        />
      </div>
    </div>
  )
}
