import 'server-only'

import { prisma } from '@/lib/prisma'
import { assertReadOnly } from './safety'
import { listApiErrorGroups, type ApiErrorGroup } from '@/lib/api-log'
import { readTenantActionBreakdown } from './db'
import { type Diagnosis, SEVERITY_ORDER } from './types'

/**
 * Read model for the Monitoring panel. Everything here is SELECT-only over the
 * `monitoring_*` tables (which the collector owns) plus the `hospital`
 * registry for display names. No writes.
 */

export type IncidentListItem = {
  id: number
  hospital_id: number | null
  hospital_name: string | null
  severity: string
  category: string
  title: string
  status: string
  ai_confidence: string | null
  first_seen: Date
  last_seen: Date
  occurrence_count: number
}

export type DashboardData = {
  collectedAt: Date | null
  cycleId: string | null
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
    /** True when this snapshot predates the latest cycle (last-known, not fresh). */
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
      collected_at: Date
      /** True when this snapshot predates the latest cycle. */
      stale: boolean
    } | null
    open_incidents: number
  }[]
  incidents: {
    totalOpen: number
    bySeverity: { severity: string; count: number }[]
    recent: IncidentListItem[]
  }
  /** Top API error fingerprints in the trailing 24h (all scopes). */
  apiErrors: ApiErrorGroup[]
  system: {
    lastResult: string
    lastRun: Date | null
    lastDurationMs: number | null
    latestDetails: string | null
    runs24h: number
    health: SystemHealth
  }
}

const OPEN_STATUSES = { notIn: ['resolved', 'ignored'] }

async function hospitalNameMap(): Promise<Map<number, string>> {
  const rows = await prisma.hospital.findMany({ select: { hospital_id: true, hospital_name: true } })
  return new Map(rows.map((r) => [r.hospital_id, r.hospital_name]))
}

type IncidentRowWithName = {
  id: number
  hospital_id: number | null
  severity: string
  category: string
  title: string
  status: string
  ai_confidence: string | null
  first_seen: Date
  last_seen: Date
  occurrence_count: number
  hospital_name: string | null
}

function toListItem(i: IncidentRowWithName): IncidentListItem {
  return {
    id: i.id,
    hospital_id: i.hospital_id,
    hospital_name: i.hospital_name,
    severity: i.severity,
    category: i.category,
    title: i.title,
    status: i.status,
    ai_confidence: i.ai_confidence,
    first_seen: i.first_seen,
    last_seen: i.last_seen,
    occurrence_count: i.occurrence_count,
  }
}

