import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id: rawId } = await params
  const id = parseInt(rawId, 10)
  if (Number.isNaN(id)) {
    return NextResponse.json({ success: false, error: 'Valid id is required' }, { status: 400 })
  }
  const existing = await prisma.referal.findUnique({ where: { ReferalId: id, hospital_id: session.hospitalId } })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Referal not found' }, { status: 404 })
  }
  const b = (await request.json().catch(() => null)) ?? {}
  const data: { Referal?: string; PhoneNo?: string; MExecutiveId?: number | null } = {}
  if (b.referal !== undefined || b.Referal !== undefined) {
    data.Referal = String(b.referal ?? b.Referal ?? '').trim()
  }
  if (b.phoneNo !== undefined || b.PhoneNo !== undefined) {
    data.PhoneNo = String(b.phoneNo ?? b.PhoneNo ?? '').trim()
  }
  if (b.mexecutiveId !== undefined || b.MExecutiveId !== undefined) {
    const v = b.mexecutiveId ?? b.MExecutiveId
    data.MExecutiveId = v !== '' && v !== null ? parseInt(String(v), 10) : null
  }
  if (data.Referal !== undefined && !data.Referal) {
    return NextResponse.json({ success: false, error: 'Referal name is required' }, { status: 400 })
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ success: false, error: 'No fields to update' }, { status: 400 })
  }
  await prisma.referal.update({ where: { ReferalId: id, hospital_id: session.hospitalId }, data })
  return NextResponse.json({ success: true, message: 'Referal updated successfully' })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id: rawId } = await params
  const id = parseInt(rawId, 10)
  if (Number.isNaN(id)) {
    return NextResponse.json({ success: false, error: 'Valid id is required' }, { status: 400 })
  }
  const existing = await prisma.referal.findUnique({ where: { ReferalId: id, hospital_id: session.hospitalId } })
  if (!existing) {
    return NextResponse.json({ success: false, message: 'Referal not found' }, { status: 404 })
  }
  await prisma.referal.delete({ where: { ReferalId: id, hospital_id: session.hospitalId } })
  return NextResponse.json({ success: true, message: 'Referal deleted successfully' })
}