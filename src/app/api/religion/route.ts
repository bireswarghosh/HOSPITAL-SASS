import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '50', 10) || 50))
  const q = searchParams.get('q') ?? searchParams.get('search')
  const where: Record<string, unknown> = {}
  if (q) (where as Record<string, unknown>).Religion = { contains: q, mode: 'insensitive' }
  const skip = (page - 1) * limit
  const [data, total] = await Promise.all([
    prisma.religion.findMany({ where, orderBy: { ReligionId: 'asc' }, skip, take: limit }),
    prisma.religion.count({ where }),
  ])
  return NextResponse.json({ success: true, data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  const Religion = (body?.Religion ?? '').toString().trim()
  if (!Religion) return NextResponse.json({ success: false, error: 'Religion name is required' }, { status: 400 })
  const maxRow = await prisma.religion.aggregate({ _max: { ReligionId: true } })
  const religion = await prisma.religion.create({ data: { ReligionId: (maxRow._max.ReligionId ?? 0) + 1, Religion } })
  return NextResponse.json({ success: true, data: religion }, { status: 201 })
}
