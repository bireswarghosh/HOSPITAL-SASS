import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await request.json().catch(()=>null)
  const name = body?.Zone || body?.zone_name || body?.name
  const updated = await prisma.zone.update({ where: { ZoneId: Number(id) }, data: { Zone: name } as never })
  return NextResponse.json({ success: true, data: updated })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  await prisma.zone.delete({ where: { ZoneId: Number(id) } })
  return NextResponse.json({ success: true })
}
