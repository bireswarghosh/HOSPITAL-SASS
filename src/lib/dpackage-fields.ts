import type { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { DPACKAGE_MAX } from './dpackage-types'

export { DPACKAGE_MAX } from './dpackage-types'

const has = (b: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(b, k)

export type DpackageInput = {
  Dpackage: string
  Rate: number | null | undefined
  SubDepartmentId: number | null | undefined
}

export type DpackageValidation =
  | { ok: true; fields: DpackageInput }
  | { ok: false; error: string }

const MAX_RATE = 99_999_999

export async function sanitizeDpackage(body: unknown, hospitalId: number): Promise<DpackageValidation> {
  const b = (body ?? {}) as Record<string, unknown>

  const name = (b.Dpackage ?? '').toString().trim()
  if (!name) return { ok: false, error: 'Package name is required' }
  if (name.length > DPACKAGE_MAX) {
    return { ok: false, error: `Package name is too long (maximum ${DPACKAGE_MAX} characters)` }
  }

  // Rate is double precision. The legacy form posted the raw string from a
  // number input, so reject junk instead of letting NaN reach the column.
  let Rate: number | null | undefined
  if (has(b, 'Rate')) {
    const raw = b.Rate
    if (raw === null || raw === '' || raw === undefined) {
      Rate = null
    } else {
      const n = Number(raw)
      if (!Number.isFinite(n)) return { ok: false, error: 'Rate must be a number' }
      if (n < 0) return { ok: false, error: 'Rate cannot be negative' }
      if (n > MAX_RATE) return { ok: false, error: 'Rate is too large' }
      Rate = Math.round(n * 100) / 100
    }
  } else {
    Rate = undefined
  }

  let SubDepartmentId: number | null | undefined
  if (has(b, 'SubDepartmentId')) {
    const raw = b.SubDepartmentId
    if (raw === null || raw === '' || raw === undefined) {
      SubDepartmentId = null
    } else {
      const n = Number(raw)
      if (!Number.isInteger(n)) return { ok: false, error: 'Sub-department must be selected' }
      const exists = await prisma.subdepartment.findUnique({
        where: { SubDepartmentId: n, hospital_id: hospitalId },
        select: { SubDepartmentId: true },
      })
      if (!exists) return { ok: false, error: 'Selected sub-department does not exist' }
      SubDepartmentId = n
    }
  } else {
    SubDepartmentId = undefined
  }

  return { ok: true, fields: { Dpackage: name, Rate, SubDepartmentId } }
}

export function findDuplicateDpackage(
  Dpackage: string,
  hospitalId: number,
  exceptId?: number
) {
  return prisma.dpackage.findFirst({
    where: {
      Dpackage: { equals: Dpackage, mode: 'insensitive' },
      hospital_id: hospitalId,
      ...(exceptId === undefined ? {} : { DpackageId: { not: exceptId } }),
    },
    select: { DpackageId: true },
  })
}

/** DpackageId is a global PK with no sequence: use global max+1 while stamping hospital_id on insert. */
export async function nextDpackageId(
  _hospitalId: number,
  tx: Prisma.TransactionClient | typeof prisma = prisma
): Promise<number> {
  const [row] = await tx.$queryRawUnsafe<{ max: number | null }[]>(
    `SELECT COALESCE(MAX("DpackageId"), 0)::int AS max FROM "dpackage"`
  )
  return (row?.max ?? 0) + 1
}

export type LineInput = { Profileyn: 'Y' | 'N'; TestId: number | null; ProfileID: number | null }

/**
 * Validates the test/profile lines of a package.
 *
 * The legacy page rendered a ProfileYN selector and a test/profile selector
 * but never submitted either, so dpackageprofiletest stayed permanently empty.
 * Lines are now real: Profileyn picks which id column is meaningful.
 */
export function sanitizeLines(raw: unknown, validTestIds: Set<number>, validProfileIds: Set<number>) {
  if (raw === undefined || raw === null) return { ok: true as const, lines: [] as LineInput[] }
  if (!Array.isArray(raw)) return { ok: false as const, error: 'Package items must be an array' }
  if (raw.length > 200) return { ok: false as const, error: 'A package can hold at most 200 items' }

  const lines: LineInput[] = []
  for (const [i, entry] of raw.entries()) {
    const e = (entry ?? {}) as Record<string, unknown>
    const flag = (e.Profileyn ?? '').toString().trim().toUpperCase()
    if (flag !== 'Y' && flag !== 'N') {
      return { ok: false as const, error: `Item ${i + 1}: choose Test or Profile` }
    }

    if (flag === 'Y') {
      const pid = Number(e.ProfileID)
      if (!Number.isInteger(pid) || !validProfileIds.has(pid)) {
        return { ok: false as const, error: `Item ${i + 1}: select a valid profile` }
      }
      lines.push({ Profileyn: 'Y', TestId: null, ProfileID: pid })
    } else {
      const tid = Number(e.TestId)
      if (!Number.isInteger(tid) || !validTestIds.has(tid)) {
        return { ok: false as const, error: `Item ${i + 1}: select a valid test` }
      }
      lines.push({ Profileyn: 'N', TestId: tid, ProfileID: null })
    }
  }
  return { ok: true as const, lines }
}

/**
 * dpackageprofiletest has no primary key, so Prisma marks the model @@ignore
 * and it can only be reached with raw SQL. The table has no foreign keys and
 * nothing else references a package, so these helpers own the whole lifecycle.
 */
export async function readLines(DpackageId: number, hospitalId: number) {
  const rows = await prisma.$queryRawUnsafe<
    { SlNo: number | null; Profileyn: string | null; TestId: number | null; ProfileID: number | null; Label: string | null }[]
  >(
    `SELECT d."SlNo", d."Profileyn", d."TestId", d."ProfileID",
            COALESCE(t."Test", p."Profile") AS "Label"
       FROM "dpackageprofiletest" d
       LEFT JOIN "test" t ON d."Profileyn" = 'N' AND t."TestId" = d."TestId" AND t."hospital_id" = d."hospital_id"
       LEFT JOIN "profile" p ON d."Profileyn" = 'Y' AND p."ProfileId" = d."ProfileID" AND p."hospital_id" = d."hospital_id"
      WHERE d."DpackageId" = $1::integer AND d."hospital_id" = $2::integer
      ORDER BY d."SlNo" ASC NULLS LAST`,
    DpackageId,
    hospitalId
  )
  return rows.map((r, i) => ({
    SlNo: r.SlNo ?? i + 1,
    Profileyn: (r.Profileyn === 'Y' ? 'Y' : 'N') as 'Y' | 'N',
    TestId: r.TestId,
    ProfileID: r.ProfileID,
    Label: r.Label,
  }))
}

export async function replaceLines(
  DpackageId: number,
  hospitalId: number,
  lines: LineInput[],
  tx: Prisma.TransactionClient | typeof prisma = prisma
) {
  await tx.$executeRawUnsafe(
    `DELETE FROM "dpackageprofiletest" WHERE "DpackageId" = $1::integer AND "hospital_id" = $2::integer`,
    DpackageId,
    hospitalId
  )
  for (const [i, line] of lines.entries()) {
    await tx.$executeRawUnsafe(
      `INSERT INTO "dpackageprofiletest" ("DpackageId","TestId","ProfileID","Profileyn","SlNo","hospital_id")
       VALUES ($1::integer,$2::integer,$3::integer,$4::text,$5::integer,$6::integer)`,
      DpackageId,
      line.TestId,
      line.ProfileID,
      line.Profileyn,
      i + 1,
      hospitalId
    )
  }
}

export async function deleteLines(DpackageId: number, hospitalId: number) {
  await prisma.$executeRawUnsafe(
    `DELETE FROM "dpackageprofiletest" WHERE "DpackageId" = $1::integer AND "hospital_id" = $2::integer`,
    DpackageId,
    hospitalId
  )
}

export async function lineCounts(hospitalId: number): Promise<Record<number, number>> {
  const rows = await prisma.$queryRawUnsafe<{ DpackageId: number; count: number }[]>(
    `SELECT "DpackageId", COUNT(*)::int AS count FROM "dpackageprofiletest" WHERE "hospital_id" = $1::integer GROUP BY "DpackageId"`,
    hospitalId
  )
  return Object.fromEntries(rows.map((r) => [r.DpackageId, r.count]))
}

/** Valid ids for line validation, fetched once per request. */
export async function lineLookupIds(hospitalId: number) {
  const [tests, profiles] = await Promise.all([
    prisma.test.findMany({ where: { hospital_id: hospitalId }, select: { TestId: true } }),
    prisma.profile.findMany({ where: { hospital_id: hospitalId }, select: { ProfileId: true } }),
  ])
  return {
    validTestIds: new Set(tests.map((t) => t.TestId)),
    validProfileIds: new Set(profiles.map((p) => p.ProfileId)),
  }
}
