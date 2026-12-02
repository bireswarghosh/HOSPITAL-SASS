import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(1000, Math.max(1, parseInt(searchParams.get('limit') ?? '100', 10) || 100))
  const q = searchParams.get('q') ?? searchParams.get('search')
  const where: Record<string, unknown> = {}
  if (q) (where as Record<string, unknown>).DayCare = { contains: q, mode: 'insensitive' }
  const skip = (page - 1) * limit
  const [data, total] = await Promise.all([
    prisma.daycare.findMany({ where, orderBy: { DayCareId: 'asc' }, skip, take: limit }),
    prisma.daycare.count({ where }),
  ])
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