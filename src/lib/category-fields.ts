import type { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import {
  CATEGORY_MAX,
  CATEGORY_TYPES,
  isValidCategoryType,
} from './category-types'

export { CATEGORY_MAX, CATEGORY_TYPES, DEFAULT_CATEGORY_TYPE, isValidCategoryType } from './category-types'
export type { Category } from './category-types'

const has = (b: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(b, k)

export type CategoryInput = {
  Category: string
  CategoryType: number | null | undefined
}

export type CategoryValidation =
  | { ok: true; fields: CategoryInput }
  | { ok: false; error: string }

/**
 * A key the client never sent becomes `undefined`, which Prisma omits so the
 * column keeps its value on update. An explicit null clears the type.
 *
 * Unlike the legacy form this truncates nothing silently: an over-long name is
 * reported as a validation error instead of being cut off at 50 characters.
 */
export function sanitizeCategory(body: unknown): CategoryValidation {
  const b = (body ?? {}) as Record<string, unknown>

  const rawName = (b.Category ?? '').toString().trim()
  if (!rawName) return { ok: false, error: 'Category name is required' }
  if (rawName.length > CATEGORY_MAX) {
    return { ok: false, error: `Category name is too long (maximum ${CATEGORY_MAX} characters)` }
  }

  let CategoryType: number | null | undefined
  if (has(b, 'CategoryType')) {
    const raw = b.CategoryType
    if (raw === null || raw === '' || raw === undefined) {
      CategoryType = null
    } else {
      const n = Number(raw)
      if (!isValidCategoryType(n)) {
        return {
          ok: false,
          error: `Category type must be ${CATEGORY_TYPES.map((t) => t.value).join(' or ')}`,
        }
      }
      CategoryType = n
    }
  } else {
    CategoryType = undefined
  }

  return { ok: true, fields: { Category: rawName, CategoryType } }
}

/** CategoryId has no sequence or identity (column_default is null): use max+1. */
export async function nextCategoryId(
  tx: Prisma.TransactionClient | typeof prisma = prisma
): Promise<number> {
  const [row] = await tx.$queryRawUnsafe<{ max: number | null }[]>(
    `SELECT COALESCE(MAX("CategoryId"), 0)::int AS max FROM "categorymst"`
  )
  return (row?.max ?? 0) + 1
}

export async function findDuplicateCategory(
  Category: string,
  hospitalId: number,
  exceptId?: number
): Promise<{ CategoryId: number } | null> {
  return prisma.categorymst.findFirst({
    where: {
      hospital_id: hospitalId,
      Category: { equals: Category, mode: 'insensitive' },
      ...(exceptId === undefined ? {} : { CategoryId: { not: exceptId } }),
    },
    select: { CategoryId: true },
  })
}

/**
 * Item counts per category, keyed by CategoryId, so the list can show why a
 * delete would be refused. One grouped query instead of 35 round trips.
 */
export async function categoryItemCounts(hospitalId: number): Promise<Record<number, number>> {
  const rows = await prisma.$queryRawUnsafe<{ CategoryId: number; count: number }[]>(
    `SELECT "CategoryId", COUNT(*)::int AS count FROM "itemmst" WHERE "CategoryId" IS NOT NULL AND "hospital_id" = $1::integer GROUP BY "CategoryId"`,
    hospitalId
  )
  return Object.fromEntries(rows.map((r) => [r.CategoryId, r.count]))
}

/**
 * itemmst stores a real CategoryId per product row and has no foreign key to
 * categorymst, so deleting a referenced category would leave thousands of
 * products pointing at nothing. Callers must check this before deleting.
 */
export async function categoryReferenceCounts(CategoryId: number, hospitalId: number) {
  const [row] = await prisma.$queryRawUnsafe<{ count: number }[]>(
    `SELECT COUNT(*)::int AS count FROM "itemmst" WHERE "CategoryId" = $1::integer AND "hospital_id" = $2::integer`,
    CategoryId,
    hospitalId
  )
  return { items: row?.count ?? 0 }
}
