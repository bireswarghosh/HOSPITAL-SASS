import 'server-only'

import {
  type Severity,
  type HealthStatus,
  type ActivityLevel,
  type Diagnosis,
  severityOfRank,
} from './types'
import type { MonitoringSettings } from './settings'

/**
 * Deterministic diagnosis engine.
 *
 * It is the authority behind the AI panel: everything here is computed from
 * actual collected metrics, never invented. It produces one structured
 * Diagnosis per distinct detector that fired; the collector turns those into
 * incidents (deduplicated by fingerprint). Statements about a possible cause
 * are always labelled with how strong the evidence is.
 */

export type DiagnosisSignals = {
  hospitalId: number | null
  hospitalName?: string
  activityPerMin?: number
  activityBaseline?: number
  activityPct?: number
  errorsInWindow?: number
  actionsInWindow?: number
  errorRatePct?: number
  commitsPerMin?: number
  commitsBaseline?: number
  deadlocksInWindow?: number
  connections?: number
  activeQueries?: number
  slowQueryCount?: number
  /** Failed API responses observed in the window (monitoring_api_log). */
  api5xx?: number
  api4xx?: number
}

function pct(current: number | undefined, baseline: number | undefined): number {
  if (baseline && baseline > 0) return ((current ?? 0) - baseline) / baseline * 100
  return 0
}

