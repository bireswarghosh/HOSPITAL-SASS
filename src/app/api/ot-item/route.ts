import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

async function joinCategory(rows: any[], hospitalId: number) {
  const categories = await prisma.otcategory.findMany({ where: { hospital_id: hospitalId }, select: { OtCategoryId: true, OtCategory: true } })
  const map = new Map(categories.map((c) => [c.OtCategoryId, c.OtCategory]))
  return rows.map((r) => ({ ...r, OtCategory: map.get(r.OtCategoryId) ?? null }))
}

export async function GET(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const status = request.nextUrl.searchParams.get('status') || 'active'
  const rows = await prisma.otitem.findMany({
    where: {
      hospital_id: session.hospitalId,
      ...(status === 'all' ? {} : status === 'inactive' ? { Active: 0 } : { Active: 1 }),
    },
    orderBy: { OtItemId: 'asc' },
  })
  const data = await joinCategory(rows, session.hospitalId)
  return NextResponse.json({ success: true, data })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const OtItem = (body?.OtItem ?? '').toString().trim()
  const OtCategoryId = body?.OtCategoryId ? Number(body.OtCategoryId) : null
  const Rate = body?.Rate !== undefined && body?.Rate !== null && body?.Rate !== '' ? Number(body.Rate) : 0
  const Unit = (body?.Unit ?? '').toString().trim()
  const ServiceChYN = body?.ServiceChYN === 'N' ? 'N' : 'Y'
  if (!OtItem || !OtCategoryId) return NextResponse.json({ success: false, error: 'Item name and Category are required' }, { status: 400 })
  const max = await prisma.otitem.aggregate({ where: { hospital_id: session.hospitalId }, _max: { OtItemId: true } })
  const nextId = (max._max.OtItemId ?? 0) + 1
  const created = await prisma.otitem.create({
    data: { OtItemId: nextId, OtItem, OtCategoryId, Rate, Unit, ServiceChYN, Active: 1, hospital_id: session.hospitalId },
  })
  return NextResponse.json({ success: true, message: 'OT Item created successfully', data: created }, { status: 201 })
}