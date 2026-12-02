import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const Id = parseInt(id, 10)
  const existing = await prisma.companywisebedrate.findUnique({ where: { Id, hospital_id: session.hospitalId } })
  if (!existing) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 })
  const b = await request.json().catch(() => null) ?? {}
  const data = {
    CashlessId: b.cashlessId !== undefined ? parseInt(String(b.cashlessId), 10) : existing.CashlessId,
    DepartmentId: b.departmentId !== undefined ? parseInt(String(b.departmentId), 10) : existing.DepartmentId,
    BedId: b.bedId !== undefined ? parseInt(String(b.bedId), 10) : existing.BedId,
    Rate: b.rate !== undefined ? Number(b.rate) : existing.Rate,
  }
  const updated = await prisma.companywisebedrate.update({ where: { Id, hospital_id: session.hospitalId }, data })
  return NextResponse.json({ success: true, message: 'Updated successfully', data: updated })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const Id = parseInt(id, 10)
  try {
    await prisma.companywisebedrate.delete({ where: { Id, hospital_id: session.hospitalId } })
  } catch {
    return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 })
  }
  return NextResponse.json({ success: true, message: 'Deleted successfully' })
}