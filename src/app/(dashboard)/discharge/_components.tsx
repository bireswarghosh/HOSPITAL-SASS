'use client'

/**
 * Shared presentational bits for the discharge screens, so the list, detail,
 * advice, MRD and print pages read as one feature.
 *
 * The colour language matches the BedTransfer register: a dark amber hero,
 * gradient actions, coloured status pills, and a 3px status rail on table rows.
 */

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check } from 'lucide-react'
import { DISCHARGE_TYPES, dischargeTypeLabel } from '@/lib/discharge'

export const filterLabel =
  'mb-1.5 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-400'

export const inputCls =
  'h-10 w-full rounded-2xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm outline-none transition-all placeholder:font-medium placeholder:text-slate-300 focus:border-amber-400 focus:ring-4 focus:ring-amber-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-80'

/** Dark hero shared by every discharge page. */
export function DischargeHero({
  eyebrow,
  title,
  subtitle,
  icon,
  children,
}: {
  eyebrow: string
  title: string
  subtitle?: ReactNode
  icon: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="relative overflow-hidden rounded-3xl bg-[#0d0803] px-5 py-4 text-white shadow-[0_18px_50px_-24px_rgba(120,53,15,0.7)]">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.4)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.4)_1px,transparent_1px)] [background-size:30px_30px] [mask-image:radial-gradient(ellipse_80%_120%_at_20%_0%,#000_35%,transparent_100%)]" />
        <div className="orb left-[6%] top-[-120%] h-[12rem] w-[12rem] bg-amber-500/25" />
        <div className="orb right-[8%] top-[-80%] h-[10rem] w-[10rem] bg-orange-600/20" />
      </div>
      <div className="relative flex flex-wrap items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-amber-500/40">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300/80">
            {eyebrow}
          </p>
          <h1 className="truncate text-lg font-black tracking-tight">{title}</h1>
          {subtitle ? <div className="mt-0.5 text-[11px] font-semibold text-amber-100/75">{subtitle}</div> : null}
        </div>
        {children}
      </div>
    </header>
  )
}

/** Wizard nav across the discharge flow (legacy DischargeNav): List → Detail → Edit → Advice → MRD. */
export function DischargeSteps({
  disCerId,
  active,
}: {
  disCerId?: string
  active: 'list' | 'detail' | 'edit' | 'advice' | 'mrd'
}) {
  const router = useRouter()
  const enc = disCerId ? encodeURIComponent(disCerId) : ''
  const order = ['list', 'detail', 'edit', 'advice', 'mrd'] as const
  const steps = [
    { key: 'list', label: 'List', href: '/discharge' },
    { key: 'detail', label: 'Detail', href: enc ? `/discharge/${enc}` : '' },
    { key: 'edit', label: 'Edit', href: enc ? `/discharge/${enc}/edit` : '' },
    { key: 'advice', label: 'Advice', href: enc ? `/discharge/${enc}/advice` : '' },
    { key: 'mrd', label: 'MRD', href: enc ? `/discharge/${enc}/mrd` : '' },
  ] as const
  const ai = order.indexOf(active)
  return (
    <div className="flex shrink-0 items-center gap-2 rounded-3xl border border-white bg-white px-4 py-2.5 shadow-[0_18px_50px_-32px_rgba(15,23,42,0.35)]">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-y-2">
        {steps.map((s, i) => {
          const done = i < ai
          const current = i === ai
          const pill = done
            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
            : current
              ? 'border-indigo-900 bg-gradient-to-br from-indigo-900 to-indigo-700 text-white shadow-md shadow-indigo-900/30'
              : 'border-slate-200 bg-slate-50 text-slate-400'
          const badge = done
            ? 'bg-emerald-500 text-white'
            : current
              ? 'bg-white text-indigo-900'
              : 'bg-slate-200 text-slate-400'
          const inner = (
            <>
              <span
                className={`flex h-[22px] w-[22px] items-center justify-center rounded-full text-[11px] font-black ${badge}`}
              >
                {done ? <Check className="h-3 w-3" strokeWidth={3.5} /> : i + 1}
              </span>
              {s.label}
            </>
          )
          const cls = `flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3 py-1 text-[11px] font-black transition-all ${pill}`
          return (
            <span key={s.key} className="flex items-center">
              {s.href ? (
                <Link href={s.href} aria-current={current ? 'page' : undefined} className={cls}>
                  {inner}
                </Link>
              ) : (
                <span className={`${cls} cursor-default opacity-70`}>{inner}</span>
              )}
              {i < steps.length - 1 ? (
                <span className={`h-0.5 w-6 sm:w-10 ${i < ai ? 'bg-emerald-500' : 'bg-slate-200'}`} />
              ) : null}
            </span>
          )
        })}
      </div>
      <button
        type="button"
        onClick={() => router.back()}
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-rose-200 bg-white px-3.5 text-[11px] font-black text-rose-600 transition-all hover:bg-rose-50"
      >
        ← Back
      </button>
    </div>
  )
}

