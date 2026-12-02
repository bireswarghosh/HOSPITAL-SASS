import { describe, expect, it } from 'vitest'
import {
  MONITORING_SETTINGS_DEFAULTS,
  coerceSettingsPatch,
} from '@/lib/monitoring/settings'

/** §43 monitoring — §48 configuration stays sane and ungameable. */
describe('monitoring settings defaults', () => {
  it('ships enabled with positive thresholds and sane intervals', () => {
    const d = MONITORING_SETTINGS_DEFAULTS
    expect(d.enabled).toBe(true)
    expect(d.ai_analysis_enabled).toBe(true)
    for (const v of [
      d.basic_check_interval_sec,
      d.detailed_check_interval_sec,
      d.slow_query_threshold_ms,
      d.error_rate_threshold_pct,
      d.db_activity_spike_pct,
      d.connection_threshold,
      d.api_latency_threshold_ms,
      d.incident_cooldown_min,
      d.ai_cooldown_min,
      d.retention_days,
    ]) {
      expect(v).toBeGreaterThan(0)
    }
    expect(d.retention_days).toBe(90)
    expect(d.incident_cooldown_min).toBe(20)
  })
})

describe('coerceSettingsPatch', () => {
  it('accepts valid numbers and booleans', () => {
    const out = coerceSettingsPatch(
      { enabled: false, connection_threshold: 80, ai_analysis_enabled: true },
      7
    )
    expect(out.enabled).toBe(false)
    expect(out.connection_threshold).toBe(80)
    expect(out.ai_analysis_enabled).toBe(true)
    expect(out.updated_by).toBe(7)
    expect(out.updated_at).toBeInstanceOf(Date)
  })

  it('ignores invalid, NaN and non-finite values instead of persisting nonsense', () => {
    const out = coerceSettingsPatch(
      {
        connection_threshold: 'lots',
        slow_query_threshold_ms: Number.NaN,
        error_rate_threshold_pct: Number.POSITIVE_INFINITY,
        enabled: 'yes',
        unknown_key: 123,
      },
      7
    )
    expect(out.connection_threshold).toBeUndefined()
    expect(out.slow_query_threshold_ms).toBeUndefined()
    expect(out.error_rate_threshold_pct).toBeUndefined()
    expect(out.enabled).toBeUndefined()
    expect(out.unknown_key).toBeUndefined()
  })

  it('clamps non-positive numbers to minimums', () => {
    const out = coerceSettingsPatch({ connection_threshold: -5, retention_days: 0 }, 7)
    expect(out.connection_threshold).toBeGreaterThan(0)
    expect(out.retention_days).toBeGreaterThanOrEqual(1)
  })
})
