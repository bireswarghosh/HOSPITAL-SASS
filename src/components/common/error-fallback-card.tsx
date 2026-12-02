'use client'

import { AlertTriangle, RotateCw } from 'lucide-react'

type ErrorFallbackCardProps = {
  /** Headline shown above the explanation. */
  title?: string
  /** Short explanation of what still works. */
  description?: string
  /** Technical message shown only while developing. */
  detail?: string
  /** Re-fetches / re-renders the failed area. */
  onRetry?: () => void
  /** Tighter padding for cards inside a page or the sidebar. */
  compact?: boolean
  /** `dark` matches the shell's sidebar and topbar surfaces. */
  variant?: 'light' | 'dark'
  className?: string
}

/**
 * Shared fallback UI for the route error boundaries (`error.tsx`) and the
 * component-level `SectionErrorBoundary`.
 *
 * Keeping one card means every contained failure looks the same and gives the
 * user the same recovery path (retry) without leaving the page.
 */
export default function ErrorFallbackCard({
  title = 'This section could not load',
  description = 'The rest of the page is still available. Try again or continue working elsewhere.',
  detail,
  onRetry,
  compact = false,
  variant = 'light',
  className = '',
}: ErrorFallbackCardProps) {
  const dark = variant === 'dark'

  return (
    <div
      role="alert"
      className={[
        'flex items-start gap-3 rounded-2xl border shadow-sm',
        compact ? 'px-3.5 py-3' : 'px-5 py-4',
        dark
          ? 'border-white/10 bg-white/[0.06] text-slate-200'
          : 'border-amber-200 bg-amber-50/80 text-slate-800',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span
        className={[
          'mt-0.5 flex shrink-0 items-center justify-center rounded-xl',
          compact ? 'h-8 w-8' : 'h-10 w-10',
          dark ? 'bg-amber-400/15 text-amber-300' : 'bg-amber-100 text-amber-600',
        ].join(' ')}
      >
        <AlertTriangle className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
      </span>

      <div className="min-w-0 flex-1">
        <p className={['font-semibold', compact ? 'text-[13px]' : 'text-sm'].join(' ')}>
          {title}
        </p>
        <p
          className={[
            'mt-1 leading-relaxed',
            compact ? 'text-[11px]' : 'text-[12px]',
            dark ? 'text-slate-400' : 'text-slate-600',
          ].join(' ')}
        >
          {description}
        </p>

        {detail ? (
          <pre
            className={[
              'mt-2 max-h-28 overflow-auto rounded-lg px-2.5 py-2 font-mono text-[11px] whitespace-pre-wrap break-words',
              dark ? 'bg-black/30 text-amber-200/80' : 'bg-white/70 text-amber-800',
            ].join(' ')}
          >
            {detail}
          </pre>
        ) : null}

        {onRetry ? (
          <button
            type="button"
            onClick={() => onRetry()}
            className={[
              'mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors',
              dark
                ? 'bg-white/10 text-white hover:bg-white/20'
                : 'bg-amber-600 text-white hover:bg-amber-700',
            ].join(' ')}
          >
            <RotateCw className="h-3.5 w-3.5" />
            Try again
          </button>
        ) : null}
      </div>
    </div>
  )
}
