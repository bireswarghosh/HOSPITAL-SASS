'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  FlaskConical,
  Lightbulb,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react'
import { Card, EmptyState, PageHeader } from '@/components/saas-admin/ui'
import {
  BackLink,
  IncidentStatusBadge,
  SeverityBadge,
  fmt,
  fmtDate,
} from '@/components/saas-admin/monitoring'

type Cause = { cause: string; strength: 'confirmed_evidence' | 'strong_correlation' | 'possible' | 'speculation' }
type Diagnosis = {
  severity: string
  category: string
  title: string
  summary: string
  observations: string[]
  evidence: string[]
  possible_causes: Cause[]
  confidence: 'low' | 'medium' | 'high'
  recommended_actions: string[]
  affected_components: string[]
  requires_human_action: true
}

type Incident = {
  id: number
  hospital_id: number | null
  hospital_name: string | null
  fingerprint: string
  severity: string
  category: string
  title: string
  description: string
  status: string
  ai_summary: string | null
  ai_confidence: string | null
  ai_payload: Diagnosis | null
  first_seen: string
  last_seen: string
  occurrence_count: number
  resolved_at: string | null
  resolved_by: string | null
  resolution_notes: string | null
}

const STRENGTH_LABEL: Record<Cause['strength'], { label: string; cls: string }> = {
  confirmed_evidence: { label: 'Confirmed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-300' },
  strong_correlation: { label: 'Strong correlation', cls: 'bg-cyan-50 text-cyan-700 border-cyan-300' },
  possible: { label: 'Possible', cls: 'bg-amber-50 text-amber-700 border-amber-300' },
  speculation: { label: 'Speculation', cls: 'bg-slate-100 text-slate-600 border-slate-300' },
}

class NotFoundError extends Error {}

async function fetchIncident(id: number): Promise<Incident> {
  const res = await fetch(`/api/saas-admin/monitoring/incidents/${id}`, { cache: 'no-store' })
  const json = await res.json()
  if (res.status === 404) throw new NotFoundError('Not found')
  if (!res.ok || !json.success) throw new Error(json.message ?? 'Load failed')
  return json.data as Incident
}

