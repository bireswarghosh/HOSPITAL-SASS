import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(1000, Math.max(1, parseInt(searchParams.get('limit') ?? '100', 10) || 100))
  const q = (searchParams.get('q') ?? searchParams.get('search') ?? '').trim()
  const skip = (page - 1) * limit
  const where = q
    ? `WHERE LOWER("NurseStation") LIKE '%' || LOWER(${q.replaceAll("'", "''")}) || '%' AND "hospital_id" = $1::integer`
    : `WHERE "hospital_id" = $1::integer`
  const totalRows = await prisma.$queryRawUnsafe(`SELECT COUNT(*)::int AS total FROM nursestation ${where}`, session.hospitalId) as Array<{ total: number }>
  const data = await prisma.$queryRawUnsafe(
    `SELECT "NurseStationId", "NurseStation" FROM nursestation ${where} ORDER BY "NurseStationId" ASC LIMIT ${limit} OFFSET ${skip}`,
    session.hospitalId
  )
  const total = totalRows?.[0]?.total ?? 0
  return NextResponse.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  const NurseStation = (body?.NurseStation ?? '').toString().trim()
  if (!NurseStation) return NextResponse.json({ success: false, error: 'Station name is required' }, { status: 400 })
  const maxRow = await prisma.$queryRaw`SELECT COALESCE(MAX("NurseStationId"), 0)::int AS maxid FROM nursestation WHERE "hospital_id" = ${session.hospitalId}::integer` as Array<{ maxid: number }>
  const nextId = (maxRow?.[0]?.maxid ?? 0) + 1
  await prisma.$queryRaw`INSERT INTO nursestation ("NurseStationId", "NurseStation", "hospital_id") VALUES (${nextId}, ${NurseStation}, ${session.hospitalId}::integer)`
  return NextResponse.json({ success: true, data: { NurseStationId: nextId, NurseStation } }, { status: 201 })
}
