import 'server-only'

import type { Prisma } from '@prisma/client'

export async function nextMrdDocumentNo(
  tx: Prisma.TransactionClient,
  hospitalId: number,
  prefix: string
): Promise<string> {
  const year = new Date().getFullYear()
  const rows = await tx.$queryRawUnsafe<{ last_no: number }[]>(
    `INSERT INTO mrd_document_counter (hospital_id, year, last_no)
     VALUES ($1::integer, $2::integer, 1)
     ON CONFLICT (hospital_id, year)
     DO UPDATE SET last_no = mrd_document_counter.last_no + 1
     RETURNING last_no`,
    hospitalId,
    year
  )
  const sequence = Number(rows[0]?.last_no ?? 1)
  return `${prefix}${year}-${String(sequence).padStart(5, '0')}`
}

export function requestIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]?.trim() ?? null
  return request.headers.get('x-real-ip')?.trim() ?? request.headers.get('cf-connecting-ip')?.trim() ?? null
}

export function optionalInt(value: FormDataEntryValue | null | undefined): number | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (!text) return null
  const number = Number(text)
  return Number.isFinite(number) && Number.isInteger(number) && number > 0 ? number : null
}

export function optionalText(value: FormDataEntryValue | null | undefined, max = 255): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text ? text.slice(0, max) : null
}

export function parseIdList(value: unknown): number[] {
  if (Array.isArray(value)) return value.flatMap((item) => parseIdList(item))
  if (typeof value === 'number') return Number.isInteger(value) && value > 0 ? [value] : []
  if (typeof value !== 'string' || !value.trim()) return []
  try {
    const parsed = JSON.parse(value)
    if (Array.isArray(parsed)) return parseIdList(parsed)
  } catch {
    // fall through to comma parsing
  }
  return value
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id > 0)
}

export function dateOnly(value: string | null): Date | null {
  if (!value) return null
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isNaN(date.getTime()) ? null : date
}
