'use client'

import { Activity, BarChart3, BrainCircuit, CalendarClock, Database, Gauge, ServerCog, TimerReset } from 'lucide-react'
import { Card } from '@/components/saas-admin/ui'
import { ExecBadge, fmt } from '@/components/saas-admin/monitoring'

/**
 * §44 "Monitoring System Health" panel. Renders the health read model for a
 * given payload (the dashboard embeds it in `system.health`; the System page
 * fetches it from `/api/saas-admin/monitoring/health`).
 */
export type SystemHealth = {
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

const SCHEDULER_TONE: Record<string, string> = {
  cron: 'bg-emerald-100 text-emerald-700 ring-emerald-600/20',
  manual: 'bg-amber-100 text-amber-700 ring-amber-600/20',
  never: 'bg-slate-100 text-slate-500 ring-slate-500/20',
}

function HealthItem({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-slate-50/70 px-3 py-2.5 shadow-sm transition-all hover:-translate-y-px hover:shadow-md">
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-md"
        style={{ background: 'linear-gradient(135deg,#0891b2,#4f46e5)' }}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">{label}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-700">{value}</div>
        {sub ? <div className="mt-0.5 text-[11px] leading-snug text-slate-500">{sub}</div> : null}
      </div>
    </div>
  )
}

export default function MonitoringHealth({ data }: { data: SystemHealth }) {
  const aiFailRate =
    data.aiAnalysis.calls24h === 0 ? null : Math.round((data.aiAnalysis.failed24h / data.aiAnalysis.calls24h) * 100)

  return (
    <Card title="Monitoring system health" icon={<Activity className="h-4 w-4" />} className="col-span-full">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        <HealthItem
          icon={<CalendarClock className="h-4 w-4" />}
          label="Last monitoring cycle"
          value={
            data.lastCycle ? (
              <>
                <ExecBadge result={data.lastCycle.result} />
                <span className="text-xs text-slate-500">{fmt(data.lastCycle.at)}</span>
              </>
            ) : (
              <span className="text-xs text-slate-400">never ran</span>
            )
          }
          sub={`trigger: ${data.lastCycle?.trigger ?? '—'} · ${data.lastCycle?.durationMs ?? 0} ms`}
        />
        <HealthItem
          icon={<TimerReset className="h-4 w-4" />}
          label="Last successful execution"
          value={
            data.lastSuccessful ? (
              <>
                <ExecBadge result={data.lastSuccessful.result} />
                <span className="text-xs text-slate-500">{fmt(data.lastSuccessful.at)}</span>
              </>
            ) : (
              <span className="text-xs text-slate-400">none on record</span>
            )
          }
          sub={data.lastSuccessful ? `${data.lastSuccessful.durationMs} ms` : 'no successful run recorded yet'}
        />
        <HealthItem
          icon={<ServerCog className="h-4 w-4" />}
          label="Checks 24h"
          value={
            <>
              <span className="text-emerald-600">{data.checks24h.success} ok</span>
              <span className="text-rose-600">{data.checks24h.failed} failed</span>
            </>
          }
          sub={`${data.checks24h.total} completed cycles in the last 24h`}
        />
        <HealthItem
          icon={<Gauge className="h-4 w-4" />}
          label="Monitoring latency"
          value={
            <>
              <span className="tabular-nums">{data.monitoringLatency.avg24hMs === null ? '—' : `${Math.round(data.monitoringLatency.avg24hMs)} ms avg`}</span>
              {data.monitoringLatency.lastMs !== null ? (
                <span className="text-xs text-slate-500">last {data.monitoringLatency.lastMs} ms</span>
              ) : null}
            </>
          }
          sub={data.monitoringLatency.avg24hMs === null ? 'no completed cycle in the last 24h' : 'average cycle duration'}
        />
        <HealthItem
          icon={<BrainCircuit className="h-4 w-4" />}
          label="AI analysis"
          value={
            <>
              <span className="tabular-nums">{data.aiAnalysis.calls24h} analyses</span>
              <span className="text-xs text-slate-500">/ 24h</span>
            </>
          }
          sub={
            data.aiAnalysis.calls24h === 0
              ? 'no LLM refinements in the last 24h — configure an AI provider in Settings'
              : `${data.aiAnalysis.failed24h} failed${aiFailRate === null ? '' : ` (${aiFailRate}%)`} · ${data.aiAnalysis.callsAll} lifetime`
          }
        />
        <HealthItem
          icon={<Database className="h-4 w-4" />}
          label="DB usage by monitoring"
          value={<span className="tabular-nums">{data.monitoringRowsTotal.toLocaleString()} rows</span>}
          sub={
            data.monitoringRows.length === 0
              ? 'no monitoring data stored yet'
              : `${data.monitoringRows
                  .map((t) => `${t.table} ${t.rows.toLocaleString()}`)
                  .join(' · ')}  across the monitored tables`
          }
        />
        <HealthItem
          icon={<BarChart3 className="h-4 w-4" />}
          label="Queue / backlog"
          value={<span className="tabular-nums">{data.queueBacklog} running</span>}
          sub={data.queueBacklog === 0 ? 'no in-flight cycles — the collector is synchronous' : 'cycles currently executing'}
        />
        <HealthItem
          icon={<CalendarClock className="h-4 w-4" />}
          label="Scheduler status"
          value={
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${SCHEDULER_TONE[data.scheduler]}`}>
              {data.scheduler === 'cron' ? 'Scheduled (cron)' : data.scheduler === 'manual' ? 'Manual only' : 'Idle'}
            </span>
          }
          sub={data.schedulerNote}
        />
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
        Health counters are derived from the collection audit + the rows monitoring stores — they measure the monitoring
        system itself, never business data. Successful = <code>success</code>/<code>partial</code> results; AI failures
        are refinement attempts that returned no usable output (best-effort by design).
      </p>
    </Card>
  )
}
