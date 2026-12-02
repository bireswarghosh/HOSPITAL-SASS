import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/dal'
import { getTenant } from '@/lib/tenant'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  const { id } = await params
  const body = await request.json().catch(()=>null)
  const existing = await prisma.outdoorothercharge.findFirst({ where: { OtherChId: Number(id), hospital_id: tenant.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  const updated = await prisma.outdoorothercharge.update({
    where: { OtherChId: Number(id) },
    data: {
      OtherCharge: body.OtherCharge ?? existing.OtherCharge,
      Rate: body.Rate !== undefined ? (body.Rate != null ? Number(body.Rate) : null) : existing.Rate,
      UNIT: body.UNIT !== undefined ? body.UNIT : existing.UNIT,
      OT: body.OT !== undefined ? body.OT : existing.OT,
      OTSLOTID: body.OTSLOTID !== undefined ? (body.OTSLOTID != null ? Number(body.OTSLOTID) : null) : existing.OTSLOTID,
    } as never,
  })
  return NextResponse.json({ success: true, data: updated })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const tenant = await getTenant()
  if (!tenant) return NextResponse.json({ success: false, message: 'Tenant not found' }, { status: 400 })
  const { id } = await params
  const existing = await prisma.outdoorothercharge.findFirst({ where: { OtherChId: Number(id), hospital_id: tenant.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 })
  await prisma.outdoorothercharge.delete({ where: { OtherChId: Number(id) } })
  return NextResponse.json({ success: true })
}
