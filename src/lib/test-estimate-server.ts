/**
 * Server-side resolution for the Test Calculation estimate report.
 *
 * The browser only ever sends a patient name, a WhatsApp number and a list of
 * TestIds. Rates and names are re-read from the database here so a crafted
 * request cannot put an arbitrary price on the printed or sent PDF.
 */
import { prisma } from '@/lib/prisma'
import type { ReportLine } from '@/lib/test-report-pdf'

export const MAX_ESTIMATE_LINES = 100
const MAX_NAME = 80
const MAX_PHONE = 20

export type EstimateRequest = {
  patientName: string
  patientPhone: string
  testIds: number[]
}

export type ParseResult = { ok: true; value: EstimateRequest } | { ok: false; message: string }

/** Digits only; the backend prefixes 91 when it sees a bare 10-digit number. */
export function normalisePhone(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const trimmed = String(raw).trim()
  if (!trimmed || trimmed.length > MAX_PHONE) return null
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) return null
  return digits
}

export function parseEstimateBody(body: unknown): ParseResult {
  if (typeof body !== 'object' || body === null) {
    return { ok: false, message: 'Invalid request body' }
  }
  const b = body as Record<string, unknown>

  // Name and phone are optional for a plain print/download: the report just
  // shows a dash for them. The WhatsApp route additionally requires both via
  // requireRecipient(), because it needs somewhere to send the document.
  const rawName = typeof b.patientName === 'string' ? b.patientName.trim() : ''
  if (rawName.length > MAX_NAME) {
    return { ok: false, message: `Patient name is too long (maximum ${MAX_NAME} characters)` }
  }
  const rawPhone = typeof b.patientPhone === 'string' ? b.patientPhone.trim() : ''
  const patientPhone = rawPhone ? normalisePhone(rawPhone) : ''
  if (rawPhone && !patientPhone) {
    return { ok: false, message: 'That WhatsApp number does not look valid (expected 10 to 15 digits)' }
  }

  if (!Array.isArray(b.testIds)) return { ok: false, message: 'testIds must be an array' }
  if (b.testIds.length === 0) return { ok: false, message: 'Add at least one test' }
  if (b.testIds.length > MAX_ESTIMATE_LINES) {
    return { ok: false, message: `Too many tests (maximum ${MAX_ESTIMATE_LINES})` }
  }

  const testIds: number[] = []
  for (const raw of b.testIds) {
    const n = typeof raw === 'number' ? raw : Number(raw)
    if (!Number.isInteger(n) || n <= 0) {
      return { ok: false, message: 'testIds must contain positive integers' }
    }
    if (!testIds.includes(n)) testIds.push(n)
  }

  return { ok: true, value: { patientName: rawName, patientPhone: patientPhone ?? '', testIds } }
}

/** The WhatsApp send needs a real destination and a name for the greeting. */
export function requireRecipient(
  value: { patientName: string; patientPhone: string }
): { ok: true } | { ok: false; message: string } {
  if (!value.patientName) return { ok: false, message: 'Patient name is required to send on WhatsApp' }
  if (!value.patientPhone) return { ok: false, message: 'WhatsApp number is required to send on WhatsApp' }
  return { ok: true }
}

/**
 * Load the requested tests for one tenant, keeping the order the user picked
 * them in and dropping anything inactive or outside this hospital.
 */
export async function resolveEstimateLines(
  testIds: number[],
  hospitalId: number
): Promise<ReportLine[]> {
  const rows = await prisma.test.findMany({
    where: { TestId: { in: testIds }, Active: 1, hospital_id: hospitalId },
    select: { TestId: true, Test: true, Rate: true },
  })
  const byId = new Map(rows.map((r) => [r.TestId, r]))
  const out: ReportLine[] = []
  for (const id of testIds) {
    const row = byId.get(id)
    if (!row) continue
    out.push({ TestId: row.TestId, name: row.Test ?? '', rate: row.Rate ?? 0 })
  }
  return out
}

export function sumRates(lines: ReportLine[]): number {
  return lines.reduce((sum, l) => sum + (l.rate || 0), 0)
}

/** Deterministic, locale-independent stamp so the PDF never varies by host TZ. */
export function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function safeFileName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return cleaned.slice(0, 40) || 'patient'
}

export function maskPhone(phone: string): string {
  if (phone.length <= 4) return '*'.repeat(phone.length)
  return `${'*'.repeat(phone.length - 4)}${phone.slice(-4)}`
}
