'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  ChevronRight,
  Clock,
  Database,
  Gauge,
  HeartPulse,
  Radar,
  RefreshCw,
  ServerCog,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { Card, EmptyState, StatCard, headerButtonClass } from '@/components/saas-admin/ui'
import {
  SECTION_NOTE,
  ExecBadge,
  HealthBadge,
  IncidentStatusBadge,
  LevelBadge,
  SeverityBadge,
  fmt,
} from '@/components/saas-admin/monitoring'
import MonitoringHealth from './monitoring-health'

type DashboardData = {
  collectedAt: string | null
  database: {
    db_status: string
    app_status: string
    api_status: string
    activity_level: string
    activity_count: number
    error_count: number
    connection_count: number
    commitsPerMin: number
    activityPct: number
    stale: boolean
  } | null
  hospitals: {
    hospital_id: number
    hospital_name: string
    latest: {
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
    } | null
    open_incidents: number
  }[]
  incidents: {
    totalOpen: number
    bySeverity: { severity: string; count: number }[]
    recent: {
      id: number
      hospital_id: number | null
      hospital_name: string | null
      severity: string
      category: string
      title: string
      status: string
      ai_confidence: string | null
      first_seen: string
      last_seen: string
      occurrence_count: number
    }[]
  }
  apiErrors: {
    fingerprint: string
    method: string
    path: string
    status: number
    count: number
    lastSeen: string
    sample: string
  }[]
  system: {
    lastResult: string
    lastRun: string | null
    lastDurationMs: number | null
    latestDetails: string | null
    runs24h: number
    health: {
      lastCycle: { result: string; at: string | null; durationMs: number | null; trigger: string | null } | null
      lastSuccessful: { result: string; at: string | null; durationMs: number | null } | null
      checks24h: { success: number; failed: number; total: number }
      monitoringLatency: { avg24hMs: number | null; lastMs: number | null }
      aiAnalysis: { calls24h: number; failed24h: number; callsAll: number; failedAll: number }
      monitoringRows: { table: string; rows: number }[]
      monitoringRowsTotal: number
      queueBacklog: number
      scheduler: 'cron' | 'manual' | 'never'
      schedulerNote: string
    }
  }
}

async function load(): Promise<DashboardData> {
  const res = await fetch('/api/saas-admin/monitoring/dashboard', { cache: 'no-store' })
  const json = await res.json()
  if (!res.ok || !json.success) throw new Error(json.message ?? 'Dashboard load failed')
  return json.data as DashboardData
}

/** Status → gradient icon tile + soft surface, shared by the DB tiles and rows. */
const HEALTH_SURFACE: Record<string, { chip: string; ring: string; bar: string }> = {
  healthy: {
    chip: 'linear-gradient(135deg,#10b981,#059669)',
    ring: 'border-emerald-200 bg-emerald-50/70',
    bar: 'linear-gradient(90deg,#10b981,#34d399)',
  },
  warning: {
    chip: 'linear-gradient(135deg,#f59e0b,#d97706)',
    ring: 'border-amber-200 bg-amber-50/70',
    bar: 'linear-gradient(90deg,#f59e0b,#fbbf24)',
  },
  critical: {
    chip: 'linear-gradient(135deg,#ef4444,#b91c1c)',
    ring: 'border-red-200 bg-red-50/70',
    bar: 'linear-gradient(90deg,#ef4444,#f87171)',
  },
  unknown: {
    chip: 'linear-gradient(135deg,#64748b,#475569)',
    ring: 'border-slate-200 bg-slate-50/70',
    bar: 'linear-gradient(90deg,#64748b,#94a3b8)',
  },
}

const SEVERITY_BAR: Record<string, string> = {
  critical: 'linear-gradient(90deg,#dc2626,#f87171)',
  high: 'linear-gradient(90deg,#ea580c,#fb923c)',
  medium: 'linear-gradient(90deg,#d97706,#fbbf24)',
  low: 'linear-gradient(90deg,#475569,#94a3b8)',
  info: 'linear-gradient(90deg,#0284c7,#38bdf8)',
}

