import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getActivityLogAccess } from '@/lib/user-admin-access'
import { buildActivityWhere, readFilters, readPage } from '@/lib/activity-log-query'

/**
 * Paged activity rows for the Activity Log screen.
 *
 * The legacy endpoint ran an unbounded `SELECT *` with whatever `limit` the
 * browser sent. `readPage` caps that, and the row is projected explicitly so a
 * future column on `activity_log` cannot start leaking into the response.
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
  // Exact record filter (`patientId`), used by per-record audit popups such as
  // the Case List version history and the Money Receipt version control.
  // Repeatable: a receipt's trail is keyed by the receipt no on unlock rows but
  // by the case id on edit rows, so one record can need several exact refs.
  // Exact, not `contains`, so case `00486/26-27` cannot pull in `000486/26-27`'s
  // trail. Merged after the tenant clause like every other narrowing, so it can
  // never widen the caller's hospital scope.
  const refs = searchParams
    .getAll('ref')
    .map((r) => r.trim().slice(0, 120))
    .filter(Boolean)
  const { page, limit, offset } = readPage(searchParams)
  // Tenant is the first filter, never a caller-supplied one: `activity_log` holds
  // every hospital's audit trail, so an unfiltered read would show one hospital
  // its neighbours' logins. `extra` is merged before anything the user controls.
  const where = buildActivityWhere(filters, {
    hospital_id: access.hospitalId,
    ...(refs.length === 1
      ? { patientId: { equals: refs[0] } }
      : refs.length > 1
        ? { patientId: { in: refs } }
        : {}),
  })

  const [total, data] = await Promise.all([
    prisma.activity_log.count({ where }),
    prisma.activity_log.findMany({
      where,
      // `snapshot` holds a full pre-edit record copy and can be hundreds of KB
      // per row. A per-record timeline (the `ref` filter) never renders it, so
      // it is left out there; the Activity Log screen itself still gets it.
      select: refs.length > 0 ? { ...LIST_COLUMNS, snapshot: false } : LIST_COLUMNS,
      orderBy: { createdAt: 'desc' },
      skip: offset,
      take: limit,
    }),
  ])

  return NextResponse.json({ success: true, data, total, page, limit })
}
