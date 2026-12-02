import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const [departments, subDepartments] = await Promise.all([
    prisma.$queryRawUnsafe(`SELECT "DepartmentId", "Department" FROM department WHERE "hospital_id" = $1::integer ORDER BY "DepartmentId" ASC`, session.hospitalId),
    prisma.$queryRawUnsafe(`SELECT "SubDepartmentId", "SubDepartment", "DepartmentId" FROM subdepartment WHERE "hospital_id" = $1::integer ORDER BY "SubDepartmentId" ASC`, session.hospitalId),
  ])
  return NextResponse.json({ success: true, data: { departments, subDepartments } })
}