function healthOf(status: string | undefined): { chip: string; ring: string; bar: string } {
  return HEALTH_SURFACE[status ?? 'unknown'] ?? HEALTH_SURFACE.unknown
}

/** Premium metric tile for the shared-database strip. */
function DbTile({
  label,
  icon,
  status,
  badge,
  sub,
}: {
  label: string
  icon: ReactNode
  status: string
  badge: ReactNode
  sub: string
}) {
  const tone = healthOf(status)
  return (
    <div className={`relative overflow-hidden rounded-2xl border p-3 shadow-sm ${tone.ring}`}>
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: tone.bar }} aria-hidden />
      <div className="flex items-center gap-2.5">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-md"
          style={{ background: tone.chip }}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-black tracking-wider text-slate-400 uppercase">{label}</div>
          <div className="mt-0.5">{badge}</div>
        </div>
      </div>
      <div className="mt-2 truncate text-[11px] font-semibold text-slate-500 tabular-nums">{sub}</div>
    </div>
  )
}

function StaleChip() {
  return (
    <span
      title="Last-known snapshot — newer than nothing, older than the latest cycle"
      className="inline-flex cursor-help items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-px text-[9px] font-black tracking-wide text-amber-700 uppercase"
    >
      <Clock className="h-2.5 w-2.5" /> stale
    </span>
  )
}

