import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

function todayLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Date-wise IPD admission register (`/date-wise-registration-charge-indoor`).
 *
 * Port of the legacy `pages/DateWiseAdmReg.jsx` (`GET /admission/filter`),
 * which printed a DEPARTMENT-WISE ADMISSION REGISTER for the range. The
 * legacy print listed ten hardcoded bed-type lines that were always 0 and
 * only the grand total was real — here every department line carries its
 * counted admissions, which is what the title promises.
 *
 * All rows come back in one response (capped) because the screen prints the
 * whole range; the patient register list (`/api/admissions`) stays paginated.
 */
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const { searchParams } = new URL(request.url)
  const rawFrom = (searchParams.get('fromDate') ?? '').trim()
  const rawTo = (searchParams.get('toDate') ?? '').trim()
  const fromDate = ISO_DAY.test(rawFrom) ? rawFrom : todayLocal()
  const toDate = ISO_DAY.test(rawTo) ? rawTo : fromDate
  const [from, to] = fromDate <= toDate ? [fromDate, toDate] : [toDate, fromDate]
  const limit = 10000

  try {
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
      `SELECT a."AdmitionId", a."AdmitionNo", a."PatientName", a."PhoneNo",
              a."AdmitionDate", a."AdmitionTime", a."Age", a."Sex",
              b."Bed" AS "Bed",
              di."Department" AS "DepartmentName"
        FROM "admition" a
        LEFT JOIN "bedmaster" b ON b."BedId" = a."BedId" AND b."hospital_id" = a."hospital_id"
        LEFT JOIN "departmentindoor" di ON di."DepartmentId" = a."DepartmentId" AND di."hospital_id" = a."hospital_id"
        WHERE a."hospital_id" = $1::integer
          AND CAST(a."AdmitionDate" AS date) >= $2::date
          AND CAST(a."AdmitionDate" AS date) <= $3::date
        ORDER BY a."AdmitionDate" ASC, a."AdmitionId" ASC
        LIMIT $4::integer`,
      tenant.hospitalId,
      from,
      to,
      limit
    )

    const byDepartment = new Map<string, number>()
    for (const r of rows) {
      const dept = String(r.DepartmentName ?? 'General').trim() || 'General'
      byDepartment.set(dept, (byDepartment.get(dept) ?? 0) + 1)
    }

    return NextResponse.json({
      success: true,
      data: rows,
      fromDate: from,
      toDate: to,
      total: rows.length,
      byDepartment: [...byDepartment.entries()]
        .map(([department, count]) => ({ department, count }))
        .sort((a, b) => b.count - a.count || a.department.localeCompare(b.department)),
    })
  } catch (e) {
    console.error('admission register report error:', e)
    return NextResponse.json({ success: false, message: (e as Error).message ?? 'Server error' }, { status: 500 })
  }
}
