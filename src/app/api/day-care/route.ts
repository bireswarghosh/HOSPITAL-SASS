import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') ?? '100', 10) || 100))
  const q = (searchParams.get('q') ?? searchParams.get('search') ?? '').trim()
  const skip = (page - 1) * limit

  const data = await prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
    `SELECT * FROM daycare
      WHERE hospital_id = $1
        ${q ? `AND "DayCare" ILIKE $2` : ''}
      ORDER BY "DayCareId" ASC
      LIMIT $${q ? 3 : 2} OFFSET $${q ? 4 : 3}`,
    ...(q ? [hospitalId, `%${q}%`, limit, skip] : [hospitalId, limit, skip])
  )
  const countRows = await prisma.$queryRawUnsafe<Array<{ cnt: number }>>(
    `SELECT COUNT(*)::int AS cnt FROM daycare WHERE hospital_id = $1 ${q ? `AND "DayCare" ILIKE $2` : ''}`,
    ...(q ? [hospitalId, `%${q}%`] : [hospitalId])
  )
  const total = Number(countRows[0]?.cnt ?? 0)
  return NextResponse.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  const DayCare = (body?.DayCare ?? '').toString().trim()
  if (!DayCare) return NextResponse.json({ success: false, error: 'Particular name is required' }, { status: 400 })
  const last = await prisma.daycare.aggregate({ _max: { DayCareId: true } })
  const dayCare = await prisma.daycare.create({ data: { hospital_id: session.hospitalId, DayCareId: (last._max.DayCareId ?? 0) + 1,
      DayCare,
      Rate: body?.Rate !== undefined && body?.Rate !== null && body?.Rate !== '' ? Number(body.Rate) : null,
    },
  })
  return NextResponse.json({ success: true, message: 'Day Care bed rate created successfully', data: dayCare }, { status: 201 })
}