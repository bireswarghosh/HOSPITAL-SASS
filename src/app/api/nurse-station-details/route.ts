import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10) || 20))
  const skip = (page - 1) * limit
  const totalRows = await prisma.$queryRaw`SELECT COUNT(*)::int AS total FROM nursestationdtl WHERE "hospital_id" = ${session.hospitalId}::integer` as Array<{ total: number }>
  const data = await prisma.$queryRaw`
    SELECT
      nsd."NurseStationId",
      nsd."BedId",
      ns."NurseStation",
      bm."Bed" AS "BedNo"
    FROM nursestationdtl nsd
    LEFT JOIN nursestation ns ON nsd."NurseStationId" = ns."NurseStationId"
    LEFT JOIN bedmaster bm ON nsd."BedId" = bm."BedId"
    WHERE nsd."hospital_id" = ${session.hospitalId}::integer
    ORDER BY nsd."NurseStationId" DESC
    LIMIT ${limit} OFFSET ${skip}
  `
  const total = totalRows?.[0]?.total ?? 0
  return NextResponse.json({ success: true, count: (data as unknown[]).length, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  const NurseStationId = Number(body?.NurseStationId)
  const BedId = Number(body?.BedId)
  if (!NurseStationId || !BedId) return NextResponse.json({ success: false, error: 'NurseStationId and BedId are required' }, { status: 400 })
  try {
    await prisma.$queryRaw`INSERT INTO nursestationdtl ("NurseStationId", "BedId", "hospital_id") VALUES (${NurseStationId}, ${BedId}, ${session.hospitalId}::integer)`
  } catch (e) {
    if (e instanceof Error && String(e.message).includes('duplicate')) {
      return NextResponse.json({ success: false, error: 'This bed is already assigned to a station' }, { status: 409 })
    }
    throw e
  }
  return NextResponse.json({ success: true, message: 'Nurse station detail created successfully', data: { NurseStationId, BedId } }, { status: 201 })
}