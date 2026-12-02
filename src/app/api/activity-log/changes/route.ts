import { NextResponse, type NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { getActivityLogAccess } from '@/lib/user-admin-access'
import {
  buildActivityWhere,
  readFilters,
  readPage,
  type ActivityFilters,
} from '@/lib/activity-log-query'

/**
 * `GET /api/activity-log/changes` - the "who edited / who deleted what" feed
 * behind the Edit-Update and Delete review cards on `/activity-log`.
 *
 * Query string:
 * - `kind=edit|delete` (required) - one card's slice of the audit trail. `edit`
 *   matches both `*edit*` and `*update*` actions, exactly like the legacy
 *   Action dropdown did.
 * - `username`, `ref` (patient / case id), `screen` (the module the change came
 *   from, e.g. `/CaseEntry`), `dateFrom`, `dateTo`, `search` - optional
 *   narrowing, all applied on top of the tenant.
 * - `page` / `limit` - paging for the modal's table.
 * - `facets=1` - include the dropdown option lists (users, record refs,
 *   screens); `counts=1` adds the totals shown on the two cards. They are
 *   separate flags because the drop-down lists need three extra group-by
 *   queries that plain paging should not pay for.
 *
 * Every filter is merged after the tenant clause, so a caller can never widen
 * the result beyond their own hospital.
 */

const LIST_COLUMNS = {
  id: true,
  userId: true,
  username: true,
  action: true,
  page: true,
  details: true,
  ipAddress: true,
  location: true,
  userAgent: true,
  createdAt: true,
  reason: true,
  fieldChanges: true,
  snapshot: true,
  patientId: true,
} as const

type ChangeKind = 'edit' | 'delete'

function readKind(value: string | null): ChangeKind | null {
  const raw = String(value ?? '').trim().toLowerCase()
  if (raw === 'edit' || raw === 'update') return 'edit'
  if (raw === 'delete') return 'delete'
  return null
}

/** `/CaseEntry/004864%2F26-27/edit` -> `/CaseEntry`. */
function screenOf(page: string | null): string {
  if (!page) return ''
  const match = /^\/[^/?#]+/.exec(page)
  return match ? match[0] : ''
}

/** `ref` and `screen` are exact values picked from the facet lists. */
function withPickedValues(
  where: Prisma.activity_logWhereInput,
  ref: string,
  screen: string
): Prisma.activity_logWhereInput {
  if (ref) where.patientId = { equals: ref }
  if (screen) {
    // A row may be logged against the module root itself (`/VisitEntry`) or a
    // record inside it (`/CaseEntry/…/edit`), so match both shapes.
    const existing = where.AND
    const andList = Array.isArray(existing) ? existing : existing ? [existing] : []
    where.AND = [
      ...andList,
      { OR: [{ page: { equals: screen } }, { page: { startsWith: `${screen}/` } }] },
    ]
  }
  return where
}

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
  const kind = readKind(searchParams.get('kind'))
  if (!kind) {
    return NextResponse.json(
      { success: false, message: 'kind must be "edit" or "delete"' },
      { status: 400 }
    )
  }

  const ref = (searchParams.get('ref') ?? '').trim().slice(0, 120)
  const screen = screenOf((searchParams.get('screen') ?? '').trim())
  const wantedFacets = searchParams.get('facets') === '1'
  const wantedCounts = wantedFacets || searchParams.get('counts') === '1'
  const { page, limit, offset } = readPage(searchParams)

  const filters: ActivityFilters = { ...readFilters(searchParams), action: kind }
  const tenant = { hospital_id: access.hospitalId }
  const where = withPickedValues(buildActivityWhere(filters, tenant), ref, screen)

  const [total, data] = await Promise.all([
    prisma.activity_log.count({ where }),
    prisma.activity_log.findMany({
      where,
      select: LIST_COLUMNS,
      orderBy: { createdAt: 'desc' },
      skip: offset,
      take: limit,
    }),
  ])

  let facets:
    | { usernames: string[]; refs: string[]; screens: string[] }
    | undefined
  let counts: { edit: number; delete: number } | undefined

  if (wantedCounts) {
    const countFilters = readFilters(searchParams)
    const [editCount, deleteCount] = await Promise.all([
      prisma.activity_log.count({
        where: buildActivityWhere({ ...countFilters, action: 'edit' }, tenant),
      }),
      prisma.activity_log.count({
        where: buildActivityWhere({ ...countFilters, action: 'delete' }, tenant),
      }),
    ])
    counts = { edit: editCount, delete: deleteCount }
  }

  if (wantedFacets) {
    // Each facet ignores its own filter so the list still offers the other
    // choices after one has been picked.
    const withoutUser = withPickedValues(
      buildActivityWhere({ ...filters, username: '' }, tenant),
      ref,
      screen
    )
    const withoutRef = withPickedValues(buildActivityWhere(filters, tenant), '', screen)
    const withoutScreen = withPickedValues(buildActivityWhere(filters, tenant), ref, '')

    const [users, refs, pages] = await Promise.all([
      prisma.activity_log.groupBy({
        by: ['username'],
        where: withoutUser,
        _count: { username: true },
        orderBy: { _count: { username: 'desc' } },
        take: 300,
      }),
      prisma.activity_log.groupBy({
        by: ['patientId'],
        where: withoutRef,
        _count: { patientId: true },
        orderBy: { _count: { patientId: 'desc' } },
        take: 300,
      }),
      prisma.activity_log.groupBy({
        by: ['page'],
        where: withoutScreen,
        _count: { page: true },
        orderBy: { _count: { page: 'desc' } },
        take: 500,
      }),
    ])

    // Collapse per-record URLs (`/CaseEntry/…/edit`) into their module so the
    // picker offers a dozen screens instead of hundreds of case links.
    const screenCounts = new Map<string, number>()
    for (const row of pages) {
      const screenName = screenOf(row.page)
      if (!screenName) continue
      screenCounts.set(screenName, (screenCounts.get(screenName) ?? 0) + row._count.page)
    }
    const screens = [...screenCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)

    facets = {
      usernames: users.map((u) => u.username).filter((u): u is string => Boolean(u)),
      refs: refs.map((r) => r.patientId).filter((r): r is string => Boolean(r)),
      screens,
    }
  }

  return NextResponse.json({ success: true, data, total, page, limit, facets, counts })
}
