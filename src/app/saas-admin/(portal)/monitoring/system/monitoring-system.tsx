'use client'

import { useEffect, useState } from 'react'
import { ClipboardList, RefreshCw, ServerCog, Settings2, Sparkles } from 'lucide-react'
import {
  buttonClass,
  Card,
  EmptyState,
  headerButtonClass,
  inputClass,
  labelClass,
  PageHeader,
} from '@/components/saas-admin/ui'
import { ExecBadge, BackLink, fmt } from '@/components/saas-admin/monitoring'
import MonitoringHealth, { type SystemHealth } from '../monitoring-health'

type Settings = {
  enabled: boolean
  basic_check_interval_sec: number
  detailed_check_interval_sec: number
  slow_query_threshold_ms: number
  error_rate_threshold_pct: number
  db_activity_spike_pct: number
  connection_threshold: number
  api_latency_threshold_ms: number
  incident_cooldown_min: number
  ai_analysis_enabled: boolean
  ai_cooldown_min: number
  retention_days: number
}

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

type NumericKey =
  | 'basic_check_interval_sec'
  | 'slow_query_threshold_ms'
  | 'error_rate_threshold_pct'
  | 'db_activity_spike_pct'
  | 'connection_threshold'
  | 'incident_cooldown_min'
  | 'retention_days'

const NUMERIC_FIELDS: { key: NumericKey; label: string; suffix?: string }[] = [
  { key: 'basic_check_interval_sec', label: 'Basic check interval', suffix: 'sec' },
  { key: 'slow_query_threshold_ms', label: 'Slow query threshold', suffix: 'ms' },
  { key: 'error_rate_threshold_pct', label: 'Error rate threshold', suffix: '%' },
  { key: 'db_activity_spike_pct', label: 'Activity spike threshold', suffix: '%' },
  { key: 'connection_threshold', label: 'Connection threshold' },
  { key: 'incident_cooldown_min', label: 'Incident cooldown', suffix: 'min' },
  { key: 'retention_days', label: 'Retention', suffix: 'days' },
]

async function fetchAll(): Promise<[Settings, LogRow[], SystemHealth]> {
  const [sRes, lRes, hRes] = await Promise.all([
    fetch('/api/saas-admin/monitoring/settings', { cache: 'no-store' }),
    fetch('/api/saas-admin/monitoring/logs', { cache: 'no-store' }),
    fetch('/api/saas-admin/monitoring/health', { cache: 'no-store' }),
  ])
  const [s, l, h] = await Promise.all([sRes.json(), lRes.json(), hRes.json()])
  if (!s.success) throw new Error(s.message ?? 'Settings load failed')
  if (!l.success) throw new Error(l.message ?? 'Logs load failed')
  if (!h.success) throw new Error(h.message ?? 'Health load failed')
  return [s.data as Settings, (l.data ?? []) as LogRow[], h.data as SystemHealth]
}

