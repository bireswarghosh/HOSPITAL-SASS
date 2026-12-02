import type { Prisma } from '@prisma/client'
import { prisma } from './prisma'

/** disease.Disease is varchar(50) and disease."Diseasecode" is varchar(20). */
export const DISEASE_MAX = 50
export const DISEASE_CODE_MAX = 20

const has = (b: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(b, k)

export type DiseaseInput = {
  Disease: string
  Diseasecode: string | null | undefined
}

/**
 * A key the client never sent becomes `undefined`, which Prisma omits so the
 * column keeps its value on update. An explicit null/'' clears the code.
 */
export function sanitizeDisease(body: unknown): DiseaseInput {
  const b = (body ?? {}) as Record<string, unknown>
  const code = has(b, 'Diseasecode')
    ? b.Diseasecode === null
      ? null
      : String(b.Diseasecode ?? '').trim().slice(0, DISEASE_CODE_MAX) || null
    : undefined
  return {
    Disease: (b.Disease ?? '').toString().trim().slice(0, DISEASE_MAX),
    Diseasecode: code,
  }
}

/** DiseaseId has no sequence (existing ids are sparse: 1, 2, 4, 6). */
export async function nextDiseaseId(
  tx: Prisma.TransactionClient | typeof prisma = prisma
): Promise<number> {
  const [row] = await tx.$queryRawUnsafe<{ max: number | null }[]>(
    `SELECT COALESCE(MAX("DiseaseId"), 0)::int AS max FROM "disease"`
  )
  return (row?.max ?? 0) + 1
}

export async function findDuplicateDisease(
  Disease: string,
  hospitalId: number,
  exceptId?: number
): Promise<{ DiseaseId: number } | null> {
  return prisma.disease.findFirst({
    where: {
      hospital_id: hospitalId,
      Disease: { equals: Disease, mode: 'insensitive' },
      ...(exceptId === undefined ? {} : { DiseaseId: { not: exceptId } }),
    },
    select: { DiseaseId: true },
  })
}

/**
 * admition/ipdbooking store a diagnosis on real clinical records and neither
 * has a foreign key to disease, so deleting a referenced disease would leave
 * those records pointing at nothing. Callers must check this before deleting.
 */
export async function diseaseReferenceCounts(DiseaseId: number, hospitalId: number) {
  const [admition, ipdbooking] = await Promise.all([
    prisma.$queryRawUnsafe<{ count: number }[]>(
      `SELECT COUNT(*)::int AS count FROM "admition" WHERE "DiseaseId" = $1::integer AND "hospital_id" = $2::integer`,
      DiseaseId,
      hospitalId
    ),
    prisma.$queryRawUnsafe<{ count: number }[]>(
      `SELECT COUNT(*)::int AS count FROM "ipdbooking" WHERE "DiseaseId" = $1::integer AND "hospital_id" = $2::integer`,
      DiseaseId,
      hospitalId
    ),
  ])
  return {
    admition: admition[0]?.count ?? 0,
    ipdbooking: ipdbooking[0]?.count ?? 0,
  }
}
