import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getActivityLogAccess } from '@/lib/user-admin-access'
import { buildActivityWhere, dateBounds, readDate } from '@/lib/activity-log-query'

/**
 * Everything the User Detail tab shows for one username: headline stats, daily
 * productivity, login sessions and an activity timeline.
 *
 * The legacy route interpolated the username straight into a SQL string. Here it
 * is a bound Prisma parameter, and the timeline is capped server-side instead of
 * fetching a user's entire history and slicing 100 rows in the browser.
 */

const MAX_TIMELINE = 100
const MAX_SESSIONS = 50
const MAX_PRODUCTIVITY_DAYS = 30

export async function GET(
  request: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  const access = await getActivityLogAccess()
  if (!access) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  if (!access.canRead) {
    return NextResponse.json(
      { success: false, message: 'Not authorized to view the activity log' },
      { status: 403 }
    )
  }

  const { username: rawUsername } = await params
  // Arrives percent-encoded from the route segment. A malformed escape would
  // otherwise throw out of the handler and surface as a 500.
  let username: string
  try {
    username = decodeURIComponent(rawUsername).trim()
  } catch {
    return NextResponse.json({ success: false, message: 'Invalid username' }, { status: 400 })
  }
  if (!username || username.length > 100) {
    return NextResponse.json({ success: false, message: 'Invalid username' }, { status: 400 })
  }

  const { searchParams } = new URL(request.url)
  const dateFrom = readDate(searchParams.get('dateFrom'))
  const dateTo = readDate(searchParams.get('dateTo'))
  const action = (searchParams.get('action') ?? '').trim().slice(0, 100)

  const base = {
    // Tenant first, and not overridable: usernames are not unique across
    // hospitals, so without this the User Detail tab would happily show another
    // tenant's staff activity for a name that happens to match.
    hospital_id: access.hospitalId,
    username: { equals: username, mode: 'insensitive' as const },
  }
  const filter = {
    search: '',
    username: '',
    action,
    dateFrom,
    dateTo,
  }
  const filtersForRaw = { createdAt: dateBounds(filter) }

  const scope = buildActivityWhere(filter, base)
  const scopeNoAction = buildActivityWhere({ ...filter, action: '' }, base)

  // Action tallies and active days are counted with exact-match SQL, matching the
  // legacy `SUM(CASE WHEN action = 'create' THEN 1 ...)` summary. Matching a stem
  // instead would fold `edit_case_unlock` into "creates"-style counts.
  const conditions: Prisma.Sql[] = [
    Prisma.sql`"hospital_id" = ${access.hospitalId}`,
    Prisma.sql`"username" = ${username}`,
  ]
  if (filtersForRaw.createdAt) {
    const { gte, lt } = filtersForRaw.createdAt
    if (gte) conditions.push(Prisma.sql`"createdAt" >= ${gte}`)
    if (lt) conditions.push(Prisma.sql`"createdAt" < ${lt}`)
  }
  const whereSql = Prisma.join(conditions, ' AND ')

  const [exactStats, dayStats] = await Promise.all([
    prisma.$queryRaw<
      {
        totalLogins: bigint
        totalCreates: bigint
        totalUpdates: bigint
        totalDeletes: bigint
      }[]
    >`
      SELECT
        COUNT(*) FILTER (WHERE LOWER("action") = 'login')::bigint        AS "totalLogins",
        COUNT(*) FILTER (WHERE LOWER("action") = 'create')::bigint       AS "totalCreates",
        COUNT(*) FILTER (WHERE LOWER("action") = 'update')::bigint       AS "totalUpdates",
        COUNT(*) FILTER (WHERE LOWER("action") = 'delete')::bigint       AS "totalDeletes"
      FROM "activity_log"
      WHERE ${whereSql}
    `,
    // Prisma cannot express COUNT(DISTINCT date), so active days run as raw SQL.
    prisma.$queryRaw<{ activeDays: bigint }[]>`
      SELECT COUNT(DISTINCT to_char("createdAt", 'YYYY-MM-DD'))::bigint AS "activeDays"
      FROM "activity_log"
      WHERE ${whereSql}
    `,
  ])

  const [
    aggregate,
    actionGroups,
    pageGroups,
    productivity,
    sessions,
    activities,
  ] = await Promise.all([
    prisma.activity_log.aggregate({
      where: scopeNoAction,
      _count: { _all: true },
      _min: { createdAt: true },
      _max: { createdAt: true },
    }),
    prisma.activity_log.groupBy({
      by: ['action'],
      where: scopeNoAction,
      _count: { _all: true },
      orderBy: { _count: { action: 'desc' } },
    }),
    // Distinct pages this user has touched; a handful of routes, so grouping is
    // cheaper and more bounded than a DISTINCT over the raw rows.
    prisma.activity_log.groupBy({
      by: ['page'],
      where: { ...scopeNoAction, page: { not: null } },
    }),
    prisma.productivity_log.findMany({
      where: {
        hospital_id: access.hospitalId,
        username: { equals: username, mode: 'insensitive' },
        ...(dateFrom || dateTo ? { sessionDate: dateBounds(filter) } : {}),
      },
      select: {
        sessionDate: true,
        mouseClicks: true,
        keyStrokes: true,
        activeSeconds: true,
        idleSeconds: true,
        pagesVisited: true,
        ipAddress: true,
      },
      orderBy: { sessionDate: 'desc' },
      take: MAX_PRODUCTIVITY_DAYS,
    }),
    prisma.activity_log.findMany({
      where: { ...scopeNoAction, action: { equals: 'login', mode: 'insensitive' } },
      select: {
        id: true,
        ipAddress: true,
        location: true,
        userAgent: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: MAX_SESSIONS,
    }),
    prisma.activity_log.findMany({
      where: scope,
      select: { id: true, action: true, page: true, details: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: MAX_TIMELINE,
    }),
  ])

  const byAction = new Map<string, number>(
    actionGroups.map((g) => [String(g.action ?? '').toLowerCase(), g._count._all])
  )

  return NextResponse.json({
    success: true,
    username,
    stats: {
      totalActions: aggregate._count._all,
      totalLogins: Number(exactStats[0]?.totalLogins ?? 0),
      totalCreates: Number(exactStats[0]?.totalCreates ?? 0),
      totalUpdates: Number(exactStats[0]?.totalUpdates ?? 0),
      totalDeletes: Number(exactStats[0]?.totalDeletes ?? 0),
      activeDays: Number(dayStats[0]?.activeDays ?? 0),
      uniquePages: pageGroups.length,
      firstSeen: aggregate._min.createdAt,
      lastSeen: aggregate._max.createdAt,
      // Retained so the tab can show which stems the tallies cover.
      actionBreakdown: Object.fromEntries(byAction),
    },
    productivity,
    sessions,
    activities,
  })
}
