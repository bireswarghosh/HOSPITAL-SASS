import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const otMasters = await prisma.otmaster.findMany({
    where: { hospital_id: session.hospitalId, Active: 1 },
    select: { OtMasterId: true, OtMaster: true },
    orderBy: { OtMaster: 'asc' },
  })
  return NextResponse.json({ success: true, data: otMasters })
}