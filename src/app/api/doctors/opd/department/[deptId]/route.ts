import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ deptId: string }> }
) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const { deptId } = await params
  const specialityId = parseInt(deptId, 10)
  if (Number.isNaN(specialityId)) {
    return NextResponse.json({ success: false, message: 'Invalid department id' }, { status: 400 })
  }

  const data = await prisma.doctormaster.findMany({
    where: { SpecialityId: specialityId, hospital_id: tenant.hospitalId, Status: { not: 'off' } },
    select: { DoctorId: true, Doctor: true, SpecialityId: true, Phone: true, Qualification: true, OPDYN: true },
    orderBy: { Doctor: 'asc' },
  })

  return NextResponse.json({ success: true, data })
}