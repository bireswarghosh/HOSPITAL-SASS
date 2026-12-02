import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'

export async function GET(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const limit = Math.min(1000, Math.max(1, parseInt(searchParams.get('limit')||'1000',10)||1000))
  const data = await prisma.area.findMany({ take: limit, orderBy: { AreaId: 'asc' } })
  return NextResponse.json({ success: true, data })
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  const Area = (body?.Area ?? '').toString().trim()
  if (!Area) return NextResponse.json({ success: false, message: 'Area required' }, { status: 400 })
  const max = await prisma.area.aggregate({ _max: { AreaId: true } })
  const nextId = (max._max.AreaId ?? 0) + 1
  const created = await prisma.area.create({ data: { AreaId: nextId, Area, ZoneId: body.ZoneId ? Number(body.ZoneId) : null, Rate: body.Rate ? Number(body.Rate) : 0 } as never })
  return NextResponse.json({ success: true, data: created }, { status: 201 })
}
