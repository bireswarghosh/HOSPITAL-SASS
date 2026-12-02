import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Diagnostic sub-departments from the `subdepartment` table
 * (`SubDepartmentId`, `SubDepartment`) - the correct source for grouping
 * tests by sub-department (e.g. CaseEntry Dep Print).
 *
 * NOTE: `/api/subdepartments` deliberately returns indoor `departmentindoor`
 * rows (other screens rely on that), so the two endpoints are not the same.
 */
export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })

  const rows = await prisma.subdepartment.findMany({
    where: { hospital_id: tenant.hospitalId },
    select: { SubDepartmentId: true, SubDepartment: true, DepartmentId: true },
    orderBy: { SubDepartment: 'asc' },
  })

  return NextResponse.json({ success: true, data: rows })
}