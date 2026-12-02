import { describe, expect, it } from 'vitest'
import { computeDeepAllFieldsDiff, formatINR } from '@/lib/audit-diff'

describe('computeDeepAllFieldsDiff', () => {
  it('detects changed, added and removed fields', () => {
    const result = computeDeepAllFieldsDiff(
      { PatientName: 'A', Rate: 300, OldOnly: 'x' },
      { PatientName: 'B', Rate: 300, NewOnly: 'y' }
    )
    const fields = result.changedFields.map((f) => f.field).sort()
    expect(fields).toEqual(['NewOnly', 'OldOnly', 'PatientName'])
    expect(result.totalChangedCount).toBe(3)
    expect(result.summaryText).toContain('3 field(s) changed')
  })

  it('flags a financial reduction as a variance alert', () => {
    const result = computeDeepAllFieldsDiff({ TotAmount: 500, RegCh: 50 }, { TotAmount: 350, RegCh: 50 })
    expect(result.isVarianceAlert).toBe(true)
    expect(result.revenueReduction).toBe(150)
    const tot = result.changedFields.find((f) => f.field === 'TotAmount')
    expect(tot).toMatchObject({ isReduction: true, isFinancial: true, diff: '-150' })
  })

  it('flattens nested objects and arrays', () => {
    const result = computeDeepAllFieldsDiff(
      { tests: [{ TestName: 'A', Rate: 100 }] },
      { tests: [{ TestName: 'A', Rate: 120 }] }
    )
    expect(result.changedFields.map((f) => f.field)).toEqual(['tests.Rate'])
  })

  it('treats identical snapshots as no change', () => {
    const result = computeDeepAllFieldsDiff({ A: 1 }, { A: 1 })
    expect(result.totalChangedCount).toBe(0)
    expect(result.summaryText).toBe('No field values modified.')
  })
})

describe('formatINR', () => {
  it('formats with the rupee sign and Indian grouping', () => {
    expect(formatINR(123456)).toBe('₹1,23,456')
    expect(formatINR('250.5')).toBe('₹250.5')
  })
})
