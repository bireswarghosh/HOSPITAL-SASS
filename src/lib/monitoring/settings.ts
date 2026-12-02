import 'server-only'

import { prisma } from '@/lib/prisma'

/**
 * Monitoring configuration. Single-row table (id = 1); values come from the
 * database or the compiled defaults when the row is missing. Numbers mirror
 * the master prompt's §48 configurable list.
 */

export type MonitoringSettings = {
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

export const MONITORING_SETTINGS_DEFAULTS: MonitoringSettings = {
  enabled: true,
  basic_check_interval_sec: 300,
  detailed_check_interval_sec: 900,
  slow_query_threshold_ms: 500,
  error_rate_threshold_pct: 5,
  db_activity_spike_pct: 150,
  connection_threshold: 50,
  api_latency_threshold_ms: 800,
  incident_cooldown_min: 20,
  ai_analysis_enabled: true,
  ai_cooldown_min: 30,
  retention_days: 90,
}

export async function getMonitoringSettings(): Promise<MonitoringSettings> {
  try {
    const row = await prisma.monitoring_settings.findFirst()
    if (!row) return { ...MONITORING_SETTINGS_DEFAULTS }
    return {
      enabled: row.enabled,
      basic_check_interval_sec: row.basic_check_interval_sec,
      detailed_check_interval_sec: row.detailed_check_interval_sec,
      slow_query_threshold_ms: row.slow_query_threshold_ms,
      error_rate_threshold_pct: row.error_rate_threshold_pct,
      db_activity_spike_pct: row.db_activity_spike_pct,
      connection_threshold: row.connection_threshold,
      api_latency_threshold_ms: row.api_latency_threshold_ms,
      incident_cooldown_min: row.incident_cooldown_min,
      ai_analysis_enabled: row.ai_analysis_enabled,
      ai_cooldown_min: row.ai_cooldown_min,
      retention_days: row.retention_days,
    }
  } catch {
    return { ...MONITORING_SETTINGS_DEFAULTS }
  }
}

const NUMERIC_KEYS = [
  'basic_check_interval_sec',
  'detailed_check_interval_sec',
  'slow_query_threshold_ms',
  'error_rate_threshold_pct',
  'db_activity_spike_pct',
  'connection_threshold',
  'api_latency_threshold_ms',
  'incident_cooldown_min',
  'ai_cooldown_min',
  'retention_days',
] as const

/**
 * Pure coercion for a partial settings patch. Booleans and light numeric
 * validation; anything invalid is ignored, never coerced into a nonsense
 * value. Exported for §43 tests; `updateMonitoringSettings` persists its result.
 */
export function coerceSettingsPatch(
  patch: Record<string, unknown>,
  updatedBy: number
): Record<string, unknown> {
  const data: Record<string, unknown> = { updated_by: updatedBy, updated_at: new Date() }
  if (typeof patch.enabled === 'boolean') data.enabled = patch.enabled
  if (typeof patch.ai_analysis_enabled === 'boolean') data.ai_analysis_enabled = patch.ai_analysis_enabled
  for (const key of NUMERIC_KEYS) {
    const v = patch[key]
    if (typeof v === 'number' && Number.isFinite(v)) {
      data[key] = Math.max(key === 'retention_days' || key.endsWith('_sec') || key.endsWith('_min') ? 1 : 0.01, v)
    }
  }
  return data
}

/**
 * Persist a partial settings patch. Booleans and light numeric validation;
 * anything invalid is ignored, never coerced into a nonsense value.
 */
export async function updateMonitoringSettings(
  patch: Record<string, unknown>,
  updatedBy: number
): Promise<MonitoringSettings> {
  const data = coerceSettingsPatch(patch, updatedBy)
  await prisma.monitoring_settings.upsert({
    where: { id: 1 },
    create: { id: 1, ...data },
    update: data,
  })
  return getMonitoringSettings()
}