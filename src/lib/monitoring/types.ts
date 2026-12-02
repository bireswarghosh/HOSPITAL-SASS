export type HealthStatus = 'healthy' | 'warning' | 'critical' | 'unknown'
export type ActivityLevel = 'low' | 'normal' | 'elevated' | 'high'
export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical'
export type IncidentStatus = 'new' | 'investigating' | 'acknowledged' | 'resolved' | 'ignored'
export type IncidentCategory = 'database' | 'query' | 'api' | 'application' | 'connection' | 'vercel' | 'unknown'
export type MetricScope = 'tenant' | 'database' | 'application' | 'monitoring'
export type CollectionTrigger = 'cron' | 'manual' | 'api'
export type ExecutionResult = 'running' | 'success' | 'partial' | 'failed' | 'skipped'

export const SEVERITY_ORDER: Record<Severity, number> = {
  info: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
}

/** Returns the more severe of two severities. */
export function worstSeverity(a: Severity, b: Severity): Severity {
  return SEVERITY_ORDER[a] >= SEVERITY_ORDER[b] ? a : b
}

export function severityOfRank(rank: number): Severity {
  if (rank >= 4) return 'critical'
  if (rank === 3) return 'high'
  if (rank === 2) return 'medium'
  if (rank === 1) return 'low'
  return 'info'
}

/**
 * A structured diagnosis (§16 of the master prompt). Produced by the
 * deterministic engine and, optionally, refined by the LLM hook.
 */
export type Diagnosis = {
  severity: Severity
  category: IncidentCategory
  title: string
  summary: string
  observations: string[]
  evidence: string[]
  possible_causes: { cause: string; strength: 'confirmed_evidence' | 'strong_correlation' | 'possible' | 'speculation' }[]
  confidence: 'low' | 'medium' | 'high'
  recommended_actions: string[]
  affected_components: string[]
  requires_human_action: true
}

export const HEALTH_LABEL: Record<HealthStatus, string> = {
  healthy: 'Healthy',
  warning: 'Warning',
  critical: 'Critical',
  unknown: 'Unknown',
}

export const ACTIVITY_LABEL: Record<ActivityLevel, string> = {
  low: 'Low',
  normal: 'Normal',
  elevated: 'Elevated',
  high: 'High',
}

export const INCIDENT_STATUS_LABEL: Record<IncidentStatus, string> = {
  new: 'New',
  investigating: 'Investigating',
  acknowledged: 'Acknowledged',
  resolved: 'Resolved',
  ignored: 'Ignored',
}

export const INCIDENT_STATUS_TONE: Record<IncidentStatus, string> = {
  new: 'bg-red-50 text-red-700 border-red-300',
  investigating: 'bg-amber-50 text-amber-700 border-amber-300',
  acknowledged: 'bg-sky-50 text-sky-700 border-sky-300',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-300',
  ignored: 'bg-slate-100 text-slate-600 border-slate-300',
}

export const SEVERITY_TONE: Record<Severity, string> = {
  info: 'bg-sky-50 text-sky-700 border-sky-300',
  low: 'bg-slate-100 text-slate-600 border-slate-300',
  medium: 'bg-amber-50 text-amber-700 border-amber-300',
  high: 'bg-orange-50 text-orange-700 border-orange-300',
  critical: 'bg-red-50 text-red-700 border-red-300',
}