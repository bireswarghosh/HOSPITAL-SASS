import 'server-only'

import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { getMonitoringSettings, type MonitoringSettings } from './settings'
import {
  readDbCounters,
  readActiveQueries,
  readTenantActivity,
  readTenantErrors,
  readTopQueries,
} from './db'
import { countApiErrors } from '@/lib/api-log'
import { runDiagnosis, assessHealth } from './diagnosis'
import { upsertIncident } from './incidents'
import { refineSummary } from './llm'
import { getActiveLlmProvider } from '@/lib/ai/store'
import type { Diagnosis, CollectionTrigger, ExecutionResult } from './types'

/**
 * One idempotent collection cycle (Levels 1-3 of the layered strategy).
 *
 * The cycle reads cheap telemetry (database counters, connection/query count,
 * one grouped COUNT(*) over activity_log), differences cumulative counters
 * against the previous cycle, writes health snapshots + metric series, runs
 * the deterministic diagnosis, and upserts deduplicated incidents. It never
 * writes outside the `monitoring_*` tables.
 *
 * Safe to retry: every write belongs to this cycle; a re-run of the same
 * cycle rebuilds identical rows (they are deleted first, but each run uses a
 * fresh cycle id, so retries are purely additive and the partial-index
 * deduplication on incidents keeps them idempotent).
 */

const WINDOW_MINUTES = 5

async function metricBaseline(options: {
  hospitalId: number | null
  scope: string
  name: string
}): Promise<number | undefined> {
  const rows = await prisma.monitoring_metric.findMany({
    where: { hospital_id: options.hospitalId, scope: options.scope, metric_name: options.name },
    select: { metric_value: true },
    orderBy: { recorded_at: 'desc' },
    take: 12,
  })
  if (rows.length === 0) return undefined
  return rows.reduce((a, r) => a + r.metric_value, 0) / rows.length
}

async function latestCumulative(name: string): Promise<number | undefined> {
  const row = await prisma.monitoring_metric.findFirst({
    where: { hospital_id: null, scope: 'database', metric_name: name },
    select: { metric_value: true },
    orderBy: { recorded_at: 'desc' },
  })
  return row?.metric_value
}

export type CollectionResult = {
  cycleId: string
  result: ExecutionResult
  warningCount: number
  snapshots: number
  incidentsCreated: number
  incidentsUpdated: number
  aiCalls: number
  aiFailed: number
  hospitals: number
  durationMs: number
}

