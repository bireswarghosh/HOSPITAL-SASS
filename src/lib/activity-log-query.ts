import 'server-only'

import type { Prisma } from '@prisma/client'

/**
 * Shared parsing for the Activity Log / Productivity endpoints.
 *
 * The legacy endpoints forwarded every query string straight into the query, so
 * `limit` was unbounded (a client could ask for the whole 113k-row table) and a
 * malformed page number produced a negative OFFSET. Both are contained here.
 *
 * Note on search: Prisma compiles `contains` to SQL `LIKE` without an `ESCAPE`
 * clause, so a `%` or `_` typed in the search box is still treated as a
 * wildcard. That only widens an already admin-gated result set, so it is left
 * as-is rather than pulling these queries down to raw SQL.
 */

export const MAX_PAGE_SIZE = 250
export const DEFAULT_PAGE_SIZE = 50

export type ActivityFilters = {
  search: string
  username: string
  action: string
  dateFrom: string
  dateTo: string
}

/** `YYYY-MM-DD`, or '' when absent/malformed. */
export function readDate(value: string | null): string {
  const raw = String(value ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return ''
  const parsed = new Date(`${raw}T00:00:00.000Z`)
  return Number.isNaN(parsed.getTime()) ? '' : raw
}

function startOfDay(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`)
}

/**
 * `dateTo` is inclusive in the UI, so it becomes `< next midnight` rather than
 * `<= 23:59:59`, which would drop rows written in the final second of the day.
 */
function endOfDayExclusive(date: string): Date {
  const next = new Date(`${date}T00:00:00.000Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  return next
}

export function readFilters(params: URLSearchParams): ActivityFilters {
  return {
    search: (params.get('search') ?? '').trim().slice(0, 200),
    username: (params.get('username') ?? '').trim().slice(0, 100),
    action: (params.get('action') ?? '').trim().slice(0, 100),
    dateFrom: readDate(params.get('dateFrom')),
    dateTo: readDate(params.get('dateTo')),
  }
}

export function readPage(params: URLSearchParams): {
  page: number
  limit: number
  offset: number
} {
  const parsedPage = Number.parseInt(params.get('page') ?? '1', 10)
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1
  const parsedLimit = Number.parseInt(params.get('limit') ?? String(DEFAULT_PAGE_SIZE), 10)
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(MAX_PAGE_SIZE, parsedLimit)
      : DEFAULT_PAGE_SIZE
  return { page, limit, offset: (page - 1) * limit }
}

/**
 * Date window shared by every filter. Each bound is optional, matching the
 * legacy form where the two date inputs can be used independently.
 *
 * Exported because the per-user detail endpoint has to apply the same window to
 * `productivity_log` as well as `activity_log`, and a hand-rolled copy of this
 * is exactly how `dateTo` ended up excluding the final day.
 */
export function dateBounds(filters: ActivityFilters): { gte?: Date; lt?: Date } {
  if (filters.dateFrom && filters.dateTo) {
    return { gte: startOfDay(filters.dateFrom), lt: endOfDayExclusive(filters.dateTo) }
  }
  if (filters.dateFrom) return { gte: startOfDay(filters.dateFrom) }
  if (filters.dateTo) return { lt: endOfDayExclusive(filters.dateTo) }
  return {}
}

/** The free-text box searches the columns an admin would actually type into. */
export function buildActivityWhere(
  filters: ActivityFilters,
  extra: Prisma.activity_logWhereInput = {}
): Prisma.activity_logWhereInput {
  const where: Prisma.activity_logWhereInput = { ...extra }
  const createdAt = dateBounds(filters)
  if (createdAt.gte || createdAt.lt) where.createdAt = createdAt
  if (filters.username) where.username = { contains: filters.username, mode: 'insensitive' }
  if (filters.action) {
    // The legacy dropdown offers one "Edit / Update" option and the backend
    // matched both stems for it. A plain `contains` would silently drop every
    // `update_*` action. `StringFilter` has no `OR` of its own, so the either/or
    // goes in a top-level `AND` clause alongside the search `OR`.
    const action = filters.action.toLowerCase()
    if (action === 'edit' || action === 'update') {
      // `AND` is typed as an object or an array, so normalise before appending.
      const existing = where.AND
      const andList = Array.isArray(existing) ? existing : existing ? [existing] : []
      where.AND = [
        ...andList,
        {
          OR: [
            { action: { contains: 'edit', mode: 'insensitive' } },
            { action: { contains: 'update', mode: 'insensitive' } },
          ],
        },
      ]
    } else {
      where.action = { contains: filters.action, mode: 'insensitive' }
    }
  }
  // Same column set the legacy global search spanned.
  if (filters.search) {
    where.OR = [
      { username: { contains: filters.search, mode: 'insensitive' } },
      { page: { contains: filters.search, mode: 'insensitive' } },
      { details: { contains: filters.search, mode: 'insensitive' } },
      { reason: { contains: filters.search, mode: 'insensitive' } },
      { fieldChanges: { contains: filters.search, mode: 'insensitive' } },
      { patientId: { contains: filters.search, mode: 'insensitive' } },
      { ipAddress: { contains: filters.search, mode: 'insensitive' } },
      { location: { contains: filters.search, mode: 'insensitive' } },
    ]
  }
  return where
}

/**
 * The tenant is a required argument rather than another optional filter: user
 * names are not unique across hospitals, so an unscoped rollup would fold
 * another hospital's staff into this one's totals. Merged first, so no filter
 * below can overwrite it.
 */
export function buildProductivityWhere(
  filters: ActivityFilters,
  tenant: { hospital_id: number }
): Prisma.productivity_logWhereInput {
  const where: Prisma.productivity_logWhereInput = { hospital_id: tenant.hospital_id }
  // Filtered on `sessionDate`, not `createdAt`: the legacy endpoint compared
  // sessionDate, and it is the day the user actually sees in the grid.
  const sessionDate = dateBounds(filters)
  if (sessionDate.gte || sessionDate.lt) where.sessionDate = sessionDate
  if (filters.username) where.username = { contains: filters.username, mode: 'insensitive' }
  if (filters.search) {
    where.OR = [
      { username: { contains: filters.search, mode: 'insensitive' } },
      { ipAddress: { contains: filters.search, mode: 'insensitive' } },
      { location: { contains: filters.search, mode: 'insensitive' } },
    ]
  }
  return where
}