export async function getDashboardData(): Promise<DashboardData> {
  const latestRun = await prisma.monitoring_execution_log.findFirst({ orderBy: { id: 'desc' } })

  const cycleId = latestRun?.cycle_id ?? null
  const collectedAt = latestRun?.finished_at ?? latestRun?.started_at ?? null
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const runs24h = await prisma.monitoring_execution_log.count({
    where: { started_at: { gte: since24h } },
  })

  let database: DashboardData['database'] = null
  // Prefer this cycle's snapshot, but fall back to the most recent one: a
  // failed/partial cycle or pruned rows must degrade to last-known data with
  // `stale: true`, never to a blank ("unknown") panel.
  const dbSnap =
    (cycleId
      ? await prisma.monitoring_health_snapshot.findFirst({
          where: { cycle_id: cycleId, hospital_id: null, scope: 'database' },
          orderBy: { id: 'desc' },
        })
      : null) ??
    (await prisma.monitoring_health_snapshot.findFirst({
      where: { hospital_id: null, scope: 'database' },
      orderBy: { id: 'desc' },
    }))
  if (dbSnap) {
    const commits = await prisma.monitoring_metric.findFirst({
      where: { hospital_id: null, scope: 'database', metric_name: 'db.commits_per_min' },
      orderBy: { recorded_at: 'desc' },
    })
    database = {
      db_status: dbSnap.db_status,
      app_status: dbSnap.app_status,
      api_status: dbSnap.api_status,
      activity_level: dbSnap.activity_level,
      activity_count: dbSnap.activity_count,
      error_count: dbSnap.error_count,
      connection_count: dbSnap.connection_count,
      commitsPerMin: commits?.metric_value ?? 0,
      activityPct: dbSnap.activity_pct,
      stale: dbSnap.cycle_id !== cycleId,
    }
  }

  const hospitals = await prisma.hospital.findMany({
    select: { hospital_id: true, hospital_name: true },
    orderBy: { hospital_id: 'asc' },
  })

  let latestSnaps: Awaited<ReturnType<typeof readTenantSnapshots>> = []
  if (cycleId) {
    latestSnaps = await readTenantSnapshots(cycleId)
  }
  if (latestSnaps.length === 0) {
    // Same last-known fallback per tenant (see database fallback above).
    const latestIds = await prisma.monitoring_health_snapshot.groupBy({
      by: ['hospital_id'],
      where: { scope: 'tenant', hospital_id: { not: null } },
      _max: { id: true },
    })
    const ids = latestIds
      .map((r) => r._max.id)
      .filter((v): v is number => v !== null)
    if (ids.length > 0) {
      latestSnaps = await prisma.monitoring_health_snapshot.findMany({
        where: { id: { in: ids } },
      })
    }
  }
  const snapByHospital = new Map(latestSnaps.map((s) => [s.hospital_id, s]))

  const incidents = await prisma.monitoring_incident.findMany({
    where: { status: OPEN_STATUSES },
    orderBy: [{ severity: 'desc' }, { last_seen: 'desc' }],
    take: 50,
  })
  const openCount = await prisma.monitoring_incident.count({
    where: { status: OPEN_STATUSES },
  })
  const severitySql = `SELECT severity, COUNT(*)::int AS count
       FROM monitoring_incident
      WHERE status NOT IN ('resolved', 'ignored')
      GROUP BY severity`
  assertReadOnly(severitySql)
  const severityRows = await prisma.$queryRawUnsafe<{ severity: string; count: number }[]>(severitySql)
  const severityRank = (s: string) => SEVERITY_ORDER[s as keyof typeof SEVERITY_ORDER] ?? -1
  const bySeverity = severityRows.sort((a, b) => severityRank(b.severity) - severityRank(a.severity))

  const openByHospital = new Map<number, number>()
  for (const i of incidents) {
    if (i.hospital_id !== null) {
      openByHospital.set(i.hospital_id, (openByHospital.get(i.hospital_id) ?? 0) + 1)
    }
  }

  const names = await hospitalNameMap()
  const hospitalGrid = hospitals.map((h) => {
    const snap = snapByHospital.get(h.hospital_id)
    return {
      hospital_id: h.hospital_id,
      hospital_name: h.hospital_name,
      latest: snap
        ? {
            db_status: snap.db_status,
            app_status: snap.app_status,
            api_status: snap.api_status,
            activity_level: snap.activity_level,
            activity_count: snap.activity_count,
            error_count: snap.error_count,
            error_rate: snap.error_rate,
            activity_pct: snap.activity_pct,
            collected_at: snap.collected_at,
            stale: snap.cycle_id !== cycleId,
          }
        : null,
      open_incidents: openByHospital.get(h.hospital_id) ?? 0,
    }
  })

  const recent = incidents.slice(0, 10).map((i) => {
    const name = i.hospital_id === null ? null : (names.get(i.hospital_id) ?? null)
    return toListItem({ ...i, hospital_name: name })
  })

  return {
    collectedAt,
    cycleId,
    database,
    hospitals: hospitalGrid,
    incidents: { totalOpen: openCount, bySeverity, recent },
    apiErrors: await listApiErrorGroups(24, 10),
    system: {
      lastResult: latestRun?.result ?? 'never',
      lastRun: collectedAt,
      lastDurationMs: latestRun?.duration_ms ?? null,
      latestDetails: latestRun?.details ?? null,
      runs24h,
      health: await getSystemHealth(),
    },
  }
}

export type SystemHealth = {
  lastCycle: { result: string; at: Date | null; durationMs: number | null; trigger: string | null } | null
  lastSuccessful: { result: string; at: Date | null; durationMs: number | null } | null
  checks24h: { success: number; failed: number; total: number }
  monitoringLatency: { avg24hMs: number | null; lastMs: number | null }
  aiAnalysis: { calls24h: number; failed24h: number; callsAll: number; failedAll: number }
  monitoringRows: { table: string; rows: number }[]
  monitoringRowsTotal: number
  queueBacklog: number
  scheduler: 'cron' | 'manual' | 'never'
  schedulerNote: string
}

const EXEC_COMPLETED = { not: 'running' as const }

/**
 * §44 "Monitoring System Health" read model. Everything is derived from the
 * `monitoring_execution_log` audit trail plus row counts of the monitoring
 * tables the collector owns — a measure of the DB usage monitoring itself
 * generates. Read-only.
 */
