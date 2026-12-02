'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Gauge,
  List,
  ShieldCheck,
  Zap,
} from 'lucide-react'
import { Card, EmptyState, StatCard } from '@/components/saas-admin/ui'
import {
  BackLink,
  HealthBadge,
  IncidentStatusBadge,
  LevelBadge,
  MiniBars,
  SeverityBadge,
  fmt,
} from '@/components/saas-admin/monitoring'

type Point = { at: string; value: number; baseline?: number; threshold?: number }
type Incident = {
  id: number
  hospital_id: number | null
  severity: string
  category: string
  title: string
  status: string
  first_seen: string
  last_seen: string
  occurrence_count: number
}

type Latest = {
  db_status: string
  app_status: string
  api_status: string
  activity_level: string
  activity_count: number
  error_count: number
  error_rate: number
  activity_pct: number
  collected_at: string
  stale: boolean
}

type SharedDb = {
  db_status: string
  activity_level: string
  activity_count: number
  connection_count: number
  commitsPerMin: number
  activityPct: number
  activeQueries: number
  slowPatterns: number
  collected_at: string
  stale: boolean
}

type TimelinePoint = {
  db_status: string
  app_status: string
  api_status: string
  activity_level: string
  activity_count: number
  error_count: number
  collected_at: string
}

type Detail = {
  hospital: { hospital_id: number; hospital_name: string }
  latest: Latest | null
  database: SharedDb | null
  timeline: TimelinePoint[]
  actionBreakdown: { action: string; count: number }[]
  activityTrend: Point[]
  errorTrend: Point[]
  incidents: Incident[]
  openCount: number
}

function overallOf(latest: Latest | null): string {
  if (!latest) return 'unknown'
  const rank: Record<string, number> = { healthy: 0, normal: 0, low: 0, elevated: 1, warning: 1, high: 2, critical: 2 }
  const worst = [latest.db_status, latest.app_status].sort(
    (a, b) => (rank[b] ?? 0) - (rank[a] ?? 0)
  )[0]
  return worst === 'healthy' || worst === 'normal' ? 'healthy' : worst === 'warning' || worst === 'elevated' ? 'warning' : worst === 'critical' || worst === 'high' ? 'critical' : 'unknown'
}

/** Premium status tile with top accent bar + gradient icon chip. */
function StatusTile({
  label,
  icon,
  status,
  badge,
  sub,
  stale,
}: {
  label: string
  icon: ReactNode
  status: string
  badge: ReactNode
  sub: string
  stale?: boolean
}) {
  const chip =
    status === 'healthy' || status === 'normal' || status === 'low'
      ? 'linear-gradient(135deg,#10b981,#059669)'
      : status === 'warning' || status === 'elevated'
        ? 'linear-gradient(135deg,#f59e0b,#d97706)'
        : status === 'critical' || status === 'high'
          ? 'linear-gradient(135deg,#ef4444,#b91c1c)'
          : 'linear-gradient(135deg,#64748b,#475569)'
  const ring =
    status === 'healthy' || status === 'normal' || status === 'low'
      ? 'border-emerald-200 bg-emerald-50/70'
      : status === 'warning' || status === 'elevated'
        ? 'border-amber-200 bg-amber-50/70'
        : status === 'critical' || status === 'high'
          ? 'border-red-200 bg-red-50/70'
          : 'border-slate-200 bg-slate-50/70'
  const bar = chip.replace('135deg', '90deg')
  return (
    <div className={`relative overflow-hidden rounded-2xl border p-3 shadow-sm ${ring}`}>
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: bar }} aria-hidden />
      <div className="flex items-center gap-2.5">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-md"
          style={{ background: chip }}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-black tracking-wider text-slate-400 uppercase">{label}</div>
          <div className="mt-0.5 flex items-center gap-1.5">
            {badge}
            {stale ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-px text-[9px] font-black tracking-wide text-amber-700 uppercase">
                <Clock className="h-2.5 w-2.5" /> stale
              </span>
            ) : null}
          </div>
        </div>
      </div>
      <div className="mt-2 truncate text-[11px] font-semibold text-slate-500 tabular-nums">{sub}</div>
    </div>
  )
}

