/**
 * Client-safe category constants.
 *
 * These must stay free of any `prisma` import: the Category Master page is a
 * client component, and pulling the Prisma client into the browser bundle
 * crashes the whole app at compile time.
 */

/** categorymst."Category" is varchar(50); the longest stored name is 21 chars. */
export const CATEGORY_MAX = 50

/**
 * categorymst."CategoryType" is an integer column holding only 1 and 2. The
 * legacy form sent it as the string '' (an empty text input) which cannot be
 * cast to integer, and the input was commented out entirely, so the column was
 * effectively unmanageable. It is exposed as an explicit choice instead.
 */
export const CATEGORY_TYPES = [
  { value: 1, label: 'Service (diagnostic)' },
  { value: 2, label: 'Product (pharmacy / consumable)' },
] as const

export const DEFAULT_CATEGORY_TYPE = 2

export function isValidCategoryType(n: unknown): n is number {
  return n === 1 || n === 2
}

export type Category = {
  CategoryId: number
  Category: string | null
  CategoryType: number | null
  ItemCount?: number
}
