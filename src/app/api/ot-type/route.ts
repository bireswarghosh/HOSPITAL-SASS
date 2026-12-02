import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getHospitalSession } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const rows = await prisma.ottype.findMany({ where: { hospital_id: session.hospitalId }, orderBy: { OtTypeId: 'asc' } })
  return NextResponse.json({ success: true, data: rows })
}

export async function POST(request: NextRequest) {
  const session = await getHospitalSession()
  if (!session) return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => null)
  const OtType = (body?.OtType ?? '').toString().trim()
  if (!OtType) return NextResponse.json({ success: false, error: 'OT Type is required' }, { status: 400 })
  const Status = body?.Status === 'N' ? 'N' : 'Y'
  const max = await prisma.ottype.aggregate({ _max: { OtTypeId: true } })
  const nextId = (max._max.OtTypeId ?? 0) + 1
  const created = await prisma.ottype.create({ data: { hospital_id: session.hospitalId, OtTypeId: nextId, OtType, Status } })
  return NextResponse.json({ success: true, message: 'OT Type created successfully', data: created }, { status: 201 })
}