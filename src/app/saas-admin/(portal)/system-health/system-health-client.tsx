'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Activity, ArrowRight, RefreshCw, ShieldCheck } from 'lucide-react'
import { PageHeader, Card, EmptyState, headerButtonClass } from '@/components/saas-admin/ui'
import MonitoringHealth, { type SystemHealth } from '../monitoring/monitoring-health'

export default function SystemHealthPageClient({ compact = false }: { compact?: boolean }) {
  const [health, setHealth] = useState<SystemHealth | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function load() {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/saas-admin/monitoring/health', { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json.success) throw new Error(json.message ?? 'Health load failed')
      setHealth(json.data as SystemHealth)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Health load failed')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  return (
    <div className="flex flex-col gap-3">
      {compact ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">Live platform status</p>
          <div className="flex items-center gap-2">
            <button type="button" className={headerButtonClass} onClick={() => void load()} disabled={busy}>
              <RefreshCw size={13} className={busy ? 'animate-spin' : ''} /> {busy ? 'Refreshing…' : 'Refresh'}
            </button>
            <Link href="/saas-admin/system-health" className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[10px] font-black text-slate-700 shadow-sm transition hover:border-red-200 hover:text-red-600">
              Full workspace <ArrowRight size={12} />
            </Link>
          </div>
        </div>
      ) : (
        <PageHeader
          title="System Health"
          subtitle="Database, application, API, collector and queue health for the platform"
          icon={<Activity className="h-5 w-5" />}
          gradient="linear-gradient(135deg,#10b981,#0f766e)"
          actions={
            <button type="button" className={headerButtonClass} onClick={() => void load()} disabled={busy}>
              <RefreshCw size={13} className={busy ? 'animate-spin' : ''} /> {busy ? 'Refreshing…' : 'Refresh'}
            </button>
          }
        />
      )}

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div> : null}

      {health ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm">
              <p className="text-[9px] font-black uppercase tracking-[0.16em] text-emerald-600">Scheduler</p>
              <p className="mt-1 text-lg font-black capitalize text-slate-800">{health.scheduler}</p>
              <p className="text-[10px] font-semibold text-slate-500">{health.schedulerNote}</p>
            </div>
            <div className="rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50 to-white p-4 shadow-sm">
              <p className="text-[9px] font-black uppercase tracking-[0.16em] text-sky-600">Checks in 24h</p>
              <p className="mt-1 text-lg font-black text-slate-800">{health.checks24h.total} cycles</p>
              <p className="text-[10px] font-semibold text-slate-500">{health.checks24h.success} ok · {health.checks24h.failed} failed</p>
            </div>
            <div className="rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 to-white p-4 shadow-sm">
              <p className="text-[9px] font-black uppercase tracking-[0.16em] text-violet-600">Monitoring storage</p>
              <p className="mt-1 text-lg font-black text-slate-800">{health.monitoringRowsTotal.toLocaleString()} rows</p>
              <p className="text-[10px] font-semibold text-slate-500">across monitoring tables</p>
            </div>
          </div>
          <MonitoringHealth data={health} />
        </>
      ) : !busy && !error ? (
        <Card title="Health" icon={<ShieldCheck className="h-4 w-4" />}>
          <EmptyState message="No health data available yet." />
        </Card>
      ) : null}
    </div>
  )
}
