import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

/**
 * `GET /api/nursing-bookings/admissions` — recent IPD admissions for the
 * authenticated hospital (`hospital_id` scoped), matching legacy `getAdmissions`.
 */
export async function GET() {
  const session = await getHospitalSession()
  if (!session) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  }
  try {
    const admissions = await prisma.admition.findMany({
      where: { hospital_id: session.hospitalId },
      select: {
        AdmitionId: true,
        PatientName: true,
        PhoneNo: true,
        AdmitionDate: true,
      },
      orderBy: { AdmitionDate: 'desc' },
      take: 100,
    })
    return NextResponse.json({ success: true, admissions })
  } catch (err) {
    console.error('Get nursing admissions error:', err)
    return NextResponse.json({ success: false, message: 'Failed to get admissions' }, { status: 500 })
  }
}
