import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const rows = await prisma.$queryRaw<Array<{ ZoneId: number; Zone: string; hospital_id: number | null }>>`
    SELECT "ZoneId", "Zone", hospital_id
      FROM zone
     WHERE hospital_id = ${hospitalId} OR hospital_id IS NULL
     ORDER BY "ZoneId" ASC
  `
  return NextResponse.json({ success: true, data: rows })
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const body = await request.json().catch(() => null)
  const name = (body?.Zone || body?.zone_name || body?.name || '').toString().trim()
  if (!name) return NextResponse.json({ success: false, message: 'Zone required' }, { status: 400 })
  const max = await prisma.zone.aggregate({ _max: { ZoneId: true } })
  const nextId = (max._max.ZoneId ?? 0) + 1
  const created = await prisma.zone.create({ data: { ZoneId: nextId, Zone: name } as never })
  await prisma.$executeRaw`UPDATE zone SET hospital_id = ${hospitalId} WHERE "ZoneId" = ${nextId}`
  return NextResponse.json({ success: true, data: { ...created, hospital_id: hospitalId } }, { status: 201 })
}
