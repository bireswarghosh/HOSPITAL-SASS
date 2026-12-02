'use client'

import Link from 'next/link'

/**
 * Shared bits for the Monitoring & Diagnosis screens. Badges and tone maps
 * follow the same language as the console (`components/saas-admin/ui`): light
 * bordered pills, tabular numbers, and the `Card`/`StatCard` shells.
 */

export const HEALTH_TONE: Record<string, string> = {
  healthy: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  warning: 'bg-amber-50 text-amber-700 border-amber-300',
  critical: 'bg-red-50 text-red-700 border-red-300',
  unknown: 'bg-slate-100 text-slate-600 border-slate-300',
}

export const ACTIVITY_TONE: Record<string, string> = {
  low: 'bg-sky-50 text-sky-700 border-sky-300',
  normal: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  elevated: 'bg-amber-50 text-amber-700 border-amber-300',
  high: 'bg-red-50 text-red-700 border-red-300',
  unknown: 'bg-slate-100 text-slate-600 border-slate-300',
}

export const SEVERITY_TONE: Record<string, string> = {
  info: 'bg-sky-50 text-sky-700 border-sky-300',
  low: 'bg-slate-100 text-slate-700 border-slate-300',
  medium: 'bg-amber-50 text-amber-700 border-amber-300',
  high: 'bg-orange-50 text-orange-700 border-orange-300',
  critical: 'bg-red-50 text-red-700 border-red-300',
}

export const INCIDENT_STATUS_TONE: Record<string, string> = {
  new: 'bg-red-50 text-red-700 border-red-300',
  investigating: 'bg-amber-50 text-amber-700 border-amber-300',
  acknowledged: 'bg-sky-50 text-sky-700 border-sky-300',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  ignored: 'bg-slate-100 text-slate-600 border-slate-300',
}

export const EXEC_TONE: Record<string, string> = {
  running: 'bg-sky-50 text-sky-700 border-sky-300',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  partial: 'bg-amber-50 text-amber-700 border-amber-300',
  failed: 'bg-red-50 text-red-700 border-red-300',
  skipped: 'bg-slate-100 text-slate-600 border-slate-300',
  never: 'bg-slate-100 text-slate-500 border-slate-200',
}

function Badge({ text, tone }: { text: string; tone: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${tone}`}>
      {text}
    </span>
  )
}

export function HealthBadge({ status }: { status: string }) {
  return <Badge text={status} tone={HEALTH_TONE[status] ?? HEALTH_TONE.unknown} />
}

export function LevelBadge({ level }: { level: string }) {
  return <Badge text={level} tone={ACTIVITY_TONE[level] ?? ACTIVITY_TONE.unknown} />
}

export function SeverityBadge({ severity }: { severity: string }) {
  return <Badge text={severity} tone={SEVERITY_TONE[severity] ?? SEVERITY_TONE.low} />
}

export function IncidentStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    new: 'New',
    investigating: 'Investigating',
    acknowledged: 'Acknowledged',
    resolved: 'Resolved',
    ignored: 'Ignored',
  }
  return <Badge text={map[status] ?? status} tone={INCIDENT_STATUS_TONE[status] ?? INCIDENT_STATUS_TONE.ignored} />
}

export function ExecBadge({ result }: { result: string }) {
  return <Badge text={result === 'never' ? 'never collected' : result} tone={EXEC_TONE[result] ?? EXEC_TONE.never} />
}

/** Short human date, e.g. "28 Sep, 20:11". */
export function fmt(iso: string | Date | null | undefined): string {
  if (!iso) return '—'
  const d = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function fmtDate(iso: string | Date | null | undefined): string {
  if (!iso) return '—'
  const d = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Simple trailing-window of bars; width scaled by current value out of max. */
export function MiniBars({ series }: { series: { label: string; value: number; max?: number }[] }) {
  const cap = Math.max(1, ...series.map((s) => s.max ?? s.value))
  return (
    <div className="flex h-14 items-end gap-1">
      {series.length === 0 ? (
        <span className="text-[11px] font-semibold italic text-slate-400">no data yet</span>
      ) : (
        series.map((s, i) => {
          const h = Math.max(3, Math.round((s.value / cap) * 56))
          const tone =
            s.value > (s.max ?? 0) ? 'bg-gradient-to-t from-red-400 to-orange-300' : 'bg-gradient-to-t from-indigo-500 to-cyan-400'
          return (
            <div key={i} className="group relative flex h-full flex-1 items-end" title={`${s.label}: ${s.value}`}>
              <div className={`w-full rounded-sm ${tone}`} style={{ height: `${h}px` }} />
            </div>
          )
        })
      )}
    </div>
  )
}

/** Back-link used by every detail page. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="text-xs font-bold text-slate-500 transition-colors hover:text-indigo-600">
      ← {label}
    </Link>
  )
}

export const SECTION_NOTE =
  'AI recommendation — manual action required. No changes were made by the monitoring system; every observation is read-only.'