import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `GET /api/bed-status/summary` - per-department bed counts.
 *
 * Chargeable beds only (`BedCh > 0`), tenant-scoped. Occupancy counts distinct beds
 * with an open `admitionbed` row, so a bed with stale open rows is counted once.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.$queryRaw`
    SELECT
      d."DepartmentId", d."Department",
      COUNT(DISTINCT b."BedId")::int AS total,
      COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NOT NULL THEN b."BedId" END)::int AS occupied,
      COUNT(DISTINCT CASE WHEN cur."AdmitionId" IS NULL THEN b."BedId" END)::int AS vacant
    FROM bedmaster b
    JOIN departmentindoor d ON d."DepartmentId" = b."DepartmentId" AND d."hospital_id" = ${session.hospitalId}::integer
    LEFT JOIN admitionbed cur ON cur."BedId" = b."BedId" AND cur."Release" = 'N' AND cur."hospital_id" = ${session.hospitalId}::integer
    WHERE b."BedCh" > 0 AND b."hospital_id" = ${session.hospitalId}::integer
    GROUP BY d."DepartmentId", d."Department"
    ORDER BY d."Department" ASC
  ` as unknown as Array<Record<string, unknown>>
  return NextResponse.json({ success: true, data: rows })
}