export function runDiagnosis(input: DiagnosisSignals, s: MonitoringSettings): Diagnosis[] {
  const findings: Diagnosis[] = []
  const h = input.hospitalId
  const place = input.hospitalName ?? (h === null ? 'Shared database' : `Hospital #${h}`)

  // ---- database: connections -------------------------------------------------
  const connections = input.connections
  if (connections !== undefined && connections > s.connection_threshold) {
    const hits = connections / Math.max(1, s.connection_threshold)
    const rank = hits >= 3 ? 4 : hits >= 2 ? 3 : 2
    findings.push({
      severity: severityOfRank(rank),
      category: 'connection',
      title: `High connection count on ${place}`,
      summary: `The shared database currently has ${connections} backends, above the configured threshold of ${s.connection_threshold}.`,
      observations: [`connections=${connections}`, `threshold=${s.connection_threshold}`],
      evidence: [
        `numbackends = ${connections} vs threshold ${s.connection_threshold}`,
        hits >= 1 ? `exceeds threshold by ${Math.round((hits - 1) * 100)}%` : 'at threshold',
      ],
      possible_causes: [
        { cause: 'Increased concurrent application traffic', strength: 'possible' },
        { cause: 'Connection leak or idle sessions accumulating', strength: 'possible' },
      ],
      confidence: hits >= 2 ? 'high' : 'medium',
      recommended_actions: [
        'Review pg_stat_activity for long-running or idle sessions',
        'Check per-application connection-pool settings',
        'Correlate with any recent deployment or usage spike',
      ],
      affected_components: ['database', 'connection-pool'],
      requires_human_action: true,
    })
  }

  // ---- database: commit-rate spike -------------------------------------------
  const commitsPct = pct(input.commitsPerMin, input.commitsBaseline)
  if (input.commitsPerMin !== undefined && input.commitsBaseline !== undefined && commitsPct >= s.db_activity_spike_pct) {
    const rank = commitsPct >= s.db_activity_spike_pct * 2 ? 3 : 2
    findings.push({
      severity: severityOfRank(rank),
      category: 'database',
      title: `Database activity spike on the shared database`,
      summary: `Commit rate is ${Math.round(commitsPct)}% above the rolling baseline for ${place}.`,
      observations: [`commits/min=${input.commitsPerMin}`, `baseline=${Math.round(input.commitsBaseline ?? 0)}/min`],
      evidence: [
        `commits/min ${input.commitsPerMin} vs baseline ${Math.round(input.commitsBaseline ?? 0)}`,
        `change +${Math.round(commitsPct)}% (threshold ${s.db_activity_spike_pct}%)`,
      ],
      possible_causes: [
        { cause: 'A specific tenant or batch job issuing many writes', strength: 'strong_correlation' },
        { cause: 'Application retries following an earlier failure', strength: 'possible' },
      ],
      confidence: commitsPct >= s.db_activity_spike_pct * 2 ? 'high' : 'medium',
      recommended_actions: [
        'Check which tenants contributed most writes this window',
        'Inspect for bulk/batch operations in the window',
        'Watch for a temporal correlation with deployments',
      ],
      affected_components: ['database'],
      requires_human_action: true,
    })
  }

  // ---- database: deadlocks ----------------------------------------------------
  const deadlocks = input.deadlocksInWindow
  if (deadlocks && deadlocks > 0) {
    findings.push({
      severity: deadlocks >= 3 ? 'critical' : deadlocks >= 2 ? 'high' : 'medium',
      category: 'database',
      title: `Deadlocks detected on the shared database`,
      summary: `${deadlocks} deadlock${deadlocks === 1 ? '' : 's'} observed in the last window. Transactions are being rolled back.`,
      observations: [`deadlocks=${deadlocks}`],
      evidence: ['pg_stat_database.deadlocks delta > 0', `count=${deadlocks}`],
      possible_causes: [
        { cause: 'Two or more transactions locking rows in conflicting order', strength: 'strong_correlation' },
        { cause: 'A long transaction holding locks acquired first', strength: 'possible' },
      ],
      confidence: deadlocks >= 2 ? 'high' : 'medium',
      recommended_actions: [
        'Enable/pull pg_stat_activity lock waiters during the next occurrence',
        'Review transaction ordering in the configured write paths',
        'Lower concurrent writes if the pattern is recurring',
      ],
      affected_components: ['database'],
      requires_human_action: true,
    })
  }

  // ---- database: slow / heavy queries -----------------------------------------
  if (input.slowQueryCount && input.slowQueryCount > 0) {
    findings.push({
      severity: 'medium',
      category: 'query',
      title: `Slow or heavy queries on the shared database`,
      summary: `${input.slowQueryCount} query pattern(s) exceed the slow-query threshold (${s.slow_query_threshold_ms} ms).`,
      observations: [`patterns=${input.slowQueryCount}`, `threshold_ms=${s.slow_query_threshold_ms}`],
      evidence: ['pg_stat_statements top-by-total-time patterns with avg above threshold'],
      possible_causes: [
        { cause: 'Missing or ineffective indexes on hot columns', strength: 'possible' },
        { cause: 'Large result sets / unconstrained scans', strength: 'possible' },
        { cause: 'Recent query-path change (deployment)', strength: 'possible' },
      ],
      confidence: 'low',
      recommended_actions: [
        'Open Monitoring → Query fingerprint section for the pattern',
        'EXPLAIN the pattern against realistic work',
        'Review index coverage on the tables involved',
      ],
      affected_components: ['database', 'query'],
      requires_human_action: true,
    })
  }

  // ---- api: server errors -------------------------------------------------------
  // api_status is MEASURED from the API error log (instrumentation hook +
  // route-level logging), never guessed. 4xx alone never fires a finding —
  // client validation is normal traffic; it only shades api_status.
  const api5xx = input.api5xx ?? 0
  if (api5xx > 0) {
    findings.push({
      severity: api5xx >= 3 ? 'critical' : 'high',
      category: 'api',
      title: `${api5xx} API server error${api5xx === 1 ? '' : 's'} on ${place}`,
      summary: `${api5xx} failed API response(s) with status 5xx were logged in the last window on ${place}.`,
      observations: [`http_5xx=${api5xx}`, `http_4xx=${input.api4xx ?? 0}`],
      evidence: [
        `monitoring_api_log 5xx count in window = ${api5xx}`,
        'open Monitoring → API error log for the endpoint breakdown',
      ],
      possible_causes: [
        { cause: 'An unhandled exception in a route handler', strength: 'strong_correlation' },
        { cause: 'A downstream dependency (database/mail/gateway) failing inside the handler', strength: 'possible' },
      ],
      confidence: 'high',
      recommended_actions: [
        'Open the API error log and identify the failing endpoint fingerprint',
        'Reproduce the endpoint and read the server log around the timestamp',
        'Check downstream dependencies used by that handler',
      ],
      affected_components: ['api'],
      requires_human_action: true,
    })
  }

  // ---- application (tenant): activity spike -----------------------------------
  if (h !== null && input.activityPerMin !== undefined && input.activityBaseline !== undefined) {
    const activityPct = pct(input.activityPerMin, input.activityBaseline)
    if (activityPct >= s.db_activity_spike_pct) {
      const rank = activityPct >= s.db_activity_spike_pct * 2 ? 3 : 2
      findings.push({
        severity: severityOfRank(rank),
        category: 'application',
        title: `Unusual activity on ${place}`,
        summary: `App activity is ${Math.round(activityPct)}% above ${place}'s baseline in the last window.`,
        observations: [
          `activity/min=${input.activityPerMin}`,
          `baseline=${Math.round(input.activityBaseline ?? 0)}/min`,
        ],
        evidence: [
          `activity/min ${input.activityPerMin} vs baseline ${Math.round(input.activityBaseline ?? 0)}`,
          `change +${Math.round(activityPct)}% (threshold ${s.db_activity_spike_pct}%)`,
        ],
        possible_causes: [
          { cause: 'A screen or client repeatedly polling an endpoint', strength: 'strong_correlation' },
          { cause: 'Bulk import / backfill by the tenant', strength: 'possible' },
        ],
        confidence: activityPct >= s.db_activity_spike_pct * 2 ? 'medium' : 'low',
        recommended_actions: [
          'Open the tenant dashboard and review its recent activity',
          'Check the tenant’s own activity log for a repeating action',
          'Correlate with tenant-side deployments or scheduled jobs',
        ],
        affected_components: ['application'],
        requires_human_action: true,
      })
    }
  }

  // ---- application (tenant): failures -------------------------------------------
  if (h !== null && input.errorsInWindow !== undefined && input.errorsInWindow > 0) {
    const rate = input.errorRatePct ?? 0
    const significant = input.errorsInWindow >= 3 && rate >= s.error_rate_threshold_pct
    const severity: Severity = significant ? 'high' : 'low'
    findings.push({
      severity,
      category: 'application',
      title: `${input.errorsInWindow} failed action${input.errorsInWindow === 1 ? '' : 's'} on ${place}`,
      summary:
        significant
          ? `${input.errorsInWindow} failed actions in the window at an error rate of ${rate.toFixed(1)}%, above the ${s.error_rate_threshold_pct}% threshold.`
          : `${input.errorsInWindow} failed action(s) observed in the window (rate ${rate.toFixed(1)}%).`,
      observations: [`errors=${input.errorsInWindow}`, `actions=${input.actionsInWindow ?? 'n/a'}`, `error_rate=${rate.toFixed(1)}%`],
      evidence: [
        `failed actions (e.g. login_failed) = ${input.errorsInWindow}`,
        input.actionsInWindow !== undefined ? `total actions in window = ${input.actionsInWindow}` : 'total actions unavailable',
      ],
      possible_causes: [
        { cause: 'Credential or session problems on the tenant', strength: 'strong_correlation' },
        { cause: 'A failing external dependency (gateway/e-mail/OTP)', strength: 'possible' },
      ],
      confidence: significant ? 'medium' : 'low',
      recommended_actions: [
        'Review the tenant sign-in activity for the window',
        'Check external service integrations (mail/OTP/gateway) for failures',
        'Confirm with the tenant operator whether users reported issues',
      ],
      affected_components: ['application', 'authentication'],
      requires_human_action: true,
    })
  }

  return findings
}