export default function MonitoringDashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [collecting, setCollecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void load()
      .then((d) => {
        if (cancelled) return
        setData(d)
        setError(null)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setError(e instanceof Error ? e.message : 'Dashboard load failed')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function refresh() {
    setLoading(true)
    setError(null)
    try {
      setData(await load())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dashboard load failed')
    } finally {
      setLoading(false)
    }
  }

  async function runCollection() {
    setCollecting(true)
    setError(null)
    try {
      const res = await fetch('/api/saas-admin/monitoring/collect', { method: 'POST', cache: 'no-store' })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message ?? 'Collection failed')
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Collection failed')
    } finally {
      setCollecting(false)
    }
  }

  const db = data?.database ?? null
  const open = data?.incidents ?? { totalOpen: 0, bySeverity: [], recent: [] }
  const highOpen = open.bySeverity.filter((s) => s.severity === 'high' || s.severity === 'critical').reduce((a, s) => a + s.count, 0)
  const monitored = data?.hospitals.filter((h) => h.latest !== null).length ?? 0
  const apiGroups = data?.apiErrors ?? []
  const api5xx = apiGroups.filter((e) => e.status >= 500).reduce((a, e) => a + e.count, 0)
  const api4xx = apiGroups.filter((e) => e.status < 500).reduce((a, e) => a + e.count, 0)
  const apiSub = api5xx > 0 ? `${api5xx} server errors / 24h` : api4xx > 0 ? `${api4xx} client errors / 24h` : 'no errors in 24h'
  const anyStale = (db?.stale ?? false) || (data?.hospitals.some((h) => h.latest?.stale) ?? false)
  const dbHealth = db?.db_status ?? 'unknown'
  const dbGradient =
    dbHealth === 'healthy'
      ? 'linear-gradient(135deg,#10b981,#047857)'
      : dbHealth === 'warning'
        ? 'linear-gradient(135deg,#f59e0b,#b45309)'
        : dbHealth === 'critical'
          ? 'linear-gradient(135deg,#ef4444,#b91c1c)'
          : 'linear-gradient(135deg,#64748b,#475569)'

  return (
    <div className="flex flex-col gap-2.5">
      {/* ------------------------------------------------ hero banner */}
      <div className="relative shrink-0 overflow-hidden rounded-3xl bg-[#070a16] p-5 text-white shadow-xl shadow-indigo-950/30 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.35)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(ellipse_80%_90%_at_50%_0%,#000_40%,transparent_100%)]" />
          <div className="orb right-[-4rem] top-[-6rem] h-72 w-72 bg-cyan-600/50" />
          <div className="orb bottom-[-8rem] left-[24%] h-64 w-64 bg-violet-500/35" style={{ animationDelay: '-3s' }} />
          <div className="orb left-[-3rem] top-[20%] h-48 w-48 bg-indigo-500/25" style={{ animationDelay: '-6s' }} />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />
        </div>

        <div className="relative flex min-w-0 items-start gap-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg shadow-cyan-500/40"
            style={{ background: 'linear-gradient(135deg,#0891b2,#4f46e5)' }}
          >
            <Radar className="h-7 w-7 text-white" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-black tracking-[0.28em] text-cyan-300 uppercase">
              Technical · Diagnostics
            </p>
            <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-[28px]">
              Monitoring{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-indigo-300 to-violet-300 bg-clip-text text-transparent">
                & Diagnosis
              </span>
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-slate-300 tabular-nums">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                Read-only
              </span>
              <span className="flex items-center gap-1.5">
                <ServerCog className="h-3.5 w-3.5 text-indigo-300" />
                Shared database {db ? `${db.connection_count} connections` : '— connections'}
              </span>
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                {monitored}/{data?.hospitals.length ?? 0} hospitals with data
              </span>
            </p>
          </div>
        </div>

        <div className="relative mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200/90">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{SECTION_NOTE}</span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={headerButtonClass}
              onClick={() => void runCollection()}
              disabled={loading || collecting}
            >
              <RefreshCw size={13} aria-hidden className={collecting ? 'animate-spin' : ''} />
              {collecting ? 'Collecting…' : 'Collect now'}
            </button>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-slate-300 text-[11px] tabular-nums whitespace-nowrap backdrop-blur">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              {db ? `snapshot ${fmt(data?.collectedAt)}` : 'no snapshot yet'}
              {anyStale ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-400/15 px-1.5 py-px text-[9px] font-black tracking-wide text-amber-200 uppercase">
                  <Clock className="h-2.5 w-2.5" /> last-known
                </span>
              ) : null}
            </span>
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>
      ) : null}
      {loading && !data ? null : data ? (
        <>
          {/* ------------------------------------------------ KPI row */}
          <div className="grid shrink-0 grid-cols-2 gap-2.5 lg:grid-cols-3 xl:grid-cols-6">
            <StatCard
              label="Open incidents"
              value={open.totalOpen}
              hint={open.totalOpen === 0 ? 'panel is clear — all quiet' : 'across every tenant + shared DB'}
              icon={
                open.totalOpen === 0 ? <BadgeCheck className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />
              }
              gradient={
                open.totalOpen === 0
                  ? 'linear-gradient(135deg,#10b981,#047857)'
                  : 'linear-gradient(135deg,#ef4444,#b91c1c)'
              }
              href="/saas-admin/monitoring/incidents"
            />
            <StatCard
              label="High / critical"
              value={highOpen}
              hint={highOpen === 0 ? 'nothing needs attention' : 'needs operator attention'}
              icon={<Radar className="h-5 w-5" />}
              gradient={
                highOpen === 0
                  ? 'linear-gradient(135deg,#64748b,#475569)'
                  : 'linear-gradient(135deg,#f97316,#ea580c)'
              }
            />
            <StatCard
              label="Database"
              value={
                <span className="capitalize">{db ? db.db_status : 'no data'}</span>
              }
              hint={
                db ? (
                  <>
                    {db.connection_count} connections{db.stale ? ' · last-known' : ' · live'}
                  </>
                ) : (
                  'run a collection'
                )
              }
              icon={<Database className="h-5 w-5" />}
              gradient={dbGradient}
            />
            <StatCard
              label="DB commit rate"
              value={db ? `${db.commitsPerMin.toFixed(1)}/min` : '—'}
              hint={db ? `${db.activityPct >= 0 ? '+' : ''}${db.activityPct.toFixed(0)}% vs baseline` : 'no baseline'}
              icon={<Activity className="h-5 w-5" />}
              gradient="linear-gradient(135deg,#6366f1,#4338ca)"
            />
            <StatCard
              label="Monitored"
              value={`${monitored}/${data.hospitals.length}`}
              hint="hospitals reporting snapshots"
              icon={<ServerCog className="h-5 w-5" />}
              gradient="linear-gradient(135deg,#8b5cf6,#6d28d9)"
            />
            <StatCard
              label="Last collection"
              value={<ExecBadge result={data.system.lastResult} />}
              hint={`${data.system.runs24h} runs in 24h · ${data.system.lastDurationMs ?? 0} ms`}
              icon={<RefreshCw className="h-5 w-5" />}
              gradient="linear-gradient(135deg,#10b981,#047857)"
            />
          </div>

          {/* ------------------------------------------------ monitoring system health (§44) */}
          <MonitoringHealth data={data.system.health} />

          {/* ------------------------------------------------ database + severity */}
          <div className="grid shrink-0 grid-cols-1 gap-2.5 lg:grid-cols-3">
            <Card title="Shared database" icon={<Database className="h-4 w-4" />} className="lg:col-span-2">
              {db ? (
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <DbTile
                      label="Database"
                      icon={<Database className="h-4 w-4" />}
                      status={db.db_status}
                      badge={
                        <span className="flex items-center gap-1.5">
                          <HealthBadge status={db.db_status} />
                          {db.stale ? <StaleChip /> : null}
                        </span>
                      }
                      sub={`${db.connection_count} connections`}
                    />
                    <DbTile
                      label="App layer"
                      icon={<HeartPulse className="h-4 w-4" />}
                      status={db.app_status}
                      badge={<HealthBadge status={db.app_status} />}
                      sub="per-tenant values in the grid below"
                    />
                    <DbTile
                      label="API (external)"
                      icon={<Gauge className="h-4 w-4" />}
                      status={db.api_status}
                      badge={<HealthBadge status={db.api_status} />}
                      sub={apiSub}
                    />
                    <DbTile
                      label="Activity"
                      icon={<TrendingUp className="h-4 w-4" />}
                      status={db.activity_level === 'normal' ? 'healthy' : db.activity_level === 'low' ? 'healthy' : db.activity_level === 'elevated' ? 'warning' : db.activity_level === 'high' ? 'critical' : 'unknown'}
                      badge={<LevelBadge level={db.activity_level} />}
                      sub={`${db.activity_count} ops/window`}
                    />
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Database-wide counters are collected from PostgreSQL cumulative statistics and never attributed to a
                    single tenant. Slow-query telemetry ({'pg_stat_statements'}) is{' '}
                    {db.commitsPerMin > 0 ? 'active when the extension is provisioned' : 'not provisioned yet — no query patterns are being sampled'}.
                  </p>
                </div>
              ) : (
                <EmptyState message="No collection has run yet. Press Collect now to take the first read-only snapshot." />
              )}
            </Card>

            <Card title="Incidents by severity" icon={<Radar className="h-4 w-4" />}>
              {open.bySeverity.length === 0 ? (
                <EmptyState message="No open incidents — the panel is clear." />
              ) : (
                <div className="flex flex-col gap-2">
                  {open.bySeverity.map((s) => {
                    const pct = open.totalOpen === 0 ? 0 : Math.round((s.count / open.totalOpen) * 100)
                    return (
                      <div key={s.severity} className="flex items-center gap-3">
                        <SeverityBadge severity={s.severity} />
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              background: SEVERITY_BAR[s.severity] ?? SEVERITY_BAR.low,
                            }}
                          />
                        </div>
                        <div className="w-8 text-right text-xs font-black text-slate-600 tabular-nums">{s.count}</div>
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* ------------------------------------------------ hospital grid */}
          <Card
            title="Tenant health"
            badge={`${data.hospitals.length}`}
            icon={<ServerCog className="h-4 w-4" />}
            actions={
              <Link href="/saas-admin/monitoring/incidents" className="text-[11px] font-bold text-cyan-200 hover:text-white">
                All incidents
              </Link>
            }
          >
            {data.hospitals.length === 0 ? (
              <EmptyState message="No hospitals are registered yet." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] font-black tracking-wider text-slate-400 uppercase">
                      <th className="px-2 py-2">Hospital</th>
                      <th className="px-2 py-2">DB</th>
                      <th className="px-2 py-2">App</th>
                      <th className="px-2 py-2">API</th>
                      <th className="px-2 py-2">Activity</th>
                      <th className="px-2 py-2 text-right">Ops</th>
                      <th className="px-2 py-2 text-right">Errors</th>
                      <th className="px-2 py-2 text-right">Error rate</th>
                      <th className="px-2 py-2 text-right">Open</th>
                      <th className="px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody className="text-slate-700">
                    {data.hospitals.map((h) => {
                      const errRate = h.latest?.error_rate ?? 0
                      const errBar = errRate >= 5 ? 'linear-gradient(90deg,#ef4444,#f87171)' : errRate > 0 ? 'linear-gradient(90deg,#f59e0b,#fbbf24)' : 'linear-gradient(90deg,#10b981,#34d399)'
                      const initial = (h.hospital_name.trim()[0] ?? 'H').toUpperCase()
                      return (
                      <tr key={h.hospital_id} className="border-b border-slate-100 transition-colors last:border-0 hover:bg-indigo-50/40">
                        <td className="px-2 py-2.5">
                          <span className="flex items-center gap-2.5">
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-black text-white shadow-md"
                              style={{
                                background:
                                  h.latest?.app_status === 'critical'
                                    ? 'linear-gradient(135deg,#ef4444,#b91c1c)'
                                    : h.latest?.app_status === 'warning'
                                      ? 'linear-gradient(135deg,#f59e0b,#b45309)'
                                      : 'linear-gradient(135deg,#6366f1,#06b6d4)',
                              }}
                            >
                              {initial}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-bold whitespace-nowrap">
                                {h.hospital_name}
                              </span>
                              <span className="block text-[10px] font-semibold text-slate-400 tabular-nums">
                                #{h.hospital_id}
                                {h.latest ? ` · seen ${fmt(h.latest.collected_at)}` : ' · no snapshot'}
                                {h.latest?.stale ? ' · last-known' : ''}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="px-2 py-2.5">
                          <HealthBadge status={h.latest?.db_status ?? 'unknown'} />
                        </td>
                        <td className="px-2 py-2.5">
                          <HealthBadge status={h.latest?.app_status ?? 'unknown'} />
                        </td>
                        <td className="px-2 py-2.5">
                          <HealthBadge status={h.latest?.api_status ?? 'unknown'} />
                        </td>
                        <td className="px-2 py-2.5">
                          {h.latest ? (
                            <span className="flex items-center gap-1.5">
                              <LevelBadge level={h.latest.activity_level} />
                              {h.latest.stale ? <StaleChip /> : null}
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right font-bold tabular-nums">{h.latest?.activity_count ?? '—'}</td>
                        <td
                          className={`px-2 py-2.5 text-right tabular-nums ${
                            (h.latest?.error_count ?? 0) > 0 ? 'font-black text-red-600' : 'font-semibold text-slate-500'
                          }`}
                        >
                          {h.latest?.error_count ?? '—'}
                        </td>
                        <td className="px-2 py-2.5">
                          {h.latest ? (
                            <span className="flex items-center justify-end gap-2">
                              <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                                <span
                                  className="block h-full rounded-full"
                                  style={{ width: `${Math.min(100, errRate)}%`, background: errBar }}
                                />
                              </span>
                              <span className="w-12 text-right text-xs font-bold tabular-nums">{errRate.toFixed(1)}%</span>
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          {h.open_incidents > 0 ? (
                            <span className="inline-flex min-w-7 items-center justify-center rounded-full border border-red-300 bg-red-50 px-2 py-0.5 text-xs font-black text-red-600 tabular-nums">
                              {h.open_incidents}
                            </span>
                          ) : (
                            <span className="inline-flex min-w-7 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-black text-emerald-600 tabular-nums">
                              0
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <Link
                            href={`/saas-admin/monitoring/hospitals/${h.hospital_id}`}
                            className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600"
                          >
                            Diagnose <ChevronRight className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* ------------------------------------------------ API error log */}
          <Card
            title="API error log"
            badge={`${apiGroups.length}`}
            icon={<Activity className="h-4 w-4" />}
          >
            {apiGroups.length === 0 ? (
              <EmptyState message="No API errors in the last 24h — every API response was 2xx/3xx. Server crashes are captured globally; validation failures are logged by the console routes." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] font-black tracking-wider text-slate-400 uppercase">
                      <th className="px-2 py-2">Status</th>
                      <th className="px-2 py-2">Method</th>
                      <th className="px-2 py-2">Endpoint</th>
                      <th className="px-2 py-2">Sample message</th>
                      <th className="px-2 py-2 text-right">Hits</th>
                      <th className="px-2 py-2 text-right">Last seen</th>
                    </tr>
                  </thead>
                  <tbody className="text-slate-700">
                    {apiGroups.map((g) => (
                      <tr key={g.fingerprint} className="border-b border-slate-100 transition-colors last:border-0 hover:bg-indigo-50/40">
                        <td className="px-2 py-2.5">
                          <span
                            className={`inline-flex min-w-11 items-center justify-center rounded-full border px-2 py-0.5 text-[11px] font-black tabular-nums ${
                              g.status >= 500
                                ? 'border-red-300 bg-red-50 text-red-600'
                                : 'border-amber-300 bg-amber-50 text-amber-700'
                            }`}
                          >
                            {g.status}
                          </span>
                        </td>
                        <td className="px-2 py-2.5">
                          <span className="inline-flex items-center rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-black text-white">
                            {g.method}
                          </span>
                        </td>
                        <td className="max-w-55 px-2 py-2.5 font-mono text-[11px] font-semibold text-slate-600">
                          <span className="block truncate" title={g.path}>{g.path}</span>
                        </td>
                        <td className="max-w-70 px-2 py-2.5 text-[11px] text-slate-500">
                          <span className="block truncate" title={g.sample || undefined}>
                            {g.sample || '—'}
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-right font-black tabular-nums">{g.count}</td>
                        <td className="px-2 py-2.5 text-right text-[11px] font-semibold whitespace-nowrap text-slate-500 tabular-nums">
                          {fmt(g.lastSeen)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* ------------------------------------------------ recent incidents */}
          <Card
            title="Recent open incidents"
            badge={`${open.totalOpen}`}
            icon={<AlertTriangle className="h-4 w-4" />}
            actions={
              <Link href="/saas-admin/monitoring/incidents" className="text-[11px] font-bold text-cyan-200 hover:text-white">
                Manage
              </Link>
            }
          >
            {open.recent.length === 0 ? (
              <EmptyState message="No open incidents. The collector keeps watching; new findings appear here." />
            ) : (
              <div className="flex flex-col gap-2">
                {open.recent.map((i) => (
                  <Link
                    key={i.id}
                    href={`/saas-admin/monitoring/incidents/${i.id}`}
                    className="group flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 transition-all hover:border-indigo-200 hover:shadow-sm"
                  >
                    <SeverityBadge severity={i.severity} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-bold text-slate-800">{i.title}</div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold text-slate-400">
                        <span>{i.hospital_name ?? 'Shared database'}</span>
                        <span>·</span>
                        <span>{i.category}</span>
                        <span>·</span>
                        <IncidentStatusBadge status={i.status} />
                      </div>
                    </div>
                    <div className="text-right text-[10px] font-semibold text-slate-400 tabular-nums">
                      {i.occurrence_count}× · {fmt(i.last_seen)}
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-300 transition-colors group-hover:text-indigo-500" />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  )
}