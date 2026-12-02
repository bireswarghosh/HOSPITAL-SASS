import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtCategoryId = parseInt(id, 10)
  if (!OtCategoryId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const OtCategory = (body?.OtCategory ?? '').toString().trim()
  if (!OtCategory) return NextResponse.json({ success: false, error: 'OT Category is required' }, { status: 400 })
  const existing = await prisma.otcategory.findUnique({ where: { hospital_id: session.hospitalId, OtCategoryId } })
  if (!existing) return NextResponse.json({ success: false, error: 'OT Category not found' }, { status: 404 })
  const updated = await prisma.otcategory.update({ where: { hospital_id: session.hospitalId, OtCategoryId }, data: { OtCategory } })
  return NextResponse.json({ success: true, message: 'OT Category updated successfully', data: updated })
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const OtCategoryId = parseInt(id, 10)
  if (!OtCategoryId) return NextResponse.json({ success: false, error: 'Invalid id' }, { status: 400 })
  try {
    await prisma.otcategory.delete({ where: { hospital_id: session.hospitalId, OtCategoryId } })
  } catch {
    return NextResponse.json({ success: false, error: 'OT Category not found' }, { status: 404 })
  }
  return NextResponse.json({ success: true, message: 'OT Category deleted successfully' })
}