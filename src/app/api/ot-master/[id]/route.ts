import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtMasterId = parseInt(id, 10)
  if (!OtMasterId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const existing = await prisma.otmaster.findUnique({ where: { OtMasterId, hospital_id: session.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, error: 'OT Master not found' }, { status: 404 })
  const body = await request.json().catch(()=>null)
  const OtMaster = (body?.OtMaster ?? '').toString().trim()
  if (!OtMaster) return NextResponse.json({ success: false, error: 'OT Master name is required' }, { status: 400 })
  const updated = await prisma.otmaster.update({
    where: { OtMasterId, hospital_id: session.hospitalId },
    data: {
      OtMaster,
      Rate: body?.Rate !== undefined && body?.Rate !== null && body?.Rate !== '' ? Number(body.Rate) : null,
    },
  })
  return NextResponse.json({ success: true, message: 'OT Master updated successfully', data: updated })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtMasterId = parseInt(id, 10)
  if (!OtMasterId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const existing = await prisma.otmaster.findUnique({ where: { OtMasterId, hospital_id: session.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, error: 'OT Master not found' }, { status: 404 })
  await prisma.otmaster.update({ where: { OtMasterId, hospital_id: session.hospitalId }, data: { Active: 0 } })
  return NextResponse.json({ success: true, message: 'OT Master deleted successfully' })
}