/**
 * Persistence for saved Test Calculation estimates.
 *
 * An estimate is only written here when the user explicitly presses
 * "Save Estimate". The stored copy keeps the patient name and WhatsApp number
 * the user typed, plus a snapshot of every added test (name, reason and rate)
 * so a later edit in the test master cannot rewrite what the patient was
 * actually quoted.
 *
 * Every query is scoped to one hospital, so a tenant can never read or write
 * another tenant's estimates.
 */
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import {
  MAX_ESTIMATE_LINES,
  normalisePhone,
  resolveEstimateLines,
  sumRates,
} from '@/lib/test-estimate-server'
import { whyFor } from '@/lib/test-why'

export const MAX_NAME = 80
export const DEFAULT_PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 100

export type SavedEstimate = {
  estimateId: number
  estimateNo: string
  patientName: string
  patientPhone: string
  total: number
  lineCount: number
  createdAt: string
}

export type SavedEstimateLine = {
  slNo: number
  testName: string
  whyReason: string | null
  rate: number | null
}

export type SaveResult =
  | { ok: true; value: SavedEstimate }
  | { ok: false; message: string }

type SaveInput = {
  patientName: unknown
  patientPhone: unknown
  testIds: unknown
  hospitalId: number
  userId: number | null
}

const yyyymmdd = (d: Date) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`

/**
 * Stores one estimate. Name and number are both mandatory here (unlike the
 * PDF download, where they are optional) because they are the only way to
 * identify whose estimate this is when it is read back in the History tab.
 */
export async function saveEstimate(input: SaveInput): Promise<SaveResult> {
  const name = typeof input.patientName === 'string' ? input.patientName.trim() : ''
  if (!name) return { ok: false, message: 'Patient name is required to save an estimate' }
  if (name.length > MAX_NAME) {
    return { ok: false, message: `Patient name is too long (maximum ${MAX_NAME} characters)` }
  }

  const phone = normalisePhone(input.patientPhone)
  if (!phone) {
    return {
      ok: false,
      message: 'A valid WhatsApp number is required to save an estimate (10 to 15 digits)',
    }
  }

  if (!Array.isArray(input.testIds)) return { ok: false, message: 'testIds must be an array' }
  if (input.testIds.length === 0) return { ok: false, message: 'Add at least one test' }
  if (input.testIds.length > MAX_ESTIMATE_LINES) {
    return { ok: false, message: `Too many tests (maximum ${MAX_ESTIMATE_LINES})` }
  }

  const testIds: number[] = []
  for (const raw of input.testIds) {
    const n = typeof raw === 'number' ? raw : Number(raw)
    if (!Number.isInteger(n) || n <= 0) {
      return { ok: false, message: 'testIds must contain positive integers' }
    }
    if (!testIds.includes(n)) testIds.push(n)
  }

  // Re-read names and rates for the tenant: the client only nominates TestIds.
  const resolved = await resolveEstimateLines(testIds, input.hospitalId)
  if (resolved.length === 0) {
    return { ok: false, message: 'None of the selected tests are available for this hospital' }
  }

  const total = sumRates(resolved)

  const created = await prisma.$transaction(async (tx) => {
    const header = await tx.test_estimate.create({
      data: {
        // estimate_no embeds the serial id, which is only known after the
        // insert. A random placeholder satisfies the NOT NULL column and is
        // replaced below inside this same transaction, so no row is ever
        // committed with it.
        estimate_no: `pending-${randomUUID()}`,
        patient_name: name,
        patient_phone: phone,
        total_amount: total,
        line_count: resolved.length,
        status: 'saved',
        hospital_id: input.hospitalId,
        created_by: input.userId,
      },
      select: { estimate_id: true, created_at: true },
    })

    const estimateNo = `EST-${yyyymmdd(header.created_at)}-${String(header.estimate_id).padStart(4, '0')}`
    await tx.test_estimate.update({
      where: { estimate_id: header.estimate_id },
      data: { estimate_no: estimateNo },
    })

    await tx.test_estimate_line.createMany({
      data: resolved.map((line, i) => ({
        estimate_id: header.estimate_id,
        sl_no: i + 1,
        test_id: line.TestId,
        test_name: line.name.slice(0, 150),
        why_reason: whyFor(line.name).reason.slice(0, 255),
        rate: line.rate ?? null,
        hospital_id: input.hospitalId,
      })),
    })

    return { ...header, estimateNo }
  })

  return {
    ok: true,
    value: {
      estimateId: created.estimate_id,
      estimateNo: created.estimateNo,
      patientName: name,
      patientPhone: phone,
      total,
      lineCount: resolved.length,
      createdAt: created.created_at.toISOString(),
    },
  }
}

const toSaved = (r: {
  estimate_id: number
  estimate_no: string
  patient_name: string
  patient_phone: string
  total_amount: unknown
  line_count: number
  created_at: Date
}): SavedEstimate => ({
  estimateId: r.estimate_id,
  estimateNo: r.estimate_no,
  patientName: r.patient_name,
  patientPhone: r.patient_phone,
  // Prisma hands back Decimal for the NUMERIC money columns.
  total: Number(r.total_amount ?? 0),
  lineCount: r.line_count,
  createdAt: r.created_at.toISOString(),
})

const LIST_SELECT = {
  estimate_id: true,
  estimate_no: true,
  patient_name: true,
  patient_phone: true,
  total_amount: true,
  line_count: true,
  created_at: true,
} as const

export async function listEstimates(args: {
  hospitalId: number
  q?: string
  limit?: number
  offset?: number
}): Promise<{ rows: SavedEstimate[]; total: number }> {
  const q = (args.q ?? '').trim()
  const limit = Math.min(Math.max(args.limit ?? DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE)
  const offset = Math.max(args.offset ?? 0, 0)

  const where = {
    hospital_id: args.hospitalId,
    ...(q
      ? {
          OR: [
            { patient_name: { contains: q, mode: 'insensitive' as const } },
            { patient_phone: { contains: q } },
            { estimate_no: { contains: q, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  }

  const [rows, total] = await Promise.all([
    prisma.test_estimate.findMany({
      where,
      select: LIST_SELECT,
      orderBy: { created_at: 'desc' },
      skip: offset,
      take: limit,
    }),
    prisma.test_estimate.count({ where }),
  ])

  return { rows: rows.map(toSaved), total }
}

/** Detail for one estimate, tenant-scoped: a row from another hospital reads
 *  as "not found" rather than leaking that it exists. */
export async function getEstimate(
  estimateId: number,
  hospitalId: number
): Promise<(SavedEstimate & { lines: SavedEstimateLine[] }) | null> {
  const row = await prisma.test_estimate.findFirst({
    where: { estimate_id: estimateId, hospital_id: hospitalId },
    select: { ...LIST_SELECT, lines: { select: { sl_no: true, test_name: true, why_reason: true, rate: true }, orderBy: { sl_no: 'asc' } } },
  })
  if (!row) return null

  return {
    ...toSaved(row),
    lines: row.lines.map((l) => ({
      slNo: l.sl_no,
      testName: l.test_name,
      whyReason: l.why_reason,
      rate: l.rate == null ? null : Number(l.rate),
    })),
  }
}
