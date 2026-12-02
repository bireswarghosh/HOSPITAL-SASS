import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.$queryRawUnsafe(
    `SELECT "MExecutiveId", "MExecutive" FROM mexecutive WHERE "hospital_id" = $1::integer ORDER BY "MExecutiveId" ASC`,
    session.hospitalId
  )
  return NextResponse.json({ success: true, data: rows })
}