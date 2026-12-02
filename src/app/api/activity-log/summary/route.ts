import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getActivityLogAccess } from '@/lib/user-admin-access'
import { buildActivityWhere, readFilters } from '@/lib/activity-log-query'

/**
 * Headline numbers for the Dashboard tab, plus the "Active Today" and
 * "Recent Logins" lists.
 *
 * "Active today" is derived from the most recent row per user rather than the
 * legacy `login` rows, so a user who has been clicking around all day is
 * reported as active even though they signed in hours ago.
 */

const RECENT_LOGIN_LIMIT = 20
const ACTIVE_USER_LIMIT = 50

export async function GET(request: NextRequest) {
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

  const { searchParams } = new URL(request.url)
  const filters = readFilters(searchParams)
  // The acting user's tenant. Applied to every query below: the distinct-user
  // groupBy and the "active today" raw query had no filter at all, so the
  // summary cards counted other hospitals' staff.
  const tenant = { hospital_id: access.hospitalId }
  const dateFilter = buildActivityWhere(filters, tenant)
  const loginFilter = {
    ...tenant,
    action: { equals: 'login', mode: 'insensitive' as const },
  }
  const startOfToday = new Date()
  startOfToday.setUTCHours(0, 0, 0, 0)

  const [
    totalLogs,
    totalLogins,
    distinctUsers,
    todayRows,
    recentLogins,
    actionGroups,
  ] = await Promise.all([
    prisma.activity_log.count({ where: dateFilter }),
    // Exact `login` rows, so the card agrees with the Logins tab and is not
    // inflated by `login_failed`.
    prisma.activity_log.count({
      where: buildActivityWhere(filters, loginFilter),
    }),
    prisma.activity_log.groupBy({
      by: ['username'],
      where: { ...tenant, username: { not: null } },
    }),
    // Latest row per user, newest first, so the caller can render the list and
    // count it without another round trip.
    prisma.$queryRaw<{ username: string; ipAddress: string | null; location: string | null; lastSeen: Date }[]>`
      SELECT DISTINCT ON ("username")
             "username", "ipAddress", "location", "createdAt" AS "lastSeen"
      FROM "activity_log"
      WHERE "username" IS NOT NULL
        AND "hospital_id" = ${access.hospitalId}
        AND "createdAt" >= ${startOfToday}
      ORDER BY "username", "createdAt" DESC
      LIMIT ${ACTIVE_USER_LIMIT}
    `,
    prisma.activity_log.findMany({
      where: buildActivityWhere(filters, loginFilter),
      select: {
        id: true,
        username: true,
        ipAddress: true,
        location: true,
        userAgent: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: RECENT_LOGIN_LIMIT,
    }),
    prisma.activity_log.groupBy({
      by: ['action'],
      where: dateFilter,
      _count: { _all: true },
      orderBy: { _count: { action: 'desc' } },
      take: 12,
    }),
  ])

  const actionSummary = actionGroups.map((row) => ({
    action: row.action,
    count: row._count._all,
  }))

  return NextResponse.json({
    success: true,
    totalLogs,
    totalLogins,
    distinctUsers: distinctUsers.length,
    // Legacy called this `userSummary` but grouped by action, and its page never
    // rendered it; named for what it actually is.
    actionSummary,
    todayActive: todayRows,
    recentLogins,
  })
}