/** Filter state persisted in localStorage until the user presses Reset. */
export function useStoredFilter<T>(key: string, isValid: (raw: unknown) => T | null, fallback: T) {
  const [value, setValue] = useState<T>(fallback)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(key)
        if (raw) {
          const parsed = isValid(JSON.parse(raw))
          if (parsed !== null) setValue(parsed)
        }
      } catch {
        // Unreadable or malformed: the fallback is a safe default anyway.
      }
      setReady(true)
    }, 0)
    return () => clearTimeout(t)
  }, [key, isValid])

  useEffect(() => {
    if (!ready) return
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Storage blocked: the filter still works for this visit.
    }
  }, [key, value, ready])

  const reset = () => {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // Nothing to do; the on-screen state still resets.
    }
    setValue(fallback)
  }

  return { value, setValue, ready, reset }
}

const TONE_CLASS: Record<string, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200',
  rose: 'bg-rose-50 text-rose-700 ring-rose-200',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  slate: 'bg-slate-100 text-slate-500 ring-slate-200',
}

const TONE_BAR: Record<string, string> = {
  emerald: 'border-emerald-400',
  amber: 'border-amber-400',
  rose: 'border-rose-400',
  sky: 'border-sky-400',
  violet: 'border-violet-400',
  slate: 'border-slate-300',
}

function toneOf(value: unknown): string {
  const t = DISCHARGE_TYPES.find((d) => d.value === Number(value))
  return t ? t.tone : 'slate'
}