export async function runCollectionCycle(
  opts: { trigger: CollectionTrigger; settings?: MonitoringSettings } = { trigger: 'api' }
): Promise<CollectionResult> {
  const settings = opts.settings ?? (await getMonitoringSettings())
  const aiProvider =
    settings.ai_analysis_enabled ? await getActiveLlmProvider() : null
  const cycleId = randomUUID().replace(/-/g, '').slice(0, 32)
  const startedAt = new Date()
  const warnings: string[] = []
  const windowMin = Math.max(1, Math.floor((settings.basic_check_interval_sec || WINDOW_MINUTES * 60) / 60))

  // §44 observability: count LLM refinement usage per cycle so the Monitoring
  // System Health panel can report AI analysis counts and AI failures.
  let aiCalls = 0
  let aiFailed = 0

  async function refineIncident(diagnosis: Diagnosis, hospitalLabel: string, incidentId: number) {
    if (!aiProvider) return { called: false, failed: false }
    aiCalls += 1
    try {
      const summary = await refineSummary(
        {
          hospital: hospitalLabel,
          severity: diagnosis.severity,
          category: diagnosis.category,
          title: diagnosis.title,
          observations: diagnosis.observations,
          evidence: diagnosis.evidence,
          possible_causes: diagnosis.possible_causes.map((c) => c.cause),
          confidence: diagnosis.confidence,
          recommended_actions: diagnosis.recommended_actions,
        }
      )
      if (summary) {
        await prisma.monitoring_incident.update({
          where: { id: incidentId },
          data: { ai_summary: summary, ai_confidence: 'high' },
        })
        return { called: true, failed: false }
      }
      aiFailed += 1
      return { called: true, failed: true }
    } catch {
      // Refinement is best-effort; the deterministic summary already stands.
      aiFailed += 1
      return { called: true, failed: true }
    }
  }

  const logRow = await prisma.monitoring_execution_log.create({
    data: { cycle_id: cycleId, trigger: opts.trigger, started_at: startedAt },
  })

  let created = 0
  let updated = 0
  let snapshots = 0
  let hospitals = 0
  let result: ExecutionResult = 'success'

  try {
    if (!settings.enabled) {
      result = 'skipped'
      await prisma.monitoring_execution_log.update({
        where: { id: logRow.id },
        data: { finished_at: new Date(), result: 'skipped', details: JSON.stringify({ reason: 'disabled' }) },
      })
      return { cycleId, result, warningCount: 0, snapshots: 0, incidentsCreated: 0, incidentsUpdated: 0, aiCalls: 0, aiFailed: 0, hospitals: 0, durationMs: 0 }
    }

    // ---------------- telemetry (SELECT only) -------------------------------------------------
    let counters
    let activeQueries = 0
    let tenantActivity: Awaited<ReturnType<typeof readTenantActivity>> = []
    let tenantErrors: Awaited<ReturnType<typeof readTenantErrors>> = []
    let topQueries: Awaited<ReturnType<typeof readTopQueries>> = []
    let api5xx = 0
    let api4xx = 0

    try {
      counters = await readDbCounters()
    } catch (e) {
      warnings.push(`db counters failed: ${e instanceof Error ? e.message : 'error'}`)
    }
    try {
      activeQueries = await readActiveQueries()
    } catch {
      warnings.push('active-query count failed')
    }
    try {
      tenantActivity = await readTenantActivity(windowMin)
    } catch {
      warnings.push('tenant activity aggregation failed')
    }
    try {
      tenantErrors = await readTenantErrors(windowMin)
    } catch {
      warnings.push('tenant error aggregation failed')
    }
    try {
      topQueries = await readTopQueries(10)
    } catch {
      warnings.push('pg_stat_statements unavailable')
    }
    try {
      const api = await countApiErrors(windowMin)
      api5xx = api.errors5xx
      api4xx = api.errors4xx
    } catch {
      warnings.push('api error log read failed')
    }

    const slowQueries = topQueries.filter((q) => q.avg_ms >= settings.slow_query_threshold_ms)

    if (!counters) {
      result = 'failed'
    } else {
      // ---------------- database-wide metrics (counters are differenced) ----------------------
      const prevCommits = await latestCumulative('db.cumulative_commits')
      const prevRollbacks = await latestCumulative('db.cumulative_rollbacks')
      const prevDeadlocks = await latestCumulative('db.cumulative_deadlocks')
      const prevTempFiles = await latestCumulative('db.cumulative_temp_files')

      const commitsDelta = prevCommits === undefined ? 0 : Math.max(0, counters.commits - prevCommits)
      const rollbacksDelta = prevRollbacks === undefined ? 0 : Math.max(0, counters.rollbacks - prevRollbacks)
      const deadlocksDelta = prevDeadlocks === undefined ? 0 : Math.max(0, counters.deadlocks - prevDeadlocks)

      const commitsPerMin = commitsDelta / windowMin
      const rollbacksPerMin = rollbacksDelta / windowMin
      const commitsBaseline = (await metricBaseline({ hospitalId: null, scope: 'database', name: 'db.commits_per_min' })) ?? 0

      const dbSignals = {
        hospitalId: null as number | null,
        connections: counters.numbackends,
        activeQueries,
        commitsPerMin,
        commitsBaseline,
        deadlocksInWindow: deadlocksDelta,
        slowQueryCount: slowQueries.length,
        api5xx,
        api4xx,
      }
      const dbAssessment = assessHealth(dbSignals, settings)
      const dbDiagnoses = runDiagnosis(dbSignals, settings)

      const dbRows = await prisma.monitoring_health_snapshot.createMany({
        data: [
          {
            cycle_id: cycleId,
            hospital_id: null,
            scope: 'database',
            db_status: dbAssessment.db_status,
            app_status: 'unknown',
            api_status: dbAssessment.api_status,
            activity_level: commitsPerMin > 0 && commitsBaseline > 0 && commitsPerMin >= commitsBaseline ? 'elevated' : 'normal',
            activity_count: commitsDelta,
            error_count: 0,
            error_rate: 0,
            connection_count: counters.numbackends,
            response_time_ms: 0,
            activity_pct: commitsBaseline > 0 ? (commitsPerMin - commitsBaseline) / commitsBaseline * 100 : 0,
            collected_at: new Date(),
          },
        ],
      })
      snapshots += dbRows.count

      await prisma.monitoring_metric.createMany({
        data: [
          { hospital_id: null, scope: 'database', metric_name: 'db.cumulative_commits', metric_value: counters.commits, baseline: prevCommits ?? 0, threshold: 0, unit: 'rows' },
          { hospital_id: null, scope: 'database', metric_name: 'db.cumulative_rollbacks', metric_value: counters.rollbacks, baseline: prevRollbacks ?? 0, threshold: 0, unit: 'rows' },
          { hospital_id: null, scope: 'database', metric_name: 'db.cumulative_deadlocks', metric_value: counters.deadlocks, baseline: prevDeadlocks ?? 0, threshold: 0, unit: 'rows' },
          { hospital_id: null, scope: 'database', metric_name: 'db.cumulative_temp_files', metric_value: counters.temp_files, baseline: prevTempFiles ?? 0, threshold: 0, unit: 'files' },
          { hospital_id: null, scope: 'database', metric_name: 'db.commits_per_min', metric_value: commitsPerMin, baseline: commitsBaseline, threshold: settings.db_activity_spike_pct, unit: 'per_min' },
          { hospital_id: null, scope: 'database', metric_name: 'db.rollbacks_per_min', metric_value: rollbacksPerMin, baseline: 0, threshold: 0, unit: 'per_min' },
          { hospital_id: null, scope: 'database', metric_name: 'db.connections', metric_value: counters.numbackends, baseline: 0, threshold: settings.connection_threshold, unit: 'count' },
          { hospital_id: null, scope: 'database', metric_name: 'db.active_queries', metric_value: activeQueries, baseline: 0, threshold: 0, unit: 'count' },
          { hospital_id: null, scope: 'database', metric_name: 'db.deadlocks_in_window', metric_value: deadlocksDelta, baseline: 0, threshold: 1, unit: 'count' },
        ],
      })

      // ---------------- slow query observations (database scope, sanitized) -------------------
      if (slowQueries.length > 0) {
        await prisma.monitoring_query_observation.createMany({
          data: slowQueries.map((q) => ({
            cycle_id: cycleId,
            hospital_id: null,
            query_hash: q.query_hash,
            query_summary: q.query_summary,
            calls: q.calls,
            avg_ms: q.avg_ms,
            max_ms: q.max_ms,
            p95_ms: q.p95_ms,
            observed_at: new Date(),
          })),
        })
      }

      // ---------------- per-tenant activity / errors -------------------------------------------
      const hospitalMap = await prisma.hospital.findMany({
        select: { hospital_id: true, hospital_name: true },
      })
      const activityByHospital = new Map(tenantActivity.map((r) => [r.hospital_id, r.count]))
      const errorsByHospital = new Map(tenantErrors.map((r) => [r.hospital_id, r.count]))

      const tenantSnapshots: {
        cycle_id: string
        hospital_id: number
        scope: string
        db_status: string
        app_status: string
        api_status: string
        activity_level: string
        activity_count: number
        error_count: number
        error_rate: number
        activity_pct: number
        collected_at: Date
      }[] = []
      const tenantMetrics: {
        hospital_id: number
        scope: string
        metric_name: string
        metric_value: number
        baseline: number
        threshold: number
        unit: string
      }[] = []

      for (const hospital of hospitalMap) {
        const count = activityByHospital.get(hospital.hospital_id) ?? 0
        // Every hospital gets a snapshot every cycle — even when quiet. A
        // hospital with no activity in the window is healthy with zero
        // activity, and must never render as "unknown" for lack of a row.
        // ("Unknown" is reserved for monitoring failure, §33.)

        const errors = errorsByHospital.get(hospital.hospital_id) ?? 0
        const activityPerMin = count / windowMin
        const activityBaseline = (await metricBaseline({ hospitalId: hospital.hospital_id, scope: 'tenant', name: 'application.activity_per_min' })) ?? 0
        const activityPct = activityBaseline > 0 ? (activityPerMin - activityBaseline) / activityBaseline * 100 : 0
        const errorRatePct = count > 0 ? (errors / count) * 100 : 0

        const signals = {
          hospitalId: hospital.hospital_id,
          hospitalName: hospital.hospital_name,
          activityPerMin: Number(activityPerMin.toFixed(3)),
          activityBaseline,
          activityPct,
          errorsInWindow: errors,
          actionsInWindow: count,
          errorRatePct,
        }
        // Tenant diagnosis sees ONLY tenant-scoped signals. Database-wide
        // signals are diagnosed once, database-scope (below); the tenant
        // snapshot mirrors the shared-DB status for display only, never as a
        // finding against this tenant (spec: DB-wide metrics are never falsely
        // attributed to a hospital).
        const assessment = assessHealth(signals, settings)
        const diagnoses = runDiagnosis(signals, settings)

        hospitals += 1
        tenantSnapshots.push({
          cycle_id: cycleId,
          hospital_id: hospital.hospital_id,
          scope: 'tenant',
          db_status: dbAssessment.db_status,
          app_status: assessment.app_status,
          api_status: dbAssessment.api_status,
          activity_level: assessment.activity_level,
          activity_count: count,
          error_count: errors,
          error_rate: errorRatePct,
          activity_pct: activityPct,
          collected_at: new Date(),
        })

        if (activityBaseline !== undefined) {
          tenantMetrics.push({
            hospital_id: hospital.hospital_id,
            scope: 'tenant',
            metric_name: 'application.activity_per_min',
            metric_value: Number(activityPerMin.toFixed(3)),
            baseline: Number(activityBaseline.toFixed(3)),
            threshold: settings.db_activity_spike_pct,
            unit: 'per_min',
          })
        }
        if (errors > 0) {
          tenantMetrics.push(
            { hospital_id: hospital.hospital_id, scope: 'tenant', metric_name: 'application.errors_in_window', metric_value: errors, baseline: 0, threshold: settings.error_rate_threshold_pct, unit: 'count' },
            { hospital_id: hospital.hospital_id, scope: 'tenant', metric_name: 'application.error_rate_pct', metric_value: Number(errorRatePct.toFixed(3)), baseline: 0, threshold: settings.error_rate_threshold_pct, unit: '%' }
          )
        }

        // ---------------- tenant incidents --------------------------------------------------
        for (const d of diagnoses) {
          const signal = d.observations[0]?.split('=')[0] ?? 'application'
          const isApp = d.category === 'application'
          const res = await upsertIncident({
            hospitalId: hospital.hospital_id,
            category: d.category,
            signal: isApp ? signal : d.category,
            diagnosis: d,
            cooldownMinutes: settings.incident_cooldown_min,
          })
          if (res?.created) {
            created += 1
            await refineIncident(d, hospital.hospital_name, res.id)
          } else if (res && !res.created) updated += 1
        }
      }

      // ---------------- shared-database incidents --------------------------------------------
      for (const d of dbDiagnoses) {
        const signal =
          d.category === 'connection'
            ? 'connections'
            : d.category === 'query'
              ? 'slow_query'
              : d.category === 'api'
                ? 'server_errors'
                : (d.observations[0]?.split('=')[0] ?? 'database')
        const res = await upsertIncident({
          hospitalId: null,
          category: d.category,
          signal,
          diagnosis: d,
          cooldownMinutes: settings.incident_cooldown_min,
        })
        if (res?.created) {
          created += 1
          await refineIncident(d, 'Shared database', res.id)
        } else if (res && !res.created) updated += 1
      }

      if (tenantSnapshots.length > 0) {
        const inserted = await prisma.monitoring_health_snapshot.createMany({ data: tenantSnapshots })
        snapshots += inserted.count
      }
      if (tenantMetrics.length > 0) {
        await prisma.monitoring_metric.createMany({ data: tenantMetrics })
      }
    }

    // ---------------- retention ---------------------------------------------------------------
    try {
      const cutoff = new Date(Date.now() - settings.retention_days * 24 * 60 * 60 * 1000)
      await prisma.monitoring_health_snapshot.deleteMany({ where: { collected_at: { lt: cutoff } } })
      await prisma.monitoring_metric.deleteMany({ where: { recorded_at: { lt: cutoff } } })
      await prisma.monitoring_query_observation.deleteMany({ where: { observed_at: { lt: cutoff } } })
      await prisma.monitoring_api_log.deleteMany({ where: { occurred_at: { lt: cutoff } } })
    } catch (e) {
      warnings.push(`retention purge failed: ${e instanceof Error ? e.message : 'error'}`)
    }
  } catch (e) {
    warnings.push(`cycle failed: ${e instanceof Error ? e.message : 'error'}`)
    result = 'failed'
  }

  // ---------------- execution audit -----------------------------------------------------------
  if (result === 'success' && warnings.length > 0) result = 'partial'
  const finishedAt = new Date()
  const durationMs = finishedAt.getTime() - startedAt.getTime()
  await prisma.monitoring_execution_log.update({
    where: { id: logRow.id },
    data: {
      finished_at: finishedAt,
      result,
      hospital_count: hospitals,
      snapshot_count: snapshots,
      incident_created: created,
      incident_updated: updated,
      duration_ms: durationMs,
      ai_calls: aiCalls,
      ai_failed: aiFailed,
      details: warnings.length > 0 ? JSON.stringify({ warnings }) : null,
    },
  })

  return {
    cycleId,
    result,
    warningCount: warnings.length,
    snapshots,
    incidentsCreated: created,
    incidentsUpdated: updated,
    aiCalls,
    aiFailed,
    hospitals,
    durationMs,
  }
}