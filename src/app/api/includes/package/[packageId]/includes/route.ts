import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ packageId: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { packageId } = await params
  const PackageId = parseInt(packageId, 10)
  if (!PackageId) return NextResponse.json({ success: false, error: 'Invalid PackageId' }, { status: 400 })
  const rows = await prisma.$queryRaw`SELECT "IncludeId", "PackageId", "IncHead", "IncHeadRate" FROM packinclude WHERE "PackageId" = ${PackageId} AND "hospital_id" = ${session.hospitalId} ORDER BY "IncludeId" ASC` as Array<{ IncludeId: number; PackageId: number; IncHead: string; IncHeadRate: number | null }>
  return NextResponse.json({ success: true, data: rows })
}