/** Coloured pill for a discharge outcome. */
export function DischargeTypeBadge({ value, className = '' }: { value: unknown; className?: string }) {
  const tone = toneOf(value)
  return (
    <span
      title={`DiscType = ${value ?? ''}`}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black ring-1 ${TONE_CLASS[tone]} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full bg-current opacity-70`} />
      {dischargeTypeLabel(value) || 'Unspecified'}
    </span>
  )
}

/** The 3px left rail that encodes the outcome on a table row. */
export function typeRail(value: unknown): string {
  return `border-l-[3px] ${TONE_BAR[toneOf(value)]}`
}

export function AgeText({ age, ageType }: { age?: unknown; ageType?: unknown }) {
  const n = age === null || age === undefined || age === '' ? null : Number(age)
  if (n === null || !Number.isFinite(n)) return <span className="text-slate-300">-</span>
  const unit = String(ageType ?? '').trim().toUpperCase()
  return (
    <span>
      {n}
      {unit && unit !== '-' ? ` ${unit === 'Y' ? 'yrs' : unit === 'M' ? 'mo' : unit === 'D' ? 'd' : unit}` : ''}
    </span>
  )
}

export function SexText({ sex }: { sex?: unknown }) {
  const s = String(sex ?? '').trim()
  if (!s) return <span className="text-slate-300">-</span>
  return <span>{s.toUpperCase() === 'M' ? 'Male' : s.toUpperCase() === 'F' ? 'Female' : s}</span>
}

/** Stable per-patient avatar tone, so a person keeps one colour. */
const TONES = [
  'from-amber-400 to-orange-500',
  'from-rose-400 to-pink-500',
  'from-violet-400 to-purple-500',
  'from-sky-400 to-blue-500',
  'from-emerald-400 to-teal-500',
  'from-indigo-400 to-violet-500',
  'from-fuchsia-400 to-pink-500',
  'from-teal-400 to-cyan-500',
]

export function toneFor(id: string): string {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return TONES[Math.abs(h) % TONES.length]
}

export function initialsOf(name: unknown): string {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return '?'
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase()
}

export function fmtDate(value: unknown): string {
  if (!value) return '-'
  const s = String(value)
  const d = s.slice(0, 10).split('-')
  if (d.length === 3) return `${d[2]}-${d[1]}-${d[0]}`
  return s
}

/** New numbered line on Enter, which is how the advice editor is used. */
export function NumberedTextArea({
  value,
  onChange,
  readOnly,
  placeholder,
  rows = 4,
  numbered = true,
}: {
  value: string
  onChange: (v: string) => void
  readOnly?: boolean
  placeholder?: string
  rows?: number
  numbered?: boolean
}) {
  if (readOnly) {
    const lines = value.split('\n').map((l) => l.trim()).filter(Boolean)
    if (lines.length === 0) return <p className="text-[11px] font-medium text-slate-300">Not recorded</p>
    return (
      <ol className="space-y-1">
        {lines.map((l, i) => (
          <li key={i} className="flex gap-2 text-[11px] font-semibold leading-relaxed text-slate-700">
            <span className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[9px] font-black text-slate-500">
              {i + 1}
            </span>
            <span className="whitespace-pre-wrap break-words">{stripNumber(l)}</span>
          </li>
        ))}
      </ol>
    )
  }

  return (
    <textarea
      value={value}
      rows={rows}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (!numbered || e.key !== 'Enter' || e.shiftKey) return
        e.preventDefault()
        const el = e.currentTarget
        const start = el.selectionStart
        const before = el.value.slice(0, start)
        const after = el.value.slice(el.selectionEnd)
        // Continue the numbering the editor already shows.
        const prevLine = before.split('\n').pop() ?? ''
        const m = prevLine.match(/^\s*(\d+)\.\s*/)
        const next = m ? `${Number(m[1]) + 1}. ` : ''
        const caret = start + next.length
        onChange(`${before}\n${next}${after}`)
        requestAnimationFrame(() => el.setSelectionRange(caret, caret))
      }}
      className="w-full resize-y rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-[11px] font-semibold leading-relaxed text-slate-700 outline-none transition-all placeholder:font-medium placeholder:text-slate-300 focus:border-amber-400 focus:ring-4 focus:ring-amber-100"
    />
  )
}

function stripNumber(line: string): string {
  return line.replace(/^\s*\d+\.\s*/, '')
}

/** Card wrapper with a coloured header, used by the advice page. */
export function SectionCard({
  title,
  icon,
  tone = 'amber',
  children,
  note,
}: {
  title: string
  icon?: ReactNode
  tone?: 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' | 'slate'
  icon2?: ReactNode
  children: ReactNode
  note?: ReactNode
}) {
  const header: Record<string, string> = {
    emerald: 'from-emerald-500 to-teal-600',
    amber: 'from-amber-500 to-orange-600',
    rose: 'from-rose-500 to-pink-600',
    sky: 'from-sky-500 to-blue-600',
    violet: 'from-violet-500 to-purple-600',
    slate: 'from-slate-500 to-slate-600',
  }
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-[0_10px_30px_-22px_rgba(15,23,42,0.35)]">
      <div className={`flex items-center gap-2 bg-gradient-to-r ${header[tone]} px-3.5 py-2 text-white`}>
        {icon}
        <h3 className="text-[11px] font-black uppercase tracking-[0.08em]">{title}</h3>
        {note ? <span className="ml-auto text-[10px] font-bold text-white/80">{note}</span> : null}
      </div>
      <div className="p-3">{children}</div>
    </section>
  )
}

/** Renders a free-text block that legacy stored in a single-letter column. */
export function TextBlock({ value }: { value: unknown }) {
  const s = String(value ?? '').trim()
  if (!s) return <p className="text-[11px] font-medium text-slate-300">Not recorded</p>
  return <p className="whitespace-pre-wrap break-words text-[11px] font-semibold leading-relaxed text-slate-700">{s}</p>
}

/** Alias kept so pages can import from one place. */
export const card = SectionCard
