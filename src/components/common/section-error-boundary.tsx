'use client'

import { catchError, type ErrorInfo } from 'next/error'
import ErrorFallbackCard from './error-fallback-card'

type SectionErrorBoundaryProps = {
  /** Name of the block being protected, e.g. "OPD summary". */
  title?: string
  /** What remains usable when this block fails. */
  description?: string
  compact?: boolean
  variant?: 'light' | 'dark'
  className?: string
}

function describe(error: unknown): string | undefined {
  if (process.env.NODE_ENV === 'production') return undefined
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  return undefined
}

/**
 * Component-level error boundary built on Next.js 16's stable `catchError`.
 *
 * Unlike a route `error.tsx`, this can wrap any part of the tree. Use it around
 * one feature, panel, table or widget so a runtime failure only replaces that
 * block instead of unmounting the page (or the whole dashboard shell).
 */
function SectionErrorFallback(
  { title, description, compact, variant, className }: SectionErrorBoundaryProps,
  { error, retry }: ErrorInfo
) {
  return (
    <ErrorFallbackCard
      title={title ?? 'This section could not load'}
      description={
        description ?? 'The rest of the page is still available. Try again or continue working elsewhere.'
      }
      detail={describe(error)}
      onRetry={retry}
      compact={compact}
      variant={variant}
      className={className}
    />
  )
}

export default catchError(SectionErrorFallback)
