'use client'

/**
 * Shared header for the standalone print-report screens.
 *
 * Those pages are one form + one print action, so the header is the whole
 * visual identity: a dark gradient band with the report icon, a gradient
 * wordmark and a right-hand slot for a badge or extra action.
 */
import type { ReactNode } from 'react'

type Accent = 'indigo' | 'emerald' | 'amber' | 'rose' | 'cyan' | 'violet'

const ACCENTS: Record<Accent, { tile: string; text: string; orbA: string; orbB: string; line: string }> = {
  indigo: {
    tile: 'from-indigo-500 via-violet-500 to-fuchsia-400 shadow-indigo-500/40',
    text: 'from-indigo-300 via-violet-300 to-fuchsia-300',
    orbA: 'bg-indigo-600/35',
    orbB: 'bg-violet-500/25',
    line: 'via-indigo-400/70',
  },
  emerald: {
    tile: 'from-emerald-500 via-teal-500 to-cyan-400 shadow-emerald-500/40',
    text: 'from-emerald-300 via-teal-300 to-cyan-300',
    orbA: 'bg-emerald-600/35',
    orbB: 'bg-teal-500/25',
    line: 'via-emerald-400/70',
  },
  amber: {
    tile: 'from-amber-400 via-orange-500 to-rose-500 shadow-orange-500/40',
    text: 'from-amber-300 via-orange-300 to-rose-300',
    orbA: 'bg-orange-600/35',
    orbB: 'bg-amber-500/25',
    line: 'via-amber-400/70',
  },
  rose: {
    tile: 'from-rose-500 via-pink-500 to-fuchsia-500 shadow-rose-500/40',
    text: 'from-rose-300 via-pink-300 to-fuchsia-300',
    orbA: 'bg-rose-600/35',
    orbB: 'bg-pink-500/25',
    line: 'via-rose-400/70',
  },
  cyan: {
    tile: 'from-cyan-500 via-sky-500 to-blue-500 shadow-cyan-500/40',
    text: 'from-cyan-300 via-sky-300 to-blue-300',
    orbA: 'bg-cyan-600/35',
    orbB: 'bg-sky-500/25',
    line: 'via-cyan-400/70',
  },
  violet: {
    tile: 'from-violet-500 via-purple-500 to-fuchsia-400 shadow-violet-500/40',
    text: 'from-violet-300 via-purple-300 to-fuchsia-300',
    orbA: 'bg-violet-600/35',
    orbB: 'bg-fuchsia-500/25',
    line: 'via-violet-400/70',
  },
}

export function ReportHero({
  icon,
  title,
  highlight,
  subtitle,
  right,
  accent = 'indigo',
}: {
  icon: ReactNode
  title: string
  /** Word rendered with the gradient; keep it short. */
  highlight: string
  subtitle: string
  right?: ReactNode
  accent?: Accent
}) {
  const a = ACCENTS[accent]
  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#070a16] px-4 py-4 text-white shadow-lg shadow-slate-950/30 sm:px-5">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_85%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
        <div className={`orb right-[4%] top-[-120%] h-[13rem] w-[13rem] ${a.orbA}`} />
        <div className={`orb bottom-[-130%] left-[40%] h-[11rem] w-[11rem] ${a.orbB}`} style={{ animationDelay: '-3s' }} />
        <div className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${a.line} to-transparent`} />
      </div>

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md ${a.tile}`}>
            {icon}
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-black tracking-tight">
              {title}{' '}
              <span className={`bg-gradient-to-r ${a.text} bg-clip-text text-transparent`}>
                {highlight}
              </span>
            </h1>
            <p className="truncate text-[10.5px] font-semibold text-slate-300/80">{subtitle}</p>
          </div>
        </div>
        {right ? <div className="flex shrink-0 items-center gap-2">{right}</div> : null}
      </div>
    </div>
  )
}
