import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

/**
 * `GET /api/bed-status/departments` - indoor departments for the signed-in hospital.
 *
 * Alphabetical; used by the bed-status filter and the dashboard cards.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.$queryRaw`SELECT "DepartmentId", "Department" FROM departmentindoor WHERE "hospital_id" = ${session.hospitalId}::integer ORDER BY "Department" ASC` as unknown as Array<Record<string, unknown>>
  return NextResponse.json({ success: true, data: rows })
}