import { describe, expect, it } from 'vitest'
import {
  coerceSupportConfigPatch,
  isTicketCategory,
  isTicketPriority,
  isTicketStatus,
  shapeWhatsAppNumber,
} from '@/lib/support'

/** Help & Support — validation allowlists and config coercion. */
describe('ticket allowlists', () => {
  it('accepts the lifecycle states, priorities and categories', () => {
    for (const s of ['open', 'in_progress', 'resolved']) expect(isTicketStatus(s)).toBe(true)
    for (const p of ['low', 'normal', 'high', 'urgent']) expect(isTicketPriority(p)).toBe(true)
    for (const c of ['general', 'billing', 'technical', 'account', 'other'])
      expect(isTicketCategory(c)).toBe(true)
  })

  it('rejects anything else', () => {
    for (const v of ['', 'closed', 'OPEN', 'critical', null, undefined, 42, {}]) {
      expect(isTicketStatus(v)).toBe(false)
      expect(isTicketPriority(v)).toBe(false)
      expect(isTicketCategory(v)).toBe(false)
    }
  })
})

describe('shapeWhatsAppNumber', () => {
  it('keeps digits for wa.me links', () => {
    expect(shapeWhatsAppNumber('+91 98765 43210')).toBe('+919876543210')
    expect(shapeWhatsAppNumber('(033) 4000-1234')).toBe('03340001234')
  })
})

describe('coerceSupportConfigPatch', () => {
  it('accepts strings and booleans', () => {
    const out = coerceSupportConfigPatch(
      { whatsapp_number: ' +91 98765 43210 ', tickets_enabled: false },
      3
    )
    expect(out.whatsapp_number).toBe('+91 98765 43210')
    expect(out.tickets_enabled).toBe(false)
    expect(out.updated_by).toBe(3)
    expect(out.updated_at).toBeInstanceOf(Date)
  })

  it('drops overlong strings, non-strings and unknown keys', () => {
    const out = coerceSupportConfigPatch(
      { email: 'x'.repeat(500), phone_number: 12345, evil: 'x' },
      3
    )
    expect(out.email).toBeUndefined()
    expect(out.phone_number).toBeUndefined()
    expect(out.evil).toBeUndefined()
  })
})
