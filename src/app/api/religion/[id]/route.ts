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
  const ReligionId = Number(id)
  const body = await request.json().catch(() => null)
  const Religion = (body?.Religion ?? '').toString().trim()
  if (!Religion) return NextResponse.json({ success: false, error: 'Religion name is required' }, { status: 400 })

  const exists = await prisma.$queryRaw<Array<{ ReligionId: number }>>`
    SELECT "ReligionId" FROM religion WHERE "ReligionId" = ${ReligionId} AND (hospital_id = ${hospitalId} OR hospital_id IS NULL) LIMIT 1
  `
  if (!exists[0]) return NextResponse.json({ success: false, error: 'Religion not found' }, { status: 404 })
  const religion = await prisma.religion.update({ where: { ReligionId }, data: { Religion } })
  return NextResponse.json({ success: true, data: religion })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  const hospitalId = tenant?.hospitalId ?? session.hospitalId

  const { id } = await params
  const ReligionId = Number(id)
  const exists = await prisma.$queryRaw<Array<{ ReligionId: number }>>`
    SELECT "ReligionId" FROM religion WHERE "ReligionId" = ${ReligionId} AND (hospital_id = ${hospitalId} OR hospital_id IS NULL) LIMIT 1
  `
  if (!exists[0]) return NextResponse.json({ success: false, error: 'Religion not found' }, { status: 404 })
  await prisma.religion.delete({ where: { ReligionId } })
  return NextResponse.json({ success: true, message: 'Religion deleted successfully' })
}
