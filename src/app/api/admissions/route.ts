import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

function toISODate(value: unknown): string | null {
  const s = String(value ?? '').trim().slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
}

/**
 * IPD admission register — the data source behind `/othercharges` and
 * `/BedTransfer` (legacy `GET /admissions?page&limit&search&date` on the
 * `admition` table).
 *
 * Tenant-scoped by `hospital_id`, server-paginated, with name/phone/id
 * search plus single-date and from/to-date filters on `AdmitionDate`.
 * Newest admissions first, matching the legacy ordering.
 *
 * `?status=` is an optional exact filter on the one-letter `admition.Status`
 * code; omit it for every status. It is applied as a bound parameter, never
 * interpolated. The response also carries `statuses`, the status breakdown for
 * the current search and date range but *ignoring* the status filter, so a
 * filter control can show every option with a live count - counting under the
 * active filter would zero out every option the user has not picked.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') ?? '100', 10) || 100))
  const offset = (page - 1) * limit

  const search = searchParams.get('search')?.trim() || ''
  const name = searchParams.get('name')?.trim() || ''
  const phone = searchParams.get('phone')?.trim() || ''
  const date = toISODate(searchParams.get('date'))
  const fromDate = toISODate(searchParams.get('fromDate') ?? searchParams.get('startDate'))
  const toDate = toISODate(searchParams.get('toDate') ?? searchParams.get('endDate'))

  const whereParts: string[] = ['a."hospital_id" = $1::integer']
  const params: unknown[] = [tenant.hospitalId]
  let idx = 2

  const likeClauses: string[] = []
  if (search) {
    params.push(`%${search}%`)
    likeClauses.push(
      `a."PatientName" ILIKE $${idx}`,
      `a."PhoneNo" ILIKE $${idx}`,
      `a."AdmitionId" ILIKE $${idx}`,
      `a."AdmitionNo" ILIKE $${idx}`
    )
    idx += 1
  }
  if (name) {
    params.push(`%${name}%`)
    likeClauses.push(`a."PatientName" ILIKE $${idx}`)
    idx += 1
  }
  if (phone) {
    params.push(`%${phone}%`)
    likeClauses.push(`a."PhoneNo" ILIKE $${idx}`)
    idx += 1
  }
  if (likeClauses.length > 0) whereParts.push(`(${likeClauses.join(' OR ')})`)

  if (date) {
    params.push(date)
    whereParts.push(`CAST(a."AdmitionDate" AS date) = $${idx}::date`)
    idx += 1
  } else {
    if (fromDate) {
      params.push(fromDate)
      whereParts.push(`CAST(a."AdmitionDate" AS date) >= $${idx}::date`)
      idx += 1
    }
    if (toDate) {
      params.push(toDate)
      whereParts.push(`CAST(a."AdmitionDate" AS date) <= $${idx}::date`)
      idx += 1
    }
  }

  const whereSql = whereParts.join(' AND ')
  const joins = `FROM "admition" a
    LEFT JOIN "bedmaster" b ON a."BedId" = b."BedId"
    LEFT JOIN "departmentindoor" di ON a."DepartmentId" = di."DepartmentId"`

  // Length-capped before use. Bound as a parameter so it is already injection
  // safe; the cap is just to stop a long string being pushed into the planner.
  const status = (searchParams.get('status') ?? '').trim().slice(0, 8)
  // `null` reaches rows that have no status set. It is spelt out rather than
  // compared, because `= NULL` never matches in SQL, so a plain parameter would
  // return nothing and the option would look broken.
  const isNullStatus = status.toLowerCase() === 'null'

  try {
    // The breakdown is counted without the status filter, so each option keeps
    // a meaningful number while one of them is selected.
    const statusRows = await prisma.$queryRawUnsafe<{ Status: string | null; count: number }[]>(
      `SELECT a."Status", COUNT(*)::integer AS count ${joins}
        WHERE ${whereSql}
        GROUP BY 1
        ORDER BY 2 DESC`,
      ...params
    )
    const statuses = statusRows
      .map((r) => ({ Status: r.Status ?? '', count: Number(r.count) }))
      // Merge the rare null/empty bucket into a single `''` row.
      .reduce<{ Status: string; count: number }[]>((acc, r) => {
        const hit = acc.find((a) => a.Status === r.Status)
        if (hit) hit.count += r.count
        else acc.push(r)
        return acc
      }, [])

    // Appended last so the shared prefix keeps its parameter numbering.
    let rowsIdx = idx
    let statusSql = ''
    if (isNullStatus) {
      statusSql = ' AND a."Status" IS NULL'
    } else if (status) {
      params.push(status)
      statusSql = ` AND a."Status" = $${rowsIdx}::text`
      rowsIdx += 1
    }
    const filteredWhere = `${whereSql}${statusSql}`

    const countRows = await prisma.$queryRawUnsafe<{ total: number }[]>(
      `SELECT COUNT(*)::integer AS total ${joins} WHERE ${filteredWhere}`,
      ...params
    )
    const total = Number(countRows[0]?.total ?? 0)

    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT a."AdmitionId", a."AdmitionNo", a."PatientName", a."PhoneNo",
              a."Age", a."AgeType", a."Sex", a."Add1",
              a."AdmitionDate" AS "RegistrationDate",
              a."GurdianName", a."BedId",
              b."Bed" AS "Bed",
              a."Status", a."CompanyId",
              di."Department" AS "DepartmentName",
              (SELECT COUNT(*)::integer
                 FROM "admitionotherscharg" oc
                 WHERE oc."AdmitionId" = a."AdmitionId"
                   AND oc."hospital_id" = $1::integer) AS "OtherChargesCount"
       ${joins}
       WHERE ${filteredWhere}
       ORDER BY a."AdmitionDate" DESC NULLS LAST, a."AdmitionId" DESC
       LIMIT $${rowsIdx}::integer OFFSET $${rowsIdx + 1}::integer`,
      ...params,
      limit,
      offset
    )

    return NextResponse.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      statuses,
    })
  } catch (e) {
    console.error('admissions error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
