import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const BillPrintHeadId = parseInt(id, 10)
  if (!BillPrintHeadId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const BillPrintHead = (body?.BillPrintHead ?? '').toString().trim()
  if (!BillPrintHead) return NextResponse.json({ success: false, error: 'Bill Print Head is required' }, { status: 400 })
  const Slno = body?.Slno !== undefined && body?.Slno !== null && body?.Slno !== '' ? Number(body.Slno) : 0
  const existing = await prisma.billprinthead.findUnique({ where: { hospital_id: session.hospitalId, BillPrintHeadId } })
  if (!existing) return NextResponse.json({ success: false, error: 'Bill Print Head not found' }, { status: 404 })
  const updated = await prisma.billprinthead.update({ where: { hospital_id: session.hospitalId, BillPrintHeadId }, data: { BillPrintHead, Slno } })
  return NextResponse.json({ success: true, message: 'Bill print head updated successfully', data: updated })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const BillPrintHeadId = parseInt(id, 10)
  if (!BillPrintHeadId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  try {
    await prisma.billprinthead.delete({ where: { hospital_id: session.hospitalId, BillPrintHeadId } })
  } catch {
    return NextResponse.json({ success: false, error: 'Bill Print Head not found' }, { status: 404 })
  }
  return NextResponse.json({ success: true, message: 'Bill print head deleted successfully' })
}