export default function MonitoringSystem() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [logs, setLogs] = useState<LogRow[]>([])
  const [health, setHealth] = useState<SystemHealth | null>(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [collecting, setCollecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    let cancelled = false
    void fetchAll()
      .then(([s, l, h]) => {
        if (cancelled) return
        setSettings(s)
        setLogs(l)
        setHealth(h)
        setError(null)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setError(e instanceof Error ? e.message : 'Load failed')
      })
    return () => {
      cancelled = true
    }
  }, [])

  function patchNumber(key: NumericKey, raw: string) {
    if (!settings) return
    const v = Number(raw)
    const next = { ...settings, [key]: Number.isFinite(v) ? v : 0 }
    setSettings(next)
    setDirty(true)
  }

  function patchBool(key: keyof Settings, v: boolean) {
    if (!settings) return
    setSettings({ ...settings, [key]: v })
    setDirty(true)
  }

  async function save() {
    if (!settings) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/saas-admin/monitoring/settings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(settings),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message ?? 'Save failed')
      setSettings(json.data as Settings)
      setDirty(false)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setBusy(false)
    }
  }

  async function runNow() {
    setCollecting(true)
    setError(null)
    try {
      const res = await fetch('/api/saas-admin/monitoring/collect', {
        method: 'POST',
        cache: 'no-store',
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message ?? 'Collection failed')
      // Refresh the audit log and health only: an operator may have unsaved
      // threshold edits in the form, and a collection run must not discard them.
      const [, latestLogs, latestHealth] = await fetchAll()
      setLogs(latestLogs)
      setHealth(latestHealth)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Collection failed')
    } finally {
      setCollecting(false)
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <BackLink href="/saas-admin/monitoring" label="Back to monitoring" />
      <PageHeader
        title="Monitoring system"
        subtitle="Manual collection, collector health and detection thresholds for the read-only panel"
        icon={<ServerCog className="h-5 w-5" />}
        gradient="linear-gradient(135deg,#6366f1,#06b6d4)"
        actions={
          <button
            type="button"
            className={headerButtonClass}
            onClick={() => void runNow()}
            disabled={collecting}
          >
            <RefreshCw size={13} aria-hidden className={collecting ? 'animate-spin' : ''} />
            {collecting ? 'Collecting.' : 'Run collection'}
          </button>
        }
      />

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div> : null}

      <div className="grid shrink-0 grid-cols-1 gap-2.5 lg:grid-cols-3">
        <Card title="Detection settings" icon={<Settings2 className="h-4 w-4" />} className="lg:col-span-2">
          {settings ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`h-2.5 w-2.5 rounded-full ${settings.enabled ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  <div>
                    <div className="text-[13px] font-bold text-slate-800">Collection enabled</div>
                    <div className="text-[11px] font-semibold text-slate-400">
                      Allows manual runs. No periodic scheduler is configured.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => patchBool('enabled', !settings.enabled)}
                  aria-pressed={settings.enabled}
                  className={`relative h-6 w-11 rounded-full transition-colors ${settings.enabled ? 'bg-emerald-500' : 'bg-slate-300'}`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${settings.enabled ? 'left-[22px]' : 'left-0.5'}`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {NUMERIC_FIELDS.map((f) => (
                  <label key={f.key} className="block">
                    <span className={labelClass}>{f.label}</span>
                    <span className="mt-1 flex items-center gap-1">
                      <input
                        type="number"
                        value={settings[f.key]}
                        min={1}
                        onChange={(e) => patchNumber(f.key, e.target.value)}
                        className={inputClass}
                      />
                      {f.suffix ? <span className="text-[11px] font-bold text-slate-400">{f.suffix}</span> : null}
                    </span>
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 text-white">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-[13px] font-bold text-slate-800">LLM refinement hook</div>
                    <div className="text-[11px] font-semibold text-slate-400">
                      Deterministic summaries first; an enabled provider in Settings refines them into ai_summary
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => patchBool('ai_analysis_enabled', !settings.ai_analysis_enabled)}
                  aria-pressed={settings.ai_analysis_enabled}
                  className={`relative h-6 w-11 rounded-full transition-colors ${settings.ai_analysis_enabled ? 'bg-violet-500' : 'bg-slate-300'}`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${settings.ai_analysis_enabled ? 'left-[22px]' : 'left-0.5'}`}
                  />
                </button>
              </div>

              <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
                <button type="button" className={buttonClass} onClick={() => void save()} disabled={busy || !dirty}>
                  {busy ? 'Saving…' : saved ? 'Saved' : 'Save settings'}
                </button>
                <p className="text-[11px] font-semibold text-slate-400">Changes are audited in the platform activity log.</p>
              </div>
            </div>
          ) : (
            <EmptyState message="Loading settings…" />
          )}
        </Card>

        <Card title="Data retention" icon={<ServerCog className="h-4 w-4" />}>
          <p className="text-[12px] font-medium leading-relaxed text-slate-600">
            Monitoring history (snapshots, metric series, query fingerprints) is pruned automatically after{' '}
            <span className="font-black text-slate-800">{settings?.retention_days ?? 90} days</span>. Incidents are kept
            indefinitely as an audit trail. The collector only ever writes to the{' '}
            <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">monitoring_*</code> tables.
          </p>
        </Card>
      </div>

      {health ? <MonitoringHealth data={health} /> : null}

      <Card title="Collection history" badge={`${logs.length}`} icon={<ClipboardList className="h-4 w-4" />}>
        {logs.length === 0 ? (
          <EmptyState message="No collection runs recorded yet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] font-black tracking-wider text-slate-400 uppercase">
                  <th className="px-2 py-2">Trigger</th>
                  <th className="px-2 py-2">Result</th>
                  <th className="px-2 py-2">Started</th>
                  <th className="px-2 py-2 text-right">Duration</th>
                  <th className="px-2 py-2 text-right">Snapshots</th>
                  <th className="px-2 py-2 text-right">Hospitals</th>
                  <th className="px-2 py-2 text-right">New</th>
                  <th className="px-2 py-2 text-right">Updated</th>
                  <th className="px-2 py-2 text-right">AI calls</th>
                  <th className="px-2 py-2 text-right">AI failed</th>
                </tr>
              </thead>
              <tbody className="text-slate-700">
                {logs.map((l) => (
                  <tr key={l.id} className="border-b border-slate-100 transition-colors hover:bg-slate-50/70">
                    <td className="px-2 py-2.5 capitalize">{l.trigger}</td>
                    <td className="px-2 py-2.5"><ExecBadge result={l.result} /></td>
                    <td className="px-2 py-2.5 tabular-nums">{fmt(l.started_at)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{l.duration_ms} ms</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{l.snapshot_count}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{l.hospital_count}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{l.incident_created}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{l.incident_updated}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-violet-600">{l.ai_calls ?? 0}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-rose-500">{l.ai_failed ?? 0}</td>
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