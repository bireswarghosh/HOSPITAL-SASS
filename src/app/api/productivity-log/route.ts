import { NextResponse, type NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getActivityLogAccess } from '@/lib/user-admin-access'
import { buildProductivityWhere, readFilters } from '@/lib/activity-log-query'

/**
 * Per-user productivity rollup for the Productivity tab.
 *
 * `daysWorked` needs a distinct count of session dates, which Prisma's
 * `groupBy` cannot express, so that one aggregate runs as a parameterised raw
 * query while the sums go through the typed client.
 */

const MAX_USERS = 200

export async function GET(request: NextRequest) {
  const access = await getActivityLogAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canRead) {
    return NextResponse.json(
      { success: false, message: 'Not authorized to view productivity data' },
      { status: 403 }
    )
  }

  const { searchParams } = new URL(request.url)
  const filters = readFilters(searchParams)
  const where = buildProductivityWhere(filters, { hospital_id: access.hospitalId })

  const grouped = await prisma.productivity_log.groupBy({
    by: ['username'],
    where,
    _sum: {
      mouseClicks: true,
      keyStrokes: true,
      activeSeconds: true,
      idleSeconds: true,
      pagesVisited: true,
    },
    orderBy: { _sum: { activeSeconds: 'desc' } },
    take: MAX_USERS,
  })

  // Same window, but counting distinct days per user.
  // The tenant predicate is the anchor condition, so the join below always has
  // a WHERE to filter on and the query keeps a single shape.
  const conditions: Prisma.Sql[] = [Prisma.sql`p."hospital_id" = ${access.hospitalId}::integer`]
  if (filters.username) {
    conditions.push(Prisma.sql`"username" ILIKE ${'%' + filters.username + '%'}`)
  }
  if (filters.search) {
    const term = `%${filters.search}%`
    conditions.push(
      Prisma.sql`("username" ILIKE ${term} OR "ipAddress" ILIKE ${term} OR "location" ILIKE ${term})`
    )
  }
  const bounds = buildProductivityWhere(filters, { hospital_id: access.hospitalId })
  if (bounds.sessionDate && typeof bounds.sessionDate === 'object' && !Array.isArray(bounds.sessionDate)) {
    const { gte, lt } = bounds.sessionDate as { gte?: Date; lt?: Date }
    if (gte) conditions.push(Prisma.sql`"sessionDate" >= ${gte}`)
    if (lt) conditions.push(Prisma.sql`"sessionDate" < ${lt}`)
  }

  const dayRows = await prisma.$queryRaw<{ username: string | null; daysWorked: bigint }[]>`
    SELECT "username", COUNT(DISTINCT "sessionDate") AS "daysWorked"
    FROM "productivity_log" p
    WHERE ${Prisma.join(conditions, ' AND ')}
    GROUP BY "username"
  `

  const daysByUser = new Map<string, number>()
  for (const row of dayRows) {
    if (row.username) daysByUser.set(row.username, Number(row.daysWorked))
  }

  const userStats = grouped
    .map((row) => ({
      username: row.username,
      totalClicks: row._sum.mouseClicks ?? 0,
      totalKeyStrokes: row._sum.keyStrokes ?? 0,
      totalActiveSeconds: row._sum.activeSeconds ?? 0,
      totalIdleSeconds: row._sum.idleSeconds ?? 0,
      totalPages: row._sum.pagesVisited ?? 0,
      daysWorked: daysByUser.get(row.username ?? '') ?? 0,
    }))
    .filter((row) => row.username)

  const totals = userStats.reduce(
    (acc, row) => ({
      totalClicks: acc.totalClicks + row.totalClicks,
      totalKeyStrokes: acc.totalKeyStrokes + row.totalKeyStrokes,
      totalActiveSeconds: acc.totalActiveSeconds + row.totalActiveSeconds,
    }),
    { totalClicks: 0, totalKeyStrokes: 0, totalActiveSeconds: 0 }
  )

  return NextResponse.json({ success: true, data: userStats, userStats, totals })
}
