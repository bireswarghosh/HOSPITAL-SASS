import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '50', 10) || 50))
  const q = (searchParams.get('q') ?? searchParams.get('search') ?? '').trim()
  const skip = (page - 1) * limit

  const data = await prisma.$queryRawUnsafe<Array<{ ReligionId: number; Religion: string; hospital_id: number | null }>>(
    `SELECT "ReligionId", "Religion", hospital_id
       FROM religion
      WHERE (hospital_id = $1 OR hospital_id IS NULL)
        ${q ? `AND "Religion" ILIKE $2` : ''}
      ORDER BY "ReligionId" ASC
      LIMIT $${q ? 3 : 2} OFFSET $${q ? 4 : 3}`,
    ...(q ? [hospitalId, `%${q}%`, limit, skip] : [hospitalId, limit, skip])
  )
  const countRows = await prisma.$queryRawUnsafe<Array<{ cnt: number }>>(
    `SELECT COUNT(*)::int AS cnt FROM religion WHERE (hospital_id = $1 OR hospital_id IS NULL) ${q ? `AND "Religion" ILIKE $2` : ''}`,
    ...(q ? [hospitalId, `%${q}%`] : [hospitalId])
  )
  const total = Number(countRows[0]?.cnt ?? 0)
  return NextResponse.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const body = await request.json().catch(() => null)
  const Religion = (body?.Religion ?? '').toString().trim()
  if (!Religion) return NextResponse.json({ success: false, error: 'Religion name is required' }, { status: 400 })
  const maxRow = await prisma.religion.aggregate({ _max: { ReligionId: true } })
  const nextId = (maxRow._max.ReligionId ?? 0) + 1
  const religion = await prisma.religion.create({ data: { ReligionId: nextId, Religion } })
  await prisma.$executeRaw`UPDATE religion SET hospital_id = ${hospitalId} WHERE "ReligionId" = ${nextId}`
  return NextResponse.json({ success: true, data: { ...religion, hospital_id: hospitalId } }, { status: 201 })
}
