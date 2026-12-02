import { describe, expect, it } from 'vitest'
import { queryHash, sanitizeQueryText } from '@/lib/monitoring/db'

/**
 * §43 security — PHI handling (§23). Stored query observations must carry
 * shapes, never patient data.
 */
describe('sanitizeQueryText', () => {
  it('redacts string literals, numbers and phone-like data', () => {
    const out = sanitizeQueryText(
      `SELECT * FROM patientregistration WHERE PatientName = 'Rahul Sharma' AND PhoneNo = '9876543210' AND RegistrationId = 12856`
    )
    expect(out).not.toContain('Rahul')
    expect(out).not.toContain('9876543210')
    expect(out).not.toContain('12856')
    expect(out).toContain('?')
  })

  it('maps identical shapes with different literals to the same text', () => {
    const a = sanitizeQueryText(`SELECT * FROM t WHERE name = 'Alice' AND id = 1`)
    const b = sanitizeQueryText(`SELECT  *  FROM t
      WHERE name = 'Bob' AND id = 2`)
    expect(a).toBe(b)
    expect(queryHash(a)).toBe(queryHash(b))
  })

  it('produces a stable 64-char hex hash', () => {
    const h = queryHash('SELECT 1')
    expect(h).toMatch(/^[0-9a-f]{64}$/)
    expect(queryHash('SELECT 1')).toBe(h)
    expect(queryHash('SELECT 2')).not.toBe(h)
  })

  it('collapses whitespace and trims', () => {
    expect(sanitizeQueryText('  SELECT   1\n\tFROM t  ')).toBe('SELECT ? FROM t')
  })
})