const ACTIONS: { status: string; label: string; icon: typeof Search; cls: string; primary?: boolean }[] = [
  { status: 'new', label: 'Mark new', icon: AlertTriangle, cls: 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50' },
  {
    status: 'investigating',
    label: 'Investigating',
    icon: Search,
    cls: 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100',
  },
  {
    status: 'acknowledged',
    label: 'Acknowledge',
    icon: Eye,
    cls: 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100',
  },
  {
    status: 'resolved',
    label: 'Resolve',
    icon: CheckCircle2,
    cls: 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
    primary: true,
  },
  {
    status: 'ignored',
    label: 'Ignore',
    icon: EyeOff,
    cls: 'border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100',
  },
]

export default function MonitoringIncident({ incidentId }: { incidentId: number }) {
  const [data, setData] = useState<Incident | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [notes, setNotes] = useState('')

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/saas-admin/monitoring/incidents/${incidentId}`, { cache: 'no-store' })
      const json = await res.json()
      if (res.status === 404) {
        setNotFound(true)
        return
      }
      if (!res.ok || !json.success) throw new Error(json.message ?? 'Load failed')
      setData(json.data as Incident)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed')
    } finally {
      setLoading(false)
    }
  }, [incidentId])

  useEffect(() => {
    let cancelled = false
    void fetchIncident(incidentId)
      .then((d) => {
        if (cancelled) return
        setData(d)
        setError(null)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        if (e instanceof NotFoundError) {
          setNotFound(true)
        } else {
          setError(e instanceof Error ? e.message : 'Load failed')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [incidentId])

  async function changeStatus(status: string) {
    setBusy(status)
    setError(null)
    try {
      const res = await fetch(`/api/saas-admin/monitoring/incidents/${incidentId}/status`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status, notes: notes.trim() || undefined }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) throw new Error(json.message ?? 'Update failed')
      setNotes('')
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed')
    } finally {
      setBusy(null)
    }
  }

  if (notFound) {
    return (
      <div className="flex flex-col gap-2.5">
        <BackLink href="/saas-admin/monitoring/incidents" label="Back to incidents" />
        <EmptyState message="Incident not found." />
      </div>
    )
  }

  if (loading && !data) return null

  if (!data) {
    return (
      <div className="flex flex-col gap-2.5">
        <BackLink href="/saas-admin/monitoring/incidents" label="Back to incidents" />
        {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div> : null}
      </div>
    )
  }

  const d = data.ai_payload
  const aiTitle = data.ai_summary ?? d?.summary ?? data.title
  const isOpen = data.status !== 'resolved' && data.status !== 'ignored'

  return (
    <div className="flex flex-col gap-2.5">
      <BackLink href="/saas-admin/monitoring/incidents" label="Back to incidents" />

      <PageHeader
        title={data.title}
        subtitle={`${data.hospital_name ?? 'Shared database'} · ${data.category} · occurred ${data.occurrence_count}x between ${fmtDate(data.first_seen)} and ${fmt(data.last_seen)}`}
        icon={<AlertTriangle className="h-5 w-5" />}
        gradient="linear-gradient(135deg,#ef4444,#b91c1c)"
        actions={<IncidentStatusBadge status={data.status} />}
      />

      {error ? <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div> : null}

      {/* deterministic + (optional) AI summary */}
      <div className="grid shrink-0 grid-cols-1 gap-2.5 lg:grid-cols-3">
        <Card title="Coordinator summary" icon={<Lightbulb className="h-4 w-4" />} className="lg:col-span-2">
          <p className="text-[13px] font-medium leading-relaxed text-slate-700">{aiTitle}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <SeverityBadge severity={data.severity} />
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              Confidence: {data.ai_confidence ?? d?.confidence ?? '—'}
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 capitalize">
              Category: {data.category}
            </span>
          </div>
          {d?.affected_components.length ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <ClipboardList className="h-3.5 w-3.5 text-slate-400" />
              {d.affected_components.map((c) => (
                <span key={c} className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 capitalize">
                  {c}
                </span>
              ))}
            </div>
          ) : null}
        </Card>

        <Card title="Timeline" icon={<FlaskConical className="h-4 w-4" />}>
          <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[11px] font-semibold text-slate-600">
            <span className="text-slate-400">First seen</span>
            <span className="tabular-nums">{fmt(data.first_seen)}</span>
            <span className="text-slate-400">Last seen</span>
            <span className="tabular-nums">{fmt(data.last_seen)}</span>
            <span className="text-slate-400">Occurrences</span>
            <span className="tabular-nums">{data.occurrence_count}</span>
            {data.resolved_at ? (
              <>
                <span className="text-slate-400">Resolved</span>
                <span className="tabular-nums">
                  {fmt(data.resolved_at)} · {data.resolved_by}
                </span>
              </>
            ) : null}
          </div>
        </Card>
      </div>

      {/* operator controls */}
      {isOpen ? (
        <Card
          title="Operator action"
          icon={<Wrench className="h-4 w-4" />}
          actions={
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-amber-600">
              <ShieldCheck className="h-3.5 w-3.5" />
              Status only affects this panel — the observed systems were never touched
            </span>
          }
        >
          <div className="flex flex-wrap gap-2">
            {ACTIONS.map((a) => (
              <button
                key={a.status}
                type="button"
                disabled={busy !== null}
                onClick={() => void changeStatus(a.status)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-black transition-colors disabled:opacity-60 ${a.cls} ${
                  busy === a.status ? 'animate-pulse' : ''
                }`}
              >
                <a.icon className="h-4 w-4" />
                {busy === a.status ? 'Saving…' : a.label}
              </button>
            ))}
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Resolution / handoff notes (optional)"
              className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </Card>
      ) : (
        <Card title="Resolution record" icon={<CheckCircle2 className="h-4 w-4" />}>
          <p className="text-xs font-semibold text-slate-600">
            This incident is closed ({data.resolved_by ? `by ${data.resolved_by}` : 'no actor recorded'}). It will not be
            reopened by the collector; a future finding creates a new incident.
          </p>
          {data.resolution_notes ? (
            <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-[12px] text-slate-600">{data.resolution_notes}</p>
          ) : null}
          {data.status === 'ignored' ? (
            <p className="mt-2 text-[11px] font-semibold text-slate-500">
              Ignored findings stay visible in history for auditing; they are excluded from the open-incident counts.
            </p>
          ) : null}
        </Card>
      )}

      {/* structured diagnosis */}
      {d ? (
        <div className="grid shrink-0 grid-cols-1 gap-2.5 lg:grid-cols-2">
          <Card title="Evidence" icon={<Search className="h-4 w-4" />}>
            <ul className="flex flex-col gap-1.5">
              {d.evidence.map((e, i) => (
                <li key={i} className="flex items-start gap-2 text-[12px] text-slate-700">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                  <code className="break-all rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">{e}</code>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Observations" icon={<FlaskConical className="h-4 w-4" />}>
            <div className="flex flex-wrap gap-1.5">
              {d.observations.map((o, i) => (
                <code key={i} className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-700">
                  {o}
                </code>
              ))}
            </div>
          </Card>

          <Card title="Possible causes" icon={<FlaskConical className="h-4 w-4" />}>
            <ul className="flex flex-col gap-2">
              {d.possible_causes.map((c, i) => {
                const s = STRENGTH_LABEL[c.strength] ?? STRENGTH_LABEL.possible
                return (
                  <li key={i} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2">
                    <span className="text-[12px] font-semibold text-slate-700">{c.cause}</span>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-black ${s.cls}`}>{s.label}</span>
                  </li>
                )
              })}
            </ul>
          </Card>

          <Card title="Recommended manual steps" icon={<Wrench className="h-4 w-4" />}>
            <ol className="flex flex-col gap-1.5">
              {d.recommended_actions.map((a, i) => (
                <li key={i} className="flex items-start gap-2 text-[12px] leading-relaxed text-slate-700">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-cyan-400 text-[10px] font-black text-white">
                    {i + 1}
                  </span>
                  {a}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      ) : (
        <Card title="Structured diagnosis" icon={<Search className="h-4 w-4" />}>
          <EmptyState message="This incident has no structured diagnosis payload." />
        </Card>
      )}

      {/* associations */}
      <Card title="Related" icon={<Building2 className="h-4 w-4" />}>
        {data.hospital_id !== null ? (
          <Link
            href={`/saas-admin/monitoring/hospitals/${data.hospital_id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-600"
          >
            Monitor this tenant <ChevronRight2 />
          </Link>
        ) : (
          <p className="text-[12px] font-semibold text-slate-500">
            Database-wide finding — not attributable to any single tenant.
          </p>
        )}
      </Card>
    </div>
  )
}

function ChevronRight2() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="m9 18 6-6-6-6" />
    </svg>
  )
}