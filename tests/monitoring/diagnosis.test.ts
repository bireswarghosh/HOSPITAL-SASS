import { describe, expect, it } from 'vitest'
import { assessHealth, overallHealth, runDiagnosis } from '@/lib/monitoring/diagnosis'
import { MONITORING_SETTINGS_DEFAULTS, type MonitoringSettings } from '@/lib/monitoring/settings'
import type { Diagnosis } from '@/lib/monitoring/types'

/**
 * §43 monitoring + AI. The deterministic engine is the authority behind the AI
 * panel: it must fire on real evidence, stay silent on insufficient telemetry
 * (§17), never present speculation as fact (§16/§47), and always leave the fix
 * to the human (§35 — requires_human_action).
 */
const S: MonitoringSettings = {
  ...MONITORING_SETTINGS_DEFAULTS,
  connection_threshold: 50,
  db_activity_spike_pct: 150,
  slow_query_threshold_ms: 500,
  error_rate_threshold_pct: 5,
}

function strengths(d: Diagnosis): string[] {
  return d.possible_causes.map((c) => c.strength)
}

describe('runDiagnosis — insufficient telemetry produces nothing (§17)', () => {
  it('emits no findings for empty signals', () => {
    expect(runDiagnosis({ hospitalId: null }, S)).toEqual([])
    expect(runDiagnosis({ hospitalId: 2 }, S)).toEqual([])
  })

  it('stays silent below every threshold', () => {
    const findings = runDiagnosis(
      {
        hospitalId: 2,
        hospitalName: 'H',
        connections: 10,
        commitsPerMin: 100,
        commitsBaseline: 100,
        activityPerMin: 5,
        activityBaseline: 5,
        errorsInWindow: 0,
        actionsInWindow: 50,
        errorRatePct: 0,
        slowQueryCount: 0,
      },
      S
    )
    expect(findings).toEqual([])
  })
})

describe('runDiagnosis — database detectors', () => {
  it('flags high connection counts with evidence and escalates at 3x', () => {
    const [d] = runDiagnosis({ hospitalId: null, connections: 60 }, S)
    expect(d.category).toBe('connection')
    expect(d.evidence.join(' ')).toContain('60')
    expect(d.confidence).toBe('medium')
    const [crit] = runDiagnosis({ hospitalId: null, connections: 160 }, S)
    expect(crit.severity).toBe('critical')
    expect(crit.confidence).toBe('high')
  })

  it('flags commit-rate spikes relative to the rolling baseline', () => {
    // +200% over baseline with a 150% threshold.
    const [d] = runDiagnosis({ hospitalId: null, commitsPerMin: 300, commitsBaseline: 100 }, S)
    expect(d.category).toBe('database')
    expect(d.evidence.join(' ')).toContain('+200%')
    expect(d.confidence).toBe('medium')
    // +400% escalates.
    const [hot] = runDiagnosis({ hospitalId: null, commitsPerMin: 500, commitsBaseline: 100 }, S)
    expect(hot.severity).toBe('high')
    expect(hot.confidence).toBe('high')
  })

  it('escalates deadlocks 1 → medium, 2 → high, 3 → critical', () => {
    expect(runDiagnosis({ hospitalId: null, deadlocksInWindow: 1 }, S)[0].severity).toBe('medium')
    expect(runDiagnosis({ hospitalId: null, deadlocksInWindow: 2 }, S)[0].severity).toBe('high')
    expect(runDiagnosis({ hospitalId: null, deadlocksInWindow: 3 }, S)[0].severity).toBe('critical')
  })

  it('reports slow queries with LOW confidence (evidence is thin by design)', () => {
    const [d] = runDiagnosis({ hospitalId: null, slowQueryCount: 2 }, S)
    expect(d.category).toBe('query')
    expect(d.confidence).toBe('low')
  })
})

describe('runDiagnosis — tenant detectors never fire database-wide', () => {
  const spike = { activityPerMin: 30, activityBaseline: 10 } // +200%

  it('attributes an activity spike to the tenant only', () => {
    const [d] = runDiagnosis({ hospitalId: 2, hospitalName: 'H', ...spike }, S)
    expect(d.category).toBe('application')
    expect(d.title).toContain('H')
  })

  it('does not invent a tenant finding from database-wide signals', () => {
    // Same activity numbers but no tenant context: no application finding.
    // (Regression guard for the false-attribution bug fixed in the collector.)
    const findings = runDiagnosis({ hospitalId: null, ...spike }, S)
    expect(findings.filter((f) => f.category === 'application')).toEqual([])
  })

  it('grades tenant failures by count and rate', () => {
    const [low] = runDiagnosis(
      { hospitalId: 2, hospitalName: 'H', errorsInWindow: 1, actionsInWindow: 100, errorRatePct: 1 },
      S
    )
    expect(low.severity).toBe('low')
    const [high] = runDiagnosis(
      { hospitalId: 2, hospitalName: 'H', errorsInWindow: 8, actionsInWindow: 100, errorRatePct: 8 },
      S
    )
    expect(high.severity).toBe('high')
  })

  it('never fires tenant findings without a tenant id', () => {
    const findings = runDiagnosis(
      { hospitalId: null, errorsInWindow: 8, actionsInWindow: 100, errorRatePct: 8 },
      S
    )
    expect(findings.filter((f) => f.category === 'application')).toEqual([])
  })
})

