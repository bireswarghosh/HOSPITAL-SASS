import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { sanitizeProfile } from '@/lib/profile-fields'

export const dynamic = 'force-dynamic'

const DEFAULT_LIMIT = 20
/** Caps the page size the same way the other master list endpoints do. */
const MAX_LIMIT = 200

/**
 * Escape LIKE wildcards so a search for "100%" does not become a prefix
 * match. The pattern itself is always a bound parameter, never interpolated.
 */
function escapeLike(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

type ProfileListRow = {
  ProfileId: number
  Profile: string | null
  Rate: number | null
  DeliveryAfter: number | null
  NotReq: number | null
  Interpretation: string | null
  SubDepartmentId: number | null
  cost: number | null
  SubDepartmentName: string | null
  LinkedTests: number
}

/**
 * `GET /api/profile` - paginated, searchable Profile Master list plus the
 * sub-department list for the picker's sake.
 *
 * Search spans Profile, ProfileId and Rate via a ::text cast. profiletest
 * has no FK, so the linked-test count is a scalar subquery rather than a
 * join that could duplicate rows.
 */
export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const sp = request.nextUrl.searchParams
  const page = Math.max(1, Number(sp.get('page')) || 1)
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(sp.get('limit')) || DEFAULT_LIMIT))
  const q = (sp.get('q') ?? sp.get('search') ?? '').toString().trim()
  const offset = (page - 1) * limit

  // Each branch binds only the parameters it references: a NULL bound to an
  // unreferenced (or `IS NULL`-only) placeholder has no inferable type and
  // Postgres rejects the query with 42P18, which surfaced as a 500 on the
  // plain `?page=1&limit=20` list load.
  const searchSql = q
    ? `AND (p."Profile" ILIKE $1 ESCAPE '\\' OR p."ProfileId"::text ILIKE $1 ESCAPE '\\' OR p."Rate"::text ILIKE $1 ESCAPE '\\')`
    : ''
  const like: string | null = q ? `%${escapeLike(q)}%` : null
  // Search: [$1 pattern, $2 hospital] / [$1 pattern, $2 hospital, $3 limit, $4 offset].
  // No search: [$1 hospital] / [$1 hospital, $2 limit, $3 offset].
  const hospitalParam = q ? '$2' : '$1'
  const pageParams = q ? { limit: '$3', offset: '$4' } : { limit: '$2', offset: '$3' }
  const countParams: unknown[] = q ? [like, session.hospitalId] : [session.hospitalId]
  const rowsParams: unknown[] = q
    ? [like, session.hospitalId, limit, offset]
    : [session.hospitalId, limit, offset]

  try {
    const [totalRows, rows, departments] = await Promise.all([
      prisma.$queryRawUnsafe<{ total: number }[]>(
        `SELECT COUNT(*)::int AS total FROM "profile" p WHERE p."hospital_id" = ${hospitalParam}::integer ${searchSql}`,
        ...countParams
      ),
      prisma.$queryRawUnsafe<ProfileListRow[]>(
        `SELECT p."ProfileId", p."Profile", p."Rate", p."DeliveryAfter", p."NotReq",
                p."Interpretation", p."SubDepartmentId", p."cost",
                s."SubDepartment" AS "SubDepartmentName",
                (SELECT COUNT(*)::int FROM "profiletest" t
                  WHERE t."ProfileId" = p."ProfileId" AND t."hospital_id" = p."hospital_id") AS "LinkedTests"
           FROM "profile" p
           LEFT JOIN "subdepartment" s
             ON s."SubDepartmentId" = p."SubDepartmentId" AND s."hospital_id" = p."hospital_id"
          WHERE p."hospital_id" = ${hospitalParam}::integer ${searchSql}
          ORDER BY p."ProfileId" ASC
          LIMIT ${pageParams.limit}::integer OFFSET ${pageParams.offset}::integer`,
        ...rowsParams
      ),
      prisma.subdepartment.findMany({
        where: { hospital_id: session.hospitalId },
        select: { SubDepartmentId: true, SubDepartment: true },
        orderBy: { SubDepartment: 'asc' },
      }),
    ])

    const total = totalRows[0]?.total ?? 0
    return NextResponse.json({
      success: true,
      data: rows,
      departments: departments.map((d) => ({ id: d.SubDepartmentId, name: d.SubDepartment })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    })
  } catch (e) {
    console.error('profile list error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}

/**
 * `POST /api/profile` - create a profile.
 *
 * ProfileId has no sequence, so it is allocated as max+1 inside the same
 * transaction that inserts the row. 409 on a duplicate case-insensitive name.
 */
export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const fields = sanitizeProfile(body)
  if (!fields.Profile) {
    return NextResponse.json({ success: false, error: 'Profile name is required' }, { status: 400 })
  }

  try {
    const duplicate = await prisma.profile.findFirst({
      where: {
        hospital_id: session.hospitalId,
        Profile: { equals: fields.Profile, mode: 'insensitive' },
      },
      select: { ProfileId: true },
    })
    if (duplicate) {
      return NextResponse.json(
        { success: false, error: `Profile "${fields.Profile}" already exists` },
        { status: 409 }
      )
    }

    const created = await prisma.$transaction(async (tx) => {
      const maxRows = await tx.$queryRawUnsafe<{ max: number }[]>(
        `SELECT COALESCE(MAX("ProfileId"), 0)::int AS max FROM "profile" WHERE "hospital_id" = $1::integer`,
        session.hospitalId
      )
      const nextId = (maxRows[0]?.max ?? 0) + 1
      return tx.profile.create({
        data: {
          ProfileId: nextId,
          hospital_id: session.hospitalId,
          ...fields,
        },
        select: { ProfileId: true },
      })
    })

    return NextResponse.json(
      { success: true, data: { ProfileId: created.ProfileId }, message: 'Profile created successfully' },
      { status: 201 }
    )
  } catch (e) {
    console.error('profile create error:', e)
    return NextResponse.json(
      { success: false, message: (e as Error).message ?? 'Server error' },
      { status: 500 }
    )
  }
}
