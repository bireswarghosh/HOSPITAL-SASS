'use client'

import { useEffect, useState } from 'react'
import { Clock3, Play, RefreshCw } from 'lucide-react'
import { PageHeader, Card, EmptyState, headerButtonClass, buttonClass } from '@/components/saas-admin/ui'
import type { SystemHealth } from '../monitoring/monitoring-health'

type LogRow = {
  id: number
  cycle_id: string
  trigger: string
  result: string
  started_at: string
  finished_at: string | null
  duration_ms: number
  hospital_count: number
  snapshot_count: number
  incident_created: number
  incident_updated: number
  ai_calls: number
  ai_failed: number
  details: string | null
}

export default function CronPageClient() {
  const [logs, setLogs] = useState<LogRow[]>([])
  const [health, setHealth] = useState<SystemHealth | null>(null)
  const [busy, setBusy] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    setBusy(true)
    setError(null)
    try {
      const [logsRes, healthRes] = await Promise.all([
        fetch('/api/saas-admin/monitoring/logs', { cache: 'no-store' }),
        fetch('/api/saas-admin/monitoring/health', { cache: 'no-store' }),
      ])
      const [logsJson, healthJson] = await Promise.all([logsRes.json(), healthRes.json()])
      if (!logsRes.ok || !logsJson.success) throw new Error(logsJson.message ?? 'Logs load failed')
      if (!healthRes.ok || !healthJson.success) throw new Error(healthJson.message ?? 'Health load failed')
      setLogs((logsJson.data ?? []) as LogRow[])
      setHealth(healthJson.data as SystemHealth)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed')
    } finally {
      setBusy(false)
    }
  }

  async function runNow() {
    setRunning(true)
    setError(null)
    try {
      const response = await fetch('/api/saas-admin/monitoring/collect', { method: 'POST', cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Collection failed')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Collection failed')
    } finally {
      setRunning(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        title="Cron Monitor"
        subtitle="Monitoring collection cycles, scheduler status and manual runs"
        icon={<Clock3 className="h-5 w-5" />}
        gradient="linear-gradient(135deg,#f59e0b,#b45309)"
        actions={
          <div className="flex gap-2">
            <button type="button" className={headerButtonClass} onClick={() => void load()} disabled={busy || running}>
              <RefreshCw size={13} className={busy ? 'animate-spin' : ''} /> Refresh
            </button>
            <button type="button" className={buttonClass} onClick={() => void runNow()} disabled={running || busy}>
              <Play size={13} /> {running ? 'Running…' : 'Run now'}
            </button>
          </div>
        }
      />

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-amber-100 bg-gradient-to-br from-amber-50 to-white p-4 shadow-sm">
          <p className="text-[9px] font-black uppercase tracking-[0.16em] text-amber-600">Scheduler</p>
          <p className="mt-1 text-lg font-black capitalize text-slate-800">{health?.scheduler ?? '—'}</p>
          <p className="text-[10px] font-semibold text-slate-500">{health?.schedulerNote ?? 'No scheduler data'}</p>
        </div>
        <div className="rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50 to-white p-4 shadow-sm">
          <p className="text-[9px] font-black uppercase tracking-[0.16em] text-sky-600">Last cycle</p>
          <p className="mt-1 text-lg font-black text-slate-800">{health?.lastCycle?.durationMs ?? 0} ms</p>
          <p className="text-[10px] font-semibold text-slate-500">{health?.lastCycle?.at ? new Date(health.lastCycle.at).toLocaleString('en-IN') : 'Never run'}</p>
        </div>
        <div className="rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 to-white p-4 shadow-sm">
          <p className="text-[9px] font-black uppercase tracking-[0.16em] text-violet-600">Queue backlog</p>
          <p className="mt-1 text-lg font-black text-slate-800">{health?.queueBacklog ?? 0}</p>
          <p className="text-[10px] font-semibold text-slate-500">in-flight cycles</p>
        </div>
      </div>

      <Card title="Collection history" icon={<Clock3 className="h-4 w-4" />} badge={`${logs.length} runs`}>
        {logs.length === 0 ? (
          <EmptyState message="No monitoring cycles recorded yet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Started</th>
                  <th className="px-3 py-2 font-medium">Trigger</th>
                  <th className="px-3 py-2 font-medium">Result</th>
                  <th className="px-3 py-2 font-medium">Duration</th>
                  <th className="px-3 py-2 font-medium">Hospitals</th>
                  <th className="px-3 py-2 font-medium">Snapshots</th>
                  <th className="px-3 py-2 font-medium">Incidents</th>
                  <th className="px-3 py-2 font-medium">AI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 text-slate-600">{new Date(log.started_at).toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2 font-semibold text-slate-700">{log.trigger}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${log.result === 'success' ? 'bg-emerald-50 text-emerald-700' : log.result === 'failed' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>{log.result}</span>
                    </td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">{log.duration_ms} ms</td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">{log.hospital_count}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">{log.snapshot_count}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">{log.incident_created} / {log.incident_updated}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-600">{log.ai_calls} / {log.ai_failed} failed</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
