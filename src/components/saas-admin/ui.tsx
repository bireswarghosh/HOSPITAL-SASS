import Link from 'next/link'
import type { ReactNode } from 'react'

/**
 * Shared bits for the platform console screens, styled to match the hospital
 * dashboard's design language: white cards with gradient icon tiles and blur
 * orbs, dark gradient section headers, indigo→cyan primary actions, light crisp
 * tables.
 */

export const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 ' +
  'placeholder:text-slate-400 transition-colors ' +
  'focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100'

export const labelClass = 'block text-[11px] font-medium uppercase tracking-wide text-slate-500'

export const buttonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-500 ' +
  'px-3 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/20 transition-all ' +
  'hover:from-indigo-500 hover:to-cyan-400 active:scale-[0.97] ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

export const ghostButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 ' +
  'text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

export const dangerButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2 ' +
  'text-xs font-medium text-red-700 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60'

export const headerButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-3 py-1.5 ' +
  'text-[11px] font-black text-slate-900 shadow transition-all hover:bg-cyan-50 active:scale-[0.97] ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

const STATUS_TONE: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  pending: 'bg-amber-50 text-amber-700 border-amber-300',
  suspended: 'bg-red-50 text-red-700 border-red-300',
  trial: 'bg-sky-50 text-sky-700 border-sky-300',
  completed: 'bg-indigo-50 text-indigo-700 border-indigo-300',
  canceled: 'bg-slate-100 text-slate-600 border-slate-300',
  expired: 'bg-slate-100 text-slate-600 border-slate-300',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  disabled: 'bg-slate-100 text-slate-600 border-slate-300',
}

export function StatusBadge({ status }: { status: string }) {
  const cls = STATUS_TONE[status] ?? 'bg-slate-100 text-slate-600 border-slate-300'
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium lowercase ${cls}`}
    >
      {status}
    </span>
  )
}

export function PageHeader({
  title,
  subtitle,
  icon,
  gradient = 'linear-gradient(135deg,#6366f1,#06b6d4)',
  actions,
}: {
  title: string
  subtitle?: ReactNode
  icon?: ReactNode
  gradient?: string
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        {icon && (
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-md"
            style={{ background: gradient }}
          >
            {icon}
          </div>
        )}
        <div>
          <h1 className="text-xl font-black tracking-tight text-slate-900">{title}</h1>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex items-center gap-3">{actions}</div> : null}
    </div>
  )
}

/**
 * KPI card identical to the hospital dashboard's `CompactStat`: white card,
 * coloured blur orb, gradient icon tile, bold tabular number.
 */
export function StatCard({
  label,
  value,
  hint,
  icon,
  gradient = 'linear-gradient(135deg,#6366f1,#06b6d4)',
  href,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon: ReactNode
  gradient?: string
  href?: string
}) {
  const body = (
    <>
      <div
        className="absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-20 blur-2xl"
        style={{ background: gradient }}
        aria-hidden
      />
      <div className="relative flex items-start gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-md"
          style={{ background: gradient }}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            {label}
          </div>
          <div className="truncate text-2xl font-black tracking-tight text-slate-800">{value}</div>
          {hint ? <div className="truncate text-[10px] font-semibold text-slate-400">{hint}</div> : null}
        </div>
      </div>
    </>
  )

  const cls =
    'relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md'

  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/**
 * Card shell with the hospital dashboard's dark gradient header — used to frame
 * tables and detail sections.
 */
export function Card({
  title,
  badge,
  icon,
  actions,
  children,
  className = '',
}: {
  title: string
  badge?: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-slate-800 to-slate-700 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {icon && <span className="h-7 w-7 shrink-0 rounded-lg bg-white/20 p-1.5 text-white">{icon}</span>}
          <h3 className="truncate text-[11px] font-black tracking-wider text-white uppercase">{title}</h3>
          {badge && (
            <span className="shrink-0 rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-black text-white">
              {badge}
            </span>
          )}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      <div className="min-h-0 flex-1 p-4">{children}</div>
    </section>
  )
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
      <p className="text-xs font-semibold text-slate-500">{message}</p>
    </div>
  )
}