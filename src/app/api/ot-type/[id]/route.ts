import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtTypeId = parseInt(id, 10)
  if (!OtTypeId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const OtType = (body?.OtType ?? '').toString().trim()
  if (!OtType) return NextResponse.json({ success: false, error: 'OT Type is required' }, { status: 400 })
  const Status = body?.Status === 'N' ? 'N' : 'Y'
  const existing = await prisma.ottype.findUnique({ where: { hospital_id: session.hospitalId, OtTypeId } })
  if (!existing) return NextResponse.json({ success: false, error: 'OT Type not found' }, { status: 404 })
  const updated = await prisma.ottype.update({ where: { hospital_id: session.hospitalId, OtTypeId }, data: { OtType, Status } })
  return NextResponse.json({ success: true, message: 'OT Type updated successfully', data: updated })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtTypeId = parseInt(id, 10)
  if (!OtTypeId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  try {
    await prisma.ottype.delete({ where: { hospital_id: session.hospitalId, OtTypeId } })
  } catch {
    return NextResponse.json({ success: false, error: 'OT Type not found' }, { status: 404 })
  }
  return NextResponse.json({ success: true, message: 'OT Type deleted successfully' })
}