export async function getSystemHealth(): Promise<SystemHealth> {
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000)

  const [lastCycle, lastSuccessful, success24h, failed24h, cron24h, avgMs, aiSum24h, aiSumAll, running] =
    await Promise.all([
      prisma.monitoring_execution_log.findFirst({ orderBy: { id: 'desc' } }),
      prisma.monitoring_execution_log.findFirst({
        where: { result: { in: ['success', 'partial'] } },
        orderBy: { id: 'desc' },
      }),
      prisma.monitoring_execution_log.count({
        where: { started_at: { gte: since24h }, result: { in: ['success', 'partial'] } },
      }),
      prisma.monitoring_execution_log.count({
        where: { started_at: { gte: since24h }, result: 'failed' },
      }),
      prisma.monitoring_execution_log.count({
        where: { started_at: { gte: since24h }, trigger: 'cron' },
      }),
      prisma.monitoring_execution_log.aggregate({
        where: { started_at: { gte: since24h }, result: EXEC_COMPLETED },
        _avg: { duration_ms: true },
      }),
      prisma.monitoring_execution_log.aggregate({
        where: { started_at: { gte: since24h } },
        _sum: { ai_calls: true, ai_failed: true },
      }),
      prisma.monitoring_execution_log.aggregate({
        _sum: { ai_calls: true, ai_failed: true },
      }),
      prisma.monitoring_execution_log.count({ where: { result: 'running' } }),
    ])

  const [snapshots, metrics, incidents, queries, executions, providers] = await Promise.all([
    prisma.monitoring_health_snapshot.count(),
    prisma.monitoring_metric.count(),
    prisma.monitoring_incident.count(),
    prisma.monitoring_query_observation.count(),
    prisma.monitoring_execution_log.count(),
    prisma.ai_provider.count(),
  ])
  const monitoringRows = [
    { table: 'health_snapshot', rows: snapshots },
    { table: 'metric', rows: metrics },
    { table: 'incident', rows: incidents },
    { table: 'query_observation', rows: queries },
    { table: 'execution_log', rows: executions },
    { table: 'ai_provider', rows: providers },
  ].filter((r) => r.rows > 0)

  return {
    lastCycle: lastCycle
      ? {
          result: lastCycle.result,
          at: lastCycle.finished_at ?? lastCycle.started_at,
          durationMs: lastCycle.duration_ms,
          trigger: lastCycle.trigger,
        }
      : null,
    lastSuccessful: lastSuccessful
      ? {
          result: lastSuccessful.result,
          at: lastSuccessful.finished_at ?? lastSuccessful.started_at,
          durationMs: lastSuccessful.duration_ms,
        }
      : null,
    checks24h: {
      success: success24h,
      failed: failed24h,
      total: success24h + failed24h,
    },
    monitoringLatency: {
      avg24hMs: avgMs._avg.duration_ms ?? null,
      lastMs: lastCycle?.duration_ms ?? null,
    },
    aiAnalysis: {
      calls24h: aiSum24h._sum.ai_calls ?? 0,
      failed24h: aiSum24h._sum.ai_failed ?? 0,
      callsAll: aiSumAll._sum.ai_calls ?? 0,
      failedAll: aiSumAll._sum.ai_failed ?? 0,
    },
    monitoringRows,
    monitoringRowsTotal: monitoringRows.reduce((a, r) => a + r.rows, 0),
    queueBacklog: running,
    scheduler: cron24h > 0 ? 'cron' : lastCycle ? 'manual' : 'never',
    schedulerNote:
      cron24h > 0
        ? 'A scheduled (cron) trigger produced at least one collection in the last 24h.'
        : 'No cron-triggered collection in the last 24h — collections are manual or API-invoked only.',
  }
}

async function readTenantSnapshots(cycleId: string) {
  return prisma.monitoring_health_snapshot.findMany({
    where: { cycle_id: cycleId, scope: 'tenant', hospital_id: { not: null } },
    orderBy: { hospital_id: 'asc' },
  })
}