/**
 * A human-readable health assessment for the dashboard grid. Database status
 * reflects shared-DB signals; application status reflects tenant activity and
 * errors; API status is measured from the API error log (5xx counts in the
 * window) — a quiet API with no logged failures is healthy, never unknown.
 */
export type HealthAssessment = {
  db_status: HealthStatus
  app_status: HealthStatus
  api_status: HealthStatus
  activity_level: ActivityLevel
  reasons: string[]
}

export function assessHealth(input: DiagnosisSignals, s: MonitoringSettings): HealthAssessment {
  const reasons: string[] = []
  let db: HealthStatus = 'healthy'
  let app: HealthStatus = 'healthy'
  let api: HealthStatus = 'healthy'
  let level: ActivityLevel = 'normal'

  const connections = input.connections
  if (connections !== undefined && connections > s.connection_threshold) {
    db = connections > s.connection_threshold * 2 ? 'critical' : 'warning'
    reasons.push(`connections ${connections} above threshold ${s.connection_threshold}`)
  }
  const commitsPct = pct(input.commitsPerMin, input.commitsBaseline)
  if (input.commitsPerMin !== undefined && input.commitsBaseline !== undefined && commitsPct >= s.db_activity_spike_pct) {
    if (commitsPct >= s.db_activity_spike_pct * 2) db = worst(db, 'warning')
    reasons.push(`commit rate +${Math.round(commitsPct)}% vs baseline`)
  }
  if (input.deadlocksInWindow && input.deadlocksInWindow > 0) {
    db = input.deadlocksInWindow >= 2 ? 'critical' : 'warning'
    reasons.push(`${input.deadlocksInWindow} deadlock(s) in window`)
  }
  const active = input.activeQueries
  if (active !== undefined && active > 10) {
    db = worst(db, active > 25 ? 'critical' : 'warning')
    reasons.push(`${active} active queries`)
  }
  const api5xx = input.api5xx ?? 0
  const api4xx = input.api4xx ?? 0
  if (api5xx >= 3) {
    api = 'critical'
    reasons.push(`${api5xx} API server errors in window`)
  } else if (api5xx >= 1) {
    api = 'warning'
    reasons.push(`${api5xx} API server error(s) in window`)
  } else if (api4xx >= 10) {
    api = 'warning'
    reasons.push(`${api4xx} API client errors in window`)
  }

  if (input.hospitalId !== null) {
    const activityPct = pct(input.activityPerMin, input.activityBaseline)
    if (input.activityPerMin !== undefined && input.activityBaseline !== undefined && activityPct >= s.db_activity_spike_pct) {
      app = activityPct >= s.db_activity_spike_pct * 2 ? 'critical' : 'warning'
      level = activityPct >= s.db_activity_spike_pct * 2 ? 'high' : 'elevated'
      reasons.push(`activity +${Math.round(activityPct)}% vs baseline`)
    } else if (input.activityPerMin !== undefined && input.activityBaseline !== undefined && input.activityPerMin < input.activityBaseline) {
      level = 'low'
    }
    if (input.errorsInWindow && input.errorsInWindow > 0) {
      const rate = input.errorRatePct ?? 0
      if (input.errorsInWindow >= 3 && rate >= s.error_rate_threshold_pct) app = worst(app, 'critical')
      else app = worst(app, 'warning')
      reasons.push(`${input.errorsInWindow} failed action(s) at ${rate.toFixed(1)}%`)
    }
  }

  if (db === 'healthy' && app === 'healthy' && input.hospitalId !== null) reasons.push('no anomalies detected')
  else if (db === 'healthy' && app === 'healthy') reasons.push('no anomalies detected')
  return { db_status: db, app_status: app, api_status: api, activity_level: level, reasons }
}

function worst(a: HealthStatus, b: HealthStatus): HealthStatus {
  const order: Record<HealthStatus, number> = { healthy: 0, warning: 1, critical: 2, unknown: 3 }
  return order[a] >= order[b] ? a : b
}

/** The overall risk colour for a hospital across all its statuses. */
export function overallHealth(a: Pick<HealthAssessment, 'db_status' | 'app_status' | 'api_status'>): HealthStatus {
  return worst(worst(a.db_status, a.app_status), a.api_status === 'unknown' ? 'healthy' : a.api_status)
}