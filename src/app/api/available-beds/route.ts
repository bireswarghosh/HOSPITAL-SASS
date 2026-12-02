import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const data = await prisma.$queryRaw`
    SELECT
      bm."BedId",
      bm."Bed" AS "BedNo",
      COALESCE(di."Department", 'General') AS "Ward"
    FROM bedmaster bm
    LEFT JOIN departmentindoor di ON bm."DepartmentId" = di."DepartmentId" AND di."hospital_id" = ${session.hospitalId}::integer
    WHERE bm."hospital_id" = ${session.hospitalId}::integer
      AND bm."BedId" NOT IN (
        SELECT "BedId" FROM nursestationdtl WHERE "BedId" IS NOT NULL AND "hospital_id" = ${session.hospitalId}::integer
      )
    ORDER BY di."Department", bm."Bed"
  `
  return NextResponse.json({ success: true, data })
}