export async function getHospitalDetail(hospitalId: number) {
  const hospital = await prisma.hospital.findUnique({
    where: { hospital_id: hospitalId },
    select: { hospital_id: true, hospital_name: true },
  })
  if (!hospital) return null

  const latestRun = await prisma.monitoring_execution_log.findFirst({ orderBy: { id: 'desc' } })

  const latest = await prisma.monitoring_health_snapshot.findFirst({
    where: { hospital_id: hospitalId, scope: 'tenant' },
    orderBy: { id: 'desc' },
  })

  // Shared-database context: this tenant lives on the shared Postgres, so DB
  // connections, commit rate and slow queries affect it directly.
  const dbSnap = await prisma.monitoring_health_snapshot.findFirst({
    where: { hospital_id: null, scope: 'database' },
    orderBy: { id: 'desc' },
  })
  const [commits, activeQueries, slowPatterns] = await Promise.all([
    prisma.monitoring_metric.findFirst({
      where: { hospital_id: null, scope: 'database', metric_name: 'db.commits_per_min' },
      orderBy: { recorded_at: 'desc' },
    }),
    prisma.monitoring_metric.findFirst({
      where: { hospital_id: null, scope: 'database', metric_name: 'db.active_queries' },
      orderBy: { recorded_at: 'desc' },
    }),
    prisma.monitoring_query_observation.count({
      where: { observed_at: { gte: new Date(Date.now() - 24 * 3_600_000) } },
    }),
  ])

  // Status timeline: last 14 tenant snapshots, newest first.
  const timeline = await prisma.monitoring_health_snapshot.findMany({
    where: { hospital_id: hospitalId, scope: 'tenant' },
    orderBy: { id: 'desc' },
    take: 14,
    select: {
      db_status: true,
      app_status: true,
      api_status: true,
      activity_level: true,
      activity_count: true,
      error_count: true,
      collected_at: true,
    },
  })

  // What this hospital has been doing in the trailing hour (aggregates only).
  let actionBreakdown: { action: string; count: number }[] = []
  try {
    actionBreakdown = await readTenantActionBreakdown(hospitalId, 60)
  } catch {
    actionBreakdown = []
  }

  const activityTrend = await prisma.monitoring_metric.findMany({
    where: { hospital_id: hospitalId, scope: 'tenant', metric_name: 'application.activity_per_min' },
    orderBy: { recorded_at: 'asc' },
    take: 120,
  })
  const errorTrend = await prisma.monitoring_metric.findMany({
    where: { hospital_id: hospitalId, scope: 'tenant', metric_name: 'application.errors_in_window' },
    orderBy: { recorded_at: 'asc' },
    take: 120,
  })

  const incidents = await prisma.monitoring_incident.findMany({
    where: { hospital_id: hospitalId },
    orderBy: [{ severity: 'desc' }, { last_seen: 'desc' }],
    take: 25,
  })
  const openCount = await prisma.monitoring_incident.count({
    where: { hospital_id: hospitalId, status: OPEN_STATUSES },
  })

  return {
    hospital,
    latest: latest ? { ...latest, stale: latest.cycle_id !== latestRun?.cycle_id } : null,
    database: dbSnap
      ? {
          db_status: dbSnap.db_status,
          activity_level: dbSnap.activity_level,
          activity_count: dbSnap.activity_count,
          connection_count: dbSnap.connection_count,
          commitsPerMin: commits?.metric_value ?? 0,
          activityPct: dbSnap.activity_pct,
          activeQueries: activeQueries?.metric_value ?? 0,
          slowPatterns,
          collected_at: dbSnap.collected_at,
          stale: dbSnap.cycle_id !== latestRun?.cycle_id,
        }
      : null,
    timeline,
    actionBreakdown,
    activityTrend: activityTrend.map((m) => ({ at: m.recorded_at, value: m.metric_value, baseline: m.baseline })),
    errorTrend: errorTrend.map((m) => ({ at: m.recorded_at, value: m.metric_value, threshold: m.threshold })),
    incidents: incidents.map((i) => ({ ...i, ai_payload: i.ai_payload as Diagnosis | null })),
    openCount,
  }
}

export async function getIncident(id: number) {
  const incident = await prisma.monitoring_incident.findUnique({ where: { id } })
  if (!incident) return null
  let hospitalName: string | null = null
  if (incident.hospital_id !== null) {
    const h = await prisma.hospital.findUnique({
      where: { hospital_id: incident.hospital_id },
      select: { hospital_name: true },
    })
    hospitalName = h?.hospital_name ?? null
  }
  return { ...incident, hospital_name: hospitalName, ai_payload: incident.ai_payload as Diagnosis | null }
}

export async function listIncidents(opts: { status?: string; hospitalId?: number; limit?: number }) {
  const where: {
    status?: object
    hospital_id?: number
  } = {}
  if (opts.status) where.status = { equals: opts.status }
  if (opts.hospitalId !== undefined) where.hospital_id = opts.hospitalId
  const rows = await prisma.monitoring_incident.findMany({
    where,
    orderBy: [{ severity: 'desc' }, { last_seen: 'desc' }],
    take: opts.limit ?? 50,
  })
  const names = await hospitalNameMap()
  return rows.map((i) => toListItem({ ...i, hospital_name: i.hospital_id === null ? null : (names.get(i.hospital_id) ?? null) }))
}

export async function getExecutionLogs(opts: { limit?: number }) {
  return prisma.monitoring_execution_log.findMany({
    orderBy: { id: 'desc' },
    take: opts.limit ?? 20,
  })
}