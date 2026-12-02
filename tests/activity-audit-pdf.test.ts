import { describe, expect, it } from 'vitest'
import {
  cleanIp,
  deviceLabel,
  diffSummary,
  formatIST,
  generateActivityAuditPDF,
  parseFieldDiffs,
} from '@/components/activity-log/activity-log-pdf'

describe('activity audit pdf helpers', () => {
  it('parses {field: {old, new}} maps', () => {
    const diffs = parseFieldDiffs(JSON.stringify({ Rate: { old: 100, new: 150 }, Name: { old: 'A', new: 'B' } }))
    expect(diffs).toHaveLength(2)
    expect(diffs[0]).toMatchObject({ field: 'Rate', oldValue: '100', newValue: '150' })
  })

  it('parses oldValue/newValue and before/after shapes', () => {
    expect(parseFieldDiffs(JSON.stringify({ field: 'Phone', oldValue: '1', newValue: '2' }))).toMatchObject([
      { field: 'Phone', oldValue: '1', newValue: '2' },
    ])
    expect(parseFieldDiffs(JSON.stringify([{ field: 'Bed', before: 'G1', after: 'G2' }]))).toMatchObject([
      { field: 'Bed', oldValue: 'G1', newValue: 'G2' },
    ])
  })

  it('falls back to raw text instead of dropping rows', () => {
    expect(parseFieldDiffs('not json at all')).toHaveLength(1)
    expect(parseFieldDiffs(null)).toHaveLength(0)
  })

  it('summarises diffs and flags snapshots', () => {
    const s = diffSummary({
      id: 1, userId: 5, username: 'rahul', action: 'update_test', page: '/x',
      details: null, ipAddress: null, location: null, userAgent: null, createdAt: null,
      reason: null, fieldChanges: JSON.stringify({ Rate: { old: 100, new: 150 } }),
      snapshot: null, patientId: null,
    })
    expect(s).toContain('Rate')
    expect(s).toContain('100')
    expect(s).toContain('150')
  })

  it('cleans forwarded IPs and labels devices', () => {
    expect(cleanIp('1.2.3.4, 5.6.7.8')).toBe('1.2.3.4')
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/120.0')).toContain('Chrome')
    expect(deviceLabel(null)).toBe('-')
  })

  it('formats naive timestamps as IST', () => {
    const out = formatIST('2026-10-05 10:00:00')
    expect(out).toContain('IST')
    expect(formatIST(null)).toBe('-')
  })
})

describe('activity audit pdf report', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    id: 1,
    userId: 33,
    username: 'SONALI BANERJEE',
    action: 'case_edit',
    page: '/CaseEntry/004864%2F26-27/edit',
    details: 'Edited Case #OP/2627/004864 - 2 fields changed',
    ipAddress: '103.68.21.10',
    location: 'Kolkata, IN',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0',
    createdAt: '2026-11-20 12:20:00',
    reason: 'NAME CHANGE',
    fieldChanges: JSON.stringify({ PatientName: { old: 'DIPANKAR BANIK', new: 'DIPANKAR BARIK' } }),
    snapshot: null,
    patientId: '004864/26-27',
    ...over,
  })

  // Regression: the footer hook used to receive the autoTable HookData object
  // instead of the jsPDF document and threw "doc.setFontSize is not a function"
  // as soon as the first table page was drawn.
  it('draws the ledger, diff and login sections without throwing', () => {
    const doc = generateActivityAuditPDF(
      [row(), row({ id: 2, action: 'delete_bill', fieldChanges: null, reason: 'WRONG ENTRY' })],
      {
        filters: { search: '', username: '', action: 'edit', dateFrom: '', dateTo: '' },
        scope: 'Edit / update - all records',
        generatedBy: 'tester',
        hospital: {
          hospitalName: 'LORDS HEALTH CARE (NURSING HOME)',
          address: '13/3, Circular 2nd Bye Lane, Howrah-711 102, W.B.',
          phone: '8272904444',
          email: 'patientdesk@lordshealthcare.org',
          website: 'www.lordshealthcare.org',
        },
        totalMatching: 2,
        truncated: false,
      },
      [
        {
          id: 9,
          username: 'SONALI BANERJEE',
          ipAddress: '103.68.21.10',
          location: 'Kolkata, IN',
          userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0',
          createdAt: '2026-11-20 09:00:00',
        },
      ]
    )
    expect(doc.getNumberOfPages()).toBeGreaterThan(0)
    expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(1000)
  })
})
