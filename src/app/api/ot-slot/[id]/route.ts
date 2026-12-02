import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OTSlotId = parseInt(id, 10)
  if (!OTSlotId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const OtMasterId = body?.OtMasterId ? Number(body.OtMasterId) : null
  const DepGroupId = body?.DepGroupId ? Number(body.DepGroupId) : null
  const OTSlot = (body?.OTSlot ?? '').toString().trim()
  const Rate = body?.Rate !== undefined && body?.Rate !== null && body?.Rate !== '' ? Number(body.Rate) : 0
  if (!OTSlot || !OtMasterId) return NextResponse.json({ success: false, error: 'OT Master and OT Slot are required' }, { status: 400 })
  await prisma.otslot.update({
    where: { OTSlotId, hospital_id: session.hospitalId },
    data: { OtMasterId, OTSlot, Rate, DepGroupId },
  })
  const row = await prisma.otslot.findUnique({ where: { OTSlotId, hospital_id: session.hospitalId } })
  const otmaster = row?.OtMasterId ? await prisma.otmaster.findUnique({ where: { OtMasterId: row.OtMasterId, hospital_id: session.hospitalId } }) : null
  const depgroup = row?.DepGroupId ? await prisma.depgroup.findUnique({ where: { DepGroupId: row.DepGroupId, hospital_id: session.hospitalId } }) : null
  return NextResponse.json({ success: true, message: 'OT Slot updated successfully', data: { ...row, OtMaster: otmaster?.OtMaster ?? null, DepGroup: depgroup?.DepGroup ?? null } })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OTSlotId = parseInt(id, 10)
  if (!OTSlotId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const existing = await prisma.otslot.findUnique({ where: { OTSlotId, hospital_id: session.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, error: 'OT Slot not found' }, { status: 404 })
  await prisma.otslot.update({ where: { OTSlotId, hospital_id: session.hospitalId }, data: { Active: 0 } })
  return NextResponse.json({ success: true, message: 'OT Slot deleted successfully' })
}