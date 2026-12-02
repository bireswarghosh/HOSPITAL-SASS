import type { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { COLOURS, normaliseColour, SAMPLE_TYPE_MAX } from './sample-type-types'

export { COLOURS, COLOUR_MAX, SAMPLE_TYPE_MAX } from './sample-type-types'

const has = (b: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(b, k)

export type SampleTypeInput = {
  SampleType: string
  Colour: string | null | undefined
}

export type SampleTypeValidation =
  | { ok: true; fields: SampleTypeInput }
  | { ok: false; error: string }

/**
 * A key the client never sent becomes `undefined`, which Prisma omits so the
 * column keeps its value on update. An explicit null clears the colour.
 *
 * An over-long name is reported as a validation error rather than silently
 * truncated at the varchar limit, which is what the legacy form relied on.
 */
export function sanitizeSampleType(body: unknown): SampleTypeValidation {
  const b = (body ?? {}) as Record<string, unknown>

  const name = (b.SampleType ?? '').toString().trim()
  if (!name) return { ok: false, error: 'Sample type is required' }
  if (name.length > SAMPLE_TYPE_MAX) {
    return { ok: false, error: `Sample type is too long (maximum ${SAMPLE_TYPE_MAX} characters)` }
  }

  let Colour: string | null | undefined
  if (has(b, 'Colour')) {
    const raw = b.Colour
    if (raw === null || raw === '' || raw === undefined) {
      Colour = null
    } else {
      const canonical = normaliseColour(raw)
      if (!canonical) {
        return { ok: false, error: `Colour must be one of: ${COLOURS.join(', ')}` }
      }
      Colour = canonical
    }
  } else {
    Colour = undefined
  }

  return { ok: true, fields: { SampleType: name, Colour } }
}

/** SampleTypeId has no sequence or identity (column_default is null): use max+1. */
export async function nextSampleTypeId(
  tx: Prisma.TransactionClient | typeof prisma = prisma
): Promise<number> {
  const [row] = await tx.$queryRawUnsafe<{ max: number | null }[]>(
    `SELECT COALESCE(MAX("SampleTypeId"), 0)::int AS max FROM "sampletype"`
  )
  return (row?.max ?? 0) + 1
}

export async function findDuplicateSampleType(
  SampleType: string,
  hospitalId: number,
  exceptId?: number
): Promise<{ SampleTypeId: number } | null> {
  return prisma.sampletype.findFirst({
    where: {
      hospital_id: hospitalId,
      SampleType: { equals: SampleType, mode: 'insensitive' },
      ...(exceptId === undefined ? {} : { SampleTypeId: { not: exceptId } }),
    },
    select: { SampleTypeId: true },
  })
}

export type SampleTypeFilters = {
  hospitalId: number
  page: number
  limit: number
  sampletype?: string
  colour?: string
}

/**
 * Server-side search + pagination. The legacy page kept the whole list in the
 * browser for the unfiltered case and hit /sampletypes/search when filtering.
 */
export async function listSampleTypes({
  hospitalId,
  page,
  limit,
  sampletype,
  colour,
}: SampleTypeFilters) {
  const where: Prisma.sampletypeWhereInput = {
    hospital_id: hospitalId,
    ...(sampletype ? { SampleType: { contains: sampletype, mode: 'insensitive' } } : {}),
    ...(colour ? { Colour: { equals: colour, mode: 'insensitive' } } : {}),
  }

  const [total, data] = await Promise.all([
    prisma.sampletype.count({ where }),
    prisma.sampletype.findMany({
      where,
      orderBy: { SampleTypeId: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ])

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

/**
 * test and barcodeseq store a SampleTypeId with no foreign key to sampletype,
 * so deleting a referenced row would leave lab orders pointing at nothing.
 * Callers must check this before deleting.
 *
 * test.SampleTypeId = 0 means "not set" and is deliberately not counted.
 */
export async function sampleTypeReferenceCounts(SampleTypeId: number, hospitalId: number) {
  const [test, barcodeseq] = await Promise.all([
    prisma.$queryRawUnsafe<{ count: number }[]>(
      `SELECT COUNT(*)::int AS count FROM "test" WHERE "SampleTypeId" = $1::integer AND "hospital_id" = $2::integer`,
      SampleTypeId,
      hospitalId
    ),
    prisma.$queryRawUnsafe<{ count: number }[]>(
      `SELECT COUNT(*)::int AS count FROM "barcodeseq" WHERE TRIM("SampleTypeId") = $1::text`,
      String(SampleTypeId)
    ),
  ])
  return { test: test[0]?.count ?? 0, barcodeseq: barcodeseq[0]?.count ?? 0 }
}
