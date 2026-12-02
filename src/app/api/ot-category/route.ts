import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.otcategory.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { OtCategoryId: 'asc' } })
  return NextResponse.json({ success: true, data: rows })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const OtCategory = (body?.OtCategory ?? '').toString().trim()
  if (!OtCategory) return NextResponse.json({ success: false, error: 'OT Category is required' }, { status: 400 })
  const max = await prisma.otcategory.aggregate({ _max: { OtCategoryId: true } })
  const nextId = (max._max.OtCategoryId ?? 0) + 1
  const created = await prisma.otcategory.create({ data: { hospital_id: session.hospitalId, OtCategoryId: nextId, OtCategory } })
  return NextResponse.json({ success: true, message: 'OT Category created successfully', data: created }, { status: 201 })
}