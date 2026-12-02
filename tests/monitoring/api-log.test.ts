import { describe, expect, it } from 'vitest'
import {
  apiFingerprint,
  logApiError,
  redactMessage,
  shapeApiPath,
} from '@/lib/api-log'

/**
 * §43 security + monitoring — the API error log must shape paths (no query
 * strings, no ids/PHI), redact messages, group stably, and never throw (the
 * Prisma client is stubbed to throw here, which is exactly the failure the
 * helper must swallow).
 */
describe('shapeApiPath', () => {
  it('drops query strings and fragments', () => {
    expect(shapeApiPath('/api/patient-visits/search?phone=9876543210&page=2')).toBe(
      '/api/patient-visits/search'
    )
    expect(shapeApiPath('/api/doctors?specialityId=3#top')).toBe('/api/doctors')
  })

  it('replaces numeric ids, CaseId suffixes and phone-like segments', () => {
    expect(shapeApiPath('/api/doctors/132')).toBe('/api/doctors/:param')
    expect(shapeApiPath('/api/cases/003380/26-27/tests')).toBe('/api/cases/:param/:param/tests')
    expect(shapeApiPath('/api/x/9876543210')).toBe('/api/x/:param')
    expect(shapeApiPath('/api/money-receipts/M-004984/26-27')).toBe(
      '/api/money-receipts/:receipt/:param'
    )
  })

  it('replaces uuids but keeps real slugs', () => {
    expect(shapeApiPath('/api/t/123e4567-e89b-12d3-a456-426614174000')).toBe('/api/t/:param')
    expect(shapeApiPath('/api/saas-admin/monitoring/dashboard')).toBe(
      '/api/saas-admin/monitoring/dashboard'
    )
  })

  it('produces stable fingerprints per method+shape+status', () => {
    const a = apiFingerprint('get', shapeApiPath('/api/doctors/1'), 500)
    const b = apiFingerprint('GET', shapeApiPath('/api/doctors/2'), 500)
    expect(a).toBe(b)
    expect(apiFingerprint('GET', shapeApiPath('/api/doctors/1'), 404)).not.toBe(a)
    expect(apiFingerprint('POST', shapeApiPath('/api/doctors/1'), 500)).not.toBe(a)
  })
})

describe('redactMessage', () => {
  it('strips quoted literals and numbers', () => {
    const out = redactMessage(`Error: duplicate key "9876543210" for patient 'Rahul' id 12856`)
    expect(out).not.toContain('9876543210')
    expect(out).not.toContain('Rahul')
    expect(out).not.toContain('12856')
  })

  it('truncates runaway messages', () => {
    expect(redactMessage('x'.repeat(2000)).length).toBeLessThanOrEqual(500)
  })
})

describe('logApiError', () => {
  it('ignores non-errors without touching the database', async () => {
    await expect(logApiError({ method: 'GET', path: '/api/doctors', status: 200 })).resolves.toBeNull()
  })

  it('ignores framework internals', async () => {
    await expect(
      logApiError({ method: 'GET', path: '/_next/static/x.js', status: 500 })
    ).resolves.toBeNull()
  })

  it('never throws, even when the database is down', async () => {
    // The vitest Prisma stub throws on any access — the helper must swallow it.
    await expect(
      logApiError({ method: 'GET', path: '/api/doctors', status: 500, message: 'boom' })
    ).resolves.toBeNull()
    await expect(
      logApiError({ method: 'POST', path: '/api/x?phone=123', status: 400 })
    ).resolves.toBeNull()
  })
})
