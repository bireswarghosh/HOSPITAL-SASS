import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtItemId = parseInt(id, 10)
  if (!OtItemId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const OtItem = (body?.OtItem ?? '').toString().trim()
  const OtCategoryId = body?.OtCategoryId ? Number(body.OtCategoryId) : null
  const Rate = body?.Rate !== undefined && body?.Rate !== null && body?.Rate !== '' ? Number(body.Rate) : 0
  const Unit = (body?.Unit ?? '').toString().trim()
  const ServiceChYN = body?.ServiceChYN === 'N' ? 'N' : 'Y'
  if (!OtItem || !OtCategoryId) return NextResponse.json({ success: false, error: 'Item name and Category are required' }, { status: 400 })
  const existing = await prisma.otitem.findUnique({ where: { OtItemId, hospital_id: session.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, error: 'OT Item not found' }, { status: 404 })
  await prisma.otitem.update({ where: { OtItemId, hospital_id: session.hospitalId }, data: { OtItem, OtCategoryId, Rate, Unit, ServiceChYN } })
  const row = await prisma.otitem.findUnique({ where: { OtItemId, hospital_id: session.hospitalId } })
  const cat = row?.OtCategoryId ? await prisma.otcategory.findUnique({ where: { OtCategoryId: row.OtCategoryId, hospital_id: session.hospitalId } }) : null
  return NextResponse.json({ success: true, message: 'OT Item updated successfully', data: { ...row, OtCategory: cat?.OtCategory ?? null } })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtItemId = parseInt(id, 10)
  if (!OtItemId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const existing = await prisma.otitem.findUnique({ where: { OtItemId, hospital_id: session.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, error: 'OT Item not found' }, { status: 404 })
  await prisma.otitem.update({ where: { OtItemId, hospital_id: session.hospitalId }, data: { Active: 0 } })
  return NextResponse.json({ success: true, message: 'OT Item deleted successfully' })
}