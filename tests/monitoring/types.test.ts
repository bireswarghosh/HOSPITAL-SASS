import { describe, expect, it } from 'vitest'
import { severityOfRank, worstSeverity } from '@/lib/monitoring/types'

/** §43 monitoring — severity math behind health status and escalation. */
describe('severity helpers', () => {
  it('worstSeverity picks the more severe side', () => {
    expect(worstSeverity('low', 'critical')).toBe('critical')
    expect(worstSeverity('high', 'medium')).toBe('high')
    expect(worstSeverity('medium', 'medium')).toBe('medium')
    expect(worstSeverity('info', 'low')).toBe('low')
  })

  it('severityOfRank clamps ranks to the five levels', () => {
    expect(severityOfRank(0)).toBe('info')
    expect(severityOfRank(1)).toBe('low')
    expect(severityOfRank(2)).toBe('medium')
    expect(severityOfRank(3)).toBe('high')
    expect(severityOfRank(4)).toBe('critical')
    expect(severityOfRank(99)).toBe('critical')
    expect(severityOfRank(-5)).toBe('info')
  })
})