describe('runDiagnosis — honesty contract (§16/§35/§47)', () => {
  const signals = { hospitalId: null as number | null, connections: 160, deadlocksInWindow: 2 }

  it('every finding requires human action and carries labelled evidence strength', () => {
    for (const d of runDiagnosis(signals, S)) {
      expect(d.requires_human_action).toBe(true)
      expect(d.observations.length).toBeGreaterThan(0)
      expect(d.evidence.length).toBeGreaterThan(0)
      expect(d.possible_causes.length).toBeGreaterThan(0)
      for (const s of strengths(d)) {
        expect(['confirmed_evidence', 'strong_correlation', 'possible', 'speculation']).toContain(s)
      }
    }
  })

  it('never claims certainty: no cause is stated without a strength label', () => {
    for (const d of runDiagnosis({ hospitalId: 2, activityPerMin: 50, activityBaseline: 10 }, S)) {
      expect(d.summary).not.toMatch(/caused by|proves|definitely/i)
    }
  })
})

describe('assessHealth — status derivation (§33/§38)', () => {
  it('is healthy with reasons when nothing fires', () => {
    const a = assessHealth({ hospitalId: 2, activityPerMin: 5, activityBaseline: 5 }, S)
    expect(a.db_status).toBe('healthy')
    expect(a.app_status).toBe('healthy')
    expect(a.reasons.join(' ')).toMatch(/no anomalies/i)
  })

  it('never reports critical or warning without evidence (missing telemetry ≠ sick)', () => {
    const a = assessHealth({ hospitalId: 2 }, S)
    expect(a.db_status).toBe('healthy')
    expect(a.app_status).toBe('healthy')
  })

  it('measures API status from the error log instead of guessing', () => {
    expect(assessHealth({ hospitalId: null }, S).api_status).toBe('healthy')
    expect(assessHealth({ hospitalId: null, api5xx: 1 }, S).api_status).toBe('warning')
    expect(assessHealth({ hospitalId: null, api5xx: 4 }, S).api_status).toBe('critical')
    expect(assessHealth({ hospitalId: null, api4xx: 12 }, S).api_status).toBe('warning')
    // A few client-validation 4xx are normal traffic, not an incident.
    expect(assessHealth({ hospitalId: null, api4xx: 3 }, S).api_status).toBe('healthy')
  })

  it('fires an API finding on server errors, never on 4xx alone', () => {
    const [d] = runDiagnosis({ hospitalId: null, api5xx: 2, api4xx: 30 }, S)
    expect(d.category).toBe('api')
    expect(d.severity).toBe('high')
    expect(d.confidence).toBe('high')
    expect(d.requires_human_action).toBe(true)
    const [crit] = runDiagnosis({ hospitalId: null, api5xx: 5 }, S)
    expect(crit.severity).toBe('critical')
    expect(runDiagnosis({ hospitalId: null, api4xx: 30 }, S).filter((f) => f.category === 'api')).toEqual([])
  })

  it('escalates connections warning → critical at 2x threshold', () => {
    expect(assessHealth({ hospitalId: null, connections: 60 }, S).db_status).toBe('warning')
    expect(assessHealth({ hospitalId: null, connections: 160 }, S).db_status).toBe('critical')
  })

  it('marks tenant activity elevated → high and errors warning → critical', () => {
    const spike = assessHealth({ hospitalId: 2, activityPerMin: 30, activityBaseline: 10 }, S)
    expect(spike.app_status).toBe('warning')
    expect(spike.activity_level).toBe('elevated')
    const surge = assessHealth({ hospitalId: 2, activityPerMin: 60, activityBaseline: 10 }, S)
    expect(surge.app_status).toBe('critical')
    expect(surge.activity_level).toBe('high')
    const errs = assessHealth(
      { hospitalId: 2, errorsInWindow: 8, actionsInWindow: 100, errorRatePct: 8 },
      S
    )
    expect(errs.app_status).toBe('critical')
  })

  it('overallHealth folds db+app+api', () => {
    expect(overallHealth({ db_status: 'healthy', app_status: 'healthy', api_status: 'healthy' })).toBe(
      'healthy'
    )
    expect(overallHealth({ db_status: 'warning', app_status: 'healthy', api_status: 'healthy' })).toBe(
      'warning'
    )
    expect(overallHealth({ db_status: 'healthy', app_status: 'critical', api_status: 'healthy' })).toBe(
      'critical'
    )
    expect(overallHealth({ db_status: 'healthy', app_status: 'healthy', api_status: 'critical' })).toBe(
      'critical'
    )
  })
})
