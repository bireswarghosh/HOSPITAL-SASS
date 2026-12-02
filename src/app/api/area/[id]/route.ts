import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(()=>null)
  if (!body) return NextResponse.json({ success: false, message: 'Invalid body' }, { status: 400 })
  const existing = await prisma.area.findUnique({ where: { AreaId: Number(id) } })
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  const updated = await prisma.area.update({
    where: { AreaId: Number(id) },
    data: {
      Area: body.Area != null ? String(body.Area) : existing.Area,
      ZoneId: body.ZoneId != null && body.ZoneId !== '' ? Number(body.ZoneId) : existing.ZoneId,
      Rate: body.Rate != null ? Number(body.Rate) : existing.Rate,
    },
  })
  return NextResponse.json({ success: true, data: updated })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const existing = await prisma.area.findUnique({ where: { AreaId: Number(id) } })
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  await prisma.area.delete({ where: { AreaId: Number(id) } })
  return NextResponse.json({ success: true })
}