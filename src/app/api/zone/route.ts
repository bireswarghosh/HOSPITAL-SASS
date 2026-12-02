import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.zone.findMany({ orderBy: { ZoneId: 'asc' } })
  return NextResponse.json({ success: true, data: rows })
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(()=>null)
  const name = (body?.Zone || body?.zone_name || body?.name || '').toString().trim()
  if (!name) return NextResponse.json({ success: false, message: 'Zone required' }, { status: 400 })
  const max = await prisma.zone.aggregate({ _max: { ZoneId: true } })
  const nextId = (max._max.ZoneId ?? 0) + 1
  const created = await prisma.zone.create({ data: { ZoneId: nextId, Zone: name } as never })
  return NextResponse.json({ success: true, data: created }, { status: 201 })
}
