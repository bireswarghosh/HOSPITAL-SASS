'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ChevronRight, RefreshCw } from 'lucide-react'
import { Card, EmptyState, PageHeader, headerButtonClass } from '@/components/saas-admin/ui'
import { IncidentStatusBadge, SeverityBadge, fmt } from '@/components/saas-admin/monitoring'

type Incident = {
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
}

const FILTERS = ['all', 'new', 'investigating', 'acknowledged', 'resolved', 'ignored']

async function fetchRows(filter: string): Promise<Incident[]> {
  const qs = filter === 'all' ? '' : `?status=${encodeURIComponent(filter)}`
  const res = await fetch(`/api/saas-admin/monitoring/incidents${qs}`, { cache: 'no-store' })
  const json = await res.json()
  if (!res.ok || !json.success) throw new Error(json.message ?? 'Load failed')
  return json.data as Incident[]
}

export default function MonitoringIncidents() {
  const [filter, setFilter] = useState('all')
  const [rows, setRows] = useState<Incident[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetchRows(filter)
      .then((r) => {
        if (cancelled) return
        setRows(r)
        setError(null)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setError(e instanceof Error ? e.message : 'Load failed')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [filter])

  async function refresh() {
    setLoading(true)
    setError(null)
    try {
      setRows(await fetchRows(filter))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <PageHeader
        title="Incidents"
        subtitle="Read-only diagnosis findings — status changes here never touch the observed systems"
        icon={<AlertTriangle className="h-5 w-5" />}
        gradient="linear-gradient(135deg,#ef4444,#b91c1c)"
        actions={
          <button type="button" className={headerButtonClass} onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={13} aria-hidden className={loading ? 'animate-spin' : ''} />
            {loading ? 'Loading…' : 'Refresh'}
          </button>
        }
      />

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div> : null}

      <Card title="Findings" badge={`${rows.length}`} icon={<AlertTriangle className="h-4 w-4" />}>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full border px-3 py-1 text-[11px] font-black capitalize transition-colors ${
                filter === f
                  ? 'border-indigo-400 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {rows.length === 0 ? (
          <EmptyState message={`No ${filter === 'all' ? '' : `${filter} `}incidents.`} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] font-black tracking-wider text-slate-400 uppercase">
                  <th className="px-2 py-2">Severity</th>
                  <th className="px-2 py-2">Finding</th>
                  <th className="px-2 py-2">Tenant</th>
                  <th className="px-2 py-2">Status</th>
                  <th className="px-2 py-2">Confidence</th>
                  <th className="px-2 py-2 text-right">Occurrences</th>
                  <th className="px-2 py-2 text-right">Last seen</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody className="text-slate-700">
                {rows.map((i) => (
                  <tr key={i.id} className="border-b border-slate-100 transition-colors hover:bg-slate-50/70">
                    <td className="px-2 py-2.5"><SeverityBadge severity={i.severity} /></td>
                    <td className="px-2 py-2.5">
                      <Link href={`/saas-admin/monitoring/incidents/${i.id}`} className="font-bold text-slate-800 hover:text-indigo-600">
                        {i.title}
                      </Link>
                      <div className="text-[10px] font-semibold text-slate-400 capitalize">{i.category}</div>
                    </td>
                    <td className="px-2 py-2.5 whitespace-nowrap">{i.hospital_name ?? 'Shared database'}</td>
                    <td className="px-2 py-2.5"><IncidentStatusBadge status={i.status} /></td>
                    <td className="px-2 py-2.5 capitalize">{i.ai_confidence ?? '—'}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{i.occurrence_count}</td>
                    <td className="px-2 py-2.5 text-right text-slate-500 tabular-nums">{fmt(i.last_seen)}</td>
                    <td className="px-2 py-2.5 text-right">
                      <Link
                        href={`/saas-admin/monitoring/incidents/${i.id}`}
                        className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600"
                      >
                        Diagnose <ChevronRight className="h-3 w-3" />
                      </Link>
                    </td>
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