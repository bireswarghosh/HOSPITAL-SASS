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
  const AreaId = Number(id)
  const body = await request.json().catch(() => null)
  if (!body) return NextResponse.json({ success: false, message: 'Invalid body' }, { status: 400 })

  const exists = await prisma.$queryRaw<Array<{ AreaId: number; Area: string; ZoneId: number | null; Rate: number | null }>>`
    SELECT "AreaId", "Area", "ZoneId", "Rate" FROM area WHERE "AreaId" = ${AreaId} AND (hospital_id = ${hospitalId} OR hospital_id IS NULL) LIMIT 1
  `
  const existing = exists[0]
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  const updated = await prisma.area.update({
    where: { AreaId },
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
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const { id } = await params
  const AreaId = Number(id)
  const exists = await prisma.$queryRaw<Array<{ AreaId: number }>>`
    SELECT "AreaId" FROM area WHERE "AreaId" = ${AreaId} AND (hospital_id = ${hospitalId} OR hospital_id IS NULL) LIMIT 1
  `
  if (!exists[0]) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  await prisma.area.delete({ where: { AreaId } })
  return NextResponse.json({ success: true })
}
