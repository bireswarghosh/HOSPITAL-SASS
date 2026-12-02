import { describe, expect, it } from 'vitest'
import { fingerprintFor, isIncidentStatus, statusLabel } from '@/lib/monitoring/incidents'

/**
 * §43 security (tenant isolation) + cost protection (dedup, §29).
 * The fingerprint is the dedup key AND the isolation boundary: tenant-scoped
 * incidents must never collide with each other or with database-wide ones.
 */
describe('fingerprintFor', () => {
  it('formats hospital|category|signal', () => {
    expect(fingerprintFor(2, 'database', 'commits')).toBe('2|database|commits')
  })

  it('marks database-wide incidents explicitly instead of attributing them', () => {
    expect(fingerprintFor(null, 'connection', 'connections')).toBe('db|connection|connections')
  })

  it('keeps tenants isolated from each other and from the shared database', () => {
    const a = fingerprintFor(2, 'application', 'activity/min')
    const b = fingerprintFor(3, 'application', 'activity/min')
    const db = fingerprintFor(null, 'application', 'activity/min')
    expect(new Set([a, b, db]).size).toBe(3)
  })

  it('separates signals within one tenant', () => {
    expect(fingerprintFor(2, 'application', 'errors')).not.toBe(
      fingerprintFor(2, 'application', 'activity/min')
    )
    expect(fingerprintFor(2, 'database', 'x')).not.toBe(fingerprintFor(2, 'application', 'x'))
  })
})

describe('incident status transitions', () => {
  it('accepts exactly the five operator-owned states', () => {
    for (const s of ['new', 'investigating', 'acknowledged', 'resolved', 'ignored']) {
      expect(isIncidentStatus(s)).toBe(true)
    }
  })

  it('rejects anything else (never auto-transitions on bad input)', () => {
    for (const v of ['', 'closed', 'escalated', 'NEW', null, undefined, 42, {}]) {
      expect(isIncidentStatus(v)).toBe(false)
    }
  })

  it('labels known states and passes unknown strings through', () => {
    expect(statusLabel('new')).toBe('New')
    expect(statusLabel('resolved')).toBe('Resolved')
    expect(statusLabel('bogus')).toBe('bogus')
  })
})
