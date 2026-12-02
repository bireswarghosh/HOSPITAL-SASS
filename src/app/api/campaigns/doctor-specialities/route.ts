import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getTenant } from '@/lib/tenant'
import { getWhatsAppSettingsAccess } from '@/lib/user-admin-access'

export const dynamic = 'force-dynamic'

/** GET /api/campaigns/doctor-specialities — specialities that actually have doctors. */
export async function GET() {
  const access = await getWhatsAppSettingsAccess()
  if (!access?.canRead) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }

  const tenant = await getTenant()
  if (!tenant) {
    return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  }

  const withDoctors = await prisma.doctormaster.findMany({
    where: { hospital_id: tenant.hospitalId, SpecialityId: { not: null } },
    select: { SpecialityId: true },
    distinct: ['SpecialityId'],
  })
  const specialityIds = withDoctors
    .map((row) => row.SpecialityId)
    .filter((id): id is number => id !== null)

  const specialities = await prisma.speciality.findMany({
    where: { SpecialityId: { in: specialityIds } },
    select: { SpecialityId: true, Speciality: true },
    orderBy: { Speciality: 'asc' },
  })

  return NextResponse.json({
    success: true,
    data: specialities.map((s) => ({ speciality_id: s.SpecialityId, speciality: s.Speciality })),
  })
}
