import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const { id } = await params
  const ZoneId = Number(id)
  const body = await request.json().catch(() => null)
  const name = body?.Zone || body?.zone_name || body?.name
  if (!name) return NextResponse.json({ success: false, message: 'Zone required' }, { status: 400 })

  const exists = await prisma.$queryRaw<Array<{ ZoneId: number }>>`
    SELECT "ZoneId" FROM zone WHERE "ZoneId" = ${ZoneId} AND hospital_id = ${hospitalId} LIMIT 1
  `
  if (!exists[0]) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })

  const updated = await prisma.zone.update({ where: { ZoneId }, data: { Zone: String(name) } as never })
  return NextResponse.json({ success: true, data: updated })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const { id } = await params
  const ZoneId = Number(id)
  const exists = await prisma.$queryRaw<Array<{ ZoneId: number }>>`
    SELECT "ZoneId" FROM zone WHERE "ZoneId" = ${ZoneId} AND hospital_id = ${hospitalId} LIMIT 1
  `
  if (!exists[0]) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })

  await prisma.zone.delete({ where: { ZoneId } })
  return NextResponse.json({ success: true })
}