export default function MonitoringHospital({ hospitalId }: { hospitalId: number }) {
  const [data, setData] = useState<Detail | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let cancelled = false
    void fetch(`/api/saas-admin/monitoring/hospitals/${hospitalId}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json()
        if (res.status === 404) {
          setNotFound(true)
          return
        }
        if (!res.ok || !json.success) throw new Error(json.message ?? 'Load failed')
        if (!cancelled) setData(json.data as Detail)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Load failed')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [hospitalId])

  async function copyName() {
    if (!data) return
    try {
      await navigator.clipboard.writeText(data.hospital.hospital_name)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {}
  }

  if (notFound) {
    return (
      <div className="flex flex-col gap-2.5">
        <BackLink href="/saas-admin/monitoring" label="Back to monitoring" />
        <EmptyState message="Hospital not found in the registry." />
      </div>
    )
  }

  const overall = overallOf(data?.latest ?? null)
  const initial = ((data?.hospital.hospital_name.trim()[0] ?? 'H') as string).toUpperCase()
  const maxTimeline = Math.max(1, ...((data?.timeline ?? []).map((t) => t.activity_count)))

  return (
    <div className="flex flex-col gap-2.5">
      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div> : null}

      {data ? (
        <>
          {/* ------------------------------------------------ hero */}
          <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
              <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-cyan-600/50" />
              <div className="orb bottom-[-8rem] left-[24%] h-64 w-64 bg-violet-500/35" style={{ animationDelay: '-3s' }} />
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
            </div>
            <div className="relative flex min-w-0 flex-wrap items-center gap-4">
              <div
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-xl font-black shadow-lg shadow-cyan-500/40"
                style={{
                  background:
                    overall === 'healthy'
                      ? 'linear-gradient(135deg,#10b981,#047857)'
                      : overall === 'warning'
                        ? 'linear-gradient(135deg,#f59e0b,#b45309)'
                        : overall === 'critical'
                          ? 'linear-gradient(135deg,#ef4444,#b91c1c)'
                          : 'linear-gradient(135deg,#64748b,#475569)',
                }}
              >
                {initial}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-black tracking-[0.28em] text-cyan-300 uppercase">
                  Tenant #{data.hospital.hospital_id} · read-only detail
                </p>
                <h1 className="mt-1 truncate text-2xl font-black tracking-tight sm:text-[28px]">
                  {data.hospital.hospital_name}
                </h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-slate-300 tabular-nums">
                  <HealthBadge status={overall} />
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                    {data.openCount} open incidents
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-indigo-300" />
                    {data.latest ? `snapshot ${fmt(data.latest.collected_at)}` : 'no snapshot yet'}
                    {data.latest?.stale ? ' · last-known' : ''}
                  </span>
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Link
                  href="/saas-admin/monitoring"
                  className="group inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] py-1.5 pr-4 pl-2.5 text-[11px] font-black tracking-wide text-slate-200 uppercase backdrop-blur transition-all hover:border-cyan-300/50 hover:bg-white/[0.12] hover:text-white active:scale-[0.97]"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-r from-cyan-500 to-indigo-500 text-white shadow-md shadow-cyan-500/30 transition-transform group-hover:-translate-x-0.5">
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  Back to monitoring
                </Link>
                <button type="button" className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-black text-slate-900 shadow transition-all hover:bg-cyan-50 active:scale-[0.97]" onClick={() => void copyName()}>
                  <Copy className="h-3 w-3" aria-hidden />
                  {copied ? 'Copied' : 'Copy name'}
                </button>
              </div>
            </div>
          </div>

          {/* ------------------------------------------------ status tiles */}
          {data.latest ? (
            <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-4">
              <StatusTile
                label="Database (shared)"
                icon={<Database className="h-4 w-4" />}
                status={data.latest.db_status}
                badge={<HealthBadge status={data.latest.db_status} />}
                sub={data.database ? `${data.database.connection_count} connections · shared Postgres` : 'shared Postgres'}
                stale={data.latest.stale}
              />
              <StatusTile
                label="App layer"
                icon={<Zap className="h-4 w-4" />}
                status={data.latest.app_status}
                badge={<HealthBadge status={data.latest.app_status} />}
                sub={`${data.latest.activity_count} ops · ${data.latest.error_count} failed`}
                stale={data.latest.stale}
              />
              <StatusTile
                label="API"
                icon={<Activity className="h-4 w-4" />}
                status={data.latest.api_status}
                badge={<HealthBadge status={data.latest.api_status} />}
                sub="measured from the API error log"
                stale={data.latest.stale}
              />
              <StatusTile
                label="Activity"
                icon={<Gauge className="h-4 w-4" />}
                status={data.latest.activity_level}
                badge={<LevelBadge level={data.latest.activity_level} />}
                sub={`${data.latest.activity_pct >= 0 ? '+' : ''}${data.latest.activity_pct.toFixed(0)}% vs baseline`}
                stale={data.latest.stale}
              />
            </div>
          ) : (
            <EmptyState message="This hospital has no collected data yet — run a collection during active usage." />
          )}

          {/* ------------------------------------------------ KPI row */}
          {data.latest ? (
            <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-4">
              <StatCard
                label="Ops / window"
                value={data.latest.activity_count}
                hint={`${data.latest.activity_pct >= 0 ? '+' : ''}${data.latest.activity_pct.toFixed(0)}% vs baseline`}
                icon={<Activity className="h-5 w-5" />}
                gradient="linear-gradient(135deg,#06b6d4,#0e7490)"
              />
              <StatCard
                label="Failed ops"
                value={data.latest.error_count}
                hint={`${data.latest.error_rate.toFixed(1)}% error rate`}
                icon={<AlertTriangle className="h-5 w-5" />}
                gradient={
                  data.latest.error_count > 0
                    ? 'linear-gradient(135deg,#ef4444,#b91c1c)'
                    : 'linear-gradient(135deg,#64748b,#475569)'
                }
              />
              <StatCard
                label="DB connections"
                value={data.database?.connection_count ?? '—'}
                hint={data.database ? 'shared total · all tenants' : 'no DB snapshot'}
                icon={<Database className="h-5 w-5" />}
                gradient="linear-gradient(135deg,#8b5cf6,#6d28d9)"
              />
              <StatCard
                label="DB commit rate"
                value={data.database ? `${data.database.commitsPerMin.toFixed(1)}/min` : '—'}
                hint={
                  data.database
                    ? `${data.database.activityPct >= 0 ? '+' : ''}${data.database.activityPct.toFixed(0)}% vs baseline`
                    : 'no DB snapshot'
                }
                icon={<Gauge className="h-5 w-5" />}
                gradient="linear-gradient(135deg,#10b981,#047857)"
              />
            </div>
          ) : null}

          {/* ------------------------------------------------ shared DB + timeline */}
          <div className="grid shrink-0 grid-cols-1 gap-2.5 lg:grid-cols-3">
            <Card title="Shared database — affects this tenant" icon={<Database className="h-4 w-4" />} className="lg:col-span-2">
              {data.database ? (
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {[
                      { label: 'Connections', value: `${data.database.connection_count}`, sub: 'backends now' },
                      { label: 'Active queries', value: `${data.database.activeQueries}`, sub: 'running now' },
                      { label: 'Commit rate', value: `${data.database.commitsPerMin.toFixed(1)}/min`, sub: `${data.database.activityPct >= 0 ? '+' : ''}${data.database.activityPct.toFixed(0)}% baseline` },
                      { label: 'Slow patterns', value: `${data.database.slowPatterns}`, sub: 'last 24h' },
                    ].map((c) => (
                      <div key={c.label} className="rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50/70 px-3 py-2.5 shadow-sm">
                        <div className="text-[10px] font-black tracking-wider text-slate-400 uppercase">{c.label}</div>
                        <div className="mt-0.5 truncate text-xl font-black tracking-tight text-slate-800 tabular-nums">{c.value}</div>
                        <div className="truncate text-[11px] font-semibold text-slate-500 tabular-nums">{c.sub}</div>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    One shared Postgres serves every tenant — a connection surge, commit spike or slow query pattern
                    here affects this hospital directly even when its own activity looks calm. Snapshot{' '}
                    {fmt(data.database.collected_at)}
                    {data.database.stale ? ' (last-known)' : ''}.
                  </p>
                </div>
              ) : (
                <EmptyState message="No shared-database snapshot yet." />
              )}
            </Card>

            <Card title="Status timeline" badge={`${data.timeline.length}`} icon={<Clock className="h-4 w-4" />}>
              {data.timeline.length === 0 ? (
                <EmptyState message="No snapshots retained for this tenant yet." />
              ) : (
                <div>
                  <div className="flex h-24 items-end gap-1">
                    {[...data.timeline].reverse().map((t, i) => (
                      <div
                        key={i}
                        title={`${fmt(t.collected_at)} · app ${t.app_status} · ${t.activity_count} ops · ${t.error_count} errors`}
                        className={`flex-1 rounded-t-md ${t.app_status === 'critical' ? 'bg-red-500' : t.app_status === 'warning' ? 'bg-amber-400' : t.error_count > 0 ? 'bg-orange-400' : 'bg-emerald-500'}`}
                        style={{ height: `${Math.max(8, Math.round((t.activity_count / maxTimeline) * 100))}%` }}
                      />
                    ))}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-slate-400">
                    <span>{data.timeline.length > 0 ? fmt(data.timeline[data.timeline.length - 1].collected_at) : ''}</span>
                    <span>oldest → newest · bar = ops, colour = app status</span>
                  </div>
                </div>
              )}
            </Card>
          </div>

          {/* ------------------------------------------------ actions + trends */}
          <div className="grid shrink-0 grid-cols-1 gap-2.5 lg:grid-cols-3">
            <Card title="Top actions · last hour" icon={<List className="h-4 w-4" />}>
              {data.actionBreakdown.length === 0 ? (
                <EmptyState message="No recorded actions in the last hour — the tenant is quiet." />
              ) : (
                <div className="flex flex-col gap-2">
                  {(() => {
                    const max = Math.max(1, ...data.actionBreakdown.map((a) => a.count))
                    return data.actionBreakdown.map((a) => (
                      <div key={a.action} className="flex items-center gap-2.5">
                        <span className="w-32 truncate text-[11px] font-bold text-slate-600" title={a.action}>
                          {a.action}
                        </span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <span
                            className="block h-full rounded-full"
                            style={{
                              width: `${Math.round((a.count / max) * 100)}%`,
                              background: /fail|error/i.test(a.action)
                                ? 'linear-gradient(90deg,#ef4444,#f87171)'
                                : 'linear-gradient(90deg,#6366f1,#22d3ee)',
                            }}
                          />
                        </span>
                        <span className="w-10 text-right text-xs font-black text-slate-600 tabular-nums">{a.count}</span>
                      </div>
                    ))
                  })()}
                </div>
              )}
            </Card>
            <Card title="Activity per minute" icon={<Activity className="h-4 w-4" />}>
              <MiniBars
                series={data.activityTrend.map((p) => ({
                  label: fmt(p.at),
                  value: p.value,
                  max: p.baseline && p.baseline > 0 ? p.baseline * 1.5 : 0,
                }))}
              />
              <p className="mt-2 text-[10px] font-semibold text-slate-400">
                Bars above the amber band exceed the tenant activity spike threshold.
              </p>
            </Card>
            <Card title="Failed ops per window" icon={<AlertTriangle className="h-4 w-4" />}>
              <MiniBars
                series={data.errorTrend.map((p) => ({
                  label: fmt(p.at),
                  value: p.value,
                  max: p.threshold && p.threshold > 0 ? p.threshold : 0,
                }))}
              />
              <p className="mt-2 text-[10px] font-semibold text-slate-400">
                Red bars are failed actions (login_failed and similar) breaching the error-rate threshold.
              </p>
            </Card>
          </div>

          <Card
            title="Incident history"
            badge={`${data.incidents.length}`}
            icon={<AlertTriangle className="h-4 w-4" />}
          >
            {data.incidents.length === 0 ? (
              <EmptyState message="No incidents recorded for this tenant." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] font-black tracking-wider text-slate-400 uppercase">
                      <th className="px-2 py-2">Severity</th>
                      <th className="px-2 py-2">Finding</th>
                      <th className="px-2 py-2">Status</th>
                      <th className="px-2 py-2 text-right">Occurrences</th>
                      <th className="px-2 py-2 text-right">Last seen</th>
                      <th className="px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="text-slate-700">
                    {data.incidents.map((i) => (
                      <tr key={i.id} className="border-b border-slate-100 transition-colors last:border-0 hover:bg-indigo-50/40">
                        <td className="px-2 py-2.5"><SeverityBadge severity={i.severity} /></td>
                        <td className="px-2 py-2.5">
                          <Link href={`/saas-admin/monitoring/incidents/${i.id}`} className="font-bold text-slate-800 hover:text-indigo-600">
                            {i.title}
                          </Link>
                        </td>
                        <td className="px-2 py-2.5"><IncidentStatusBadge status={i.status} /></td>
                        <td className="px-2 py-2.5 text-right font-bold tabular-nums">{i.occurrence_count}</td>
                        <td className="px-2 py-2.5 text-right tabular-nums text-slate-500">{fmt(i.last_seen)}</td>
                        <td className="px-2 py-2.5 text-right">
                          <Link
                            href={`/saas-admin/monitoring/incidents/${i.id}`}
                            className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600"
                          >
                            Open <ChevronRight className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : loading ? null : (
        <EmptyState message="No data." />
      )}
    </div>
  )
}
